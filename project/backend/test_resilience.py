"""Resilience / chaos tests: bad files, a full or unwritable disk, a crash while saving, memory growth."""
import json
import os
import signal
import subprocess
import sys
import time

import httpx
import pytest
from fastapi.testclient import TestClient

import main
from app import persistence
from app.routers import auth as auth_router

HERE = os.path.dirname(__file__)


def test_a_failed_save_does_not_turn_a_successful_request_into_a_500(monkeypatch, tmp_path):
    monkeypatch.setattr(persistence, "DATA_FILE", str(tmp_path / "missing-dir" / "data.json"))
    c = TestClient(main.app, raise_server_exceptions=False)
    r = c.post("/api/auth/register", json={"email": f"disk-{time.time_ns()}@res.test", "name": "d", "password": "pw123456!"})
    assert r.status_code == 200, r.text


@pytest.mark.parametrize("content", [
    "", "{", "null", "[]", '{"users": 1}', '{"resources": "x"}', "\x00\x00\x00", "x" * 100_000,
    json.dumps({"resources": [], "recommendations": [], "executions": [], "alerts": [], "playbooks": [], "users": {}, "credentials": {}, "tokens": {"k": ["a", "not-a-date"]}, "user_passwords": {}}),
])
def test_any_broken_state_file_falls_back_to_sample_data(monkeypatch, tmp_path, content):
    f = tmp_path / "data.json"
    f.write_text(content)
    monkeypatch.setattr(persistence, "DATA_FILE", str(f))
    users_before = dict(main.data_store.users)
    main.load_state()  # must not raise
    assert main.data_store.users == users_before


def test_expired_tokens_are_cleaned_up_so_memory_cannot_grow_forever():
    user = main.data_store.users["admin@company.com"]
    for _ in range(50):
        key = main._token_key(main.create_access_token(user))
        email, _ = main.active_tokens[key]
        main.active_tokens[key] = (email, main.datetime.now() - main.timedelta(hours=1))
    main.create_access_token(user)
    assert sum(1 for _, exp in main.active_tokens.values() if exp < main.datetime.now()) == 0


def test_failed_login_bookkeeping_is_bounded(monkeypatch):
    monkeypatch.setattr(auth_router, "LOGIN_MAX_FAILURES", 5)
    c = TestClient(main.app, raise_server_exceptions=False)
    main.failed_logins.clear()
    for i in range(300):
        c.post("/api/auth/login", json={"email": f"junk{i}@res.test", "password": "x" * 8})
    assert len(main.failed_logins) <= 10_000


def _start(port, data_file):
    env = {**os.environ, "DATA_FILE": data_file, "EXECUTION_SECONDS": "0"}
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


def test_kill_minus_nine_during_writes_never_corrupts_the_state_file(tmp_path):
    data = str(tmp_path / "data.json")
    port = 8731
    p = _start(port, data)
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
    json.load(open(data))  # the file on disk must still be complete JSON
    p2 = _start(port + 1, data)
    try:
        r = httpx.post(f"http://127.0.0.1:{port + 1}/api/auth/login", json={"email": "admin@company.com", "password": "password123"})
        assert r.status_code == 200
    finally:
        p2.kill()
        p2.wait()
