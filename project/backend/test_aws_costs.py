"""E4 slice 4: account cost by service from Cost Explorer, cached per organization.
Cost Explorer charges per request, so a refresh is rate limited and everything else reads the cache.
AWS is stubbed with botocore's Stubber."""
import datetime as dt

import pytest
from fastapi.testclient import TestClient

from app import aws, repo
from main import app
from test_aws_discovery import FakeSession, connect, hdr, second_org_admin

client = TestClient(app, raise_server_exceptions=False)


def today():
    return dt.datetime.now(dt.timezone.utc).date()


def window():
    return {"Start": (today() - dt.timedelta(days=30)).isoformat(), "End": today().isoformat()}


def group(service, amount, unit="USD"):
    return {"Keys": [service], "Metrics": {"UnblendedCost": {"Amount": str(amount), "Unit": unit}}}


def period(*groups):
    return {"TimePeriod": window(), "Total": {}, "Groups": list(groups), "Estimated": True}


EXPECTED = {"TimePeriod": window(), "Granularity": "MONTHLY", "Metrics": ["UnblendedCost"], "GroupBy": [{"Type": "DIMENSION", "Key": "SERVICE"}]}


@pytest.fixture
def admin():
    repo.delete_aws_connection("org-demo")
    connect("org-demo")
    return hdr("admin@company.com")


@pytest.fixture
def sess(monkeypatch):
    fake = FakeSession()
    monkeypatch.setattr(aws, "role_session", lambda role_arn, external_id, org_id: fake)
    return fake


def ce(sess):
    return sess.stub("ce", "us-east-1")  # Cost Explorer is served from us-east-1 only


def refresh(h):
    return client.post("/api/aws/costs/refresh", headers=h)


def costs(h):
    r = client.get("/api/aws/costs", headers=h)
    assert r.status_code == 200, r.text
    return r.json()["cost"]


def test_nothing_is_cached_until_a_refresh(admin):
    assert costs(admin) is None


def test_a_refresh_stores_the_last_30_days_by_service_largest_first(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", "120.456"), group("Amazon RDS", "300"), group("AWS Support", "0"))]}, EXPECTED)
    r = refresh(admin)
    assert r.status_code == 200, r.text
    c = r.json()["cost"]
    assert c["total"] == 420.46 and c["currency"] == "USD"
    assert c["by_service"] == [{"service": "Amazon RDS", "amount": 300.0}, {"service": "Amazon EC2", "amount": 120.46}]  # zero rows dropped
    assert (c["period_start"], c["period_end"]) == tuple(window().values()) and c["fetched_at"]


def test_a_window_that_spans_two_months_is_summed_per_service(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 10), group("Amazon S3", 1)), period(group("Amazon EC2", "5.5"))]}, EXPECTED)
    c = refresh(admin).json()["cost"]
    assert c["by_service"][0] == {"service": "Amazon EC2", "amount": 15.5} and c["total"] == 16.5


def test_a_paged_reply_is_read_to_the_end(admin, sess):
    s = ce(sess)
    s.add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 1))], "NextPageToken": "p2"}, EXPECTED)
    s.add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon RDS", 2))]}, {**EXPECTED, "NextPageToken": "p2"})
    assert refresh(admin).json()["cost"]["total"] == 3.0


def test_reading_the_cache_makes_no_aws_call(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 7))]}, EXPECTED)
    refresh(admin)
    sess.clients[("ce", "us-east-1")][1].assert_no_pending_responses()
    assert costs(admin)["total"] == 7.0 and costs(admin)["total"] == 7.0  # a second read would raise inside the stubbed client


def test_refreshing_again_within_the_window_is_refused_without_an_aws_call(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 7))]}, EXPECTED)
    refresh(admin)
    r = refresh(admin)  # the stub has no second reply: reaching AWS would be a 500
    assert r.status_code == 429 and "refreshed" in r.json()["detail"] and int(r.headers["Retry-After"]) > 0


def test_the_window_is_configurable_and_can_be_switched_off_for_tests(admin, sess, monkeypatch):
    monkeypatch.setenv("COST_MIN_REFRESH_HOURS", "0")
    s = ce(sess)
    s.add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 1))]}, EXPECTED)
    s.add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 2))]}, EXPECTED)
    refresh(admin)
    assert refresh(admin).json()["cost"]["total"] == 2.0 and costs(admin)["total"] == 2.0


def test_a_failed_refresh_does_not_start_the_wait_and_keeps_the_old_data(admin, sess, monkeypatch):
    monkeypatch.setenv("COST_MIN_REFRESH_HOURS", "0")
    s = ce(sess)
    s.add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 9))]}, EXPECTED)
    refresh(admin)
    s.add_client_error("get_cost_and_usage", "AccessDeniedException", "User not enabled for cost explorer access")
    r = refresh(admin)
    assert r.status_code == 502 and "Cost Explorer" in r.json()["detail"] and "turned on" in r.json()["detail"] and "not enabled" not in r.text
    assert costs(admin)["total"] == 9.0


def test_two_currencies_in_one_account_are_refused_not_added_together(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 1), group("Amazon RDS", 1, "EUR"))]}, EXPECTED)
    r = refresh(admin)
    assert r.status_code == 502 and "currenc" in r.json()["detail"]
    assert costs(admin) is None


def test_an_account_with_no_charges_has_a_zero_total_not_an_error(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period()]}, EXPECTED)
    c = refresh(admin).json()["cost"]
    assert c["total"] == 0 and c["by_service"] == [] and c["currency"] == "USD"


# --- the connection must be good ----------------------------------------------------------------
def test_without_a_connection_a_refresh_is_a_404(admin):
    repo.delete_aws_connection("org-demo")
    assert refresh(admin).status_code == 404


def test_an_untested_connection_cannot_refresh(admin):
    repo.record_aws_test("org-demo", "failed", None, "x")
    assert refresh(admin).status_code == 409


def test_removing_the_connection_drops_its_cached_costs(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 7))]}, EXPECTED)
    refresh(admin)
    client.delete("/api/aws/connection", headers=admin)
    assert costs(admin) is None


def test_pointing_the_connection_at_another_role_drops_the_old_account_costs(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 7))]}, EXPECTED)
    refresh(admin)
    client.put("/api/aws/connection", headers=admin, json={"role_arn": "arn:aws:iam::210987654321:role/Other"})
    assert costs(admin) is None


# --- who may read and refresh -------------------------------------------------------------------
def test_signing_in_is_required():
    assert client.get("/api/aws/costs").status_code == 401 and client.post("/api/aws/costs/refresh").status_code == 401


def test_anyone_who_sees_the_dashboard_may_read_but_only_settings_managers_may_refresh(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 7))]}, EXPECTED)
    refresh(admin)
    analyst = hdr("analyst@company.com")
    assert costs(analyst)["total"] == 7.0
    assert refresh(analyst).status_code == 403
    assert "external_id" not in client.get("/api/aws/costs", headers=analyst).text  # costs never carry connection details


def test_each_organization_reads_only_its_own_costs(admin, sess):
    b = second_org_admin()
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 7))]}, EXPECTED)
    refresh(admin)
    assert costs(b) is None and refresh(b).status_code == 404


def test_a_refresh_is_audited(admin, sess):
    ce(sess).add_response("get_cost_and_usage", {"ResultsByTime": [period(group("Amazon EC2", 7))]}, EXPECTED)
    refresh(admin)
    e = next(e for e in client.get("/api/audit", headers=admin, params={"limit": 20}).json() if e["action"] == "aws.costs_refresh")
    assert e["target"] == "123456789012" and e["detail"]["total"] == 7.0
