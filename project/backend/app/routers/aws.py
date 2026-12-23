from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app import aws, repo
from app.auth import require
from app.models import User

router = APIRouter()
NOT_CONFIGURED = "AWS access is not configured on this server"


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
        out = aws.sts_client().assume_role(RoleArn=c["role_arn"], RoleSessionName=f"optelos-{user.org_id}"[:64],
                                           ExternalId=c["external_id"], DurationSeconds=900)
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
        error = ("AWS refused the role. Check the role ARN, and that its trust policy lists this external ID and the Optelos principal."
                 if e.response["Error"]["Code"] in ("AccessDenied", "AccessDeniedException") else
                 f"AWS returned an error ({e.response['Error']['Code']}).")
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
