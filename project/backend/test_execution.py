"""E6: a recommendation is applied only through a dry run that someone approved. The playbook is generated and linted,
the dry run records the plan, and apply must name that exact dry run. Nothing here talks to AWS."""
from datetime import datetime, timedelta

import pytest
import yaml
from fastapi.testclient import TestClient

from app import playbook, recommend, repo
from main import app
from test_aws_discovery import hdr
from test_recommend import res

client = TestClient(app, raise_server_exceptions=False)
ORG = "org-demo"


@pytest.fixture(scope="module", autouse=True)
def _leave_the_demo_org_as_found():
    yield
    repo.replace_aws_resources("org-demo", ["us-east-1"], [])
    repo.replace_generated_recommendations("org-demo", [])


def dry_run_and_apply(c, headers, rec_id):
    """What a person does in the UI: look at the dry run, then approve exactly that one"""
    d = c.post(f"/api/recommendations/{rec_id}/dry-run", headers=headers)
    if d.status_code != 200:
        return d
    return c.post(f"/api/recommendations/{rec_id}/apply", json={"dry_run_id": d.json()["id"]}, headers=headers)


@pytest.fixture
def admin():
    return hdr("admin@company.com")


def fresh_rec(admin, **kw):
    """One new pending recommendation about one new AWS resource; returns (recommendation id, resource)"""
    r = res(rid=f"aws-ex-{datetime.now().timestamp()}", **kw)
    repo.replace_aws_resources(ORG, ["us-east-1"], [r])
    assert client.post("/api/recommendations/generate", headers=admin).status_code == 200
    rec = next(x for x in client.get("/api/recommendations", headers=admin).json() if x["resource_ids"] == [r.id])
    return rec["id"], r


# --- the playbook and its lint -------------------------------------------------------------------
def rec_for(**kw):
    r = res(**kw)
    return recommend.evaluate([r], ORG)[0], r


@pytest.mark.parametrize("kw", [
    dict(util=1.0),                                                                    # stop idle instance
    dict(util=20.0, size="m5.xlarge"),                                                 # resize instance
    dict(kind="ebs_volume", size="500 GiB gp3", status="available", util=None, meta={"size_gib": 500, "volume_type": "gp3"}),
    dict(kind="rds_instance", size="db.m5.xlarge", status="available", util=4.0, meta={"engine": "postgres", "multi_az": False}),
])
def test_every_generated_playbook_is_valid_yaml_and_lints_clean(kw):
    rec, r = rec_for(**kw)
    plan = playbook.build(rec, [r])
    assert yaml.safe_load(plan["playbook"]) and plan["lint"] == [] and plan["steps"]
    assert r.metadata["aws_id"] in plan["playbook"]


def test_volume_is_snapshotted_before_it_is_deleted():
    rec, r = rec_for(kind="ebs_volume", size="500 GiB gp3", status="available", util=None, meta={"size_gib": 500, "volume_type": "gp3"})
    actions = [s["action"] for s in playbook.build(rec, [r])["steps"]]
    assert actions == ["Snapshot volume", "Delete volume"]


def test_resize_step_names_the_new_size():
    rec, r = rec_for(util=20.0, size="m5.xlarge")
    step = playbook.build(rec, [r])["steps"][0]
    assert (step["from"], step["to"]) == ("m5.xlarge", "m5.large")


def test_recommendation_without_automation_is_a_note_not_a_change():
    rec, r = rec_for()
    rec = rec.model_copy(update={"playbook_template": "azure-reserved-instances.yml"})
    plan = playbook.build(rec, [r])
    assert plan["lint"] == [] and plan["steps"][0]["action"].startswith("No automated change")


@pytest.mark.parametrize("bad,why", [
    ("- hosts: localhost\n  tasks:\n    - name: x\n      ansible.builtin.shell: rm -rf /\n", "shell"),
    ("- hosts: all\n  name: p\n  tasks: []\n", "hosts"),
    ("- name: p\n  hosts: localhost\n  tasks:\n    - name: x\n      amazon.aws.ec2_instance: {instance_ids: [i-other], state: stopped}\n", "i-other"),
    ("not: [a, play", "yaml"),
    ("just text", "list"),
])
def test_lint_rejects_unsafe_or_foreign_playbooks(bad, why):
    problems = playbook.lint(bad, {"i-mine"})
    assert problems and any(why in p.lower() for p in problems), problems


# --- dry run -------------------------------------------------------------------------------------
def test_dry_run_returns_the_plan_and_changes_nothing(admin):
    rid, r = fresh_rec(admin)
    before = repo.get_recommendation(ORG, rid)
    d = client.post(f"/api/recommendations/{rid}/dry-run", headers=admin)
    assert d.status_code == 200
    body = d.json()
    assert body["lint"] == [] and body["steps"] and "playbook" in body and body["contacts_cloud"] is False
    assert repo.get_recommendation(ORG, rid) == before  # still pending, untouched
    assert any(e["action"] == "recommendation.dry_run" and e["target"] == rid for e in repo.list_audit(ORG, limit=20))


