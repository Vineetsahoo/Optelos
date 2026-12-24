"""E4 slice 2: discovery of EC2 instances, EBS volumes and RDS instances in a connected AWS account.
AWS is stubbed with botocore's Stubber (responses are checked against the real API shapes); nothing here touches a network."""
import datetime as dt

import boto3
import pytest
from botocore.stub import ANY, Stubber
from fastapi.testclient import TestClient

from app import aws, repo
from app.models import User
from app.passwords import hash_password
from main import app

client = TestClient(app, raise_server_exceptions=False)

ROLE = "arn:aws:iam::123456789012:role/OptelosReadOnly"
PASSWORD = "aws-org-password-1"
T0 = dt.datetime(2026, 3, 1, 10, 0, tzinfo=dt.timezone.utc)
ANY_QUERY = {"MetricDataQueries": ANY, "StartTime": ANY, "EndTime": ANY}


class FakeSession:
    """What aws.role_session returns: boto3-shaped, with every client stubbed. stub(service, region) queues replies."""
    def __init__(self):
        self.clients = {}

    def client(self, service, region_name):
        if (service, region_name) not in self.clients:
            c = boto3.client(service, region_name=region_name, aws_access_key_id="test", aws_secret_access_key="test")
            s = Stubber(c)
            s.activate()
            self.clients[(service, region_name)] = (c, s)
        return self.clients[(service, region_name)][0]

    def stub(self, service, region):
        self.client(service, region)
        return self.clients[(service, region)][1]


def hdr(email, password="password123"):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def connect(org_id, account="123456789012"):
    repo.save_aws_connection(org_id, f"arn:aws:iam::{account}:role/OptelosReadOnly")
    repo.record_aws_test(org_id, "connected", account, None)


@pytest.fixture
def admin():
    repo.delete_aws_connection("org-demo")
    connect("org-demo")
    drop_discovered("org-demo")
    return hdr("admin@company.com")


def drop_discovered(org_id):
    from sqlalchemy import delete
    from app import orm
    from app.db import session_scope
    with session_scope() as s:
        s.execute(delete(orm.ResourceRow).where(orm.ResourceRow.org_id == org_id, orm.ResourceRow.id.like("aws-%")))


@pytest.fixture
def aws_session(monkeypatch):
    fake = FakeSession()
    monkeypatch.setattr(aws, "role_session", lambda role_arn, external_id, org_id: fake)
    return fake


def instance(iid="i-0aaa", state="running", name="web-1", itype="m5.large", extra_tags=()):
    return {"InstanceId": iid, "InstanceType": itype, "State": {"Name": state, "Code": 16}, "LaunchTime": T0,
            "Placement": {"AvailabilityZone": "us-east-1a"},
            "Tags": [{"Key": "Name", "Value": name}, {"Key": "aws:cloudformation:stack-name", "Value": "x"}, *extra_tags]}


def volume(vid="vol-0aaa", attached=None, size=100, vtype="gp3"):
    return {"VolumeId": vid, "Size": size, "VolumeType": vtype, "State": "in-use" if attached else "available", "CreateTime": T0,
            "AvailabilityZone": "us-east-1a", "Attachments": [{"InstanceId": attached}] if attached else [], "Tags": []}


def database(name="orders-db", cls="db.m5.large"):
    return {"DBInstanceIdentifier": name, "DBInstanceClass": cls, "DBInstanceStatus": "available", "Engine": "postgres",
            "MultiAZ": True, "AllocatedStorage": 200, "InstanceCreateTime": T0}


def cpu_reply(values):
    return {"MetricDataResults": [{"Id": f"m{i}", "Label": "CPUUtilization", "Timestamps": [T0] if v is not None else [],
                                   "Values": [v] if v is not None else [], "StatusCode": "Complete"} for i, v in enumerate(values)]}


ACCOUNT = "123456789012"


