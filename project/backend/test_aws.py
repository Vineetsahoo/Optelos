"""E4 slice 1: an organization connects an AWS account by role ARN and external ID. No access key is ever accepted or stored.
AWS itself is stubbed with botocore's Stubber, so these tests make no network call and need no account."""
import datetime as dt
import re

import boto3
import pytest
from botocore.exceptions import EndpointConnectionError
from botocore.stub import Stubber
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import aws, orm, repo
from app.db import session_scope
from app.models import User
from app.passwords import hash_password
from main import app

client = TestClient(app, raise_server_exceptions=False)

ROLE = "arn:aws:iam::123456789012:role/OptelosReadOnly"
PRINCIPAL = "arn:aws:iam::999999999999:role/optelos-server"
PASSWORD = "aws-org-password-1"


def hdr(email, password="password123"):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def admin():
    repo.delete_aws_connection("org-demo")
    return hdr("admin@company.com")


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setenv("OPTELOS_AWS_PRINCIPAL_ARN", PRINCIPAL)


@pytest.fixture
def sts(monkeypatch):
    """A real boto3 STS client whose calls are answered by a Stubber. Yields the stubber so a test queues replies."""
    c = boto3.client("sts", region_name="us-east-1", aws_access_key_id="test", aws_secret_access_key="test")
    with Stubber(c) as stub:
        monkeypatch.setattr(aws, "sts_client", lambda: c)
        yield stub
        stub.assert_no_pending_responses()


def assumed(account="123456789012"):
    return {"Credentials": {"AccessKeyId": "ASIATESTTESTTEST12", "SecretAccessKey": "x", "SessionToken": "t",
                            "Expiration": dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=15)},
            "AssumedRoleUser": {"AssumedRoleId": "AROATEST:optelos", "Arn": f"arn:aws:sts::{account}:assumed-role/OptelosReadOnly/optelos"}}


def put(h, role_arn=ROLE):
    return client.put("/api/aws/connection", headers=h, json={} if role_arn is None else {"role_arn": role_arn})


# --- creating the connection --------------------------------------------------------------------
def test_there_is_no_connection_until_an_admin_creates_one(admin):
    r = client.get("/api/aws/connection", headers=admin)
    assert r.status_code == 200 and r.json()["connection"] is None


def test_creating_it_returns_a_server_made_external_id_and_a_pending_status(admin, configured):
    r = put(admin, role_arn=None)
    assert r.status_code == 200, r.text
    c = r.json()["connection"]
    assert c["status"] == "pending" and c["role_arn"] is None and len(c["external_id"]) >= 32


def test_the_external_id_does_not_change_when_the_role_arn_is_saved_or_changed(admin, configured):
    first = put(admin, role_arn=None).json()["connection"]["external_id"]
    second = put(admin).json()["connection"]
    third = put(admin, "arn:aws:iam::123456789012:role/Other").json()["connection"]
    assert first == second["external_id"] == third["external_id"]
    assert third["role_arn"].endswith("role/Other") and third["status"] == "pending"  # a new role has to be tested again


def test_the_response_carries_a_read_only_role_template_with_the_external_id_and_trust_principal(admin, configured):
    body = put(admin).json()
    t = body["template"]
    assert PRINCIPAL in t and body["connection"]["external_id"] in t and "sts:ExternalId" in t
    assert "ec2:DescribeInstances" in t and "cloudwatch:GetMetricData" in t
    assert "ec2:TerminateInstances" not in t and "*:*" not in t and "Action: \"*\"" not in t
    actions = re.findall(r"^\s+- ([\w-]+:\w+)$", t, re.M)
    assert actions and all(a.split(":")[1].startswith(("Describe", "Get", "List")) for a in actions)  # nothing that changes or deletes


def test_without_a_server_principal_the_connection_is_saved_but_no_template_is_given(admin, monkeypatch):
    monkeypatch.delenv("OPTELOS_AWS_PRINCIPAL_ARN", raising=False)
    body = put(admin).json()
    assert body["server_configured"] is False and body["template"] is None and body["connection"]["role_arn"] == ROLE


@pytest.mark.parametrize("bad", ["", "not-an-arn", "arn:aws:iam::123:role/Short", "arn:aws:iam::123456789012:user/bob",
                                 "arn:aws:iam::123456789012:role/" + "a" * 600, "AKIAIOSFODNN7EXAMPLE"])
def test_only_a_well_formed_role_arn_is_accepted_and_an_access_key_never_is(admin, configured, bad):
    r = put(admin, bad)
    assert r.status_code == 422
    assert bad == "" or bad not in r.text  # the refusal does not echo the value back


