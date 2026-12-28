"""Sample data for the demo: `python -m app.seed` loads it, `python -m app.seed --reset` wipes the database first.

Everything seeded here is labelled sample data in the interface; none of it is real."""
import logging
import os
import sys
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import delete, func, select

from app import orm
from app.db import engine, session_scope
from app.fixtures import Sample
from app.passwords import hash_password

logger = logging.getLogger(__name__)
_TABLES = [orm.AuditEventRow, orm.LoginCounterRow, orm.WsTicketRow, orm.SessionRow, orm.ProviderConnectionRow, orm.AwsConnectionRow, orm.AwsCostCacheRow, orm.AlertRow, orm.DryRunRow, orm.ExecutionRow, orm.RecommendationRow,
           orm.ResourceRow, orm.PlaybookRow, orm.UserRow]


def migrate() -> None:
    """Bring the schema to the latest migration"""
    command.upgrade(_alembic(), "head")


def head_revision() -> str:
    """The newest migration this code ships with"""
    return ScriptDirectory.from_config(_alembic()).get_current_head()


def _alembic() -> Config:
    backend = Path(__file__).resolve().parent.parent
    cfg = Config(str(backend / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend / "migrations"))
    return cfg


def is_empty() -> bool:
    with session_scope() as s:
        return s.scalar(select(func.count()).select_from(orm.UserRow)) == 0


def add_sample_records(s, org_id: str, prefix: str = "") -> None:
    """Writes the sample resources, recommendations, alerts and playbooks into one organization. Record ids are
    primary keys across the whole table, so another organization's copy gets a prefix, and the ids that records
    use to point at each other are rewritten to match."""
    sample = Sample()
    def new(i: str) -> str:
        return f"{prefix}{i}"
    for r in sample.resources:
        r.id = new(r.id)
    for rec in sample.recommendations:
        rec.id, rec.resource_ids = new(rec.id), [new(i) for i in rec.resource_ids]
    for a in sample.alerts:
        a.id, a.resource_id = new(a.id), (new(a.resource_id) if a.resource_id else None)
    for pb in sample.playbooks:
        pb.id = new(pb.id)
    for model, row, rename in ((sample.resources, orm.ResourceRow, {"metadata": "meta"}),
                               (sample.recommendations, orm.RecommendationRow, {}),
                               (sample.alerts, orm.AlertRow, {"metadata": "meta"}),
                               (sample.playbooks, orm.PlaybookRow, {})):
        for m in model:
            s.add(row(org_id=org_id, **{rename.get(k, k): v for k, v in m.model_dump().items()}))


def seed() -> None:
    sample = Sample()
    pw = hash_password("password123")  # one shared demo password, as documented in the README
    with session_scope() as s:
        for u in sample.users.values():
            s.add(orm.UserRow(id=u.id, email=u.email, name=u.name, role=u.role, password_hash=pw,
                              is_active=u.is_active, created_at=u.created_at, last_login_at=u.last_login_at))
        s.flush()
        add_sample_records(s, orm.DEFAULT_ORG)


def reset() -> None:
    with session_scope() as s:
        for t in _TABLES:
            s.execute(delete(t))
        s.execute(delete(orm.Organization).where(orm.Organization.id != orm.DEFAULT_ORG))  # the demo org is created by the migration
    seed()


def demo_seed_allowed() -> bool:
    """The demo accounts share a published password, so a server database (Postgres) gets them only when SEED_DEMO=1 says
    so. A local SQLite file is a demo database by nature and is seeded unless SEED_DEMO=0."""
    flag = os.getenv("SEED_DEMO", "").strip()
    return flag == "1" if flag in ("0", "1") else engine.dialect.name == "sqlite"


def init_db() -> None:
    """Start-up: migrate, then seed the demo data into an empty database when that is allowed"""
    migrate()
    if is_empty():
        if demo_seed_allowed():
            seed()
            logger.info("Seeded the demo data into an empty database")
        else:
            logger.warning("The database is empty and SEED_DEMO is not 1, so no accounts exist; run `python -m app.seed` or set SEED_DEMO=1 for a demo")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    migrate()
    reset() if "--reset" in sys.argv else (seed() if is_empty() else logger.info("Database already has data; use --reset to replace it"))
    print(f"Done ({engine.url.render_as_string(hide_password=True)})")
