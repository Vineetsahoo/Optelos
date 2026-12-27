"""Tables. Every domain table carries org_id from the start so the tenancy work (epic E3) is a filter, not a migration."""
from datetime import datetime
from typing import Optional

from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

DEFAULT_ORG = "org-demo"
JSONType = JSON().with_variant(JSONB(), "postgresql")


class Base(DeclarativeBase):
    pass


def _org():
    return mapped_column(String(64), ForeignKey("organizations.id"), nullable=False, default=DEFAULT_ORG, server_default=DEFAULT_ORG, index=True)


class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime)


class UserRow(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = _org()
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(16))
    password_hash: Mapped[str] = mapped_column(String(300))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    notification_prefs: Mapped[Optional[dict]] = mapped_column(JSONType, nullable=True)


class SessionRow(Base):
    """Sign-in tokens. Only the sha256 of the token is stored."""
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)  # absolute timeout
    created_at: Mapped[datetime] = mapped_column(DateTime)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime)  # idle timeout


class WsTicketRow(Base):
    """One-time tickets that open a WebSocket, so the session token never goes in a URL. Only the sha256 is stored."""
    __tablename__ = "ws_tickets"
    ticket_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    session_hash: Mapped[str] = mapped_column(String(64))
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"))
    org_id: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)


class AuditEventRow(Base):
    """Append-only: the API and repo have no update or delete for it. org_id is null for events with no known
    organization (a failed sign-in for an unknown email); no organization can read those."""
    __tablename__ = "audit_events"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    org_id: Mapped[Optional[str]] = mapped_column(String(64), ForeignKey("organizations.id"), nullable=True)
    at: Mapped[datetime] = mapped_column(DateTime)
    actor_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)  # no foreign key on purpose
    actor_email: Mapped[Optional[str]] = mapped_column(String(320), nullable=True)
    action: Mapped[str] = mapped_column(String(64), index=True)
    target: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    detail: Mapped[dict] = mapped_column(JSONType, default=dict)
    address: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    __table_args__ = (Index("ix_audit_events_org_at", "org_id", "at"),)


class AwsConnectionRow(Base):
    """One AWS account per organization, reached by assuming a role. Holds a role ARN and an external ID, never an access key."""
    __tablename__ = "aws_connections"
    org_id: Mapped[str] = mapped_column(String(64), ForeignKey("organizations.id"), primary_key=True)
    role_arn: Mapped[Optional[str]] = mapped_column(String(600), nullable=True)
    external_id: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending | connected | failed
    account_id: Mapped[Optional[str]] = mapped_column(String(12), nullable=True)
    last_checked_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    error: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    sync_regions: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)  # comma separated; set by the last good sync
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)  # end of the last attempt, good or not
    last_sync_status: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)  # ok | failed
    last_sync_error: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    last_sync_summary: Mapped[Optional[dict]] = mapped_column(JSONType, nullable=True)  # of the last good sync
    sync_claimed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)  # a scheduled sync is running


class AwsCostCacheRow(Base):
    """The last Cost Explorer answer for an organization's account. Cost Explorer bills per request, so the app reads this."""
    __tablename__ = "aws_cost_cache"
    org_id: Mapped[str] = mapped_column(String(64), ForeignKey("organizations.id"), primary_key=True)
    period_start: Mapped[str] = mapped_column(String(10))
    period_end: Mapped[str] = mapped_column(String(10))
    total: Mapped[float] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(String(8))
    by_service: Mapped[list] = mapped_column(JSONType, default=list)
    fetched_at: Mapped[datetime] = mapped_column(DateTime)


class LoginCounterRow(Base):
    """Attempts per sha256(key) inside a time window. The key hashes an address and/or email, so no email is stored."""
    __tablename__ = "login_counters"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    window_start: Mapped[datetime] = mapped_column(DateTime, index=True)
    count: Mapped[int] = mapped_column(Integer)


class ResourceRow(Base):
    __tablename__ = "resources"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = _org()
    name: Mapped[str] = mapped_column(String(300))
    type: Mapped[str] = mapped_column(String(64))
    provider: Mapped[str] = mapped_column(String(32), index=True)
    region: Mapped[str] = mapped_column(String(64))
    size: Mapped[str] = mapped_column(String(64))
    cost: Mapped[float] = mapped_column(Float)
    utilization: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(32), index=True)
    tags: Mapped[list] = mapped_column(JSONType, default=list)
    meta: Mapped[dict] = mapped_column("metadata", JSONType, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    last_modified: Mapped[datetime] = mapped_column(DateTime)


class RecommendationRow(Base):
    __tablename__ = "recommendations"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = _org()
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    impact: Mapped[float] = mapped_column(Float)
    confidence: Mapped[float] = mapped_column(Float)
    priority: Mapped[str] = mapped_column(String(16))
    category: Mapped[str] = mapped_column(String(32))
    resource_ids: Mapped[list] = mapped_column(JSONType, default=list)
    reasoning: Mapped[str] = mapped_column(Text)
    risks: Mapped[list] = mapped_column(JSONType, default=list)
    estimated_time_hours: Mapped[float] = mapped_column(Float)
    playbook_template: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)
    evidence: Mapped[Optional[dict]] = mapped_column(JSONType, nullable=True)


class DryRunRow(Base):
    """What a dry run planned. Apply must name one of these; it is good for one apply and for a limited time."""
    __tablename__ = "dry_runs"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = _org()
    recommendation_id: Mapped[str] = mapped_column(String(64), index=True)
    created_by: Mapped[str] = mapped_column(String(254))
    created_at: Mapped[datetime] = mapped_column(DateTime)
    fingerprint: Mapped[str] = mapped_column(String(64))
    plan: Mapped[dict] = mapped_column(JSONType)
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class ExecutionRow(Base):
    __tablename__ = "executions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = _org()
    playbook_id: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(16), index=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    duration: Mapped[Optional[int]] = mapped_column(nullable=True)
    resources_affected: Mapped[list] = mapped_column(JSONType, default=list)
    actual_savings: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    triggered_by: Mapped[str] = mapped_column(String(64))
    approved_by: Mapped[Optional[str]] = mapped_column(String(254), nullable=True)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class AlertRow(Base):
    __tablename__ = "alerts"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = _org()
    type: Mapped[str] = mapped_column(String(64))
    severity: Mapped[str] = mapped_column(String(16))
    title: Mapped[str] = mapped_column(String(300))
    message: Mapped[str] = mapped_column(Text)
    resource_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    acknowledged_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    meta: Mapped[dict] = mapped_column("metadata", JSONType, default=dict)


class PlaybookRow(Base):
    __tablename__ = "playbooks"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    org_id: Mapped[str] = _org()
    name: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    updated_at: Mapped[datetime] = mapped_column(DateTime)
    created_by: Mapped[str] = mapped_column(String(254))


class ProviderConnectionRow(Base):
    """Which providers an org has connected. Secrets are never stored."""
    __tablename__ = "provider_connections"
    org_id: Mapped[str] = mapped_column(String(64), ForeignKey("organizations.id"), primary_key=True, default=DEFAULT_ORG)
    provider: Mapped[str] = mapped_column(String(32), primary_key=True)
    region: Mapped[str] = mapped_column(String(64))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    connected_at: Mapped[datetime] = mapped_column(DateTime)
