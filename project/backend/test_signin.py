"""Signing in takes a while (the password hash). What an admin changes in that time must stay changed."""
from datetime import datetime

from fastapi.testclient import TestClient

from app import repo
from app.routers import auth
from main import app

client = TestClient(app, raise_server_exceptions=False)


def test_sign_in_does_not_undo_a_change_an_admin_makes_while_it_runs(temp_org, monkeypatch):
    org_id, _ = temp_org
    email = next(u.email for u in repo.list_users(org_id))
    real = auth.verify_password

    def disable_and_demote_meanwhile(*args):
        user = repo.get_user_by_email(email)
        user.role, user.is_active = "viewer", False
        repo.save_user(user)
        return real(*args)

    monkeypatch.setattr(auth, "verify_password", disable_and_demote_meanwhile)
    before = datetime.now()
    r = client.post("/api/auth/login", json={"email": email, "password": "temporary-pw-1"})
    after = repo.get_user_by_email(email)
    assert (after.role, after.is_active) == ("viewer", False)
    assert r.status_code == 401 and r.json()["detail"] == "User account is disabled"
    assert after.last_login_at is None or after.last_login_at < before
