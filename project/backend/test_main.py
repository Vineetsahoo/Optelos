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


def test_websocket_bad_json_is_cleaned_up():
    from main import manager

    with client.websocket_connect("/ws") as ws:
        ws.receive_text()
        ws.send_text("not json")
    assert manager.active_connections == []


def test_generate_playbook_accepts_query_param():
    rec_id = client.get("/api/recommendations", headers=login()).json()[0]["id"]
    r = client.post(
        "/api/playbooks/generate", params={"recommendation_id": rec_id}, headers=login()
    )
    assert r.status_code == 200
