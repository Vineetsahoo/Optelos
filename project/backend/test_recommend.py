"""E5: recommendation rules and the savings estimate. Rule tests are plain functions over CloudResource values;
the endpoint tests run the real app. Prices in the table are list prices, so every number is an estimate and says so."""
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import recommend, repo
from app.models import CloudResource
from main import app
from test_aws_discovery import hdr

client = TestClient(app, raise_server_exceptions=False)
OLD = datetime.now() - timedelta(days=60)


@pytest.fixture(scope="module", autouse=True)
def _leave_the_demo_org_as_found():
    yield
    repo.replace_aws_resources("org-demo", ["us-east-1"], [])
    repo.replace_generated_recommendations("org-demo", [])


def res(kind="ec2_instance", size="m5.large", status="running", util=2.0, region="us-east-1", cost=0.0, meta=None, created=OLD, rid="aws-1"):
    base = {"source": "aws", "aws_id": "i-" + rid.replace("aws-", ""), "cost_known": False, "utilization_known": util is not None}
    return CloudResource(id=rid, name="web", type=kind, provider="aws", region=region, size=size, cost=cost, utilization=util or 0.0,
                         status=status, tags=[], created_at=created, last_modified=datetime.now(), metadata={**base, **(meta or {})})


def one(resource):
    out = recommend.evaluate([resource])
    assert len(out) <= 1
    return out[0] if out else None


# --- the estimate ------------------------------------------------------------------------------
def test_instance_price_comes_from_the_dated_table():
    assert recommend.PRICES_AS_OF
    assert recommend.monthly_price(res(size="m5.large")) == pytest.approx(0.096 * 730)


def test_unknown_instance_type_has_no_price_and_no_guess():
    assert recommend.monthly_price(res(size="zz9.plural")) is None
    assert one(res(size="zz9.plural")) is None


def test_reported_cost_is_preferred_over_the_table():
    r = res(size="m5.large", cost=50.0, meta={"cost_known": True})
    assert recommend.monthly_price(r) == 50.0


# --- idle and oversized instances --------------------------------------------------------------
def test_idle_instance_saves_its_whole_price():
    rec = one(res(util=2.0))
    assert rec.category == "compute" and rec.impact == pytest.approx(0.096 * 730, abs=0.01)
    assert "2.0%" in rec.reasoning and "estimate" in rec.reasoning.lower() and recommend.PRICES_AS_OF in rec.reasoning


def test_oversized_instance_saves_one_size_step():
    rec = one(res(util=20.0, size="m5.xlarge"))
    assert rec.impact == pytest.approx(0.192 * 730 / 2, abs=0.01)
    assert "m5.large" in rec.description


def test_busy_instance_gets_nothing():
    assert one(res(util=55.0)) is None


def test_unknown_utilization_gets_nothing():
    assert one(res(util=None)) is None


def test_stopped_instance_gets_nothing():
    assert one(res(status="stopped", util=0.0)) is None


def test_smallest_size_cannot_step_down():
    assert one(res(size="t3.nano", util=20.0)) is None


def test_compute_optimizer_agreement_raises_confidence_and_disagreement_removes_the_rec():
    plain = one(res(util=20.0, size="m5.xlarge"))
    agree = one(res(util=20.0, size="m5.xlarge", meta={"compute_optimizer": {"finding": "Overprovisioned"}}))
    assert agree.confidence > plain.confidence
    assert one(res(util=20.0, size="m5.xlarge", meta={"compute_optimizer": {"finding": "Optimized"}})) is None


def test_other_region_uses_the_default_price_with_lower_confidence_and_says_so():
    home, away = one(res(util=2.0)), one(res(util=2.0, region="ap-south-1"))
    assert away.confidence < home.confidence and "us-east-1" in away.reasoning and "ap-south-1" in away.reasoning


def test_confidence_stays_below_100_and_is_never_negative():
    for r in (res(util=0.0, meta={"compute_optimizer": {"finding": "Overprovisioned", "idle": True}}), res(util=2.0, region="x-y-1")):
        assert 0 < one(r).confidence < 100


# --- volumes -----------------------------------------------------------------------------------
def test_unattached_volume_saves_gib_times_rate():
    rec = one(res("ebs_volume", "500 GiB gp3", "available", util=None, meta={"size_gib": 500, "volume_type": "gp3"}))
    assert rec.category == "storage" and rec.impact == pytest.approx(40.0)
    assert any("snapshot" in x.lower() for x in rec.risks)


def test_attached_volume_gets_nothing():
    assert one(res("ebs_volume", "500 GiB gp3", "in-use", util=None, meta={"size_gib": 500, "volume_type": "gp3"})) is None


def test_new_volume_is_left_alone_for_a_week():
    young = datetime.now() - timedelta(days=2)
    assert one(res("ebs_volume", "10 GiB gp3", "available", util=None, created=young, meta={"size_gib": 10, "volume_type": "gp3"})) is None