def test_an_access_key_field_is_refused_not_ignored(admin, configured):
    r = client.put("/api/aws/connection", headers=admin, json={"role_arn": ROLE, "secret_access_key": "x" * 40})
    assert r.status_code == 422
    with session_scope() as s:
        assert "x" * 40 not in str([r.__dict__ for r in s.scalars(select(orm.AwsConnectionRow))])


# --- testing the connection ---------------------------------------------------------------------
def test_a_good_role_is_marked_connected_and_the_account_id_is_recorded(admin, configured, sts):
    ext = put(admin).json()["connection"]["external_id"]
    sts.add_response("assume_role", assumed(), {"RoleArn": ROLE, "RoleSessionName": sts_session(), "ExternalId": ext, "DurationSeconds": 900})
    r = client.post("/api/aws/connection/test", headers=admin)
    assert r.status_code == 200, r.text
    c = r.json()["connection"]
    assert c["status"] == "connected" and c["account_id"] == "123456789012" and c["error"] is None and c["last_checked_at"]
    assert "SecretAccessKey" not in r.text and "ASIATESTTESTTEST12" not in r.text  # the temporary credentials are dropped at once


def sts_session():
    from unittest.mock import ANY
    return ANY


def test_a_refused_role_is_marked_failed_with_a_fix_the_admin_can_follow(admin, configured, sts):
    put(admin)
    sts.add_client_error("assume_role", "AccessDenied", "User: arn:aws:iam::999999999999:role/x is not authorized to perform: sts:AssumeRole on resource")
    r = client.post("/api/aws/connection/test", headers=admin)
    assert r.status_code == 200
    c = r.json()["connection"]
    assert c["status"] == "failed" and "external ID" in c["error"] and "trust policy" in c["error"]
    assert "999999999999" not in c["error"]  # AWS's own message names our principal; only our wording is stored


def test_a_failed_test_can_be_repeated_and_then_succeeds(admin, configured, sts):
    put(admin)
    sts.add_client_error("assume_role", "AccessDenied")
    assert client.post("/api/aws/connection/test", headers=admin).json()["connection"]["status"] == "failed"
    sts.add_response("assume_role", assumed())
    assert client.post("/api/aws/connection/test", headers=admin).json()["connection"]["status"] == "connected"


def test_the_role_must_belong_to_the_account_in_its_own_arn(admin, configured, sts):
    put(admin)
    sts.add_response("assume_role", assumed(account="555555555555"))
    c = client.post("/api/aws/connection/test", headers=admin).json()["connection"]
    assert c["status"] == "failed" and "account" in c["error"]


def test_an_unreachable_aws_is_a_502_and_leaves_the_stored_status_alone(admin, configured, monkeypatch):
    put(admin)
    c = boto3.client("sts", region_name="us-east-1", aws_access_key_id="t", aws_secret_access_key="t")
    def boom(*a, **k):
        raise EndpointConnectionError(endpoint_url="https://sts.amazonaws.com")
    monkeypatch.setattr(c, "assume_role", boom)
    monkeypatch.setattr(aws, "sts_client", lambda: c)
    r = client.post("/api/aws/connection/test", headers=admin)
    assert r.status_code == 502 and "reach AWS" in r.json()["detail"]
    assert client.get("/api/aws/connection", headers=admin).json()["connection"]["status"] == "pending"


def test_testing_before_a_role_arn_is_saved_is_a_400(admin, configured):
    put(admin, role_arn=None)
    assert client.post("/api/aws/connection/test", headers=admin).status_code == 400


def test_testing_with_no_connection_at_all_is_a_404(admin, configured):
    assert client.post("/api/aws/connection/test", headers=admin).status_code == 404


def test_the_server_without_aws_access_says_so_with_a_503(admin, configured, monkeypatch):
    put(admin)
    monkeypatch.delenv("OPTELOS_AWS_PRINCIPAL_ARN")
    r = client.post("/api/aws/connection/test", headers=admin)
    assert r.status_code == 503 and "not configured" in r.json()["detail"]


def test_missing_server_credentials_are_a_503_not_a_crash(admin, configured, monkeypatch):
    from botocore.exceptions import NoCredentialsError
    put(admin)
    c = boto3.client("sts", region_name="us-east-1", aws_access_key_id="t", aws_secret_access_key="t")
    monkeypatch.setattr(c, "assume_role", lambda **k: (_ for _ in ()).throw(NoCredentialsError()))
    monkeypatch.setattr(aws, "sts_client", lambda: c)
    r = client.post("/api/aws/connection/test", headers=admin)
    assert r.status_code == 503 and "not configured" in r.json()["detail"]


