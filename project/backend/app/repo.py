"""All reads and writes go through here. Functions take and return the API models, so routers never see SQL.

Every function that touches organization data takes org_id as its first argument, with no default: forgetting it is an
error, not a leak. Looking up another organization's id returns nothing, exactly as a missing id does.

Each call is its own transaction. Anything that must not happen twice (applying a recommendation,
registering an email) is decided by one conditional UPDATE or a unique key, so it holds with several workers."""
import secrets
from datetime import datetime, timedelta
from typing import List, Optional

from sqlalchemy import delete, select, update

from app import orm
from app.db import session_scope
from app.models import AIRecommendation, Alert, AnsiblePlaybook, CloudResource, PlaybookExecution
from app.repo_accounts import (  # noqa: F401  (callers use repo.<name>)
    EmailTaken, get_user_by_email, get_user_by_id, get_password_hash, list_users, create_workspace, add_user, save_user, set_last_login,
    get_notification_prefs, save_notification_prefs, SESSION_IDLE, SESSION_ABSOLUTE, add_session, get_session_user, delete_session,
    WS_TICKET_SECONDS, add_ws_ticket, consume_ws_ticket, session_alive, delete_user_sessions, set_password_hash, set_session_expiry,
    count_sessions, audit, list_audit, counter_hit, counter_state, counter_refund, counter_clear)


def _fields(model, row, rename=None):
    rename = rename or {}
    return {k: getattr(row, rename.get(k, k)) for k in model.model_fields}


def _resource(r): return CloudResource(**_fields(CloudResource, r, {"metadata": "meta"}))
def _rec(r): return AIRecommendation(**_fields(AIRecommendation, r))
def _exec(r): return PlaybookExecution(**_fields(PlaybookExecution, r))
def _alert(r): return Alert(**_fields(Alert, r, {"metadata": "meta"}))
def _playbook(r): return AnsiblePlaybook(**_fields(AnsiblePlaybook, r))


def _to_row(row_cls, model, rename, org_id: str):
    rename = rename or {}
    return row_cls(org_id=org_id, **{rename.get(k, k): v for k, v in model.model_dump().items()})


def _get(s, row_cls, org_id: str, row_id: str):
    """A row by id, only if it belongs to the organization; another organization's id looks like a missing one"""
    return s.scalar(select(row_cls).where(row_cls.id == row_id, row_cls.org_id == org_id))


# --- organizations ----------------------------------------------------------------------------
def create_org(org_id: str, name: str) -> None:
    with session_scope() as s:
        s.add(orm.Organization(id=org_id, name=name, created_at=datetime.now()))


def list_org_ids() -> List[str]:
    with session_scope() as s:
        return list(s.scalars(select(orm.Organization.id).order_by(orm.Organization.created_at, orm.Organization.id)))


# --- resources --------------------------------------------------------------------------------
def list_resources(org_id: str, provider: Optional[str] = None, status: Optional[str] = None) -> List[CloudResource]:
    q = select(orm.ResourceRow).where(orm.ResourceRow.org_id == org_id).order_by(orm.ResourceRow.created_at, orm.ResourceRow.id)
    if provider:
        q = q.where(orm.ResourceRow.provider == provider)
    if status:
        q = q.where(orm.ResourceRow.status == status)
    with session_scope() as s:
        return [_resource(r) for r in s.scalars(q)]


def add_resource(org_id: str, r: CloudResource) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.ResourceRow, r, {"metadata": "meta"}, org_id))


# --- recommendations --------------------------------------------------------------------------
def list_recommendations(org_id: str) -> List[AIRecommendation]:
    with session_scope() as s:
        return [_rec(r) for r in s.scalars(select(orm.RecommendationRow).where(orm.RecommendationRow.org_id == org_id).order_by(orm.RecommendationRow.created_at.desc(), orm.RecommendationRow.id))]


def get_recommendation(org_id: str, rec_id: str) -> Optional[AIRecommendation]:
    with session_scope() as s:
        row = _get(s, orm.RecommendationRow, org_id, rec_id)
        return _rec(row) if row else None


def add_recommendation(org_id: str, r: AIRecommendation) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.RecommendationRow, r, None, org_id))


