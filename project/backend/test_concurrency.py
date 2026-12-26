"""Concurrency tests: many clients at once must not corrupt state or double-apply anything."""
import uuid
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient

from app import repo
from main import app


def call(method, path, **kw):
    with TestClient(app, raise_server_exceptions=False) as c:  # one client per thread
        return c.request(method, path, **kw)


def admin_headers():
    r = call("POST", "/api/auth/login", json={"email": "admin@company.com", "password": "password123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_parallel_apply_creates_exactly_one_execution():
    h = admin_headers()
    pending = next(r for r in repo.list_recommendations("org-demo") if r.status == "pending")
    before = len(repo.list_executions("org-demo"))
    dry = call("POST", f"/api/recommendations/{pending.id}/dry-run", headers=h).json()["id"]
    with ThreadPoolExecutor(16) as pool:
        codes = list(pool.map(lambda _: call("POST", f"/api/recommendations/{pending.id}/apply", json={"dry_run_id": dry}, headers=h).status_code, range(16)))
    assert codes.count(200) == 1, codes
    assert len(repo.list_executions("org-demo")) == before + 1


def test_parallel_registration_of_one_email_creates_one_account():
    email = f"race-{uuid.uuid4().hex[:6]}@conc.test"
    with ThreadPoolExecutor(16) as pool:
        codes = list(pool.map(lambda _: call("POST", "/api/auth/register", json={"email": email, "name": "r", "password": "pw123456!"}).status_code, range(16)))
    assert codes.count(200) == 1, codes
    from app import orm
    from app.db import session_scope
    from sqlalchemy import func, select
    with session_scope() as s:
        assert s.scalar(select(func.count()).select_from(orm.UserRow).where(orm.UserRow.email == email)) == 1
        assert s.scalar(select(func.count()).select_from(orm.Organization).where(orm.Organization.name == "r's workspace")) == 1  # the 15 losers left no organization behind


def test_parallel_logins_all_succeed_with_unique_tokens():
    with ThreadPoolExecutor(16) as pool:
        rs = list(pool.map(lambda _: call("POST", "/api/auth/login", json={"email": "analyst@company.com", "password": "password123"}), range(32)))
    assert all(r.status_code == 200 for r in rs)
    assert len({r.json()["access_token"] for r in rs}) == 32


def test_reads_and_writes_at_the_same_time_never_fail():
    h = admin_headers()
    def work(i):
        if i % 4 == 0:
            return call("POST", "/api/resources/sync", headers=h).status_code
        return call("GET", ["/api/resources", "/api/recommendations", "/api/dashboard/overview"][i % 3], headers=h).status_code
    with ThreadPoolExecutor(16) as pool:
        codes = list(pool.map(work, range(120)))
    assert all(c < 500 for c in codes), sorted(set(codes))


def test_double_acknowledge_and_resolve_are_safe():
    h = admin_headers()
    alert = repo.list_alerts("org-demo")[0]
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda i: call("POST", f"/api/alerts/{alert.id}/{'acknowledge' if i % 2 else 'resolve'}", headers=h).status_code, range(16)))
    assert all(c == 200 for c in codes), codes


def test_logout_while_requests_are_in_flight():
    h = admin_headers()
    with ThreadPoolExecutor(8) as pool:
        futs = [pool.submit(call, "GET", "/api/resources", headers=h) for _ in range(20)]
        futs.append(pool.submit(call, "POST", "/api/auth/logout", headers=h))
        codes = [f.result().status_code for f in futs]
    assert set(codes) <= {200, 401}
