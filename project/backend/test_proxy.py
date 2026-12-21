"""The sign-in throttle trusts X-Forwarded-For only from the proxy that holds PROXY_SECRET."""
import uuid

import pytest
from fastapi.testclient import TestClient

from app.routers import auth as auth_router
from main import app

client = TestClient(app, raise_server_exceptions=False)
SECRET = "s3cret-for-tests"


def fail(email, headers):
    return client.post("/api/auth/login", json={"email": email, "password": "wrong-password"}, headers=headers).status_code


def six_failures(headers_for):
    email = f"{uuid.uuid4().hex[:8]}@proxy.test"
    return [fail(email, headers_for(i)) for i in range(6)]


@pytest.fixture(autouse=True)
def real_throttle(monkeypatch):
    monkeypatch.setattr(auth_router, "LOGIN_MAX_FAILURES", 5)


@pytest.fixture
def secret(monkeypatch):
    monkeypatch.setenv("PROXY_SECRET", SECRET)


def test_without_a_secret_a_spoofed_address_does_not_dodge_the_throttle():
    assert six_failures(lambda i: {"X-Forwarded-For": f"9.9.9.{i}"})[-1] == 429


def test_with_a_secret_set_a_missing_or_wrong_proof_is_ignored(secret):
    assert six_failures(lambda i: {"X-Forwarded-For": f"9.9.9.{i}"})[-1] == 429
    assert six_failures(lambda i: {"X-Forwarded-For": f"9.9.9.{i}", "X-Proxy-Secret": "wrong"})[-1] == 429


def test_with_the_right_secret_each_real_client_address_is_counted_separately(secret):
    codes = six_failures(lambda i: {"X-Forwarded-For": f"9.9.9.{i}", "X-Proxy-Secret": SECRET})
    assert 429 not in codes


def test_with_the_right_secret_one_address_is_still_throttled(secret):
    codes = six_failures(lambda i: {"X-Forwarded-For": "9.9.9.9", "X-Proxy-Secret": SECRET})
    assert codes[-1] == 429


def test_the_last_forwarded_entry_wins_so_a_client_cannot_prepend_one(secret):
    codes = six_failures(lambda i: {"X-Forwarded-For": f"1.1.1.{i}, 8.8.8.8", "X-Proxy-Secret": SECRET})
    assert codes[-1] == 429