def replace_generated_recommendations(org_id: str, recs: List[AIRecommendation]) -> dict:
    """Makes this organization's pending generated recommendations (ids starting rec-auto-) equal to `recs`, in one
    transaction. Decided ones are never touched. So that no saving is counted twice, a generated recommendation replaces a
    pending one that was not generated (sample data) for the same resource, and is skipped if that one was already decided."""
    R = orm.RecommendationRow
    with session_scope() as s:
        others = list(s.scalars(select(R).where(R.org_id == org_id, R.id.not_like("rec-auto-%"))))
        decided = {i for r in others if r.status != "pending" for i in r.resource_ids}
        recs = [r for r in recs if decided.isdisjoint(r.resource_ids)]
        named = {i for r in recs for i in r.resource_ids}
        replaced = [r.id for r in others if r.status == "pending" and not named.isdisjoint(r.resource_ids)]
        if replaced:
            s.execute(delete(R).where(R.org_id == org_id, R.id.in_(replaced)))
        have = {r.id: r for r in s.scalars(select(R).where(R.org_id == org_id, R.id.like("rec-auto-%")))}
        keep = {r.id for r in recs}
        gone = [i for i, r in have.items() if r.status == "pending" and i not in keep]
        if gone:
            s.execute(delete(R).where(R.org_id == org_id, R.id.in_(gone)))
        added, updated = [], 0
        for r in recs:
            row = have.get(r.id)
            if row is None:
                s.add(_to_row(R, r, None, org_id))
                added.append(r)
            elif row.status == "pending":
                for k, v in r.model_dump().items():
                    if k not in ("id", "created_at", "status"):
                        setattr(row, k, v)
                updated += 1
        return {"added": added, "updated": updated, "removed": len(gone) + len(replaced)}


def claim_recommendation(org_id: str, rec_id: str) -> bool:
    """pending -> applied in one statement; of several simultaneous callers exactly one gets True"""
    with session_scope() as s:
        res = s.execute(update(orm.RecommendationRow)
                        .where(orm.RecommendationRow.id == rec_id, orm.RecommendationRow.org_id == org_id,
                                orm.RecommendationRow.status == "pending")
                        .values(status="applied"))
        return res.rowcount == 1


# --- executions -------------------------------------------------------------------------------
def list_executions(org_id: str, status: Optional[str] = None) -> List[PlaybookExecution]:
    q = select(orm.ExecutionRow).where(orm.ExecutionRow.org_id == org_id)
    if status:
        q = q.where(orm.ExecutionRow.status == status)
    with session_scope() as s:
        return [_exec(r) for r in s.scalars(q)]


def get_execution(org_id: str, exec_id: str) -> Optional[PlaybookExecution]:
    with session_scope() as s:
        row = _get(s, orm.ExecutionRow, org_id, exec_id)
        return _exec(row) if row else None


def add_execution(org_id: str, e: PlaybookExecution) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.ExecutionRow, e, None, org_id))


def add_dry_run(org_id: str, row: dict) -> None:
    with session_scope() as s:
        s.add(orm.DryRunRow(org_id=org_id, **row))


def get_dry_run(org_id: str, dry_run_id: str) -> Optional[dict]:
    with session_scope() as s:
        r = _get(s, orm.DryRunRow, org_id, dry_run_id)
        return r and {"id": r.id, "recommendation_id": r.recommendation_id, "created_by": r.created_by, "created_at": r.created_at,
                      "fingerprint": r.fingerprint, "plan": r.plan, "used_at": r.used_at}


def claim_dry_run(org_id: str, dry_run_id: str) -> bool:
    """Marks the dry run used in one statement; of several simultaneous callers exactly one gets True"""
    with session_scope() as s:
        D = orm.DryRunRow
        return s.execute(update(D).where(D.id == dry_run_id, D.org_id == org_id, D.used_at.is_(None)).values(used_at=datetime.now())).rowcount == 1


def finish_execution(org_id: str, e: PlaybookExecution) -> bool:
    """running -> completed in one statement, so the result is recorded (and audited) once however many readers settle it"""
    with session_scope() as s:
        X = orm.ExecutionRow
        return s.execute(update(X).where(X.id == e.id, X.org_id == org_id, X.status == "running").values(
            status=e.status, completed_at=e.completed_at, duration=e.duration, actual_savings=e.actual_savings, error=e.error)).rowcount == 1


# --- alerts -----------------------------------------------------------------------------------
def list_alerts(org_id: str) -> List[Alert]:
    with session_scope() as s:
        return [_alert(r) for r in s.scalars(select(orm.AlertRow).where(orm.AlertRow.org_id == org_id).order_by(orm.AlertRow.created_at, orm.AlertRow.id))]


