"""S6: rate limits that live in the database, register hygiene and password hashing cost."""
import os
import signal
import subprocess
import sys
import time
import uuid
from datetime import datetime, timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, func

from app import orm, repo
from app.db import session_scope
from app.passwords import CURRENT, hash_password, needs_rehash, verify_password
from app.routers import auth as auth_router
from main import app

client = TestClient(app, raise_server_exceptions=False)
HERE = os.path.dirname(os.path.abspath(__file__))
SECRET = "proxy-secret-for-tests"


@pytest.fixture(autouse=True)
def real_limits(monkeypatch):
    monkeypatch.setattr(auth_router, "LOGIN_MAX_FAILURES", 5)
    monkeypatch.setattr(auth_router, "LOGIN_MAX_ACCOUNT", 20)
    monkeypatch.setattr(auth_router, "LOGIN_MAX_ADDRESS", 30)
    monkeypatch.setattr(auth_router, "REGISTER_MAX", 10)
    monkeypatch.setenv("PROXY_SECRET", SECRET)


def addr(ip):
    return {"X-Forwarded-For": ip, "X-Proxy-Secret": SECRET}


def bad_login(email, ip="10.0.0.1"):
    return client.post("/api/auth/login", json={"email": email, "password": "wrong-password"}, headers=addr(ip))


def fresh_email():
    return f"{uuid.uuid4().hex[:8]}@hard.test"


# --- passwords -------------------------------------------------------------------------------
def test_new_hashes_carry_their_parameters_and_meet_the_owasp_equivalent():
    h = hash_password("pw")
    parts = h.split("$")
    assert parts[0] == "scrypt" and parts[1:4] == ["32768", "8", "3"]  # N=2^15, r=8, p=3: OWASP's 32 MiB option
    assert verify_password("pw", h) and not verify_password("other", h) and not needs_rehash(h)


def test_old_three_part_hashes_still_verify_and_are_flagged_for_upgrade():
    import hashlib
    salt = b"0123456789abcdef"
    legacy = f"scrypt${salt.hex()}${hashlib.scrypt(b'pw', salt=salt, n=2**14, r=8, p=1).hex()}"
    assert verify_password("pw", legacy) and needs_rehash(legacy)


@pytest.mark.parametrize("stored", ["", "nonsense", "scrypt$1$2", "scrypt$x$8$3$00$00", "scrypt$99999999$8$3$00$00", "md5$a$b"])
def test_garbage_or_abusive_stored_hashes_are_rejected_without_crashing(stored):
    assert verify_password("pw", stored) is False


def test_signing_in_upgrades_an_old_hash():
    import hashlib
    email, salt = fresh_email(), b"fedcba9876543210"
    from app.models import User
    u = User(id=f"u-{uuid.uuid4().hex[:6]}", email=email, name="old", role="viewer", created_at=datetime.now())
    repo.add_user(u, f"scrypt${salt.hex()}${hashlib.scrypt(b'password123', salt=salt, n=2**14, r=8, p=1).hex()}")
    assert needs_rehash(repo.get_password_hash(email))
    assert client.post("/api/auth/login", json={"email": email, "password": "password123"}).status_code == 200
    assert not needs_rehash(repo.get_password_hash(email))
    assert client.post("/api/auth/login", json={"email": email, "password": "password123"}).status_code == 200


# --- throttles in the database ---------------------------------------------------------------
def test_the_sixth_failure_for_one_address_and_account_is_refused_with_retry_after():
    email = fresh_email()
    codes = [bad_login(email).status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]
    r = bad_login(email)
    assert 1 <= int(r.headers["Retry-After"]) <= 60


def test_counters_are_rows_so_every_server_process_sees_them():
    email = fresh_email()
    for _ in range(3):
        bad_login(email)
    with session_scope() as s:
        assert s.scalar(select(func.sum(orm.LoginCounterRow.count))) >= 9  # three keys per failure


def test_one_account_is_limited_across_many_addresses():
    email = fresh_email()
    codes = [bad_login(email, f"10.1.{i // 250}.{i % 250}").status_code for i in range(22)]
    assert codes[:20] == [401] * 20 and 429 in codes[20:]


def test_one_address_is_limited_across_many_accounts():
    codes = [bad_login(fresh_email(), "10.2.0.9").status_code for _ in range(32)]
    assert codes[:30] == [401] * 30 and 429 in codes[30:]


