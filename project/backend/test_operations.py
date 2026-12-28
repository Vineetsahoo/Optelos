"""E8: one request ID on every log line and response, JSON logs, and /ready."""
import json
import logging

from fastapi.testclient import TestClient

from app import logs
from app.db import make_engine
from app.routers import system
from main import app

client = TestClient(app, raise_server_exceptions=False)


def access_line(caplog):
    return next(r for r in caplog.records if r.name == "app.access")


def test_every_response_carries_an_id_that_its_log_lines_share(caplog):
    with caplog.at_level(logging.INFO):
        r = client.get("/health?ticket=do-not-log")
    rid = r.headers["x-request-id"]
    line = json.loads(logs.JsonFormatter().format(access_line(caplog)))
    assert (line["request_id"], line["method"], line["path"], line["status"]) == (rid, "GET", "/health", 200)
    assert line["duration_ms"] >= 0 and line["level"] == "INFO"
    assert "do-not-log" not in json.dumps(line)  # query strings can hold one-time tickets


def test_a_sensible_caller_id_is_kept_and_any_other_is_replaced():
    assert client.get("/health", headers={"x-request-id": "proxy-1234abcd"}).headers["x-request-id"] == "proxy-1234abcd"
    for bad in ("short", "x" * 200, "new line\tand spaces"):
        assert client.get("/health", headers={"x-request-id": bad}).headers["x-request-id"] != bad


def test_a_crash_names_the_request_id_and_is_logged_as_an_error(caplog):
    def boom():
        raise RuntimeError("kaboom")

    app.add_api_route("/boom-ops", boom)
    try:
        with caplog.at_level(logging.INFO):
            r = client.get("/boom-ops")
    finally:
        app.router.routes.pop()  # the app is shared; the security tests walk every route it has
    rid = r.headers["x-request-id"]
    assert rid in r.json()["detail"]
    crash = next(x for x in caplog.records if x.exc_info)
    assert crash.request_id == rid and "kaboom" in json.loads(logs.JsonFormatter().format(crash))["exception"]
    assert (access_line(caplog).levelname, access_line(caplog).status) == ("ERROR", 500)  # so failures can be filtered by level


def test_ready_when_the_database_answers_and_is_migrated():
    r = client.get("/ready")
    assert (r.status_code, r.json()) == (200, {"status": "ready"})


def test_not_ready_when_the_database_cannot_be_reached(monkeypatch):
    monkeypatch.setattr(system, "engine", make_engine("sqlite:////nonexistent-dir/nope.db"))
    r = client.get("/ready")
    assert (r.status_code, r.json()) == (503, {"status": "not ready", "reason": "database"})
    assert client.get("/health").status_code == 200  # alive is a different question from ready


def test_not_ready_when_a_migration_is_missing(monkeypatch):
    monkeypatch.setattr(system, "head_revision", lambda: "9999_not_applied")
    r = client.get("/ready")
    assert (r.status_code, r.json()) == (503, {"status": "not ready", "reason": "migrations"})