def optimizer_empty(session, region="us-east-1"):
    """Compute Optimizer has no recommendations (the usual reply for an account that has not opted in is tested elsewhere)"""
    co = session.stub("compute-optimizer", region)
    co.add_response("get_ec2_instance_recommendations", {"instanceRecommendations": []}, {"accountIds": [ACCOUNT]})
    co.add_response("get_ebs_volume_recommendations", {"volumeRecommendations": []}, {"accountIds": [ACCOUNT]})


def queue(session, region="us-east-1", instances=(), volumes=(), dbs=(), cpu=None, optimizer=True):
    """Replies for one region. cpu lists the CPU average for each running instance, then each available database (None = no data)."""
    targets = sum(1 for i in instances if i["State"]["Name"] == "running") + sum(1 for d in dbs if d["DBInstanceStatus"] == "available")
    if targets:
        session.stub("cloudwatch", region).add_response("get_metric_data", cpu_reply(cpu if cpu is not None else [None] * targets), ANY_QUERY)
    session.stub("ec2", region).add_response("describe_instances", {"Reservations": [{"Instances": list(instances)}]} if instances else {"Reservations": []}, {})
    session.stub("ec2", region).add_response("describe_volumes", {"Volumes": list(volumes)}, {})
    session.stub("rds", region).add_response("describe_db_instances", {"DBInstances": list(dbs)}, {})
    if optimizer:
        optimizer_empty(session, region)


def sync(h, regions=("us-east-1",)):
    return client.post("/api/aws/sync", headers=h, json={"regions": list(regions)})


def aws_rows(h):
    return [r for r in client.get("/api/resources", headers=h, params={"provider": "aws"}).json() if r["id"].startswith("aws-")]


# --- what is found ------------------------------------------------------------------------------
def test_instances_volumes_and_databases_become_inventory(admin, aws_session):
    queue(aws_session, instances=[instance()], volumes=[volume("vol-0att", attached="i-0aaa"), volume("vol-0free")], dbs=[database()])
    r = sync(admin)
    assert r.status_code == 200, r.text
    assert r.json()["counts"] == {"ec2_instance": 1, "ebs_volume": 2, "rds_instance": 1} and r.json()["added"] == 4
    by = {x["metadata"]["aws_id"]: x for x in aws_rows(admin)}
    ec2 = by["i-0aaa"]
    assert (ec2["name"], ec2["type"], ec2["size"], ec2["status"], ec2["region"], ec2["provider"]) == ("web-1", "ec2_instance", "m5.large", "running", "us-east-1", "aws")
    assert ec2["metadata"]["availability_zone"] == "us-east-1a" and ec2["metadata"]["account_id"] == "123456789012"
    assert by["vol-0free"]["metadata"]["attached_instance_id"] is None and by["vol-0att"]["metadata"]["attached_instance_id"] == "i-0aaa"
    assert by["vol-0free"]["size"] == "100 GiB gp3" and by["vol-0free"]["status"] == "available"
    assert by["orders-db"]["type"] == "rds_instance" and by["orders-db"]["metadata"]["engine"] == "postgres"


def test_cost_and_utilization_are_marked_unknown_not_guessed(admin, aws_session):
    queue(aws_session, instances=[instance()])
    sync(admin)
    r = aws_rows(admin)[0]
    assert r["cost"] == 0 and r["utilization"] == 0
    assert r["metadata"]["cost_known"] is False and r["metadata"]["utilization_known"] is False  # later slices fill these in


def test_the_name_tag_is_the_name_and_aws_internal_tags_are_dropped(admin, aws_session):
    queue(aws_session, instances=[instance(extra_tags=[{"Key": "team", "Value": "data"}]), instance("i-0bbb", name="x")])
    sync(admin)
    web = next(r for r in aws_rows(admin) if r["metadata"]["aws_id"] == "i-0aaa")
    assert "team=data" in web["tags"] and not any(t.startswith("aws:") for t in web["tags"])


def test_a_terminated_instance_is_not_inventory(admin, aws_session):
    queue(aws_session, instances=[instance(), instance("i-0dead", state="terminated")])
    assert sync(admin).json()["counts"]["ec2_instance"] == 1


