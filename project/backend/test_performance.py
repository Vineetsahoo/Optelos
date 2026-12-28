"""Performance smoke test: latency under load must stay inside generous limits (a regression alarm, not a benchmark).
For a real load run use `python loadtest.py`."""
import statistics
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app import orm, repo
from app.db import session_scope
from app.fixtures import Sample
from app.models import PlaybookExecution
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
    from app.passwords import hash_password
    t = time.perf_counter()
    hash_password("x" * 20)
    took = time.perf_counter() - t
    assert 0.01 < took < 1.0, f"{took:.3f}s per hash: too fast to resist guessing, or slow enough to be a DoS lever"


ROWS = 1000


@pytest.fixture
def big_org(temp_org):
    """An organization holding 1,000 rows in each of the four growing lists"""
    org_id, headers = temp_org
    sample = Sample()
    done = PlaybookExecution(id="x", playbook_id="pb", status="success", started_at=datetime(2026, 1, 1), completed_at=datetime(2026, 1, 1),
                             duration=5, resources_affected=["r-1", "r-2"], triggered_by="admin@company.com", approved_by="admin@company.com")
    with session_scope() as s:
        for row_cls, items, rename in ((orm.ResourceRow, sample.resources, {"metadata": "meta"}), (orm.RecommendationRow, sample.recommendations, None),
                                       (orm.ExecutionRow, [done], None), (orm.AlertRow, sample.alerts, {"metadata": "meta"})):
            s.add_all(repo._to_row(row_cls, items[i % len(items)].model_copy(update={"id": f"{org_id}-{i}"}), rename, org_id) for i in range(ROWS))
    return headers


@pytest.mark.parametrize("path", ["/api/resources", "/api/recommendations", "/api/executions", "/api/alerts"])
def test_a_list_of_1000_rows_answers_within_300_ms(big_org, path):
    """N3, measured on the test machine once warm. It catches a slow query or serializer; it says nothing about the free host."""
    with TestClient(app, raise_server_exceptions=False) as c:
        assert len(c.get(path, headers=big_org).json()) == ROWS  # also the warm-up
        took = []
        for _ in range(5):
            t = time.perf_counter()
            assert c.get(path, headers=big_org).status_code == 200
            took.append(time.perf_counter() - t)
    print(f"{path}: median {statistics.median(took) * 1000:.0f} ms")
    assert statistics.median(took) < 0.3, f"{path}: {sorted(round(t, 3) for t in took)}"
