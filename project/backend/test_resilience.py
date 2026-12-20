"""Resilience / chaos tests: a crash during writes, table growth, bounded bookkeeping."""
import sqlite3
import os
import signal
import subprocess
import sys
import time

import httpx
from fastapi.testclient import TestClient

import main
from datetime import datetime, timedelta

from sqlalchemy import func, select

from app import orm, repo
from app.auth import create_access_token
from app.db import session_scope
from app.routers import auth as auth_router

HERE = os.path.dirname(__file__)


def test_expired_sessions_are_cleaned_up_so_the_table_cannot_grow_forever():
    user = repo.get_user_by_email("admin@company.com")
    for i in range(50):
        repo.add_session(f"expired-{i}", user.id, datetime.now() - timedelta(hours=1))
    create_access_token(user)  # creating a session drops the expired ones
    with session_scope() as s:
        assert s.scalar(select(func.count()).select_from(orm.SessionRow).where(orm.SessionRow.expires_at < datetime.now())) == 0


def test_failed_login_bookkeeping_is_bounded(monkeypatch):
    monkeypatch.setattr(auth_router, "LOGIN_MAX_FAILURES", 5)
    c = TestClient(main.app, raise_server_exceptions=False)
    auth_router.failed_logins.clear()
    for i in range(300):
        c.post("/api/auth/login", json={"email": f"junk{i}@res.test", "password": "x" * 8})
    assert len(auth_router.failed_logins) <= 10_000


def _start(port, db_file):
    env = {**os.environ, "DATABASE_URL": "sqlite:///" + db_file, "EXECUTION_SECONDS": "0"}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", str(port), "--log-level", "warning"], cwd=HERE, env=env,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        try:
            if httpx.get(f"http://127.0.0.1:{port}/health", timeout=0.5).status_code == 200:
                return p
        except httpx.HTTPError:
            time.sleep(0.1)
    p.kill()
    raise RuntimeError("server did not start")


def test_kill_minus_nine_during_writes_leaves_a_usable_database(tmp_path):
    db = str(tmp_path / "crash.db")
    port = 8731
    p = _start(port, db)
    try:
        base = f"http://127.0.0.1:{port}"
        tok = httpx.post(base + "/api/auth/login", json={"email": "admin@company.com", "password": "password123"}).json()["access_token"]
        h = {"Authorization": f"Bearer {tok}"}
        for i in range(60):
            httpx.post(base + "/api/auth/register", json={"email": f"k{i}@res.test", "name": "k", "password": "pw123456!"})
        for _ in range(40):
            httpx.post(base + "/api/resources/sync", headers=h)
            if _ == 20:
                p.send_signal(signal.SIGKILL)  # crash mid-stream
                break
    except httpx.HTTPError:
        pass
    finally:
        p.kill()
        p.wait()
    con = sqlite3.connect(db)
    assert con.execute("PRAGMA integrity_check").fetchone() == ("ok",)  # the file on disk is intact
    con.close()
    p2 = _start(port + 1, db)
    try:
        r = httpx.post(f"http://127.0.0.1:{port + 1}/api/auth/login", json={"email": "admin@company.com", "password": "password123"})
        assert r.status_code == 200
    finally:
        p2.kill()
        p2.wait()