def test_an_instance_without_a_name_tag_is_named_by_its_id(admin, aws_session):
    i = instance(); i["Tags"] = []
    queue(aws_session, instances=[i])
    sync(admin)
    assert aws_rows(admin)[0]["name"] == "i-0aaa"


def test_results_on_several_pages_are_all_read(admin, aws_session):
    ec2 = aws_session.stub("ec2", "us-east-1")
    ec2.add_response("describe_instances", {"Reservations": [{"Instances": [instance("i-0p1")]}], "NextToken": "page2"}, {})
    ec2.add_response("describe_instances", {"Reservations": [{"Instances": [instance("i-0p2")]}]}, {"NextToken": "page2"})
    ec2.add_response("describe_volumes", {"Volumes": []}, {})
    aws_session.stub("rds", "us-east-1").add_response("describe_db_instances", {"DBInstances": []}, {})
    aws_session.stub("cloudwatch", "us-east-1").add_response("get_metric_data", cpu_reply([None, None]), ANY_QUERY)
    optimizer_empty(aws_session)
    assert sync(admin).json()["counts"]["ec2_instance"] == 2


# --- utilization from CloudWatch ----------------------------------------------------------------
def test_running_instances_and_available_databases_get_their_14_day_average_cpu(admin, aws_session):
    queue(aws_session, instances=[instance(), instance("i-0stop", state="stopped")], volumes=[volume()], dbs=[database()], cpu=[12.34, 55.57])
    sync(admin)
    by = {x["metadata"]["aws_id"]: x for x in aws_rows(admin)}
    assert by["i-0aaa"]["utilization"] == 12.3 and by["i-0aaa"]["metadata"]["utilization_known"] is True
    assert by["i-0aaa"]["metadata"]["utilization_days"] == 14
    assert by["orders-db"]["utilization"] == 55.6
    assert by["i-0stop"]["utilization"] == 0 and by["i-0stop"]["metadata"]["utilization_known"] is False  # not asked: it has no CPU
    assert by["vol-0aaa"]["metadata"]["utilization_known"] is False


def test_the_query_names_the_right_metric_dimension_and_window(admin, aws_session):
    aws_session.stub("ec2", "us-east-1").add_response("describe_instances", {"Reservations": [{"Instances": [instance()]}]}, {})
    aws_session.stub("ec2", "us-east-1").add_response("describe_volumes", {"Volumes": []}, {})
    aws_session.stub("rds", "us-east-1").add_response("describe_db_instances", {"DBInstances": [database()]}, {})
    cw = aws_session.stub("cloudwatch", "us-east-1")
    cw.add_response("get_metric_data", cpu_reply([1.0, 2.0]), {"MetricDataQueries": [
        {"Id": "m0", "MetricStat": {"Metric": {"Namespace": "AWS/EC2", "MetricName": "CPUUtilization", "Dimensions": [{"Name": "InstanceId", "Value": "i-0aaa"}]},
                                    "Period": 14 * 86400, "Stat": "Average"}, "ReturnData": True},
        {"Id": "m1", "MetricStat": {"Metric": {"Namespace": "AWS/RDS", "MetricName": "CPUUtilization", "Dimensions": [{"Name": "DBInstanceIdentifier", "Value": "orders-db"}]},
                                    "Period": 14 * 86400, "Stat": "Average"}, "ReturnData": True}],
        "StartTime": ANY, "EndTime": ANY})
    optimizer_empty(aws_session)
    assert sync(admin).status_code == 200


def test_a_resource_with_no_datapoints_stays_unknown_not_zero_percent(admin, aws_session):
    queue(aws_session, instances=[instance()], cpu=[None])
    sync(admin)
    r = aws_rows(admin)[0]
    assert r["utilization"] == 0 and r["metadata"]["utilization_known"] is False