def test_a_counter_resets_after_its_window():
    email = fresh_email()
    for _ in range(5):
        bad_login(email)
    assert bad_login(email).status_code == 429
    with session_scope() as s:
        for row in s.scalars(select(orm.LoginCounterRow)):
            row.window_start = datetime.now() - timedelta(seconds=120)
    assert bad_login(email).status_code == 401


def test_unknown_user_and_wrong_password_look_the_same():
    a = bad_login(fresh_email())
    b = client.post("/api/auth/login", json={"email": "analyst@company.com", "password": "nope-nope"}, headers=addr("10.3.0.1"))
    assert (a.status_code, a.json()) == (b.status_code, b.json())


def test_old_counter_rows_are_cleaned_up():
    with session_scope() as s:
        s.add(orm.LoginCounterRow(key="stale" * 12, window_start=datetime.now() - timedelta(hours=3), count=1))
    bad_login(fresh_email())
    with session_scope() as s:
        assert s.get(orm.LoginCounterRow, "stale" * 12) is None


# --- registration -----------------------------------------------------------------------------
def test_register_does_not_say_which_emails_exist():
    r = client.post("/api/auth/register", json={"email": "admin@company.com", "name": "x", "password": "pw123456!"}, headers=addr("10.4.0.1"))
    assert r.status_code == 400 and "already" not in r.text.lower() and "admin@company.com" not in r.text


def test_register_is_limited_per_address():
    codes = [client.post("/api/auth/register", json={"email": fresh_email(), "name": "x", "password": "pw123456!"}, headers=addr("10.5.0.1")).status_code
             for _ in range(12)]
    assert codes[:10] == [200] * 10 and 429 in codes[10:]


# --- two real server processes sharing one database -------------------------------------------
def _start(port, db_file):
    env = {**os.environ, "DATABASE_URL": "sqlite:///" + db_file, "EXECUTION_SECONDS": "0", "LOGIN_MAX_FAILURES": "5",
           "LOGIN_MAX_ACCOUNT": "20", "LOGIN_MAX_ADDRESS": "30"}
    p = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", str(port), "--log-level", "warning"], cwd=HERE, env=env,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(150):
        try:
            if httpx.get(f"http://127.0.0.1:{port}/health", timeout=0.5).status_code == 200:
                return p
        except httpx.HTTPError:
            time.sleep(0.1)
    p.kill()
    raise RuntimeError("server did not start")


def test_the_sixth_failure_is_refused_whichever_process_receives_it(tmp_path):
    db = str(tmp_path / "two.db")
    a = _start(8741, db)
    b = _start(8742, db)
    try:
        email = fresh_email()
        ports = [8741, 8742, 8741, 8742, 8741, 8742]  # alternate; the sixth goes to the second process
        codes = [httpx.post(f"http://127.0.0.1:{p}/api/auth/login", json={"email": email, "password": "wrong-password"}, timeout=30).status_code
                 for p in ports]
        assert codes == [401] * 5 + [429]
    finally:
        a.send_signal(signal.SIGTERM); b.send_signal(signal.SIGTERM)
        a.wait(10); b.wait(10)


def test_a_simultaneous_burst_cannot_get_past_the_failure_limit():
    from concurrent.futures import ThreadPoolExecutor
    email = fresh_email()
    with ThreadPoolExecutor(max_workers=12) as pool:
        codes = list(pool.map(lambda _: bad_login(email).status_code, range(12)))
    assert codes.count(401) <= 5, codes  # the limit is 5; the rest must be refused before any hashing
    assert codes.count(429) >= 7, codes


def test_good_logins_do_not_use_up_the_account_or_address_limits():
    email = "analyst@company.com"
    for _ in range(auth_router.LOGIN_MAX_FAILURES + 3):
        r = client.post("/api/auth/login", json={"email": email, "password": "password123"}, headers=addr("10.9.9.9"))
        assert r.status_code == 200, r.text


def test_a_browser_on_another_origin_may_read_retry_after():
    """The 429 messages say how long to wait using Retry-After; a cross-origin page cannot read that header unless the server exposes it."""
    r = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert "retry-after" in r.headers.get("access-control-expose-headers", "").lower()
