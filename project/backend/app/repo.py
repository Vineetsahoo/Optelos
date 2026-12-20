"""All reads and writes go through here. Functions take and return the API models, so routers never see SQL.

Each call is its own transaction. Anything that must not happen twice (applying a recommendation,
registering an email) is decided by one conditional UPDATE or a unique key, so it holds with several workers."""
from datetime import datetime
from typing import List, Optional

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError

from app import orm
from app.db import session_scope
from app.models import AIRecommendation, Alert, AnsiblePlaybook, CloudResource, PlaybookExecution, User
from app.roles import get_role_permissions


class EmailTaken(Exception):
    pass


def _user(row: orm.UserRow) -> User:
    return User(id=row.id, email=row.email, name=row.name, role=row.role, permissions=get_role_permissions(row.role),
                created_at=row.created_at, last_login_at=row.last_login_at, is_active=row.is_active)


def _fields(model, row, rename=None):
    rename = rename or {}
    return {k: getattr(row, rename.get(k, k)) for k in model.model_fields}


def _resource(r): return CloudResource(**_fields(CloudResource, r, {"metadata": "meta"}))
def _rec(r): return AIRecommendation(**_fields(AIRecommendation, r))
def _exec(r): return PlaybookExecution(**_fields(PlaybookExecution, r))
def _alert(r): return Alert(**_fields(Alert, r, {"metadata": "meta"}))
def _playbook(r): return AnsiblePlaybook(**_fields(AnsiblePlaybook, r))


def _to_row(row_cls, model, rename=None):
    rename = rename or {}
    return row_cls(**{rename.get(k, k): v for k, v in model.model_dump().items()})


# --- users and sessions -----------------------------------------------------------------------
def get_user_by_email(email: str) -> Optional[User]:
    if "\x00" in email:  # Postgres cannot store NUL in text, so no such account can exist
        return None
    with session_scope() as s:
        row = s.scalar(select(orm.UserRow).where(orm.UserRow.email == email))
        return _user(row) if row else None


def get_user_by_id(user_id: str) -> Optional[User]:
    with session_scope() as s:
        row = s.get(orm.UserRow, user_id)
        return _user(row) if row else None


def get_password_hash(email: str) -> Optional[str]:
    if "\x00" in email:
        return None
    with session_scope() as s:
        return s.scalar(select(orm.UserRow.password_hash).where(orm.UserRow.email == email))


def list_users() -> List[User]:
    with session_scope() as s:
        return [_user(r) for r in s.scalars(select(orm.UserRow).order_by(orm.UserRow.created_at, orm.UserRow.id))]


def add_user(user: User, password_hash: str) -> None:
    try:
        with session_scope() as s:
            s.add(orm.UserRow(id=user.id, email=user.email, name=user.name, role=user.role, password_hash=password_hash,
                              is_active=user.is_active, created_at=user.created_at, last_login_at=user.last_login_at))
    except IntegrityError as e:
        raise EmailTaken(user.email) from e


def save_user(user: User) -> None:
    with session_scope() as s:
        s.execute(update(orm.UserRow).where(orm.UserRow.id == user.id).values(
            name=user.name, role=user.role, is_active=user.is_active, last_login_at=user.last_login_at))


def add_session(token_hash: str, user_id: str, expires_at: datetime) -> None:
    with session_scope() as s:
        s.execute(delete(orm.SessionRow).where(orm.SessionRow.expires_at < datetime.now()))  # expired tokens never pile up
        s.add(orm.SessionRow(token_hash=token_hash, user_id=user_id, expires_at=expires_at))


def get_session_user(token_hash: str) -> Optional[User]:
    """The user a live token belongs to; an expired token is deleted and returns None"""
    with session_scope() as s:
        sess = s.get(orm.SessionRow, token_hash)
        if not sess:
            return None
        if datetime.now() > sess.expires_at:
            s.delete(sess)
            return None
        row = s.get(orm.UserRow, sess.user_id)
        return _user(row) if row and row.is_active else None


def delete_session(token_hash: str) -> None:
    with session_scope() as s:
        s.execute(delete(orm.SessionRow).where(orm.SessionRow.token_hash == token_hash))


def set_session_expiry(token_hash: str, expires_at: datetime) -> None:
    with session_scope() as s:
        s.execute(update(orm.SessionRow).where(orm.SessionRow.token_hash == token_hash).values(expires_at=expires_at))


def count_sessions() -> int:
    with session_scope() as s:
        return s.scalar(select(func.count()).select_from(orm.SessionRow))