# --- removing it --------------------------------------------------------------------------------
def test_deleting_removes_the_connection_and_a_new_one_gets_a_new_external_id(admin, configured):
    old = put(admin).json()["connection"]["external_id"]
    assert client.delete("/api/aws/connection", headers=admin).status_code == 200
    assert client.get("/api/aws/connection", headers=admin).json()["connection"] is None
    assert put(admin).json()["connection"]["external_id"] != old
    assert client.delete("/api/aws/connection", headers=admin).status_code == 200
    assert client.delete("/api/aws/connection", headers=admin).status_code == 200  # deleting nothing is not an error


# --- who may do it ------------------------------------------------------------------------------
@pytest.mark.parametrize("method,path", [("GET", "/api/aws/connection"), ("PUT", "/api/aws/connection"),
                                         ("POST", "/api/aws/connection/test"), ("DELETE", "/api/aws/connection")])
def test_signing_in_is_required(method, path):
    assert client.request(method, path, json={}).status_code == 401


@pytest.mark.parametrize("email", ["analyst@company.com"])
def test_only_users_who_manage_settings_may_read_or_change_it(admin, configured, email):
    put(admin)  # exists, so a 403 cannot be mistaken for a 404
    h = hdr(email)
    for method, path in [("GET", "/api/aws/connection"), ("PUT", "/api/aws/connection"),
                         ("POST", "/api/aws/connection/test"), ("DELETE", "/api/aws/connection")]:
        assert client.request(method, path, headers=h, json={"role_arn": ROLE}).status_code == 403, (method, path)
    assert client.get("/api/aws/connection", headers=admin).json()["connection"]["role_arn"] == ROLE  # still there


def test_a_viewer_in_a_new_workspace_cannot_read_the_external_id(admin, configured):
    put(admin)
    client.post("/api/auth/register", json={"email": "aws-viewer@example.test", "password": PASSWORD, "name": "Viewer"})
    h = hdr("aws-viewer@example.test", PASSWORD)
    assert client.get("/api/aws/connection", headers=h).status_code == 403


# --- tenancy ------------------------------------------------------------------------------------
@pytest.fixture
def two_orgs(configured):
    if "org-aws-b" not in repo.list_org_ids():
        repo.create_org("org-aws-b", "AWS Org B")
    if repo.get_user_by_email("carol@orgb-aws.test") is None:
        repo.add_user(User(id="carol-1", email="carol@orgb-aws.test", name="Carol", role="admin", org_id="org-aws-b",
                           created_at=dt.datetime.now()), hash_password(PASSWORD))
    repo.delete_aws_connection("org-demo"); repo.delete_aws_connection("org-aws-b")
    return hdr("admin@company.com"), hdr("carol@orgb-aws.test", PASSWORD)


def test_each_organization_sees_only_its_own_connection(two_orgs):
    a, b = two_orgs
    put(a)
    assert client.get("/api/aws/connection", headers=b).json()["connection"] is None
    own = put(b, "arn:aws:iam::210987654321:role/BRole").json()["connection"]
    mine = client.get("/api/aws/connection", headers=a).json()["connection"]
    assert mine["role_arn"] == ROLE and own["role_arn"].endswith("BRole") and mine["external_id"] != own["external_id"]


def test_one_organization_cannot_test_or_delete_anothers_connection(two_orgs, sts):
    a, b = two_orgs
    put(a)
    assert client.post("/api/aws/connection/test", headers=b).status_code == 404  # B has none; A's is not reachable
    client.delete("/api/aws/connection", headers=b)
    assert client.get("/api/aws/connection", headers=a).json()["connection"]["role_arn"] == ROLE


# --- the audit trail ----------------------------------------------------------------------------
def test_saving_testing_and_removing_are_audited_without_the_external_id(admin, configured, sts):
    ext = put(admin).json()["connection"]["external_id"]
    sts.add_response("assume_role", assumed())
    client.post("/api/aws/connection/test", headers=admin)
    client.delete("/api/aws/connection", headers=admin)
    got = client.get("/api/audit", headers=admin, params={"limit": 50}).json()
    kinds = [e["action"] for e in got]
    assert {"aws.connect", "aws.test", "aws.disconnect"} <= set(kinds)
    assert ext not in str(got)
    test_event = next(e for e in got if e["action"] == "aws.test")
    assert test_event["detail"]["ok"] is True and test_event["target"] == "123456789012"
