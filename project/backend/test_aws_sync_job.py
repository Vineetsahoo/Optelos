"""E4 slice 5: sync status on the connection, and an optional scheduled re-sync.
The scheduler is off unless AWS_AUTO_SYNC_HOURS is set. Each organization is claimed with one atomic update, so two server
processes never sync the same organization at once. AWS is stubbed with botocore's Stubber."""
import asyncio
import datetime as dt

import pytest
from fastapi.testclient import TestClient

from app import aws, awssync, repo
from main import app
from test_aws_discovery import FakeSession, connect, drop_discovered, hdr, instance, queue, second_org_admin

client = TestClient(app, raise_server_exceptions=False)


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


def conn(h):
    return client.get("/api/aws/connection", headers=h).json()["connection"]


def manual(h, regions=("us-east-1",)):
    return client.post("/api/aws/sync", headers=h, json={"regions": list(regions)})


def run(coro):
    return asyncio.run(coro)


def age(org_id, hours):
    """Pretend the last sync finished `hours` ago"""
    from app import orm
    from app.db import session_scope
    with session_scope() as s:
        s.get(orm.AwsConnectionRow, org_id).last_sync_at = dt.datetime.now() - dt.timedelta(hours=hours)


# --- status on the connection -------------------------------------------------------------------
def test_a_new_connection_has_never_synced(admin):
    c = conn(admin)
    assert c["sync_regions"] is None and c["last_sync_at"] is None and c["last_sync_status"] is None


def test_a_good_manual_sync_records_when_where_and_what(admin, sess):
    queue(sess, instances=[instance()])
    manual(admin)
    c = conn(admin)
    assert c["last_sync_status"] == "ok" and c["last_sync_at"] and c["last_sync_error"] is None
    assert c["sync_regions"] == ["us-east-1"] and c["last_sync_summary"]["counts"]["ec2_instance"] == 1 and c["last_sync_summary"]["added"] == 1
    assert c["last_sync_summary"]["scheduled"] is False


def test_a_failed_manual_sync_records_the_reason_and_keeps_the_last_good_regions(admin, sess):
    queue(sess, instances=[instance()])
    manual(admin)
    sess.stub("ec2", "eu-west-1").add_client_error("describe_instances", "UnauthorizedOperation", "secret detail")
    r = manual(admin, ["eu-west-1"])
    assert r.status_code == 502
    c = conn(admin)
    assert c["last_sync_status"] == "failed" and "EC2" in c["last_sync_error"] and "secret detail" not in c["last_sync_error"]
    assert c["sync_regions"] == ["us-east-1"]  # only a successful sync changes what is re-synced


def test_pointing_the_connection_at_another_role_forgets_the_sync_state(admin, sess):
    queue(sess, instances=[instance()])
    manual(admin)
    client.put("/api/aws/connection", headers=admin, json={"role_arn": "arn:aws:iam::210987654321:role/Other"})
    c = conn(admin)
    assert c["sync_regions"] is None and c["last_sync_at"] is None and c["last_sync_status"] is None


# --- the scheduler ------------------------------------------------------------------------------
def test_the_scheduler_does_nothing_unless_a_period_is_set(admin, sess, monkeypatch):
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 100)
    monkeypatch.delenv("AWS_AUTO_SYNC_HOURS", raising=False)
    assert run(awssync.auto_sync_once()) == 0 and conn(admin)["last_sync_summary"]["scheduled"] is False


def test_a_connection_whose_last_sync_is_old_enough_is_synced_again_with_its_saved_regions(admin, sess, monkeypatch):
    monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", "6")
    queue(sess, instances=[instance(), instance("i-0b")])
    manual(admin)
    age("org-demo", 7)
    queue(sess, instances=[instance()])  # one instance has gone since
    assert run(awssync.auto_sync_once()) == 1
    c = conn(admin)
    assert c["last_sync_status"] == "ok" and c["last_sync_summary"]["removed"] == 1 and c["last_sync_summary"]["scheduled"] is True


