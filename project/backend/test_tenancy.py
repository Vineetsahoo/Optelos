"""Tenant isolation. Organization B must never see, change or learn about organization A's data.

Org A is the seeded demo organization. Org B gets its own admin. Every route is run as B's admin against A's ids:
reads and writes must act on B's data only, and A's ids must answer 404 (not 403, so ids do not leak)."""
import datetime as dt
import json
import re
import uuid

import pytest
from fastapi.testclient import TestClient

from app import repo
from app.models import User
from app.passwords import hash_password
from app.realtime import ConnectionManager
from main import app

client = TestClient(app)
ORG_B = "org-b"
PASSWORD = "org-b-password-1"

# Routes that need no organization. Anything else must appear in TENANT_ROUTES below.
PUBLIC = {("GET", "/"), ("GET", "/health"), ("GET", "/ready"), ("POST", "/api/auth/login"), ("POST", "/api/auth/register"),
          ("POST", "/api/auth/logout"), ("POST", "/api/auth/logout-all"), ("POST", "/api/auth/ws-ticket"), ("GET", "/api/auth/me"),
          # fixed demo calculations with no stored data
          ("GET", "/api/analytics/cost-breakdown"), ("GET", "/api/analytics/cost-metrics"),
          ("GET", "/api/analytics/optimization-impact"), ("GET", "/api/analytics/savings-forecast")}
TENANT_ROUTES = {
    ("GET", "/api/alerts"), ("GET", "/api/audit"), ("GET", "/api/aws/connection"), ("PUT", "/api/aws/connection"), ("POST", "/api/aws/connection/test"), ("POST", "/api/aws/sync"), ("GET", "/api/aws/costs"), ("POST", "/api/aws/costs/refresh"), ("DELETE", "/api/aws/connection"), ("POST", "/api/alerts/{alert_id}/acknowledge"), ("POST", "/api/alerts/{alert_id}/resolve"),
    ("GET", "/api/dashboard/overview"), ("GET", "/api/executions"), ("GET", "/api/executions/{execution_id}"),
    ("GET", "/api/playbooks"), ("POST", "/api/playbooks/generate"), ("GET", "/api/playbooks/{playbook_id}"),
    ("GET", "/api/providers"), ("POST", "/api/providers/{provider}/connect"), ("DELETE", "/api/providers/{provider}/disconnect"),
    ("GET", "/api/recommendations"), ("POST", "/api/recommendations/generate"),
    ("POST", "/api/recommendations/{recommendation_id}/apply"), ("POST", "/api/recommendations/{recommendation_id}/dry-run"),
    ("GET", "/api/resources"), ("POST", "/api/resources/sync"), ("GET", "/api/users"), ("PUT", "/api/users/{user_id}"),
    ("GET", "/api/settings/notifications"), ("PUT", "/api/settings/notifications"),
}


def _login(email, password):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def orgs():
    """Org A's admin, org B's admin, and a snapshot of A's ids"""
    repo.create_org(ORG_B, "Org B")
    bob = User(id="bob-1", email="bob@orgb.test", name="Bob", role="admin", org_id=ORG_B, created_at=dt.datetime.now())
    repo.add_user(bob, hash_password(PASSWORD))
    a, b = _login("admin@company.com", "password123"), _login("bob@orgb.test", PASSWORD)
    # give org A one finished execution and a playbook so every by-id route has something to aim at
    rec = next(r for r in client.get("/api/recommendations", headers=a).json() if r["status"] == "pending")
    from test_execution import dry_run_and_apply
    dry_run_and_apply(client, a, rec['id'])
    client.post("/api/playbooks/generate", params={"recommendation_id": rec["id"]}, headers=a)
    ids = {
        "rec": rec["id"],
        "pending_rec": next((r["id"] for r in client.get("/api/recommendations", headers=a).json() if r["status"] == "pending"), None),
        "alert": client.get("/api/alerts", headers=a).json()[0]["id"],
        "playbook": client.get("/api/playbooks", headers=a).json()[0]["id"],
        "execution": client.get("/api/executions", headers=a).json()[0]["id"],
        "user": repo.get_user_by_email("analyst@company.com").id,
    }
    return a, b, ids


def test_every_route_is_either_public_or_in_the_isolation_matrix():
    found = {(m.upper(), p) for p, v in app.openapi()["paths"].items() if not p.startswith("/__") for m in v}  # /__boom is added by test_main
    unclassified = found - PUBLIC - TENANT_ROUTES
    assert not unclassified, f"new routes need isolation tests and an entry in TENANT_ROUTES: {sorted(unclassified)}"


