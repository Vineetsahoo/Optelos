"""S7: an append-only audit trail of security-relevant actions, per organization, readable by users who hold view_audit_logs."""
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import orm, repo
from app.db import session_scope
from app.models import User
from app.passwords import hash_password
from main import app

client = TestClient(app, raise_server_exceptions=False)


def login(email, password="password123"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def hdr(r):
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def events(headers, **params):
    r = client.get("/api/audit", headers=headers, params=params)
    assert r.status_code == 200, r.text
    return r.json()


def actions(headers, **params):
    return [e["action"] for e in events(headers, **params)]


@pytest.fixture
def admin():
    return hdr(login("admin@company.com"))


def test_sign_in_and_sign_out_are_recorded_with_the_actor(admin):
    a = hdr(login("analyst@company.com"))
    client.post("/api/auth/logout", headers=a)
    got = events(admin, limit=50)
    kinds = [e["action"] for e in got]
    assert "auth.login" in kinds and "auth.logout" in kinds
    assert any(e["action"] == "auth.login" and e["actor_email"] == "analyst@company.com" for e in got)


def test_a_failed_sign_in_for_a_known_user_is_recorded_without_the_password(admin):
    login("analyst@company.com", "definitely-wrong-pw")
    got = events(admin, limit=50)
    hit = [e for e in got if e["action"] == "auth.login_failed" and e["actor_email"] == "analyst@company.com"]
    assert hit and "definitely-wrong-pw" not in str(got)


def test_a_failed_sign_in_for_an_unknown_email_is_never_shown_to_any_organization(admin):
    ghost = f"ghost-{uuid.uuid4().hex[:6]}@nowhere.test"
    login(ghost, "pw")
    assert ghost not in str(events(admin, limit=200))
    with session_scope() as s:  # kept for the operator, without the typed email (it may be a mistyped password)
        row = s.scalars(select(orm.AuditEventRow).where(orm.AuditEventRow.action == "auth.login_failed", orm.AuditEventRow.org_id.is_(None))).first()
        assert row is not None and ghost not in str(row.detail)


def test_role_changes_record_before_and_after(admin):
    uid = client.get("/api/auth/me", headers=hdr(login("analyst@company.com"))).json()["id"]
    try:
        client.put(f"/api/users/{uid}", json={"role": "viewer"}, headers=admin)
        e = next(e for e in events(admin, limit=50) if e["action"] == "user.update")
        assert e["target"] == uid and e["detail"]["role"] == {"from": "analyst", "to": "viewer"}
    finally:
        client.put(f"/api/users/{uid}", json={"role": "analyst"}, headers=admin)


def test_provider_connect_and_disconnect_never_record_credentials(admin):
    client.post("/api/providers/gcp/connect", json={"provider": "gcp", "region": "us-central1", "access_key": "AKIA-SECRET-123", "secret_key": "TOPSECRET", "is_active": True}, headers=admin)
    client.delete("/api/providers/gcp/disconnect", headers=admin)
    got = events(admin, limit=50)
    kinds = [e["action"] for e in got]
    assert "provider.connect" in kinds and "provider.disconnect" in kinds
    assert "AKIA-SECRET-123" not in str(got) and "TOPSECRET" not in str(got)


def test_applying_a_recommendation_is_recorded(admin):
    rid = client.get("/api/recommendations", headers=admin).json()[0]["id"]
    from test_execution import dry_run_and_apply
    dry_run_and_apply(client, admin, rid)
    assert any(e["action"] == "recommendation.apply" and e["target"] == rid for e in events(admin, limit=50))


def test_newest_first_and_filterable(admin):
    got = events(admin, limit=50)
    assert [e["at"] for e in got] == sorted((e["at"] for e in got), reverse=True)
    only = events(admin, action="auth.login", limit=50)
    assert only and {e["action"] for e in only} == {"auth.login"}


def test_limit_is_bounded(admin):
    assert client.get("/api/audit", headers=admin, params={"limit": 100000}).status_code == 422
    assert len(events(admin, limit=1)) == 1


def test_only_users_with_view_audit_logs_may_read_it():
    viewer = hdr(login("analyst@company.com"))
    perms = client.get("/api/auth/me", headers=viewer).json()["permissions"]
    expected = 200 if "view_audit_logs" in perms else 403
    assert client.get("/api/audit", headers=viewer).status_code == expected
    reg = client.post("/api/auth/register", json={"email": f"v{uuid.uuid4().hex[:6]}@a.test", "name": "V", "password": "password123"}).json()
    v = hdr(login(reg["email"]))
    assert client.get("/api/audit", headers=v).status_code == 403
    assert client.get("/api/audit").status_code == 401


def test_another_organization_sees_none_of_it(admin):
    if "org-b" not in repo.list_org_ids():
        repo.create_org("org-b", "Org B")
    email = f"bob{uuid.uuid4().hex[:5]}@orgb.test"
    repo.add_user(User(id=f"bob-{uuid.uuid4().hex[:5]}", email=email, name="Bob", role="admin", org_id="org-b",
                       permissions=["view_audit_logs"], created_at=__import__("datetime").datetime.now()), hash_password("password123"))
    b = hdr(login(email))
    mine = events(b, limit=200)
    assert all(e["actor_email"] in (None, email) for e in mine)
    assert "analyst@company.com" not in str(mine)


def test_the_api_offers_no_way_to_change_or_delete_events(admin):
    for method in ("put", "patch", "delete", "post"):
        assert getattr(client, method)("/api/audit", headers=admin).status_code in (404, 405)
    eid = events(admin, limit=1)[0]["id"]
    assert client.delete(f"/api/audit/{eid}", headers=admin).status_code in (404, 405)


def test_events_survive_deleting_the_user_who_caused_them():
    # the actor id is a plain value, not a foreign key: removing a person must not erase what they did
    assert not orm.AuditEventRow.__table__.c.actor_id.foreign_keys
