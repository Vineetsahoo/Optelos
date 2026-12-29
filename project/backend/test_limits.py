"""N2: every request counts against a general per-address limit, and responses carry a Content-Security-Policy."""
import pytest
from fastapi.testclient import TestClient

from app import limits
from main import app

client = TestClient(app, raise_server_exceptions=False)
ORIGIN = {"origin": "http://localhost:3000"}


@pytest.fixture
def clock(monkeypatch):
    """Three requests a minute, on a clock the test moves"""
    now = [1000.0]
    monkeypatch.setattr(limits, "RATE_LIMIT_MAX", 3)
    monkeypatch.setattr(limits.time, "monotonic", lambda: now[0])
    limits.reset()
    yield now
    limits.reset()


def statuses(n, path="/", **kw):
    return [client.get(path, **kw).status_code for _ in range(n)]


def test_requests_over_the_limit_get_429_that_the_browser_can_read(clock):
    assert statuses(3) == [200, 200, 200]
    clock[0] += 20
    r = client.get("/", headers=ORIGIN)
    assert r.status_code == 429
    assert r.headers["retry-after"] == "40"
    assert r.headers["access-control-allow-origin"] == ORIGIN["origin"]
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-request-id"]


def test_the_count_starts_again_in_the_next_window(clock):
    assert statuses(4)[-1] == 429
    clock[0] += 60
    assert statuses(1) == [200]


def test_health_checks_and_preflights_are_never_limited(clock):
    assert statuses(10, "/health") == [200] * 10
    assert statuses(10, "/ready") == [200] * 10
    pre = {**ORIGIN, "access-control-request-method": "GET"}
    assert {client.options("/api/resources", headers=pre).status_code for _ in range(10)} == {200}
    assert statuses(1) == [200]  # none of the above used the allowance


def test_each_visitor_behind_the_trusted_proxy_has_their_own_allowance(clock, monkeypatch):
    monkeypatch.setenv("PROXY_SECRET", "s3cret-for-this-test")
    one = {"x-proxy-secret": "s3cret-for-this-test", "x-forwarded-for": "203.0.113.1"}
    two = {**one, "x-forwarded-for": "203.0.113.2"}
    assert statuses(4, headers=one)[-1] == 429
    assert statuses(1, headers=two) == [200]
    # without the secret the header is ignored, so it cannot be used to get a fresh allowance
    forged = [client.get("/", headers={"x-forwarded-for": f"198.51.100.{i}"}).status_code for i in range(4)]
    assert forged[-1] == 429


def test_api_responses_allow_no_content_to_load_and_cannot_be_framed():
    for path in ("/", "/api/resources"):  # a success and a refusal
        assert client.get(path).headers["content-security-policy"] == "default-src 'none'; frame-ancestors 'none'"
    assert "content-security-policy" not in client.get("/docs").headers  # the docs page loads its viewer from a CDN
