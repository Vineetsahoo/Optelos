"""All reads and writes go through here. Functions take and return the API models, so routers never see SQL.

Every function that touches organization data takes org_id as its first argument, with no default: forgetting it is an
error, not a leak. Looking up another organization's id returns nothing, exactly as a missing id does.

Each call is its own transaction. Anything that must not happen twice (applying a recommendation,
registering an email) is decided by one conditional UPDATE or a unique key, so it holds with several workers."""
import secrets
import uuid
from datetime import datetime, timedelta
from typing import List, Optional

from sqlalchemy import case, delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError

from app import orm
from app.db import engine, session_scope
from app.models import AIRecommendation, Alert, AnsiblePlaybook, CloudResource, PlaybookExecution, User
from app.roles import get_role_permissions


class EmailTaken(Exception):
    pass


def _user(row: orm.UserRow) -> User:
    return User(org_id=row.org_id, id=row.id, email=row.email, name=row.name, role=row.role, permissions=get_role_permissions(row.role),
                created_at=row.created_at, last_login_at=row.last_login_at, is_active=row.is_active)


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


# --- users and sessions -----------------------------------------------------------------------
def get_user_by_email(email: str) -> Optional[User]:
    if "\x00" in email:  # Postgres cannot store NUL in text, so no such account can exist
        return None
    with session_scope() as s:
        row = s.scalar(select(orm.UserRow).where(orm.UserRow.email == email))
        return _user(row) if row else None


def get_user_by_id(org_id: str, user_id: str) -> Optional[User]:
    with session_scope() as s:
        row = s.scalar(select(orm.UserRow).where(orm.UserRow.id == user_id, orm.UserRow.org_id == org_id))
        return _user(row) if row else None


def get_password_hash(email: str) -> Optional[str]:
    if "\x00" in email:
        return None
    with session_scope() as s:
        return s.scalar(select(orm.UserRow.password_hash).where(orm.UserRow.email == email))


def list_users(org_id: str) -> List[User]:
    with session_scope() as s:
        return [_user(r) for r in s.scalars(select(orm.UserRow).where(orm.UserRow.org_id == org_id).order_by(orm.UserRow.created_at, orm.UserRow.id))]


def create_workspace(user: User, password_hash: str) -> str:
    """Self-registration: a new organization holding its own copy of the sample data, and the user in it, in one
    transaction (a taken email leaves nothing behind). Returns the organization id."""
    from app.seed import add_sample_records  # seed imports the models, so it is loaded here rather than at the top
    key = uuid.uuid4().hex[:12]
    org_id = f"org-{key}"
    try:
        with session_scope() as s:
            s.add(orm.Organization(id=org_id, name=f"{user.name[:40]}'s workspace", created_at=datetime.now()))
            s.flush()
            s.add(orm.UserRow(id=user.id, org_id=org_id, email=user.email, name=user.name, role=user.role, password_hash=password_hash,
                              is_active=user.is_active, created_at=user.created_at, last_login_at=user.last_login_at))
            s.flush()  # the unique email decides before any sample rows are written
            add_sample_records(s, org_id, prefix=f"{key}-")
    except IntegrityError as e:
        raise EmailTaken(user.email) from e
    return org_id


def add_user(user: User, password_hash: str) -> None:
    try:
        with session_scope() as s:
            s.add(orm.UserRow(id=user.id, org_id=user.org_id or orm.DEFAULT_ORG, email=user.email, name=user.name, role=user.role, password_hash=password_hash,
                              is_active=user.is_active, created_at=user.created_at, last_login_at=user.last_login_at))
    except IntegrityError as e:
        raise EmailTaken(user.email) from e


def save_user(user: User) -> None:
    with session_scope() as s:
        s.execute(update(orm.UserRow).where(orm.UserRow.id == user.id, orm.UserRow.org_id == user.org_id).values(
            name=user.name, role=user.role, is_active=user.is_active, last_login_at=user.last_login_at))


def get_notification_prefs(user_id: str) -> Optional[dict]:
    with session_scope() as s:
        return s.scalar(select(orm.UserRow.notification_prefs).where(orm.UserRow.id == user_id))


def save_notification_prefs(user_id: str, prefs: dict) -> None:
    with session_scope() as s:
        s.execute(update(orm.UserRow).where(orm.UserRow.id == user_id).values(notification_prefs=prefs))


SESSION_IDLE = timedelta(minutes=30)      # no request for this long ends the session
SESSION_ABSOLUTE = timedelta(hours=8)     # a session never lives longer than this, however active
_TOUCH_EVERY = timedelta(seconds=60)      # last_seen_at is written at most this often, not on every request


def add_session(token_hash: str, user_id: str, expires_at: Optional[datetime] = None) -> None:
    now = datetime.now()
    with session_scope() as s:
        s.execute(delete(orm.SessionRow).where(orm.SessionRow.expires_at < now))  # expired tokens never pile up
        s.add(orm.SessionRow(token_hash=token_hash, user_id=user_id, created_at=now, last_seen_at=now,
                             expires_at=expires_at or now + SESSION_ABSOLUTE))


def get_session_user(token_hash: str) -> Optional[User]:
    """The user a live token belongs to; an expired token is deleted and returns None"""
    with session_scope() as s:
        sess = s.get(orm.SessionRow, token_hash)
        if not sess:
            return None
        now = datetime.now()
        if now > sess.expires_at or now - sess.last_seen_at > SESSION_IDLE:
            s.delete(sess)
            return None
        if now - sess.last_seen_at > _TOUCH_EVERY:
            sess.last_seen_at = now
        row = s.get(orm.UserRow, sess.user_id)
        return _user(row) if row and row.is_active else None


