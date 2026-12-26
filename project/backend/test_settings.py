"""E7 / F8: a person's profile name and notification preferences are saved on the server and survive sign-out."""
import pytest
from fastapi.testclient import TestClient

from main import app
from test_aws_discovery import hdr

client = TestClient(app, raise_server_exceptions=False)
URL = "/api/settings/notifications"
DEFAULTS = {"cost_alerts": True, "recommendations": True, "security_alerts": True}


def new_user(tag):
    """A fresh account, so no other test's saved preferences are in the way"""
    email = f"settings-{tag}@e7.test"
    r = client.post("/api/auth/register", json={"email": email, "name": "Sam", "password": "password123"})
    assert r.status_code == 200, r.text
    return email, r.json()["id"]


def test_preferences_default_to_on_and_survive_sign_out():
    email, _ = new_user("persist")
    h = hdr(email)
    assert client.get(URL, headers=h).json() == DEFAULTS
    wanted = {**DEFAULTS, "cost_alerts": False}
    assert client.put(URL, json=wanted, headers=h).json() == wanted
    assert client.post("/api/auth/logout", headers=h).status_code == 200
    assert client.get(URL, headers=hdr(email)).json() == wanted


def test_preferences_belong_to_one_person():
    a, _ = new_user("one")
    b, _ = new_user("two")
    client.put(URL, json={**DEFAULTS, "security_alerts": False}, headers=hdr(a))
    assert client.get(URL, headers=hdr(b)).json() == DEFAULTS


@pytest.mark.parametrize("body", [{}, {"cost_alerts": False}, {**DEFAULTS, "sms": True}, {**DEFAULTS, "cost_alerts": "no"}, {**DEFAULTS, "cost_alerts": 0}])
def test_only_the_three_booleans_are_accepted(body):
    email, _ = new_user(f"bad-{len(str(body))}-{abs(hash(str(body))) % 10000}")
    h = hdr(email)
    assert client.put(URL, json=body, headers=h).status_code == 422
    assert client.get(URL, headers=h).json() == DEFAULTS


def test_preferences_need_a_signed_in_person():
    assert client.get(URL).status_code in (401, 403)
    assert client.put(URL, json=DEFAULTS).status_code in (401, 403)


def test_a_new_name_is_trimmed_and_survives_sign_out():
    email, uid = new_user("name")
    r = client.put(f"/api/users/{uid}", json={"name": "  Priya Nair  "}, headers=hdr(email))
    assert r.status_code == 200 and r.json()["name"] == "Priya Nair"
    assert client.get("/api/auth/me", headers=hdr(email)).json()["name"] == "Priya Nair"


@pytest.mark.parametrize("name", ["", "   ", "x" * 101])
def test_a_blank_or_oversized_name_is_refused(name):
    email, uid = new_user(f"blank-{len(name)}")
    h = hdr(email)
    assert client.put(f"/api/users/{uid}", json={"name": name}, headers=h).status_code == 422
    assert client.get("/api/auth/me", headers=h).json()["name"] == "Sam"
