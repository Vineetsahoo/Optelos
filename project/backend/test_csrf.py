"""Cookie sessions, CSRF and CORS, behind the AUTH_COOKIES switch (off by default)."""
import pytest
from fastapi.testclient import TestClient

from main import app

client = TestClient(app, raise_server_exceptions=False)
GOOD = "http://localhost:5173"
CREDS = {"email": "analyst@company.com", "password": "password123"}
SAFE = {"Origin": GOOD, "X-Optelos-Client": "web"}


@pytest.fixture
def cookies_on(monkeypatch):
    monkeypatch.setenv("AUTH_COOKIES", "1")


def sign_in(headers=SAFE):
    return client.post("/api/auth/login", json=CREDS, headers=headers)


def session_cookie(r):
    return next((c for c in r.headers.get_list("set-cookie") if c.startswith("__Host-session=")), None)


def as_cookie(r, **extra):
    value = session_cookie(r).split(";")[0]
    return {"Cookie": value, **extra}


def test_switch_is_off_by_default_and_no_cookie_is_set():
    r = sign_in({})
    assert r.status_code == 200 and session_cookie(r) is None


def test_sign_in_sets_a_locked_down_cookie(cookies_on):
    r = sign_in()
    c = session_cookie(r)
    assert r.status_code == 200 and r.json()["access_token"]
    low = c.lower()
    assert "httponly" in low and "secure" in low and "samesite=lax" in low and "path=/" in low and "domain" not in low


def test_cookie_alone_authenticates_reads(cookies_on):
    r = sign_in()
    assert client.get("/api/auth/me", headers=as_cookie(r)).json()["email"] == CREDS["email"]


@pytest.mark.parametrize("origin", [None, "null", "https://evil.test", f"{GOOD}.evil.test", GOOD + "/", "http://localhost:5173:80"])
def test_cookie_writes_need_an_exact_allowed_origin(cookies_on, origin):
    r = sign_in()
    headers = as_cookie(r, **{"X-Optelos-Client": "web"})
    if origin is not None:
        headers["Origin"] = origin
    assert client.post("/api/auth/logout-all", headers=headers).status_code == 403
    assert client.get("/api/auth/me", headers=as_cookie(r)).status_code == 200  # still signed in


def test_cookie_writes_need_the_custom_header(cookies_on):
    r = sign_in()
    assert client.post("/api/auth/logout-all", headers=as_cookie(r, Origin=GOOD)).status_code == 403


def test_cookie_write_with_origin_and_header_works(cookies_on):
    r = sign_in()
    assert client.post("/api/auth/logout", headers=as_cookie(r, **SAFE)).status_code == 200
    assert client.get("/api/auth/me", headers=as_cookie(r)).status_code == 401  # revoked server-side


@pytest.mark.parametrize("path", ["/api/auth/login", "/api/auth/register"])
def test_sign_in_and_register_from_another_origin_are_refused(cookies_on, path):
    body = CREDS if path.endswith("login") else {**CREDS, "name": "x", "email": "new@x.test"}
    r = client.post(path, json=body, headers={"Origin": "https://evil.test", "X-Optelos-Client": "web"})
    assert r.status_code == 403 and session_cookie(r) is None


def test_bearer_requests_without_a_cookie_are_not_origin_checked(cookies_on):
    token = sign_in().json()["access_token"]
    r = client.post("/api/auth/logout-all", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200


def test_logout_clears_the_cookie(cookies_on):
    r = sign_in()
    out = client.post("/api/auth/logout", headers=as_cookie(r, **SAFE))
    assert "max-age=0" in session_cookie(out).lower()


def test_preflight_allows_credentials_for_listed_origin_only():
    ok = client.options("/api/auth/login", headers={"Origin": GOOD, "Access-Control-Request-Method": "POST",
                                                     "Access-Control-Request-Headers": "x-optelos-client,content-type"})
    assert ok.headers.get("access-control-allow-credentials") == "true"
    bad = client.options("/api/auth/login", headers={"Origin": "https://evil.test", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers
