"""Accounts and security records: users, sessions, WebSocket tickets, the audit trail and rate-limit counters.
Import these through app.repo, which re-exports them and states the rules every function here follows."""
import uuid
from datetime import datetime, timedelta
from typing import List, Optional

from sqlalchemy import case, delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError

from app import orm
from app.db import engine, session_scope
from app.models import User
from app.roles import get_role_permissions


class EmailTaken(Exception):
    pass


def _user(row: orm.UserRow) -> User:
    return User(org_id=row.org_id, id=row.id, email=row.email, name=row.name, role=row.role, permissions=get_role_permissions(row.role),
                created_at=row.created_at, last_login_at=row.last_login_at, is_active=row.is_active)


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


def set_last_login(user_id: str, when: datetime) -> None:
    """Only this column: sign-in holds the user across a slow hash, so writing the whole row could undo an admin's change"""
    with session_scope() as s:
        s.execute(update(orm.UserRow).where(orm.UserRow.id == user_id).values(last_login_at=when))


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
