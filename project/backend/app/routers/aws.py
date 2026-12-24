import math
import os
from datetime import datetime, timedelta, timezone
from typing import Annotated

from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError
from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app import aws, repo
from app.auth import require
from app.models import User
from app.realtime import manager

router = APIRouter()
NOT_CONFIGURED = "AWS access is not configured on this server"
REFUSED = "AWS refused the role. Check the role ARN, and that its trust policy lists this external ID and the Optelos principal."


def _denied(e: ClientError) -> bool:
    return e.response["Error"]["Code"] in ("AccessDenied", "AccessDeniedException")


class AwsConnectionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")  # an access key field is refused, not silently dropped
    role_arn: str | None = Field(None, max_length=600)

    @field_validator("role_arn")
    @classmethod
    def _arn(cls, v):
        if v is not None and not aws.ROLE_ARN_RE.match(v):
            raise ValueError("Enter an IAM role ARN such as arn:aws:iam::123456789012:role/OptelosReadOnly")
        return v


def _view(org_id: str):
    c = repo.get_aws_connection(org_id)
    principal = aws.principal_arn()
    return {"connection": c, "server_configured": principal is not None,
            "template": aws.role_template(principal, c["external_id"]) if c and principal else None}


@router.get("/api/aws/connection")
def get_connection(user: User = Depends(require("manage_settings"))):
    return _view(user.org_id)


@router.put("/api/aws/connection")
def save_connection(body: AwsConnectionIn, user: User = Depends(require("manage_settings"))):
    repo.save_aws_connection(user.org_id, body.role_arn)
    repo.audit(user.org_id, "aws.connect", actor=user, target=body.role_arn.split(":")[4] if body.role_arn else None)
    return _view(user.org_id)


@router.post("/api/aws/connection/test")
def test_connection(user: User = Depends(require("manage_settings"))):
    c = repo.get_aws_connection(user.org_id)
    if c is None:
        raise HTTPException(404, "No AWS connection yet")
    if not c["role_arn"]:
        raise HTTPException(400, "Save the role ARN first")
    if aws.principal_arn() is None:
        raise HTTPException(503, NOT_CONFIGURED)
    expected = c["role_arn"].split(":")[4]
    try:
        out = aws.assume_role(c["role_arn"], c["external_id"], user.org_id)
        account = out["AssumedRoleUser"]["Arn"].split(":")[4]  # the temporary credentials in `out` are never kept
        if account == expected:
            status, error = "connected", None
        else:
            status, account, error = "failed", None, "The role belongs to a different AWS account than its ARN says."
    except NoCredentialsError:
        raise HTTPException(503, NOT_CONFIGURED)
    except ClientError as e:
        # AWS's own message names our principal, so store our wording only
        status, account = "failed", None
        error = REFUSED if _denied(e) else f"AWS returned an error ({e.response['Error']['Code']})."
    except BotoCoreError:
        raise HTTPException(502, "Could not reach AWS. Try again shortly.")
    repo.record_aws_test(user.org_id, status, account, error)
    repo.audit(user.org_id, "aws.test", actor=user, target=account or expected, detail={"ok": status == "connected"})
    return _view(user.org_id)


@router.delete("/api/aws/connection")
def delete_connection(user: User = Depends(require("manage_settings"))):
    repo.delete_aws_connection(user.org_id)
    repo.audit(user.org_id, "aws.disconnect", actor=user)
    return {"message": "AWS connection removed"}


async def _call_aws(org_id: str, fn):
    """Runs a blocking AWS read off the event loop and turns AWS failures into messages an admin can act on."""
    try:
        return await run_in_threadpool(fn)
    except NoCredentialsError:
        raise HTTPException(503, NOT_CONFIGURED)
    except aws.DiscoveryError as e:
        raise HTTPException(502, f"AWS refused {e.service} access. Check the role's policy.{e.hint}")
    except aws.AwsDataError as e:
        raise HTTPException(502, str(e))
    except ClientError as e:  # the role could not be assumed any more
        if _denied(e):
            repo.record_aws_test(org_id, "failed", None, REFUSED)
            raise HTTPException(502, REFUSED)
        raise HTTPException(502, "AWS returned an error. Try again shortly.")
    except BotoCoreError:
        raise HTTPException(502, "Could not reach AWS. Try again shortly.")


class AwsSyncIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    regions: list[Annotated[str, StringConstraints(pattern=r"^[a-z]{2}(-[a-z]+)+-\d$", max_length=32)]] = Field(min_length=1, max_length=5)


@router.post("/api/aws/sync")
async def sync_aws(body: AwsSyncIn, user: User = Depends(require("manage_settings"))):
    """Reads EC2, EBS and RDS in the chosen regions and makes the inventory match. All or nothing: if any listing fails,
    nothing is changed."""
    c = repo.get_aws_connection(user.org_id)
    if c is None:
        raise HTTPException(404, "No AWS connection yet")
    if c["status"] != "connected":
        raise HTTPException(409, "Test the connection before syncing")
    regions = list(dict.fromkeys(body.regions))

    def read():
        return aws.discover(aws.role_session(c["role_arn"], c["external_id"], user.org_id), regions, c["account_id"], user.org_id)
    found = await _call_aws(user.org_id, read)
    result = repo.replace_aws_resources(user.org_id, regions, found)
    counts = {k: sum(1 for r in found if r.type == k) for k in ("ec2_instance", "ebs_volume", "rds_instance")}
    repo.audit(user.org_id, "aws.sync", actor=user, target=c["account_id"], detail={"regions": regions, "counts": counts, **result})
    await manager.broadcast(user.org_id, {"type": "resource_sync_completed", "provider": "aws", "new_resources": result["added"],
                                          "timestamp": datetime.now().isoformat()})
    return {"regions": regions, "counts": counts, **result}


@router.get("/api/aws/costs")
def get_costs(user: User = Depends(require("view_dashboard"))):
    """The cached answer, or null before the first refresh. Never calls AWS."""
    return {"cost": repo.get_aws_costs(user.org_id)}


@router.post("/api/aws/costs/refresh")
async def refresh_costs(user: User = Depends(require("manage_settings"))):
    """Reads Cost Explorer once (AWS bills each request) and caches it. Refused for COST_MIN_REFRESH_HOURS (default 6)
    after the last refresh. shortcut: two simultaneous refreshes can both pass the check; the cost is one extra request."""
    c = repo.get_aws_connection(user.org_id)
    if c is None:
        raise HTTPException(404, "No AWS connection yet")
    if c["status"] != "connected":
        raise HTTPException(409, "Test the connection before refreshing costs")
    cached = repo.get_aws_costs(user.org_id)
    if cached:
        wait = datetime.fromisoformat(cached["fetched_at"]) + timedelta(hours=float(os.getenv("COST_MIN_REFRESH_HOURS", "6"))) - datetime.now()
        if wait.total_seconds() > 0:
            raise HTTPException(429, "Cost data was refreshed recently. Cost Explorer bills per request, so try again later.",
                                headers={"Retry-After": str(math.ceil(wait.total_seconds()))})
    fresh = await _call_aws(user.org_id, lambda: aws.fetch_costs(aws.role_session(c["role_arn"], c["external_id"], user.org_id),
                                                                  datetime.now(timezone.utc).date()))
    repo.save_aws_costs(user.org_id, fresh)
    repo.audit(user.org_id, "aws.costs_refresh", actor=user, target=c["account_id"], detail={"total": fresh["total"], "currency": fresh["currency"]})
    return {"cost": repo.get_aws_costs(user.org_id)}