def test_org_b_starts_empty(orgs):
    _, b, _ = orgs
    for path in ("/api/resources", "/api/recommendations", "/api/executions", "/api/alerts", "/api/playbooks"):
        assert client.get(path, headers=b).json() == [], path
    assert [u["email"] for u in client.get("/api/users", headers=b).json()] == ["bob@orgb.test"]
    assert client.get("/api/providers", headers=b).json()["connected_providers"] == []
    overview = client.get("/api/dashboard/overview", headers=b).json()
    assert overview["total_resources"] == 0 and overview["total_monthly_cost"] == 0 and overview["recent_alerts"] == 0
    assert overview["pending_recommendations"] == 0 and overview["potential_monthly_savings"] == 0


def _by_id_calls(ids):
    """Every route that takes another row's id, aimed at organization A's rows"""
    calls = [
        ("POST", f"/api/alerts/{ids['alert']}/acknowledge", None),
        ("POST", f"/api/alerts/{ids['alert']}/resolve", None),
        ("GET", f"/api/playbooks/{ids['playbook']}", None),
        ("GET", f"/api/executions/{ids['execution']}", None),
        ("POST", f"/api/recommendations/{ids['rec']}/apply", None),
        ("POST", f"/api/recommendations/{ids['rec']}/dry-run", None),
        ("POST", "/api/playbooks/generate", {"recommendation_id": ids["rec"]}),
        ("PUT", f"/api/users/{ids['user']}", None),
    ]
    if ids["pending_rec"]:
        calls.append(("POST", f"/api/recommendations/{ids['pending_rec']}/apply", None))
    return calls


def test_every_route_that_takes_an_id_is_aimed_at_another_organization():
    """A new by-id route fails here until it has a 404 call above. {provider} is a name (aws, gcp), not a row."""
    by_id = {(m, p) for m, p in TENANT_ROUTES if "_id}" in p}
    aimed = _by_id_calls({k: f"<{k}>" for k in ("alert", "playbook", "execution", "rec", "user", "pending_rec")})
    patterns = {(m, p): re.compile(re.sub(r"\{\w+\}", "[^/]+", p)) for m, p in by_id}
    missing = [route for route, rx in patterns.items() if not any(m == route[0] and rx.fullmatch(path) for m, path, _ in aimed)]
    assert not missing, f"add a cross-organization call for: {missing}"


def test_org_a_ids_answer_404_for_org_b(orgs):
    a, b, ids = orgs
    before = {"alerts": client.get("/api/alerts", headers=a).json(), "recs": client.get("/api/recommendations", headers=a).json()}
    for method, path, params in _by_id_calls(ids):
        kwargs = {"json": {"role": "viewer"}} if method == "PUT" else {"json": {"dry_run_id": "dr-x"}} if path.endswith("/apply") else {"params": params}
        r = client.request(method, path, headers=b, **kwargs)
        assert r.status_code == 404, f"{method} {path} -> {r.status_code} {r.text}"
    # and none of those attempts changed anything in A
    assert client.get("/api/alerts", headers=a).json() == before["alerts"]
    assert client.get("/api/recommendations", headers=a).json() == before["recs"]
    assert repo.get_user_by_email("analyst@company.com").role == "analyst"


def test_what_org_b_creates_stays_in_org_b(orgs):
    a, b, _ = orgs
    a_before = {p: client.get(p, headers=a).json() for p in ("/api/resources", "/api/recommendations", "/api/playbooks", "/api/executions", "/api/alerts")}
    a_providers = client.get("/api/providers", headers=a).json()
    assert client.post("/api/resources/sync", headers=b).status_code == 200
    # the rules only recommend about resources the organization has: give B one idle instance
    from test_recommend import res
    repo.replace_aws_resources(ORG_B, ["us-east-1"], [res(rid="aws-orgb-1", util=1.0)])
    assert client.post("/api/recommendations/generate", headers=b).status_code == 200
    assert client.post("/api/providers/gcp/connect", json={"provider": "gcp", "region": "r", "secret_key": "x"}, headers=b).status_code == 200
    mine = client.get("/api/recommendations", headers=b).json()
    assert mine and client.get("/api/resources", headers=b).json()
    assert client.get("/api/providers", headers=b).json()["connected_providers"] == ["gcp"]
    # B applies its own recommendation: its execution appears for B and only B
    from test_execution import dry_run_and_apply
    assert dry_run_and_apply(client, b, mine[0]['id']).status_code == 200
    assert len(client.get("/api/executions", headers=b).json()) == 1
    assert client.post(f"/api/playbooks/generate", params={"recommendation_id": mine[0]["id"]}, headers=b).status_code == 200
    # A is untouched
    for path, was in a_before.items():
        assert client.get(path, headers=a).json() == was, path
    assert client.get("/api/providers", headers=a).json() == a_providers
    # and A's admin cannot reach B's rows either
    assert client.post(f"/api/recommendations/{mine[0]['id']}/apply", json={"dry_run_id": "dr-x"}, headers=a).status_code == 404
    assert client.put("/api/users/bob-1", json={"role": "viewer"}, headers=a).status_code == 404