def get_alert(org_id: str, alert_id: str) -> Optional[Alert]:
    with session_scope() as s:
        row = _get(s, orm.AlertRow, org_id, alert_id)
        return _alert(row) if row else None


def add_alert(org_id: str, a: Alert) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.AlertRow, a, {"metadata": "meta"}, org_id))


def save_alert(org_id: str, a: Alert) -> None:
    with session_scope() as s:
        s.execute(update(orm.AlertRow).where(orm.AlertRow.id == a.id, orm.AlertRow.org_id == org_id).values(
            acknowledged_at=a.acknowledged_at, resolved_at=a.resolved_at))


# --- playbooks --------------------------------------------------------------------------------
def list_playbooks(org_id: str) -> List[AnsiblePlaybook]:
    with session_scope() as s:
        return [_playbook(r) for r in s.scalars(select(orm.PlaybookRow).where(orm.PlaybookRow.org_id == org_id).order_by(orm.PlaybookRow.created_at, orm.PlaybookRow.id))]


def get_playbook(org_id: str, pb_id: str) -> Optional[AnsiblePlaybook]:
    with session_scope() as s:
        row = _get(s, orm.PlaybookRow, org_id, pb_id)
        return _playbook(row) if row else None


def add_playbook(org_id: str, p: AnsiblePlaybook) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.PlaybookRow, p, None, org_id))


# --- provider connections ---------------------------------------------------------------------
def connected_providers(org_id: str) -> List[str]:
    with session_scope() as s:
        return list(s.scalars(select(orm.ProviderConnectionRow.provider)
                              .where(orm.ProviderConnectionRow.org_id == org_id).order_by(orm.ProviderConnectionRow.connected_at)))


def connect_provider(org_id: str, provider: str, region: str, is_active: bool) -> None:
    with session_scope() as s:
        row = s.get(orm.ProviderConnectionRow, (org_id, provider))
        if row:
            row.region, row.is_active, row.connected_at = region, is_active, datetime.now()
        else:
            s.add(orm.ProviderConnectionRow(org_id=org_id, provider=provider, region=region,
                                            is_active=is_active, connected_at=datetime.now()))


def disconnect_provider(org_id: str, provider: str) -> None:
    with session_scope() as s:
        s.execute(delete(orm.ProviderConnectionRow).where(orm.ProviderConnectionRow.org_id == org_id,
                                                          orm.ProviderConnectionRow.provider == provider))


# --- AWS connection (one per organization) ------------------------------------------------------
def _aws_dict(r: orm.AwsConnectionRow) -> dict:
    return {"role_arn": r.role_arn, "external_id": r.external_id, "status": r.status, "account_id": r.account_id,
            "last_checked_at": r.last_checked_at.isoformat() if r.last_checked_at else None, "error": r.error,
            "sync_regions": r.sync_regions.split(",") if r.sync_regions else None,
            "last_sync_at": r.last_sync_at.isoformat() if r.last_sync_at else None, "last_sync_status": r.last_sync_status,
            "last_sync_error": r.last_sync_error, "last_sync_summary": r.last_sync_summary}


def get_aws_connection(org_id: str) -> Optional[dict]:
    with session_scope() as s:
        r = s.get(orm.AwsConnectionRow, org_id)
        return _aws_dict(r) if r else None


def save_aws_connection(org_id: str, role_arn: Optional[str]) -> dict:
    """Creates the connection with a new random external ID, or sets the role on the existing one. The external ID never
    changes after creation, and a different role goes back to pending because it has not been tested."""
    with session_scope() as s:
        r = s.get(orm.AwsConnectionRow, org_id)
        if r is None:
            r = orm.AwsConnectionRow(org_id=org_id, external_id=secrets.token_urlsafe(32), status="pending", created_at=datetime.now())
            s.add(r)
        if role_arn is not None and role_arn != r.role_arn:
            r.role_arn, r.status, r.account_id, r.error, r.last_checked_at = role_arn, "pending", None, None, None
            s.execute(delete(orm.AwsCostCacheRow).where(orm.AwsCostCacheRow.org_id == org_id))  # costs of the old account
            r.sync_regions = r.last_sync_at = r.last_sync_status = r.last_sync_error = r.last_sync_summary = r.sync_claimed_at = None
        return _aws_dict(r)


