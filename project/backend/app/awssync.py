"""Syncing one organization's AWS inventory, by hand (the route) or on a schedule (AWS_AUTO_SYNC_HOURS)."""
import asyncio
import logging
import os
from datetime import datetime, timedelta

from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError
from fastapi.concurrency import run_in_threadpool

from app import aws, repo
from app.realtime import manager

logger = logging.getLogger(__name__)
LOOP_SECONDS = 600


def denied(e: ClientError) -> bool:
    return e.response["Error"]["Code"] in ("AccessDenied", "AccessDeniedException")


def failure(org_id: str, exc: Exception):
    """(http status, message an admin can act on) for an AWS failure, or None for an error this does not know. A role that
    AWS no longer lets us assume also marks the connection failed."""
    if isinstance(exc, NoCredentialsError):
        return 503, aws.NOT_CONFIGURED
    if isinstance(exc, aws.DiscoveryError):
        return 502, f"AWS refused {exc.service} access. Check the role's policy.{exc.hint}"
    if isinstance(exc, aws.AwsDataError):
        return 502, str(exc)
    if isinstance(exc, ClientError):
        if denied(exc):
            repo.record_aws_test(org_id, "failed", None, aws.REFUSED)
            return 502, aws.REFUSED
        return 502, "AWS returned an error. Try again shortly."
    if isinstance(exc, BotoCoreError):
        return 502, "Could not reach AWS. Try again shortly."
    return None


def sync_org(org_id: str, regions: list, actor=None) -> dict:
    """Blocking. Reads the account and makes the inventory match, then records the result on the connection and in the audit
    trail. Raises whatever AWS raised; the caller records a failure."""
    c = repo.get_aws_connection(org_id)
    found, extras = aws.discover(aws.role_session(c["role_arn"], c["external_id"], org_id), regions, c["account_id"], org_id)
    result = repo.replace_aws_resources(org_id, regions, found)
    counts = {k: sum(1 for r in found if r.type == k) for k in ("ec2_instance", "ebs_volume", "rds_instance")}
    summary = {"counts": counts, **result, **extras, "scheduled": actor is None}
    repo.record_aws_sync(org_id, "ok", None, regions, summary)
    repo.audit(org_id, "aws.sync", actor=actor, target=c["account_id"], detail={"regions": regions, **summary})
    return {"regions": regions, "counts": counts, **result, **extras}


def _period():
    try:
        hours = float(os.getenv("AWS_AUTO_SYNC_HOURS", ""))
    except ValueError:
        return None
    return hours if hours > 0 else None


async def auto_sync_once() -> int:
    """Re-syncs every connected organization whose last attempt is older than AWS_AUTO_SYNC_HOURS, with the regions of its
    last good sync. Returns how many it attempted. A failure is recorded on that connection and the others carry on."""
    hours = _period()
    if hours is None:
        return 0
    cutoff, attempted = datetime.now() - timedelta(hours=hours), 0
    for org_id in repo.due_aws_syncs(cutoff):
        if not repo.claim_aws_sync(org_id, cutoff):
            continue  # another process took it
        attempted += 1
        try:
            out = await run_in_threadpool(sync_org, org_id, repo.get_aws_connection(org_id)["sync_regions"])
            await manager.broadcast(org_id, {"type": "resource_sync_completed", "provider": "aws", "new_resources": out["added"],
                                             "timestamp": datetime.now().isoformat()})
        except Exception as e:  # a background loop must survive any one organization
            known = failure(org_id, e)
            if known is None:
                logger.exception("Scheduled AWS sync failed for %s", org_id)
            repo.record_aws_sync(org_id, "failed", known[1] if known else "The sync failed unexpectedly. See the server log.")
    return attempted


async def auto_sync_loop():
    while True:
        await asyncio.sleep(LOOP_SECONDS)
        try:
            await auto_sync_once()
        except Exception:
            logger.exception("AWS auto-sync cycle failed")
