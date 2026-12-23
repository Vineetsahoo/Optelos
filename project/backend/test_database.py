"""Schema and migration tests. They run on whichever database DATABASE_URL points at (SQLite locally, Postgres in CI)."""
import pathlib
import uuid

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect, text
from sqlalchemy.engine import make_url

from app import orm, repo
from app.db import engine, make_engine, session_scope
from app.models import User
from app.seed import init_db, reset

ROOT = pathlib.Path(__file__).parent


@pytest.fixture()
def blank_engine(tmp_path):
    """An empty database of the same kind as the one under test"""
    url = make_url(str(engine.url.render_as_string(hide_password=False)))
    if url.get_backend_name() == "sqlite":
        eng = make_engine(f"sqlite:///{tmp_path / 'blank.db'}")
        yield eng
        eng.dispose()
        return
    name = f"optelos_mig_{uuid.uuid4().hex[:8]}"
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as admin:
        admin.execute(text(f'CREATE DATABASE "{name}"'))
    eng = make_engine(url.set(database=name).render_as_string(hide_password=False))
    yield eng
    eng.dispose()
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as admin:
        admin.execute(text(f'DROP DATABASE "{name}" WITH (FORCE)'))


def _alembic(conn) -> Config:
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    cfg.attributes["connection"] = conn
    return cfg


def test_migrations_build_the_schema_from_nothing_and_match_the_models(blank_engine):
    with blank_engine.begin() as conn:
        command.upgrade(_alembic(conn), "head")
    with blank_engine.connect() as conn:
        tables = set(inspect(conn).get_table_names())
        assert {t.name for t in orm.Base.metadata.sorted_tables} <= tables
        diff = compare_metadata(MigrationContext.configure(conn), orm.Base.metadata)
        assert diff == [], f"models and migrations disagree: {diff}"
        assert conn.execute(text("select id from organizations")).scalars().all() == ["org-demo"]


def test_migrations_can_be_undone_and_redone(blank_engine):
    with blank_engine.begin() as conn:
        cfg = _alembic(conn)
        command.upgrade(cfg, "head")
        command.downgrade(cfg, "base")
    with blank_engine.connect() as conn:
        assert set(inspect(conn).get_table_names()) <= {"alembic_version"}
    with blank_engine.begin() as conn:
        command.upgrade(_alembic(conn), "head")


def test_every_domain_table_has_an_org_id():
    for table in ("users", "resources", "recommendations", "executions", "alerts", "playbooks"):
        assert "org_id" in orm.Base.metadata.tables[table].columns


def test_start_up_seeding_is_idempotent():
    before = len(repo.list_resources("org-demo")), len(repo.list_users("org-demo"))
    init_db()
    init_db()
    assert (len(repo.list_resources("org-demo")), len(repo.list_users("org-demo"))) == before


def test_reset_restores_the_demo_data():
    repo.add_user(User(id="tmp-1", email="tmp@reset.test", name="t", role="viewer", created_at=__import__("datetime").datetime.now()), "x")
    reset()
    assert repo.get_user_by_email("tmp@reset.test") is None
    assert repo.get_user_by_email("admin@company.com") is not None
    assert len(repo.list_recommendations("org-demo")) == 3


def test_email_is_unique_in_the_database():
    u = User(id=f"u-{uuid.uuid4().hex[:6]}", email="dup@db.test", name="d", role="viewer", created_at=__import__("datetime").datetime.now())
    repo.add_user(u, "x")
    with pytest.raises(repo.EmailTaken):
        repo.add_user(u.model_copy(update={"id": "other-id"}), "x")


def test_a_failed_write_rolls_back():
    with pytest.raises(RuntimeError):
        with session_scope() as s:
            s.add(orm.AlertRow(id="rollback-me", type="t", severity="low", title="t", message="m", created_at=__import__("datetime").datetime.now(), meta={}))
            s.flush()
            raise RuntimeError("boom")
    assert repo.get_alert("org-demo", "rollback-me") is None


def test_an_empty_postgres_database_gets_no_demo_accounts_unless_asked(monkeypatch):
    from app import seed
    for url, flag, expected in (("sqlite", "", True), ("sqlite", "0", False), ("postgresql", "", False), ("postgresql", "1", True), ("postgresql", "yes", False)):
        monkeypatch.setattr(seed.engine.dialect, "name", url)
        monkeypatch.setenv("SEED_DEMO", flag)
        assert seed.demo_seed_allowed() is expected, (url, flag)
