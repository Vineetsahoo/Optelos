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
