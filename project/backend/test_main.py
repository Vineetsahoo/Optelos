from fastapi.testclient import TestClient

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
        ("post", f"/api/recommendations/{rec_id}/apply", {}),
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
    assert client.post(f"/api/recommendations/{rec_id}/apply", headers=h).status_code == 403


def test_admin_can_execute():
    h = login()
    rec_id = client.get("/api/recommendations", headers=h).json()[0]["id"]
    assert client.post(f"/api/recommendations/{rec_id}/apply", headers=h).status_code == 200


def test_missing_token_is_rejected():
    assert client.get("/api/resources").status_code in (401, 403)


def test_websocket_bad_json_is_cleaned_up():
    from main import manager

    token = login()["Authorization"].split()[1]
    with client.websocket_connect(f"/ws?token={token}") as ws:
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
    rec_id = client.get("/api/recommendations", headers=h).json()[0]["id"]
    client.post(f"/api/recommendations/{rec_id}/apply", headers=h)
    n = len(client.get("/api/executions", headers=h).json())
    assert client.post(f"/api/recommendations/{rec_id}/apply", headers=h).status_code == 409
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
    token = login()["Authorization"].split()[1]
    with client.websocket_connect(f"/ws?token={token}") as ws:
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