def delete_session(token_hash: str) -> None:
    with session_scope() as s:
        s.execute(delete(orm.SessionRow).where(orm.SessionRow.token_hash == token_hash))


WS_TICKET_SECONDS = 30


def add_ws_ticket(ticket_hash: str, session_hash: str, user: User) -> None:
    now = datetime.now()
    with session_scope() as s:
        s.execute(delete(orm.WsTicketRow).where(orm.WsTicketRow.expires_at < now))  # unused tickets never pile up
        s.add(orm.WsTicketRow(ticket_hash=ticket_hash, session_hash=session_hash, user_id=user.id, org_id=user.org_id,
                              expires_at=now + timedelta(seconds=WS_TICKET_SECONDS)))


def consume_ws_ticket(ticket_hash: str):
    """Deletes the ticket and returns (session_hash, user_id, org_id) in one statement, so two sockets cannot both
    use it. An expired or unknown ticket returns None."""
    with session_scope() as s:
        row = s.execute(delete(orm.WsTicketRow).where(orm.WsTicketRow.ticket_hash == ticket_hash,
                                                      orm.WsTicketRow.expires_at > datetime.now())
                        .returning(orm.WsTicketRow.session_hash, orm.WsTicketRow.user_id, orm.WsTicketRow.org_id)).first()
        return tuple(row) if row else None


def session_alive(token_hash: str) -> bool:
    """The session still exists and has not passed its absolute timeout"""
    with session_scope() as s:
        sess = s.get(orm.SessionRow, token_hash)
        return bool(sess and datetime.now() <= sess.expires_at)


def delete_user_sessions(user_id: str) -> None:
    """Sign a user out of every device"""
    with session_scope() as s:
        s.execute(delete(orm.SessionRow).where(orm.SessionRow.user_id == user_id))


def set_password_hash(email: str, password_hash: str) -> None:
    with session_scope() as s:
        s.execute(update(orm.UserRow).where(orm.UserRow.email == email).values(password_hash=password_hash))


def set_session_expiry(token_hash: str, expires_at: datetime) -> None:
    with session_scope() as s:
        s.execute(update(orm.SessionRow).where(orm.SessionRow.token_hash == token_hash).values(expires_at=expires_at))


def count_sessions() -> int:
    with session_scope() as s:
        return s.scalar(select(func.count()).select_from(orm.SessionRow))


# --- audit trail (append and read only) -------------------------------------------------------
def audit(org_id: Optional[str], action: str, actor: Optional[User] = None, target: Optional[str] = None,
          detail: Optional[dict] = None, address: Optional[str] = None) -> None:
    """Records one event. Callers pass only facts, never secrets: no passwords, keys or tokens."""
    with session_scope() as s:
        s.add(orm.AuditEventRow(id=uuid.uuid4().hex, org_id=org_id, at=datetime.now(), actor_id=actor.id if actor else None,
                                actor_email=actor.email if actor else None, action=action, target=target, detail=detail or {}, address=address))


def list_audit(org_id: str, action: Optional[str] = None, limit: int = 50, before: Optional[datetime] = None) -> List[dict]:
    q = select(orm.AuditEventRow).where(orm.AuditEventRow.org_id == org_id)
    if action:
        q = q.where(orm.AuditEventRow.action == action)
    if before:
        q = q.where(orm.AuditEventRow.at < before)
    with session_scope() as s:
        return [{"id": r.id, "at": r.at.isoformat(), "actor_id": r.actor_id, "actor_email": r.actor_email, "action": r.action,
                 "target": r.target, "detail": r.detail, "address": r.address}
                for r in s.scalars(q.order_by(orm.AuditEventRow.at.desc(), orm.AuditEventRow.id).limit(limit))]


# --- rate-limit counters ----------------------------------------------------------------------
def counter_hit(key: str, window: int) -> int:
    """Counts one attempt for the key and returns the count in the current window. One atomic upsert, so two server
    processes cannot both read the same count and each add one. Also drops rows older than an hour."""
    now = datetime.now()
    cutoff = now - timedelta(seconds=window)
    t = orm.LoginCounterRow
    insert = pg_insert if engine.dialect.name == "postgresql" else sqlite_insert
    stmt = insert(t).values(key=key, window_start=now, count=1)
    stmt = stmt.on_conflict_do_update(index_elements=[t.key], set_={
        "count": case((t.window_start < cutoff, 1), else_=t.count + 1),
        "window_start": case((t.window_start < cutoff, now), else_=t.window_start)}).returning(t.count)
    with session_scope() as s:
        s.execute(delete(t).where(t.window_start < now - timedelta(hours=1)))
        return s.execute(stmt).scalar_one()


def counter_state(key: str, window: int):
    """(count in the current window, seconds until it resets)"""
    now = datetime.now()
    with session_scope() as s:
        row = s.get(orm.LoginCounterRow, key)
        if not row or now - row.window_start > timedelta(seconds=window):
            return 0, 0
        return row.count, max(1, int(window - (now - row.window_start).total_seconds()) + 1)


def counter_refund(key: str) -> None:
    """Takes back one attempt, for a login that turned out to be good"""
    t = orm.LoginCounterRow
    with session_scope() as s:
        s.execute(update(t).where(t.key == key).values(count=case((t.count > 0, t.count - 1), else_=0)))


def counter_clear(key: str) -> None:
    with session_scope() as s:
        s.execute(delete(orm.LoginCounterRow).where(orm.LoginCounterRow.key == key))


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
    transaction. Applied or otherwise decided ones, and recommendations that were not generated, are never touched."""
    R = orm.RecommendationRow
    with session_scope() as s:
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
        return {"added": added, "updated": updated, "removed": len(gone)}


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