def test_dashboard_totals_are_per_organization(orgs):
    a, b, _ = orgs
    oa, ob = (client.get("/api/dashboard/overview", headers=h).json() for h in (a, b))
    assert oa["total_resources"] == len(client.get("/api/resources", headers=a).json())
    assert ob["total_resources"] == len(client.get("/api/resources", headers=b).json())
    assert oa["total_monthly_cost"] != ob["total_monthly_cost"]


def test_user_directory_is_per_organization(orgs):
    a, b, _ = orgs
    assert "bob@orgb.test" not in [u["email"] for u in client.get("/api/users", headers=a).json()]
    assert "admin@company.com" not in [u["email"] for u in client.get("/api/users", headers=b).json()]


def test_broadcasts_reach_only_the_organization_they_belong_to():
    class Sock:
        def __init__(self):
            self.got = []

        async def accept(self):
            pass

        async def send_text(self, text):
            self.got.append(json.loads(text))

    import asyncio

    async def run():
        m, a, b = ConnectionManager(), Sock(), Sock()
        await m.connect(a, "org-demo")
        await m.connect(b, ORG_B)
        await m.broadcast("org-demo", {"type": "only-a"})
        return a.got, b.got

    got_a, got_b = asyncio.run(run())
    assert got_a == [{"type": "only-a"}] and got_b == []


def test_websocket_of_org_b_does_not_receive_org_a_events(orgs):
    a, b, _ = orgs
    from conftest import open_socket
    with open_socket(client, b) as ws:
        assert ws.receive_json()["type"] == "connection_established"
        assert client.post("/api/resources/sync", headers=a).status_code == 200  # an event for org A
        ws.send_json({"type": "heartbeat"})
        assert ws.receive_json()["type"] == "heartbeat_ack"  # the next message is ours, so nothing from A was queued


def _register_and_login(prefix):
    email = f"{prefix}-{uuid.uuid4().hex[:6]}@ws.test"
    r = client.post("/api/auth/register", json={"email": email, "name": prefix, "password": "workspace-pw-1"})
    assert r.status_code == 200, r.text
    return _login(email, "workspace-pw-1")


def test_each_registration_gets_its_own_workspace_with_its_own_sample_data():
    demo = _login("admin@company.com", "password123")
    demo_ids = {r["id"] for r in client.get("/api/resources", headers=demo).json()}
    one, two = _register_and_login("one"), _register_and_login("two")
    mine = client.get("/api/resources", headers=one).json()
    theirs = client.get("/api/resources", headers=two).json()
    from app.fixtures import Sample
    assert len(mine) == len(Sample().resources)  # a full private copy of the sample data, whatever the demo org has since gained
    assert not demo_ids & {r["id"] for r in mine}  # none of it is the demo organization's rows
    assert not {r["id"] for r in mine} & {r["id"] for r in theirs}
    my_resource_ids = {r["id"] for r in mine}
    for rec in client.get("/api/recommendations", headers=one).json():
        assert set(rec["resource_ids"]) <= my_resource_ids  # references point inside the copy
    for alert in client.get("/api/alerts", headers=one).json():
        assert alert["resource_id"] is None or alert["resource_id"] in my_resource_ids
    assert {u["email"] for u in client.get("/api/users", headers=demo).json()}.isdisjoint({"one", "two"})


def test_a_new_workspace_is_listed_by_org_and_leaves_the_demo_org_alone():
    before = len(repo.list_users("org-demo"))
    _register_and_login("three")
    assert len(repo.list_users("org-demo")) == before


def test_a_taken_email_leaves_no_organization_or_sample_rows_behind():
    from app import orm
    from app.db import session_scope
    from sqlalchemy import func, select

    def counts():
        with session_scope() as s:
            return len(repo.list_org_ids()), s.scalar(select(func.count()).select_from(orm.ResourceRow))
    body = {"email": f"dup-{uuid.uuid4().hex[:6]}@ws.test", "name": "dup", "password": "workspace-pw-1"}
    assert client.post("/api/auth/register", json=body).status_code == 200
    before = counts()
    assert client.post("/api/auth/register", json=body).status_code == 400
    assert counts() == before