def test_dry_run_of_unknown_recommendation_is_404(admin):
    assert client.post("/api/recommendations/nope/dry-run", headers=admin).status_code == 404


# --- approval ------------------------------------------------------------------------------------
def test_apply_without_a_dry_run_is_refused(admin):
    rid, _ = fresh_rec(admin)
    assert client.post(f"/api/recommendations/{rid}/apply", headers=admin).status_code == 422
    assert client.post(f"/api/recommendations/{rid}/apply", json={"dry_run_id": "dr-nope"}, headers=admin).status_code == 404
    assert repo.get_recommendation(ORG, rid).status == "pending"


def test_apply_records_who_approved_and_claims_no_savings(admin):
    rid, _ = fresh_rec(admin)
    r = dry_run_and_apply(client, admin, rid)
    assert r.status_code == 200
    ex = repo.get_execution(ORG, r.json()["execution_id"])
    assert ex.approved_by == "admin@company.com"
    client.get("/api/executions", headers=admin)  # settles the simulated run
    done = repo.get_execution(ORG, ex.id)
    assert done.status == "completed" and done.actual_savings is None
    kinds = [e["action"] for e in repo.list_audit(ORG, limit=40) if e["target"] in (rid, ex.id)]
    assert {"recommendation.dry_run", "recommendation.apply", "execution.result"} <= set(kinds)
    result = next(e for e in repo.list_audit(ORG, limit=40) if e["action"] == "execution.result" and e["target"] == ex.id)
    assert result["detail"]["mode"] == "simulated"


def test_a_dry_run_is_good_for_one_apply(admin):
    rid, _ = fresh_rec(admin)
    d = client.post(f"/api/recommendations/{rid}/dry-run", headers=admin).json()["id"]
    assert client.post(f"/api/recommendations/{rid}/apply", json={"dry_run_id": d}, headers=admin).status_code == 200
    assert client.post(f"/api/recommendations/{rid}/apply", json={"dry_run_id": d}, headers=admin).status_code == 409


def test_a_dry_run_for_another_recommendation_does_not_count(admin):
    ra, rb = res(rid="aws-two-a"), res(rid="aws-two-b")
    repo.replace_aws_resources(ORG, ["us-east-1"], [ra, rb])
    client.post("/api/recommendations/generate", headers=admin)
    recs = {x["resource_ids"][0]: x["id"] for x in client.get("/api/recommendations", headers=admin).json()}
    a, b = recs[ra.id], recs[rb.id]
    d = client.post(f"/api/recommendations/{a}/dry-run", headers=admin).json()["id"]
    assert client.post(f"/api/recommendations/{b}/apply", json={"dry_run_id": d}, headers=admin).status_code == 404


def test_an_old_dry_run_is_refused(admin, monkeypatch):
    rid, _ = fresh_rec(admin)
    d = client.post(f"/api/recommendations/{rid}/dry-run", headers=admin).json()["id"]
    monkeypatch.setattr(playbook, "DRY_RUN_TTL", timedelta(seconds=-1))
    r = client.post(f"/api/recommendations/{rid}/apply", json={"dry_run_id": d}, headers=admin)
    assert r.status_code == 409 and "run it again" in r.json()["detail"].lower()
    assert repo.get_recommendation(ORG, rid).status == "pending"


def test_a_resource_that_changed_after_the_dry_run_is_refused(admin):
    rid, r = fresh_rec(admin)
    d = client.post(f"/api/recommendations/{rid}/dry-run", headers=admin).json()["id"]
    changed = r.model_copy(update={"size": "m5.2xlarge"})
    repo.replace_aws_resources(ORG, ["us-east-1"], [changed])
    resp = client.post(f"/api/recommendations/{rid}/apply", json={"dry_run_id": d}, headers=admin)
    assert resp.status_code == 409 and "changed" in resp.json()["detail"].lower()
    assert repo.get_recommendation(ORG, rid).status == "pending"


def test_another_organization_cannot_use_our_dry_run(admin):
    rid, _ = fresh_rec(admin)
    d = client.post(f"/api/recommendations/{rid}/dry-run", headers=admin).json()["id"]
    import uuid
    from app.models import User
    from app.passwords import hash_password
    org, email = f"org-e6-{uuid.uuid4().hex[:6]}", f"bob-{uuid.uuid4().hex[:6]}@e6.test"
    repo.create_org(org, "Other")
    repo.add_user(User(id=f"u-{org}", email=email, name="Bob", role="admin", org_id=org, created_at=datetime.now()), hash_password("pw123456!"))
    other = hdr(email, "pw123456!")
    assert client.post(f"/api/recommendations/{rid}/dry-run", headers=other).status_code == 404
    assert client.post(f"/api/recommendations/{rid}/apply", json={"dry_run_id": d}, headers=other).status_code == 404
    assert repo.get_recommendation(ORG, rid).status == "pending"
