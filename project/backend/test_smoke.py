"""The check that runs against the live site after a merge (.github/workflows/live.yml), run here against a stand-in."""
import json
import os
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app

SCRIPT = str(Path(__file__).parent / "scripts" / "smoke.sh")
GOOD = {
    "/": (200, {"Content-Security-Policy": "default-src 'self'; img-src 'self' data:"}, '<div id="root"></div>'),
    "/ready": (200, {}, json.dumps({"status": "ready"})),
    "/health": (200, {}, json.dumps({"status": "healthy", "commit": "abc123"}, separators=(",", ":"))),
    "/api/resources": (401, {}, "{}"),
}


@pytest.fixture
def site():
    pages = dict(GOOD)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            status, headers, body = pages.get(self.path, (404, {}, ""))
            self.send_response(status)
            for k, v in headers.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body.encode())

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield pages, f"http://127.0.0.1:{server.server_port}"
    server.shutdown()


def smoke(url, commit=""):
    env = {**os.environ, "SMOKE_TRIES": "2", "SMOKE_WAIT": "0", "no_proxy": "127.0.0.1", "NO_PROXY": "127.0.0.1"}
    return subprocess.run(["bash", SCRIPT, url, commit], env=env, capture_output=True, text=True, timeout=60)


def test_a_healthy_deployment_passes(site):
    r = smoke(site[1], "abc123")
    assert r.returncode == 0, r.stdout


@pytest.mark.parametrize("path, broken, says", [
    ("/", (200, {}, '<div id="root"></div>'), "Content-Security-Policy"),
    ("/", (500, {}, "oops"), "page"),
    ("/ready", (503, {}, '{"status":"not ready","reason":"database"}'), "ready"),
    ("/health", (200, {}, '{"status":"healthy","commit":"old999"}'), "commit"),
    ("/api/resources", (200, {}, "[]"), "signed-out"),
])
def test_a_broken_deployment_fails_and_says_what_is_wrong(site, path, broken, says):
    pages, url = site
    pages[path] = broken
    r = smoke(url, "abc123")
    assert r.returncode == 1 and says in r.stdout, r.stdout


def test_health_reports_the_commit_the_host_is_running(monkeypatch):
    monkeypatch.setenv("RENDER_GIT_COMMIT", "abc123")
    assert TestClient(app).get("/health").json()["commit"] == "abc123"