def test_more_than_500_resources_are_queried_in_batches(admin, aws_session):
    many = [instance(f"i-{n:06d}") for n in range(501)]
    session = aws_session
    session.stub("ec2", "us-east-1").add_response("describe_instances", {"Reservations": [{"Instances": many}]}, {})
    session.stub("ec2", "us-east-1").add_response("describe_volumes", {"Volumes": []}, {})
    session.stub("rds", "us-east-1").add_response("describe_db_instances", {"DBInstances": []}, {})
    cw = session.stub("cloudwatch", "us-east-1")
    cw.add_response("get_metric_data", cpu_reply([10.0] * 500), ANY_QUERY)
    cw.add_response("get_metric_data", cpu_reply([99.0]), ANY_QUERY)
    optimizer_empty(session)
    assert sync(admin).status_code == 200
    util = sorted(r["utilization"] for r in aws_rows(admin))
    assert util[-1] == 99.0 and util.count(10.0) == 500  # the 501st resource is the one in the second batch


def test_a_refused_cloudwatch_changes_nothing(admin, aws_session):
    queue(aws_session, instances=[instance()], cpu=[5.0])
    sync(admin)
    aws_session.stub("ec2", "us-east-1").add_response("describe_instances", {"Reservations": [{"Instances": [instance("i-0new")]}]}, {})
    aws_session.stub("ec2", "us-east-1").add_response("describe_volumes", {"Volumes": []}, {})
    aws_session.stub("rds", "us-east-1").add_response("describe_db_instances", {"DBInstances": []}, {})
    aws_session.stub("cloudwatch", "us-east-1").add_client_error("get_metric_data", "AccessDenied", "not authorized to perform cloudwatch:GetMetricData")
    r = sync(admin)
    assert r.status_code == 502 and "CloudWatch" in r.json()["detail"] and "not authorized" not in r.text
    assert [x["metadata"]["aws_id"] for x in aws_rows(admin)] == ["i-0aaa"]


# --- repeating a sync ---------------------------------------------------------------------------
def test_a_second_sync_updates_what_changed_and_removes_what_is_gone(admin, aws_session):
    queue(aws_session, instances=[instance(), instance("i-0gone")], volumes=[volume()])
    sync(admin)
    queue(aws_session, instances=[instance(state="stopped")], volumes=[volume()])
    r = sync(admin).json()
    assert (r["added"], r["updated"], r["removed"]) == (0, 2, 1)
    got = {x["metadata"]["aws_id"]: x for x in aws_rows(admin)}
    assert set(got) == {"i-0aaa", "vol-0aaa"} and got["i-0aaa"]["status"] == "stopped"
    assert len(aws_rows(admin)) == 2  # no duplicate rows


def test_syncing_never_touches_the_sample_resources(admin, aws_session):
    before = {r["id"] for r in client.get("/api/resources", headers=admin).json() if not r["id"].startswith("aws-")}
    queue(aws_session, instances=[instance()])
    sync(admin)
    queue(aws_session)
    sync(admin)
    after = {r["id"] for r in client.get("/api/resources", headers=admin).json() if not r["id"].startswith("aws-")}
    assert before == after and before


def test_a_sync_of_one_region_leaves_the_other_regions_rows_alone(admin, aws_session):
    queue(aws_session, "us-east-1", instances=[instance()])
    queue(aws_session, "eu-west-1", instances=[instance("i-0eu")])
    sync(admin, ["us-east-1", "eu-west-1"])
    queue(aws_session, "eu-west-1")  # eu-west-1 is now empty; us-east-1 is not synced again
    r = sync(admin, ["eu-west-1"]).json()
    assert r["removed"] == 1
    assert [x["metadata"]["aws_id"] for x in aws_rows(admin)] == ["i-0aaa"]


def test_a_failed_listing_changes_nothing(admin, aws_session):
    queue(aws_session, instances=[instance()])
    sync(admin)
    aws_session.stub("ec2", "us-east-1").add_response("describe_instances", {"Reservations": []}, {})
    aws_session.stub("ec2", "us-east-1").add_response("describe_volumes", {"Volumes": []}, {})
    aws_session.stub("rds", "us-east-1").add_client_error("describe_db_instances", "AccessDenied", "not authorized to perform rds:DescribeDBInstances")
    r = sync(admin)
    assert r.status_code == 502 and "RDS" in r.json()["detail"] and "policy" in r.json()["detail"]
    assert "not authorized" not in r.text
    assert [x["metadata"]["aws_id"] for x in aws_rows(admin)] == ["i-0aaa"]  # the empty EC2 reply was not applied


