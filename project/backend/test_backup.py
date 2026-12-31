"""E8: the backup script, run for real: dump, encrypt, restore into an empty database, compare. Needs Postgres and its
client tools, so it runs in the Postgres job and is skipped on SQLite."""
import os
import shutil
import subprocess
import uuid
from pathlib import Path

import pytest
import yaml
from sqlalchemy import create_engine, inspect, text

from app.db import engine, normalize_url

SCRIPT = str(Path(__file__).parent / "scripts" / "backup.sh")
PASSPHRASE = "a-test-passphrase-of-enough-length"


def run(*args, url, passphrase=PASSPHRASE):
    env = {**os.environ, "DATABASE_URL": url, "BACKUP_PASSPHRASE": passphrase}
    return subprocess.run(["bash", SCRIPT, *args], env=env, capture_output=True, text=True, timeout=120)


def test_a_missing_or_weak_passphrase_is_refused(tmp_path):
    for weak in ("", "too-short"):
        r = run("dump", str(tmp_path / "x.gpg"), url="postgresql://nobody@localhost:1/none", passphrase=weak)
        assert r.returncode != 0 and "BACKUP_PASSPHRASE" in r.stderr and not (tmp_path / "x.gpg").exists()


@pytest.mark.skipif(engine.dialect.name != "postgresql" or not shutil.which("pg_dump"), reason="needs Postgres and pg_dump")
def test_a_dump_is_encrypted_and_restores_every_row(tmp_path):
    source = os.environ["DATABASE_URL"]
    dump = str(tmp_path / "backup.gpg")
    r = run("dump", dump, url=source)
    assert r.returncode == 0, r.stderr
    assert b"admin@company.com" not in Path(dump).read_bytes()

    name = f"drill_{uuid.uuid4().hex[:8]}"
    admin = create_engine(normalize_url(source), isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        c.execute(text(f"CREATE DATABASE {name}"))
    target = source.rsplit("/", 1)[0] + "/" + name
    copy = create_engine(normalize_url(target))
    try:
        assert run("restore", dump, url=target, passphrase="the-wrong-passphrase-entirely").returncode != 0
        assert inspect(copy).get_table_names() == []
        r = run("restore", dump, url=target)
        assert r.returncode == 0, r.stderr
        assert run("check", url=target).returncode == 0

        def counts(e):
            with e.connect() as c:
                return {t: c.scalar(text(f"SELECT count(*) FROM {t}")) for t in inspect(e).get_table_names()}

        assert counts(copy) == counts(engine) and counts(copy)["users"] > 0
        assert run("restore", dump, url=target).returncode != 0  # never on top of existing data
    finally:
        copy.dispose()
        with admin.connect() as c:
            c.execute(text(f"DROP DATABASE {name}"))
        admin.dispose()


def test_the_backup_fails_without_both_secrets_so_a_green_run_means_a_backup():
    workflow = yaml.safe_load((Path(__file__).parents[2] / ".github/workflows/backup.yml").read_text())
    script = next(s["run"] for s in workflow["jobs"]["backup"]["steps"] if s.get("id") == "config")
    for url, passphrase in (("", ""), ("postgresql://x", ""), ("", PASSPHRASE)):
        env = {"PATH": os.environ["PATH"], "DATABASE_URL": url, "BACKUP_PASSPHRASE": passphrase}
        r = subprocess.run(["bash", "-e", "-c", script], env=env, capture_output=True, text=True, timeout=30)
        assert r.returncode == 1 and "No backup was taken" in r.stdout
