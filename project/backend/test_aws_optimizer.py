"""E4 slice 6: AWS Compute Optimizer findings are attached to the discovered instances and volumes.
They are enrichment, so a account that has not opted in does not fail a sync; the sync summary says what happened instead.
AWS is stubbed with botocore's Stubber."""
import pytest
from fastapi.testclient import TestClient

from app import aws, repo
from main import app
from test_aws_discovery import ACCOUNT, FakeSession, connect, drop_discovered, hdr, instance, optimizer_empty, queue, sync, volume, aws_rows

client = TestClient(app, raise_server_exceptions=False)
PARAMS = {"accountIds": [ACCOUNT]}


@pytest.fixture
def admin():
    repo.delete_aws_connection("org-demo")
    connect("org-demo")
    drop_discovered("org-demo")
    return hdr("admin@company.com")


@pytest.fixture
def sess(monkeypatch):
    fake = FakeSession()
    monkeypatch.setattr(aws, "role_session", lambda role_arn, external_id, org_id: fake)
    return fake


def ec2_rec(iid="i-0aaa", finding="Overprovisioned", to="m5.large", saving=42.5, pct=50.0, idle=None, region="us-east-1"):
    r = {"instanceArn": f"arn:aws:ec2:{region}:{ACCOUNT}:instance/{iid}", "accountId": ACCOUNT, "currentInstanceType": "m5.2xlarge",
         "finding": finding, "lookBackPeriodInDays": 14.0,
         "recommendationOptions": [
             {"instanceType": "c5.xlarge", "performanceRisk": 3.0, "rank": 2, "savingsOpportunity": {"savingsOpportunityPercentage": 10.0, "estimatedMonthlySavings": {"currency": "USD", "value": 5.0}}},
             {"instanceType": to, "performanceRisk": 1.0, "rank": 1, "savingsOpportunity": {"savingsOpportunityPercentage": pct, "estimatedMonthlySavings": {"currency": "USD", "value": saving}}}]}
    if idle:
        r["idle"] = idle
    return r


def ebs_rec(vid="vol-0aaa", finding="NotOptimized", saving=8.0):
    return {"volumeArn": f"arn:aws:ec2:us-east-1:{ACCOUNT}:volume/{vid}", "accountId": ACCOUNT, "finding": finding, "lookBackPeriodInDays": 14.0,
            "currentConfiguration": {"volumeType": "gp2", "volumeSize": 100},
            "volumeRecommendationOptions": [{"configuration": {"volumeType": "gp3", "volumeSize": 100}, "performanceRisk": 0.0, "rank": 1,
                                             "savingsOpportunity": {"savingsOpportunityPercentage": 20.0, "estimatedMonthlySavings": {"currency": "USD", "value": saving}}}]}


def optimizer(sess, ec2=(), ebs=(), region="us-east-1"):
    co = sess.stub("compute-optimizer", region)
    co.add_response("get_ec2_instance_recommendations", {"instanceRecommendations": list(ec2)}, PARAMS)
    co.add_response("get_ebs_volume_recommendations", {"volumeRecommendations": list(ebs)}, PARAMS)


def by_id(h):
    return {r["metadata"]["aws_id"]: r for r in aws_rows(h)}


def test_the_best_ranked_option_is_attached_to_its_instance(admin, sess):
    queue(sess, instances=[instance(), instance("i-0bbb")], optimizer=False)
    optimizer(sess, ec2=[ec2_rec()])
    r = sync(admin)
    assert r.status_code == 200, r.text
    co = by_id(admin)["i-0aaa"]["metadata"]["compute_optimizer"]
    assert co == {"source": "aws-compute-optimizer", "finding": "Overprovisioned", "recommended": "m5.large", "performance_risk": 1.0,
                  "estimated_monthly_savings": 42.5, "currency": "USD", "savings_percent": 50.0, "lookback_days": 14, "idle": None}
    assert "compute_optimizer" not in by_id(admin)["i-0bbb"]["metadata"]


def test_a_volume_recommendation_names_the_better_volume_type(admin, sess):
    queue(sess, volumes=[volume()], optimizer=False)
    optimizer(sess, ebs=[ebs_rec()])
    sync(admin)
    co = by_id(admin)["vol-0aaa"]["metadata"]["compute_optimizer"]
    assert co["recommended"] == "gp3 100 GiB" and co["estimated_monthly_savings"] == 8.0 and co["finding"] == "NotOptimized"


