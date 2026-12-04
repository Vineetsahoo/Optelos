"""Performance smoke test: latency under load must stay inside generous limits (a regression alarm, not a benchmark).
For a real load run use `python loadtest.py`."""
import statistics
import time
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient

from main import app


def timed(headers, path):
    with TestClient(app, raise_server_exceptions=False) as c:
        t = time.perf_counter()
        r = c.get(path, headers=headers)
        return r.status_code, time.perf_counter() - t


def test_read_endpoints_stay_fast_and_error_free_under_parallel_load():
    c = TestClient(app)
    tok = c.post("/api/auth/login", json={"email": "admin@company.com", "password": "password123"}).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}
    paths = ["/api/resources", "/api/recommendations", "/api/dashboard/overview", "/api/analytics/cost-metrics?days=30", "/api/alerts", "/api/executions"]
    with ThreadPoolExecutor(20) as pool:
        out = list(pool.map(lambda i: timed(h, paths[i % len(paths)]), range(300)))
    assert all(code == 200 for code, _ in out)
    lat = sorted(t for _, t in out)
    p95 = lat[int(len(lat) * 0.95)]
    assert p95 < 1.0, f"p95 {p95:.3f}s, median {statistics.median(lat):.3f}s"


def test_password_hash_cost_is_in_a_safe_range():
    from main import data_store
    t = time.perf_counter()
    data_store._hash_password("x" * 20)
    took = time.perf_counter() - t
    assert 0.01 < took < 1.0, f"{took:.3f}s per hash: too fast to resist guessing, or slow enough to be a DoS lever"