# --- resources --------------------------------------------------------------------------------
def list_resources(provider: Optional[str] = None, status: Optional[str] = None) -> List[CloudResource]:
    q = select(orm.ResourceRow).order_by(orm.ResourceRow.created_at, orm.ResourceRow.id)
    if provider:
        q = q.where(orm.ResourceRow.provider == provider)
    if status:
        q = q.where(orm.ResourceRow.status == status)
    with session_scope() as s:
        return [_resource(r) for r in s.scalars(q)]


def add_resource(r: CloudResource) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.ResourceRow, r, {"metadata": "meta"}))


# --- recommendations --------------------------------------------------------------------------
def list_recommendations() -> List[AIRecommendation]:
    with session_scope() as s:
        return [_rec(r) for r in s.scalars(select(orm.RecommendationRow).order_by(orm.RecommendationRow.created_at.desc(), orm.RecommendationRow.id))]


def get_recommendation(rec_id: str) -> Optional[AIRecommendation]:
    with session_scope() as s:
        row = s.get(orm.RecommendationRow, rec_id)
        return _rec(row) if row else None


def add_recommendation(r: AIRecommendation) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.RecommendationRow, r))


def claim_recommendation(rec_id: str) -> bool:
    """pending -> applied in one statement; of several simultaneous callers exactly one gets True"""
    with session_scope() as s:
        res = s.execute(update(orm.RecommendationRow)
                        .where(orm.RecommendationRow.id == rec_id, orm.RecommendationRow.status == "pending")
                        .values(status="applied"))
        return res.rowcount == 1


# --- executions -------------------------------------------------------------------------------
def list_executions(status: Optional[str] = None) -> List[PlaybookExecution]:
    q = select(orm.ExecutionRow)
    if status:
        q = q.where(orm.ExecutionRow.status == status)
    with session_scope() as s:
        return [_exec(r) for r in s.scalars(q)]


def get_execution(exec_id: str) -> Optional[PlaybookExecution]:
    with session_scope() as s:
        row = s.get(orm.ExecutionRow, exec_id)
        return _exec(row) if row else None


def add_execution(e: PlaybookExecution) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.ExecutionRow, e))


def save_execution(e: PlaybookExecution) -> None:
    with session_scope() as s:
        s.execute(update(orm.ExecutionRow).where(orm.ExecutionRow.id == e.id).values(
            status=e.status, completed_at=e.completed_at, duration=e.duration, actual_savings=e.actual_savings, error=e.error))


# --- alerts -----------------------------------------------------------------------------------
def list_alerts() -> List[Alert]:
    with session_scope() as s:
        return [_alert(r) for r in s.scalars(select(orm.AlertRow).order_by(orm.AlertRow.created_at, orm.AlertRow.id))]


def get_alert(alert_id: str) -> Optional[Alert]:
    with session_scope() as s:
        row = s.get(orm.AlertRow, alert_id)
        return _alert(row) if row else None


def add_alert(a: Alert) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.AlertRow, a, {"metadata": "meta"}))


def save_alert(a: Alert) -> None:
    with session_scope() as s:
        s.execute(update(orm.AlertRow).where(orm.AlertRow.id == a.id).values(
            acknowledged_at=a.acknowledged_at, resolved_at=a.resolved_at))


# --- playbooks --------------------------------------------------------------------------------
def list_playbooks() -> List[AnsiblePlaybook]:
    with session_scope() as s:
        return [_playbook(r) for r in s.scalars(select(orm.PlaybookRow).order_by(orm.PlaybookRow.created_at, orm.PlaybookRow.id))]


def get_playbook(pb_id: str) -> Optional[AnsiblePlaybook]:
    with session_scope() as s:
        row = s.get(orm.PlaybookRow, pb_id)
        return _playbook(row) if row else None


def add_playbook(p: AnsiblePlaybook) -> None:
    with session_scope() as s:
        s.add(_to_row(orm.PlaybookRow, p))


# --- provider connections ---------------------------------------------------------------------
def connected_providers() -> List[str]:
    with session_scope() as s:
        return list(s.scalars(select(orm.ProviderConnectionRow.provider).order_by(orm.ProviderConnectionRow.connected_at)))


def connect_provider(provider: str, region: str, is_active: bool) -> None:
    with session_scope() as s:
        row = s.get(orm.ProviderConnectionRow, (orm.DEFAULT_ORG, provider))
        if row:
            row.region, row.is_active, row.connected_at = region, is_active, datetime.now()
        else:
            s.add(orm.ProviderConnectionRow(org_id=orm.DEFAULT_ORG, provider=provider, region=region,
                                            is_active=is_active, connected_at=datetime.now()))


def disconnect_provider(provider: str) -> None:
    with session_scope() as s:
        s.execute(delete(orm.ProviderConnectionRow).where(orm.ProviderConnectionRow.provider == provider))