# --- databases ---------------------------------------------------------------------------------
def test_low_use_database_saves_one_class_step_and_doubles_for_multi_az():
    single = one(res("rds_instance", "db.m5.xlarge", "available", util=4.0, meta={"engine": "postgres", "multi_az": False}))
    multi = one(res("rds_instance", "db.m5.xlarge", "available", util=4.0, meta={"engine": "postgres", "multi_az": True}))
    assert single.category == "database" and single.impact == pytest.approx(0.342 * 730 / 2, abs=0.01)
    assert multi.impact == pytest.approx(single.impact * 2, abs=0.01)
    assert any("memory" in x.lower() for x in single.risks)


def test_license_included_engines_are_not_priced():
    assert one(res("rds_instance", "db.m5.xlarge", "available", util=4.0, meta={"engine": "oracle-ee"})) is None


# --- ordering, ids, priority ---------------------------------------------------------------------
def test_ids_are_stable_and_unique_per_rule_and_resource():
    a, b = recommend.evaluate([res(rid="aws-1")]), recommend.evaluate([res(rid="aws-1")])
    assert [r.id for r in a] == [r.id for r in b]
    assert {r.id for r in recommend.evaluate([res(rid="aws-1"), res(rid="aws-2")])} != {r.id for r in a}


def test_priority_follows_the_saving():
    assert one(res(size="t3.nano", util=1.0)).priority == "low"
    assert one(res(size="m5.4xlarge", util=1.0)).priority == "high"


# --- endpoint ------------------------------------------------------------------------------------
def _gen(h, rid="aws-gen-1"):
    return [r for r in client.get("/api/recommendations", headers=h).json() if r["resource_ids"] == [rid]]


def test_generate_replaces_pending_ones_and_keeps_applied_ones():
    org, h = "org-demo", hdr("admin@company.com")
    repo.replace_aws_resources(org, ["us-east-1"], [res(rid="aws-gen-1", util=1.0)])
    first = client.post("/api/recommendations/generate", headers=h)
    assert first.status_code == 200 and first.json()["count"] >= 1
    ids = {r["id"] for r in _gen(h)}
    assert len(ids) == 1 and next(iter(ids)).startswith("rec-auto-")
    assert client.post("/api/recommendations/generate", headers=h).status_code == 200
    assert {r["id"] for r in _gen(h)} == ids  # no duplicates on a second run
    mine = next(iter(ids))
    from test_execution import dry_run_and_apply
    assert dry_run_and_apply(client, h, mine).status_code == 200
    # the resource now looks fine: the applied record stays, nothing pending is left for it
    repo.replace_aws_resources(org, ["us-east-1"], [res(rid="aws-gen-1", util=70.0)])
    client.post("/api/recommendations/generate", headers=h)
    assert {r["id"]: r["status"] for r in _gen(h)} == {mine: "applied"}
    repo.replace_aws_resources(org, ["us-east-1"], [])


def test_generate_is_audited():
    h = hdr("admin@company.com")
    assert client.post("/api/recommendations/generate", headers=h).status_code == 200
    assert client.get("/api/audit", params={"action": "recommendations.generate"}, headers=h).json()


# --- evidence: what each saving was worked out from --------------------------------------------
@pytest.mark.parametrize("resource, metric, value, rule, window", [
    (res(util=2.0), "Average CPU", "2.0%", "Idle: under 5%", "14 days"),
    (res(util=20.0, size="m5.xlarge"), "Average CPU", "20.0%", "Oversized: under 30%", "14 days"),
    (res(kind="ebs_volume", size="100GB", status="available", util=None, meta={"volume_type": "gp3", "size_gib": 100}),
     "Attachment", "Not attached", "Unattached for more than 7 days", "Volume created 60 days ago"),
    (res(kind="rds_instance", size="db.m5.xlarge", status="available", util=4.0, meta={"engine": "postgres"}),
     "Average CPU", "4.0%", "Low use: under 10%", "14 days"),
])
def test_every_rule_records_its_evidence(resource, metric, value, rule, window):
    rec = one(resource)
    e = rec.evidence
    assert (e.metric, e.value, e.rule, e.window) == (metric, value, rule, window)
    assert recommend.PRICES_AS_OF in e.price_source and "us-east-1" in e.price_source
    assert e.monthly_before - e.monthly_after == pytest.approx(rec.impact, abs=0.01)


def test_evidence_names_a_reported_cost_and_a_missing_window():
    e = one(res(util=2.0, cost=80.0, meta={"cost_known": True, "source": "sample"})).evidence
    assert e.price_source == "Monthly cost reported for this resource"
    assert (e.monthly_before, e.monthly_after, e.window) == (80.0, 0.0, "Not recorded")


def test_evidence_says_when_another_regions_price_stands_in():
    assert "ap-south-1" in one(res(util=2.0, region="ap-south-1")).evidence.price_source


def test_generated_evidence_is_stored_and_served_and_samples_have_none():
    repo.replace_aws_resources("org-demo", ["us-east-1"], [res(util=2.0, rid="aws-evid")])
    admin = hdr("admin@company.com")
    assert client.post("/api/recommendations/generate", headers=admin).status_code == 200
    recs = client.get("/api/recommendations", headers=admin).json()
    mine = next(r for r in recs if r["resource_ids"] == ["aws-evid"])
    assert mine["evidence"]["value"] == "2.0%" and mine["evidence"]["monthly_after"] == 0
    assert any(r["evidence"] is None for r in recs if not r["id"].startswith("rec-auto-"))
