import uuid

from fastapi.testclient import TestClient

from app import repo
from app.passwords import hash_password, verify_password
from app.routers import executions as executions_router
from test_execution import dry_run_and_apply
from main import app

client = TestClient(app)


def login(email="admin@company.com", password="password123"):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_login_token_is_accepted():
    assert client.get("/api/auth/me", headers=login()).status_code == 200


def test_forged_token_is_rejected():
    forged = 'x:{"email": "admin@company.com", "exp": "2999-01-01T00:00:00"}'
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"})
    assert r.status_code == 401


def test_logout_revokes_token():
    headers = login()
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_register_cannot_self_assign_admin():
    r = client.post(
        "/api/auth/register",
        json={"email": "eve@x.com", "name": "Eve", "password": "pw123456", "role": "admin"},
    )
    assert r.status_code == 200
    assert r.json()["role"] == "viewer"


def viewer_headers():
    creds = {"email": "viewer@x.com", "name": "V", "password": "pw123456"}
    client.post("/api/auth/register", json=creds)
    return login(creds["email"], creds["password"])


def test_viewer_cannot_change_anything():
    h = viewer_headers()
    rec_id = client.get("/api/recommendations", headers=h).json()[0]["id"]
    alert_id = client.get("/api/alerts", headers=h).json()[0]["id"]
    for method, url, kw in [
        ("post", f"/api/recommendations/{rec_id}/apply", {"json": {"dry_run_id": "dr-x"}}),
        ("post", "/api/recommendations/generate", {}),
        ("post", "/api/resources/sync", {}),
        ("post", f"/api/alerts/{alert_id}/acknowledge", {}),
        ("post", f"/api/alerts/{alert_id}/resolve", {}),
        ("post", "/api/playbooks/generate", {"params": {"recommendation_id": rec_id}}),
        ("post", "/api/providers/aws/connect", {"json": {"provider": "aws", "region": "us-east-1"}}),
        ("delete", "/api/providers/aws/disconnect", {}),
    ]:
        assert getattr(client, method)(url, headers=h, **kw).status_code == 403, url
    assert client.get("/api/resources", headers=h).status_code == 200


def test_analyst_can_approve_but_not_execute():
    h = login("analyst@company.com")
    alert_id = client.get("/api/alerts", headers=h).json()[0]["id"]
    rec_id = client.get("/api/recommendations", headers=h).json()[0]["id"]
    assert client.post(f"/api/alerts/{alert_id}/acknowledge", headers=h).status_code == 200
    assert client.post(f"/api/recommendations/{rec_id}/apply", json={"dry_run_id": "dr-x"}, headers=h).status_code == 403


def test_admin_can_execute():
    h = login()
    rec_id = client.get("/api/recommendations", headers=h).json()[0]["id"]
    assert dry_run_and_apply(client, h, rec_id).status_code == 200


def test_missing_token_is_rejected():
    assert client.get("/api/resources").status_code in (401, 403)


def test_websocket_bad_json_is_cleaned_up():
    from main import manager

    from conftest import open_socket
    with open_socket(client, login()) as ws:
        ws.receive_text()
        ws.send_text("not json")
    assert manager.active_connections == []


def test_generate_playbook_accepts_query_param():
    rec_id = client.get("/api/recommendations", headers=login()).json()[0]["id"]
    r = client.post(
        "/api/playbooks/generate", params={"recommendation_id": rec_id}, headers=login()
    )
    assert r.status_code == 200


def test_sync_normalises_provider_and_reports_real_count():
    h = login()
    before = len(client.get("/api/resources", headers=h).json())
    r = client.post("/api/resources/sync", params={"provider": "AWS"}, headers=h)
    assert r.json()["resources_added"] == 1
    assert len(client.get("/api/resources", headers=h).json()) == before + 1
    r = client.post("/api/resources/sync", params={"provider": "azure"}, headers=h)
    assert r.json()["resources_added"] == 0
    assert client.post("/api/resources/sync", params={"provider": "nope"}, headers=h).status_code == 400


def test_apply_twice_is_rejected():
    h = login()
    client.post("/api/recommendations/generate", headers=h)  # the seeded ones may all be used by earlier tests
    rec_id = next(r["id"] for r in client.get("/api/recommendations", headers=h).json() if r["status"] == "pending")
    dry = client.post(f"/api/recommendations/{rec_id}/dry-run", headers=h).json()["id"]
    client.post(f"/api/recommendations/{rec_id}/apply", json={"dry_run_id": dry}, headers=h)
    n = len(client.get("/api/executions", headers=h).json())
    assert client.post(f"/api/recommendations/{rec_id}/apply", json={"dry_run_id": dry}, headers=h).status_code == 409
    assert len(client.get("/api/executions", headers=h).json()) == n


def test_unbounded_query_params_are_rejected():
    h = login()
    assert client.get("/api/analytics/cost-metrics", params={"days": 10**9}, headers=h).status_code == 422
    assert client.get("/api/analytics/savings-forecast", params={"months": 10**9}, headers=h).status_code == 422