def test_an_idle_instance_is_marked_idle(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    optimizer(sess, ec2=[ec2_rec(finding="Optimized", idle="True", saving=0, pct=0)])
    sync(admin)
    assert by_id(admin)["i-0aaa"]["metadata"]["compute_optimizer"]["idle"] is True


def test_a_finding_with_no_option_is_kept_without_a_saving(admin, sess):
    rec = ec2_rec(finding="Optimized")
    rec["recommendationOptions"] = []
    queue(sess, instances=[instance()], optimizer=False)
    optimizer(sess, ec2=[rec])
    sync(admin)
    co = by_id(admin)["i-0aaa"]["metadata"]["compute_optimizer"]
    assert co["finding"] == "Optimized" and co["recommended"] is None and co["estimated_monthly_savings"] is None


def test_a_recommendation_for_something_not_in_the_inventory_is_ignored(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    optimizer(sess, ec2=[ec2_rec("i-0other")])
    assert sync(admin).status_code == 200 and len(aws_rows(admin)) == 1
    assert "compute_optimizer" not in aws_rows(admin)[0]["metadata"]


def test_a_saving_is_not_copied_into_cost(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    optimizer(sess, ec2=[ec2_rec()])
    sync(admin)
    r = aws_rows(admin)[0]
    assert r["cost"] == 0 and r["metadata"]["cost_known"] is False  # a saving is not a price


def test_results_on_several_pages_are_all_read(admin, sess):
    queue(sess, instances=[instance(), instance("i-0bbb")], optimizer=False)
    co = sess.stub("compute-optimizer", "us-east-1")
    co.add_response("get_ec2_instance_recommendations", {"instanceRecommendations": [ec2_rec()], "nextToken": "p2"}, PARAMS)
    co.add_response("get_ec2_instance_recommendations", {"instanceRecommendations": [ec2_rec("i-0bbb")]}, {**PARAMS, "nextToken": "p2"})
    co.add_response("get_ebs_volume_recommendations", {"volumeRecommendations": []}, PARAMS)
    sync(admin)
    assert all("compute_optimizer" in r["metadata"] for r in aws_rows(admin))


def test_a_later_sync_drops_a_recommendation_aws_no_longer_makes(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    optimizer(sess, ec2=[ec2_rec()])
    sync(admin)
    queue(sess, instances=[instance()])  # same instance, no recommendation now
    sync(admin)
    assert "compute_optimizer" not in by_id(admin)["i-0aaa"]["metadata"]


# --- an account that has not opted in -----------------------------------------------------------
def test_not_opted_in_does_not_fail_the_sync_and_the_summary_says_so(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    sess.stub("compute-optimizer", "us-east-1").add_client_error("get_ec2_instance_recommendations", "OptInRequiredException", "Account is not opted in")
    r = sync(admin)
    assert r.status_code == 200 and r.json()["counts"]["ec2_instance"] == 1
    co = r.json()["compute_optimizer"]
    assert co["status"] == "not_enabled" and "turned on" in co["message"] and co["regions"] == {"us-east-1": "not_enabled"}
    assert "Account is not opted in" not in r.text  # AWS's own text is not passed on
    assert client.get("/api/aws/connection", headers=admin).json()["connection"]["last_sync_summary"]["compute_optimizer"]["status"] == "not_enabled"


def test_a_role_without_permission_is_reported_as_no_access(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    sess.stub("compute-optimizer", "us-east-1").add_client_error("get_ec2_instance_recommendations", "AccessDeniedException", "nope")
    co = sync(admin).json()["compute_optimizer"]
    assert co["status"] == "no_access" and "compute-optimizer:GetEC2InstanceRecommendations" in co["message"]


def test_any_other_aws_error_is_reported_without_failing_the_sync(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    sess.stub("compute-optimizer", "us-east-1").add_client_error("get_ec2_instance_recommendations", "ThrottlingException", "slow down")
    r = sync(admin)
    assert r.status_code == 200 and r.json()["compute_optimizer"]["status"] == "error" and len(aws_rows(admin)) == 1


def test_one_region_not_enabled_still_gets_recommendations_from_the_other(admin, sess):
    queue(sess, "us-east-1", instances=[instance()], optimizer=False)
    queue(sess, "eu-west-1", instances=[instance("i-0eu")], optimizer=False)
    optimizer(sess, ec2=[ec2_rec()])
    sess.stub("compute-optimizer", "eu-west-1").add_client_error("get_ec2_instance_recommendations", "OptInRequiredException")
    co = sync(admin, ["us-east-1", "eu-west-1"]).json()["compute_optimizer"]
    assert co["status"] == "not_enabled" and co["regions"] == {"us-east-1": "ok", "eu-west-1": "not_enabled"} and co["recommendations"] == 1
    assert "compute_optimizer" in by_id(admin)["i-0aaa"]["metadata"] and "compute_optimizer" not in by_id(admin)["i-0eu"]["metadata"]


def test_a_fully_good_run_reports_ok_and_how_many_recommendations(admin, sess):
    queue(sess, instances=[instance()], volumes=[volume()], optimizer=False)
    optimizer(sess, ec2=[ec2_rec()], ebs=[ebs_rec()])
    co = sync(admin).json()["compute_optimizer"]
    assert co == {"status": "ok", "message": None, "regions": {"us-east-1": "ok"}, "recommendations": 2}


def test_the_status_is_in_the_audit_trail(admin, sess):
    queue(sess, instances=[instance()], optimizer=False)
    sess.stub("compute-optimizer", "us-east-1").add_client_error("get_ec2_instance_recommendations", "OptInRequiredException")
    sync(admin)
    e = next(e for e in client.get("/api/audit", headers=admin, params={"limit": 20}).json() if e["action"] == "aws.sync")
    assert e["detail"]["compute_optimizer"]["status"] == "not_enabled"