def record_aws_test(org_id: str, status: str, account_id: Optional[str], error: Optional[str]) -> dict:
    with session_scope() as s:
        r = s.get(orm.AwsConnectionRow, org_id)
        r.status, r.account_id, r.error, r.last_checked_at = status, account_id, error, datetime.now()
        return _aws_dict(r)


def delete_aws_connection(org_id: str) -> None:
    with session_scope() as s:
        s.execute(delete(orm.AwsCostCacheRow).where(orm.AwsCostCacheRow.org_id == org_id))
        s.execute(delete(orm.AwsConnectionRow).where(orm.AwsConnectionRow.org_id == org_id))


def replace_aws_resources(org_id: str, regions: List[str], found: List[CloudResource]) -> dict:
    """Makes this organization's discovered AWS rows (ids starting aws-) in these regions equal to `found`, in one
    transaction. Sample rows and other regions are not touched."""
    R = orm.ResourceRow
    with session_scope() as s:
        have = {r.id: r for r in s.scalars(select(R).where(R.org_id == org_id, R.id.like("aws-%"), R.region.in_(regions)))}
        keep = {r.id for r in found}
        removed = [i for i in have if i not in keep]
        if removed:
            s.execute(delete(R).where(R.org_id == org_id, R.id.in_(removed)))
        added = updated = 0
        for r in found:
            row = have.get(r.id)
            if row is None:
                s.add(_to_row(R, r, {"metadata": "meta"}, org_id))
                added += 1
            else:
                for k, v in (("name", r.name), ("size", r.size), ("status", r.status), ("tags", r.tags), ("meta", r.metadata), ("last_modified", r.last_modified)):
                    setattr(row, k, v)
                updated += 1
        return {"added": added, "updated": updated, "removed": len(removed)}


def get_aws_costs(org_id: str) -> Optional[dict]:
    with session_scope() as s:
        r = s.get(orm.AwsCostCacheRow, org_id)
        return None if r is None else {"period_start": r.period_start, "period_end": r.period_end, "total": r.total, "currency": r.currency,
                                       "by_service": r.by_service, "fetched_at": r.fetched_at.isoformat()}


def save_aws_costs(org_id: str, c: dict) -> None:
    with session_scope() as s:
        r = s.get(orm.AwsCostCacheRow, org_id) or orm.AwsCostCacheRow(org_id=org_id)
        r.period_start, r.period_end, r.total, r.currency, r.by_service, r.fetched_at = (
            c["period_start"], c["period_end"], c["total"], c["currency"], c["by_service"], datetime.now())
        s.add(r)


def record_aws_sync(org_id: str, status: str, error: Optional[str] = None, regions: Optional[List[str]] = None, summary: Optional[dict] = None) -> None:
    """Ends a sync attempt. A good one also saves the regions to re-sync and the summary; a failed one keeps the last good ones."""
    with session_scope() as s:
        r = s.get(orm.AwsConnectionRow, org_id)
        if r is None:
            return
        r.last_sync_at, r.last_sync_status, r.last_sync_error, r.sync_claimed_at = datetime.now(), status, error, None
        if status == "ok":
            r.sync_regions, r.last_sync_summary = ",".join(regions or []), summary


SYNC_CLAIM_EXPIRES = timedelta(minutes=15)


def _due(org_id: Optional[str], cutoff: datetime):
    T = orm.AwsConnectionRow
    cond = [T.status == "connected", T.sync_regions.is_not(None), T.last_sync_at < cutoff,
            (T.sync_claimed_at.is_(None)) | (T.sync_claimed_at < datetime.now() - SYNC_CLAIM_EXPIRES)]
    return cond + ([T.org_id == org_id] if org_id else [])


def due_aws_syncs(cutoff: datetime) -> List[str]:
    with session_scope() as s:
        return list(s.scalars(select(orm.AwsConnectionRow.org_id).where(*_due(None, cutoff)).order_by(orm.AwsConnectionRow.org_id)))


def claim_aws_sync(org_id: str, cutoff: datetime) -> bool:
    """One atomic update that only one process can win, so a scheduled sync of an organization never runs twice at once."""
    with session_scope() as s:
        return s.execute(update(orm.AwsConnectionRow).where(*_due(org_id, cutoff)).values(sync_claimed_at=datetime.now())).rowcount == 1