def test_update_user_validates_input():
    h = login()
    uid = client.get("/api/auth/me", headers=h).json()["id"]
    for bad in ({"role": "superuser"}, {"name": {"x": 1}}, {"is_active": "maybe"}, {"name": ""}):
        assert client.put(f"/api/users/{uid}", json=bad, headers=h).status_code == 422, bad
    # an admin cannot lock themselves out
    assert client.put(f"/api/users/{uid}", json={"is_active": False}, headers=h).status_code == 400
    assert client.put(f"/api/users/{uid}", json={"role": "viewer"}, headers=h).status_code == 400


def test_register_rejects_weak_input_and_duplicate_email_case():
    ok = {"email": "Case@X.com", "name": "C", "password": "pw123456"}
    assert client.post("/api/auth/register", json={**ok, "password": ""}).status_code == 422
    assert client.post("/api/auth/register", json={**ok, "name": ""}).status_code == 422
    assert client.post("/api/auth/register", json=ok).status_code == 200
    assert client.post("/api/auth/register", json={**ok, "email": "case@x.com"}).status_code == 400
    assert login("CASE@x.com", "pw123456")


def test_websocket_requires_a_valid_token():
    import pytest
    from starlette.websockets import WebSocketDisconnect

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws"):
            pass
    from conftest import open_socket
    with open_socket(client, login()) as ws:
        assert ws.receive_json()["type"] == "connection_established"


def test_unhandled_error_is_logged_and_keeps_cors_headers(caplog):
    def boom():
        raise RuntimeError("kaboom")

    app.add_api_route("/__boom", boom)
    c = TestClient(app, raise_server_exceptions=False)
    r = c.get("/__boom", headers={"Origin": "http://localhost:3000"})
    assert r.status_code == 500
    assert "Internal server error (id " in r.json()["detail"]
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "kaboom" in caplog.text


def test_passwords_are_salted_scrypt():
    hashes = [repo.get_password_hash(u.email) for u in repo.list_users("org-demo")]
    assert all(h.startswith("scrypt$") for h in hashes)
    assert hash_password("same") != hash_password("same")  # random salt
    assert verify_password("pw", hash_password("pw"))
    assert not verify_password("nope", hash_password("pw"))
    assert not verify_password("pw", "garbage")


def test_execution_runs_then_completes(monkeypatch):
    h = login()
    monkeypatch.setattr(executions_router, "EXECUTION_SECONDS", 3600)
    rec_id = next(r["id"] for r in client.get("/api/recommendations", headers=h).json() if r["status"] == "pending")
    exec_id = dry_run_and_apply(client, h, rec_id).json()["execution_id"]
    assert client.get(f"/api/executions/{exec_id}", headers=h).json()["status"] == "running"
    monkeypatch.setattr(executions_router, "EXECUTION_SECONDS", 0)
    done = client.get(f"/api/executions/{exec_id}", headers=h).json()
    assert done["status"] == "completed" and done["completed_at"] and done["duration"] == 0
    assert done["actual_savings"] is None  # nothing ran, so no saving is claimed


def test_optimization_score_is_stable_and_rises_when_applied():
    from app.seed import reset
    reset()  # earlier tests apply recommendations, and an applied saving is not proposed again
    h = login()
    score = lambda: client.get("/api/dashboard/overview", headers=h).json()["optimization_score"]
    client.post("/api/recommendations/generate", headers=h)
    first = score()
    assert score() == first
    rec_id = next(r["id"] for r in client.get("/api/recommendations", headers=h).json() if r["status"] == "pending")
    dry_run_and_apply(client, h, rec_id)
    assert score() > first


def test_database_never_holds_provider_secrets_or_raw_tokens():
    from sqlalchemy import text

    from app.db import engine

    creds = {"email": f"persist-{uuid.uuid4().hex[:6]}@x.com", "name": "P", "password": "pw123456"}
    client.post("/api/auth/register", json=creds)
    h = login(creds["email"], creds["password"])
    admin = login()
    client.post("/api/providers/aws/connect", json={"provider": "aws", "region": "r1", "secret_key": "TOPSECRET"}, headers=admin)
    with engine.connect() as conn:
        dump = " ".join(str(row) for t in ("provider_connections", "sessions", "users") for row in conn.execute(text(f"select * from {t}")))
    assert "TOPSECRET" not in dump
    assert h["Authorization"].split()[1] not in dump  # only token hashes are stored
    assert repo.get_user_by_email(creds["email"]) is not None  # and the account is there for the next start
    assert client.get("/api/providers", headers=admin).json()["connected_providers"] == ["aws"]


def test_overview_matches_the_underlying_data_and_reports_provider_utilization():
    body = client.get("/api/dashboard/overview", headers=login()).json()
    assert body["total_resources"] == len(repo.list_resources("org-demo"))
    assert body["total_monthly_cost"] == round(sum(r.cost for r in repo.list_resources("org-demo")), 2)
    assert sum(p["count"] for p in body["provider_breakdown"].values()) == body["total_resources"]
    for p in body["provider_breakdown"].values():
        assert 0 <= p["utilization"] <= 100
