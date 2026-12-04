"""Fuzz tests: random JSON bodies, query strings and path values thrown at every route.
The only rule is that nothing may crash (5xx), with or without a valid token."""
import json
from urllib.parse import quote

from fastapi.testclient import TestClient
from fastapi.routing import APIRoute
from hypothesis import HealthCheck, given, settings, strategies as st

from main import app

client = TestClient(app, raise_server_exceptions=False)
admin = {"Authorization": "Bearer " + client.post("/api/auth/login", json={"email": "admin@company.com", "password": "password123"}).json()["access_token"]}

ROUTES = [(m, r.path) for r in app.routes if isinstance(r, APIRoute) and not r.path.startswith("/__") for m in r.methods - {"HEAD", "OPTIONS"}]
SKIP = {("POST", "/api/auth/logout")}  # would sign the fuzz admin out mid-run

scalars = st.one_of(
    st.none(), st.booleans(), st.integers(min_value=-(2**70), max_value=2**70), st.floats(allow_nan=True, allow_infinity=True),
    st.text(max_size=200), st.sampled_from(["", "admin", "aws", "azure", "gcp", "viewer", "../x", "%00", "' OR 1=1 --", "<script>"]),
)
json_values = st.recursive(scalars, lambda c: st.lists(c, max_size=4) | st.dictionaries(st.text(max_size=12), c, max_size=5), max_leaves=15)
words = st.text(alphabet=st.characters(blacklist_categories=("Cs",), blacklist_characters="/?#\\"), max_size=30)
settings_ = settings(max_examples=40, deadline=None, suppress_health_check=list(HealthCheck))


def _call(method, path, body, query, headers):
    url = path
    for part in path.split("/"):
        if part.startswith("{"):
            url = url.replace(part, "x")
    r = client.request(method, url, params=query, content=json.dumps(body, allow_nan=True).encode(),
                       headers={**headers, "Content-Type": "application/json"})
    assert r.status_code < 500, (method, path, query, str(body)[:200], r.status_code, r.text[:200])


def _make(method, path):
    @settings_
    @given(body=json_values, query=st.dictionaries(words, scalars.map(str), max_size=4), authed=st.booleans())
    def run(body, query, authed):
        _call(method, path, body, query, admin if authed else {})
    return run


def test_fuzz_every_route():
    for method, path in ROUTES:
        if (method, path) not in SKIP:
            _make(method, path)()


@settings_
@given(path=st.text(max_size=80), method=st.sampled_from(["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"]))
def test_fuzz_random_paths_and_methods(path, method):
    r = client.request(method, "/" + quote(path, safe=""), headers=admin)
    assert r.status_code < 500