def test_a_recent_sync_is_left_alone(admin, sess, monkeypatch):
    monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", "6")
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 5)
    assert run(awssync.auto_sync_once()) == 0  # a call here would hit a stub with no reply and fail loudly


def test_a_connection_that_never_synced_has_no_regions_so_it_is_not_guessed_at(admin, sess, monkeypatch):
    monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", "6")
    assert run(awssync.auto_sync_once()) == 0


@pytest.mark.parametrize("status", ["pending", "failed"])
def test_a_connection_that_is_not_in_good_standing_is_skipped(admin, sess, monkeypatch, status):
    monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", "6")
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 7)
    repo.record_aws_test("org-demo", status, None, "x")
    assert run(awssync.auto_sync_once()) == 0


def test_a_scheduled_failure_is_recorded_and_does_not_stop_the_other_organizations(admin, sess, monkeypatch):
    monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", "6")
    b = second_org_admin()
    repo.delete_aws_connection("org-aws-b"); connect("org-aws-b"); drop_discovered("org-aws-b")
    queue(sess, instances=[instance(name="a")])
    manual(admin)
    queue(sess, instances=[instance(name="b")])
    client.post("/api/aws/sync", headers=b, json={"regions": ["us-east-1"]})
    age("org-demo", 7); age("org-aws-b", 7)
    # EC2 refuses for the first organization processed; the second gets a normal reply. Whichever order they run in, one fails and one succeeds.
    sess.stub("ec2", "us-east-1").add_client_error("describe_instances", "UnauthorizedOperation")
    queue(sess, instances=[instance(name="b2")])
    assert run(awssync.auto_sync_once()) == 2
    states = sorted([conn(admin)["last_sync_status"], conn(b)["last_sync_status"]])
    assert states == ["failed", "ok"]
    failed = admin if conn(admin)["last_sync_status"] == "failed" else b
    assert "EC2" in conn(failed)["last_sync_error"] and conn(failed)["last_sync_summary"] is not None  # the last good summary stays


def test_a_failed_attempt_waits_the_full_period_before_trying_again(admin, sess, monkeypatch):
    monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", "6")
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 7)
    sess.stub("ec2", "us-east-1").add_client_error("describe_instances", "UnauthorizedOperation")
    assert run(awssync.auto_sync_once()) == 1
    assert run(awssync.auto_sync_once()) == 0  # not hammered every cycle


def test_two_processes_cannot_claim_the_same_organization(admin, sess, monkeypatch):
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 7)
    cutoff = dt.datetime.now() - dt.timedelta(hours=6)
    assert repo.claim_aws_sync("org-demo", cutoff) is True
    assert repo.claim_aws_sync("org-demo", cutoff) is False  # the second process loses


def test_a_claim_that_was_never_finished_expires(admin, sess):
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 7)
    cutoff = dt.datetime.now() - dt.timedelta(hours=6)
    assert repo.claim_aws_sync("org-demo", cutoff)
    from app import orm
    from app.db import session_scope
    with session_scope() as s:
        s.get(orm.AwsConnectionRow, "org-demo").sync_claimed_at = dt.datetime.now() - dt.timedelta(minutes=30)  # the process died
    assert repo.claim_aws_sync("org-demo", cutoff) is True


def test_a_scheduled_sync_is_audited_as_scheduled(admin, sess, monkeypatch):
    monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", "6")
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 7)
    queue(sess, instances=[instance()])
    run(awssync.auto_sync_once())
    got = [e for e in client.get("/api/audit", headers=admin, params={"limit": 20}).json() if e["action"] == "aws.sync"]
    assert got[0]["detail"]["scheduled"] is True and got[0]["actor_id"] is None and got[1]["detail"]["scheduled"] is False


def test_the_period_must_be_a_positive_number_or_the_scheduler_stays_off(admin, sess, monkeypatch):
    queue(sess, instances=[instance()])
    manual(admin)
    age("org-demo", 100)
    for bad in ("0", "-1", "soon", ""):
        monkeypatch.setenv("AWS_AUTO_SYNC_HOURS", bad)
        assert run(awssync.auto_sync_once()) == 0
