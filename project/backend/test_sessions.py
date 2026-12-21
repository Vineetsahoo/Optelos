"""Session lifecycle: idle and absolute timeouts, revocation on role change, sign out everywhere."""
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from app import orm, repo
from app.auth import _token_key
from app.db import session_scope
from main import app

client = TestClient(app, raise_server_exceptions=False)
PASSWORD = "password123"


def login(email):
    r = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def hdr(token):
    return {"Authorization": f"Bearer {token}"}


def status(token):
    return client.get("/api/auth/me", headers=hdr(token)).status_code


def set_times(token, **cols):
    with session_scope() as s:
        row = s.get(orm.SessionRow, _token_key(token))
        for k, v in cols.items():
            setattr(row, k, v)


def get_times(token):
    with session_scope() as s:
        row = s.get(orm.SessionRow, _token_key(token))
        return row.created_at, row.last_seen_at, row.expires_at


def test_absolute_timeout_is_eight_hours():
    created, _, expires = get_times(login("analyst@company.com"))
    assert expires - created == timedelta(hours=8)


def test_idle_session_is_refused_and_removed():
    t = login("analyst@company.com")
    set_times(t, last_seen_at=datetime.now() - timedelta(minutes=31))
    assert status(t) == 401
    with session_scope() as s:
        assert s.get(orm.SessionRow, _token_key(t)) is None


def test_activity_inside_the_idle_window_keeps_the_session_and_moves_the_clock():
    t = login("analyst@company.com")
    old = datetime.now() - timedelta(minutes=29)
    set_times(t, last_seen_at=old)
    assert status(t) == 200
    assert get_times(t)[1] > old + timedelta(minutes=20)


def test_every_sign_in_gets_a_new_token():
    assert login("analyst@company.com") != login("analyst@company.com")


def test_role_change_revokes_the_targets_sessions_but_not_the_admins():
    admin, analyst = login("admin@company.com"), login("analyst@company.com")
    uid = client.get("/api/auth/me", headers=hdr(analyst)).json()["id"]
    try:
        r = client.put(f"/api/users/{uid}", json={"role": "viewer"}, headers=hdr(admin))
        assert r.status_code == 200
        assert status(analyst) == 401 and status(admin) == 200
    finally:
        client.put(f"/api/users/{uid}", json={"role": "analyst"}, headers=hdr(login("admin@company.com")))


def test_renaming_a_user_keeps_their_sessions():
    admin, analyst = login("admin@company.com"), login("analyst@company.com")
    uid = client.get("/api/auth/me", headers=hdr(analyst)).json()["id"]
    name = client.get("/api/auth/me", headers=hdr(analyst)).json()["name"]
    client.put(f"/api/users/{uid}", json={"name": "Renamed"}, headers=hdr(admin))
    try:
        assert status(analyst) == 200
    finally:
        client.put(f"/api/users/{uid}", json={"name": name}, headers=hdr(admin))


def test_sign_out_everywhere_revokes_all_of_my_sessions_only():
    a1, a2, other = login("analyst@company.com"), login("analyst@company.com"), login("admin@company.com")
    assert client.post("/api/auth/logout-all", headers=hdr(a1)).status_code == 200
    assert status(a1) == 401 and status(a2) == 401 and status(other) == 200


def test_sign_out_everywhere_needs_a_session():
    assert client.post("/api/auth/logout-all").status_code in (401, 403)
