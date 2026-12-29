"""The whole path a savings figure takes: AWS replies (stubbed) -> discovered inventory -> rules -> the number the API shows."""
import pytest
from fastapi.testclient import TestClient

from app import repo
from main import app
from test_aws_discovery import aws_session, connect, instance, queue, sync, volume  # noqa: F401  (aws_session is a fixture)

client = TestClient(app, raise_server_exceptions=False)


def test_savings_shown_to_the_user_follow_from_what_aws_returned(temp_org, aws_session):  # noqa: F811
    org_id, headers = temp_org
    connect(org_id)
    queue(aws_session, instances=[instance(itype="m5.large")], volumes=[volume("vol-0free", size=500, vtype="gp3")], cpu=[1.0])
    assert sync(headers).status_code == 200
    assert client.post("/api/recommendations/generate", headers=headers).status_code == 200
    saved = {r["resource_ids"][0]: r["impact"] for r in client.get("/api/recommendations", headers=headers).json()}
    by_aws_id = {r.metadata["aws_id"]: saved.get(r.id) for r in repo.list_resources(org_id)}
    # us-east-1 list prices: an idle m5.large is its whole hourly rate for a 730 h month; a free 500 GB gp3 volume is $0.08/GB
    assert by_aws_id == {"i-0aaa": pytest.approx(0.096 * 730), "vol-0free": pytest.approx(500 * 0.08)}


def test_generating_on_the_sample_data_does_not_count_a_saving_twice():
    """The sample data already holds a recommendation for some resources; the rules must not add a second one for them."""
    from app.seed import reset
    reset()
    h = {"Authorization": "Bearer " + client.post("/api/auth/login", json={"email": "admin@company.com", "password": "password123"}).json()["access_token"]}
    before = client.get("/api/dashboard/overview", headers=h).json()["potential_monthly_savings"]
    assert client.post("/api/recommendations/generate", headers=h).status_code == 200
    recs = client.get("/api/recommendations", headers=h).json()
    named = [i for r in recs for i in r["resource_ids"]]
    assert len(named) == len(set(named)), [(r["title"], r["resource_ids"]) for r in recs]
    assert client.get("/api/dashboard/overview", headers=h).json()["potential_monthly_savings"] == before
    assert sum(1 for r in recs if r["evidence"]) == 2  # the two the rules can check now show their evidence


def test_no_sample_saving_is_larger_than_what_the_resource_costs():
    from app.fixtures import Sample
    sample = Sample()
    cost = {r.id: r.cost for r in sample.resources}
    too_big = {r.title: (r.impact, cost[r.resource_ids[0]]) for r in sample.recommendations if r.impact > cost[r.resource_ids[0]]}
    assert not too_big
