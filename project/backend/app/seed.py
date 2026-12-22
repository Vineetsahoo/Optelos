"""Sample data for the demo: `python -m app.seed` loads it, `python -m app.seed --reset` wipes the database first.

Everything seeded here is labelled sample data in the interface; none of it is real."""
import logging
import sys

from alembic import command
from alembic.config import Config
from sqlalchemy import delete, func, select

from app import orm
from app.db import engine, session_scope
from app.fixtures import Sample
from app.passwords import hash_password

logger = logging.getLogger(__name__)
_TABLES = [orm.AuditEventRow, orm.LoginCounterRow, orm.WsTicketRow, orm.SessionRow, orm.ProviderConnectionRow, orm.AlertRow, orm.ExecutionRow, orm.RecommendationRow,
           orm.ResourceRow, orm.PlaybookRow, orm.UserRow]


def migrate() -> None:
    """Bring the schema to the latest migration"""
    cfg = Config(str(__import__("pathlib").Path(__file__).resolve().parent.parent / "alembic.ini"))
    cfg.set_main_option("script_location", str(__import__("pathlib").Path(__file__).resolve().parent.parent / "migrations"))
    command.upgrade(cfg, "head")


def is_empty() -> bool:
    with session_scope() as s:
        return s.scalar(select(func.count()).select_from(orm.UserRow)) == 0


def seed() -> None:
    sample = Sample()
    pw = hash_password("password123")  # one shared demo password, as documented in the README
    with session_scope() as s:
        for u in sample.users.values():
            s.add(orm.UserRow(id=u.id, email=u.email, name=u.name, role=u.role, password_hash=pw,
                              is_active=u.is_active, created_at=u.created_at, last_login_at=u.last_login_at))
        s.flush()
        for model, row, rename in ((sample.resources, orm.ResourceRow, {"metadata": "meta"}),
                                   (sample.recommendations, orm.RecommendationRow, {}),
                                   (sample.alerts, orm.AlertRow, {"metadata": "meta"}),
                                   (sample.playbooks, orm.PlaybookRow, {})):
            for m in model:
                s.add(row(**{rename.get(k, k): v for k, v in m.model_dump().items()}))


def reset() -> None:
    with session_scope() as s:
        for t in _TABLES:
            s.execute(delete(t))
        s.execute(delete(orm.Organization).where(orm.Organization.id != orm.DEFAULT_ORG))  # the demo org is created by the migration
    seed()


def init_db() -> None:
    """Start-up: migrate, then seed the demo data into an empty database"""
    migrate()
    if is_empty():
        seed()
        logger.info("Seeded the demo data into an empty database")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    migrate()
    reset() if "--reset" in sys.argv else (seed() if is_empty() else logger.info("Database already has data; use --reset to replace it"))
    print(f"Done ({engine.url.render_as_string(hide_password=True)})")