# --- the connection must be good ----------------------------------------------------------------
def test_syncing_without_a_connection_is_a_404(admin):
    repo.delete_aws_connection("org-demo")
    assert sync(admin).status_code == 404


@pytest.mark.parametrize("status", ["pending", "failed"])
def test_syncing_needs_a_connection_that_passed_its_test(admin, status):
    repo.record_aws_test("org-demo", status, None, "x")
    r = sync(admin)
    assert r.status_code == 409 and "Test the connection" in r.json()["detail"]


def test_an_assume_role_failure_at_sync_time_is_reported_and_marks_the_connection_failed(admin, monkeypatch):
    from botocore.exceptions import ClientError

    def deny(*a, **k):
        raise ClientError({"Error": {"Code": "AccessDenied", "Message": "nope"}}, "AssumeRole")
    monkeypatch.setattr(aws, "role_session", deny)
    r = sync(admin)
    assert r.status_code == 502 and "AWS refused the role" in r.json()["detail"]
    assert client.get("/api/aws/connection", headers=admin).json()["connection"]["status"] == "failed"


# --- input and permissions ----------------------------------------------------------------------
@pytest.mark.parametrize("body", [{}, {"regions": []}, {"regions": ["us-east-1"] * 6}, {"regions": ["not a region"]},
                                  {"regions": ["us-east-1;rm"]}, {"regions": [1]}, {"regions": ["us-east-1"], "access_key": "AKIA" + "X" * 16}])
def test_regions_must_be_one_to_five_real_looking_region_names(admin, body):
    assert client.post("/api/aws/sync", headers=admin, json=body).status_code == 422


def test_the_same_region_twice_is_read_once(admin, aws_session):
    queue(aws_session, instances=[instance()])
    assert sync(admin, ["us-east-1", "us-east-1"]).json()["regions"] == ["us-east-1"]


def test_signing_in_is_required():
    assert client.post("/api/aws/sync", json={"regions": ["us-east-1"]}).status_code == 401


def test_only_users_who_manage_settings_may_sync(admin):
    assert sync(hdr("analyst@company.com")).status_code == 403


# --- tenancy ------------------------------------------------------------------------------------
def second_org_admin():
    if "org-aws-b" not in repo.list_org_ids():
        repo.create_org("org-aws-b", "AWS Org B")
    if repo.get_user_by_email("carol@orgb-aws.test") is None:
        repo.add_user(User(id="carol-1", email="carol@orgb-aws.test", name="Carol", role="admin", org_id="org-aws-b",
                           created_at=dt.datetime.now()), hash_password(PASSWORD))
    return hdr("carol@orgb-aws.test", PASSWORD)


def test_two_organizations_that_reach_the_same_account_do_not_overwrite_each_other(admin, aws_session):
    b = second_org_admin()
    repo.delete_aws_connection("org-aws-b"); connect("org-aws-b")
    drop_discovered("org-aws-b")
    queue(aws_session, instances=[instance(name="a-name")])
    sync(admin)
    queue(aws_session, instances=[instance(name="b-name")])
    assert sync(b).status_code == 200
    assert [r["name"] for r in aws_rows(admin)] == ["a-name"]
    assert [r["name"] for r in aws_rows(b)] == ["b-name"]
    queue(aws_session)  # org B's account empties out: only B's rows go
    sync(b)
    assert [r["name"] for r in aws_rows(admin)] == ["a-name"] and aws_rows(b) == []


# --- audit --------------------------------------------------------------------------------------
def test_a_sync_is_audited_with_counts_and_regions(admin, aws_session):
    queue(aws_session, instances=[instance()])
    sync(admin)
    e = next(e for e in client.get("/api/audit", headers=admin, params={"limit": 20}).json() if e["action"] == "aws.sync")
    assert e["target"] == "123456789012" and e["detail"]["regions"] == ["us-east-1"] and e["detail"]["counts"]["ec2_instance"] == 1
