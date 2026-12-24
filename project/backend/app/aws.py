"""Reaching a customer's AWS account: the role they create, and the STS call that proves it works.
The server's own AWS credentials come from the environment (the SDK's usual chain) and are never stored by the app."""
import hashlib
import os
import re
from datetime import datetime, timedelta, timezone

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.models import CloudResource

NOT_CONFIGURED = "AWS access is not configured on this server"
REFUSED = "AWS refused the role. Check the role ARN, and that its trust policy lists this external ID and the Optelos principal."
ROLE_ARN_RE = re.compile(r"^arn:aws:iam::\d{12}:role/[\w+=,.@/-]{1,512}$")


def principal_arn() -> str | None:
    """The identity customers trust. Not a secret; unset means this server cannot call AWS."""
    return os.getenv("OPTELOS_AWS_PRINCIPAL_ARN") or None


def sts_client():
    return boto3.client("sts", region_name=os.getenv("AWS_REGION", "us-east-1"),
                        config=Config(connect_timeout=5, read_timeout=10, retries={"max_attempts": 2}))


def assume_role(role_arn: str, external_id: str, org_id: str) -> dict:
    return sts_client().assume_role(RoleArn=role_arn, RoleSessionName=f"optelos-{org_id}"[:64], ExternalId=external_id, DurationSeconds=900)


def role_session(role_arn: str, external_id: str, org_id: str) -> boto3.Session:
    """A session holding the temporary credentials of the customer's role. They live only in this object."""
    c = assume_role(role_arn, external_id, org_id)["Credentials"]
    return boto3.Session(aws_access_key_id=c["AccessKeyId"], aws_secret_access_key=c["SecretAccessKey"], aws_session_token=c["SessionToken"])


class DiscoveryError(Exception):
    def __init__(self, service: str, hint: str = ""):
        self.service, self.hint = service, hint


class AwsDataError(Exception):
    """AWS answered, but not with something the app can use. The message is safe to show."""


def fetch_costs(session, today) -> dict:
    """Unblended cost by service for the 30 days before `today` (UTC date), summed across calendar months. One Cost
    Explorer request per page, and each request is billed, so callers cache the result."""
    window = {"Start": (today - timedelta(days=30)).isoformat(), "End": today.isoformat()}
    ce, totals, units, token = session.client("ce", region_name="us-east-1"), {}, set(), None
    try:
        while True:
            kw = {"TimePeriod": window, "Granularity": "MONTHLY", "Metrics": ["UnblendedCost"], "GroupBy": [{"Type": "DIMENSION", "Key": "SERVICE"}]}
            page = ce.get_cost_and_usage(**kw, **({"NextPageToken": token} if token else {}))
            for period in page["ResultsByTime"]:
                for g in period["Groups"]:
                    m = g["Metrics"]["UnblendedCost"]
                    units.add(m["Unit"])
                    totals[g["Keys"][0]] = totals.get(g["Keys"][0], 0.0) + float(m["Amount"])
            token = page.get("NextPageToken")
            if not token:
                break
    except ClientError:
        raise DiscoveryError("Cost Explorer", " Also check that Cost Explorer is turned on in the account.")
    if len(units) > 1:
        raise AwsDataError("This account is billed in more than one currency, which Optelos cannot add together yet.")
    rows = sorted(({"service": k, "amount": round(v, 2)} for k, v in totals.items() if round(v, 2) != 0), key=lambda r: (-r["amount"], r["service"]))
    return {"period_start": window["Start"], "period_end": window["End"], "currency": next(iter(units), "USD"),
            "total": round(sum(r["amount"] for r in rows), 2), "by_service": rows}


def _naive_utc(d: datetime) -> datetime:
    return d.astimezone(timezone.utc).replace(tzinfo=None) if d.tzinfo else d


def _tags(raw) -> tuple[str | None, list[str]]:
    kv = [(t["Key"], t.get("Value", "")) for t in raw or [] if not t["Key"].startswith("aws:")]
    name = next((v for k, v in kv if k == "Name" and v), None)
    return name, [f"{k}={v}"[:128] for k, v in kv if k != "Name"][:20]


def _paged(client, op: str, key: str, service: str):
    try:
        for page in client.get_paginator(op).paginate():
            yield from page[key]
    except ClientError:
        raise DiscoveryError(service)


UTILIZATION_DAYS = 14
_METRIC_BATCH = 500  # GetMetricData accepts at most 500 queries a call


def _fill_cpu(cw, targets: list, now: datetime) -> None:
    """Sets utilization to the 14-day average CPU for each (resource, namespace, dimension, id). A resource with no
    datapoints (stopped, brand new) stays unknown."""
    for start in range(0, len(targets), _METRIC_BATCH):
        batch = targets[start:start + _METRIC_BATCH]
        queries = [{"Id": f"m{i}", "MetricStat": {"Metric": {"Namespace": ns, "MetricName": "CPUUtilization",
                                                             "Dimensions": [{"Name": dim, "Value": rid}]},
                                                  "Period": UTILIZATION_DAYS * 86400, "Stat": "Average"}, "ReturnData": True}
                   for i, (_, ns, dim, rid) in enumerate(batch)]
        values: dict[str, list[float]] = {}
        try:
            for page in cw.get_paginator("get_metric_data").paginate(MetricDataQueries=queries, StartTime=now - timedelta(days=UTILIZATION_DAYS),
                                                                     EndTime=now):
                for r in page["MetricDataResults"]:
                    values.setdefault(r["Id"], []).extend(r["Values"])
        except ClientError:
            raise DiscoveryError("CloudWatch")
        for i, (res, *_rest) in enumerate(batch):
            if values.get(f"m{i}"):
                res.utilization = round(sum(values[f"m{i}"]) / len(values[f"m{i}"]), 1)
                res.metadata["utilization_known"] = True
                res.metadata["utilization_days"] = UTILIZATION_DAYS


_OPTIMIZER_NOTES = {
    "not_enabled": "Compute Optimizer is not turned on in this account or region, so there are no right-sizing findings.",
    "no_access": "The role has no Compute Optimizer permission. Add compute-optimizer:GetEC2InstanceRecommendations and compute-optimizer:GetEBSVolumeRecommendations.",
    "error": "Compute Optimizer returned an error. Findings were skipped; try the next sync.",
}


def _optimizer_meta(finding: str, option: dict | None, lookback, recommended: str | None, idle=None) -> dict:
    sav = (option or {}).get("savingsOpportunity") or {}
    est = sav.get("estimatedMonthlySavings") or {}
    return {"source": "aws-compute-optimizer", "finding": finding, "recommended": recommended,
            "performance_risk": (option or {}).get("performanceRisk"), "estimated_monthly_savings": est.get("value"),
            "currency": est.get("currency"), "savings_percent": sav.get("savingsOpportunityPercentage"),
            "lookback_days": int(lookback) if lookback else None, "idle": None if idle is None else idle == "True"}


def _best(options: list) -> dict | None:
    return min(options, key=lambda o: o.get("rank", 99)) if options else None


def _tokens(call, key: str, **kw):
    token = None
    while True:
        page = call(**kw, **({"nextToken": token} if token else {}))
        yield from page[key]
        token = page.get("nextToken")
        if not token:
            return


def _apply_optimizer(session, region: str, local: dict, account_id: str) -> tuple[str, int]:
    """Attaches Compute Optimizer findings to the instances and volumes found in this region. Returns (status, count). Never
    raises for an AWS refusal: these are extras, and the sync summary reports what happened."""
    co, n = session.client("compute-optimizer", region_name=region), 0
    try:
        for r in _tokens(co.get_ec2_instance_recommendations, "instanceRecommendations", accountIds=[account_id]):
            res = local.get(r["instanceArn"].rsplit("/", 1)[-1])
            if res is not None:
                opt = _best(r.get("recommendationOptions", []))
                res.metadata["compute_optimizer"] = _optimizer_meta(r.get("finding"), opt, r.get("lookBackPeriodInDays"),
                                                                    opt and opt.get("instanceType"), r.get("idle"))
                n += 1
        for r in _tokens(co.get_ebs_volume_recommendations, "volumeRecommendations", accountIds=[account_id]):
            res = local.get(r["volumeArn"].rsplit("/", 1)[-1])
            if res is not None:
                opt = _best(r.get("volumeRecommendationOptions", []))
                cfg = (opt or {}).get("configuration") or {}
                better = f"{cfg['volumeType']} {cfg['volumeSize']} GiB" if cfg.get("volumeType") and cfg.get("volumeSize") else None
                res.metadata["compute_optimizer"] = _optimizer_meta(r.get("finding"), opt, r.get("lookBackPeriodInDays"), better)
                n += 1
    except ClientError as e:
        code = e.response["Error"]["Code"]
        return ("not_enabled" if code == "OptInRequiredException" else
                "no_access" if code in ("AccessDenied", "AccessDeniedException", "UnauthorizedOperation") else "error"), n
    return "ok", n


def discover(session, regions: list[str], account_id: str, org_id: str) -> tuple[list[CloudResource], dict]:
    """Lists EC2 instances, EBS volumes and RDS instances. Cost and utilization are not known yet (later slices read Cost
    Explorer), so cost is 0 and flagged in the metadata rather than guessed. Utilization is the 14-day average CPU from
    CloudWatch for running instances and databases, and stays unknown where there is no data. Compute Optimizer findings are
    attached when available. Returns (resources, {"compute_optimizer": summary}). Raises DiscoveryError."""
    now, out, optimizer = datetime.now(), [], {}

    def add(rid, region, name, kind, size, status, created, tags, meta):
        # the row id mixes in the organization, so two organizations reaching one account never share a row
        key = hashlib.sha256(f"{org_id}|{account_id}|{region}|{rid}".encode()).hexdigest()[:24]
        out.append(CloudResource(id=f"aws-{key}", name=name or rid, type=kind, provider="aws", region=region, size=size, cost=0.0,
                                 utilization=0.0, status=status, tags=tags, created_at=_naive_utc(created), last_modified=now,
                                 metadata={**meta, "source": "aws", "aws_id": rid, "account_id": account_id,
                                           "cost_known": False, "utilization_known": False}))

    for region in regions:
        ec2, rds = session.client("ec2", region_name=region), session.client("rds", region_name=region)
        targets = []
        for res in _paged(ec2, "describe_instances", "Reservations", "EC2"):
            for i in res["Instances"]:
                if i["State"]["Name"] == "terminated":
                    continue
                name, tags = _tags(i.get("Tags"))
                add(i["InstanceId"], region, name, "ec2_instance", i["InstanceType"], i["State"]["Name"], i["LaunchTime"], tags,
                    {"instance_type": i["InstanceType"], "availability_zone": i["Placement"]["AvailabilityZone"]})
                if i["State"]["Name"] == "running":
                    targets.append((out[-1], "AWS/EC2", "InstanceId", i["InstanceId"]))
        for v in _paged(ec2, "describe_volumes", "Volumes", "EC2"):
            name, tags = _tags(v.get("Tags"))
            att = next((a["InstanceId"] for a in v.get("Attachments", []) if a.get("InstanceId")), None)
            add(v["VolumeId"], region, name, "ebs_volume", f"{v['Size']} GiB {v['VolumeType']}", v["State"], v["CreateTime"], tags,
                {"attached_instance_id": att, "availability_zone": v["AvailabilityZone"], "size_gib": v["Size"], "volume_type": v["VolumeType"]})
        for d in _paged(rds, "describe_db_instances", "DBInstances", "RDS"):
            add(d["DBInstanceIdentifier"], region, d["DBInstanceIdentifier"], "rds_instance", d["DBInstanceClass"], d["DBInstanceStatus"],
                d["InstanceCreateTime"], [], {"engine": d["Engine"], "multi_az": d.get("MultiAZ", False), "allocated_gib": d.get("AllocatedStorage")})
            if d["DBInstanceStatus"] == "available":
                targets.append((out[-1], "AWS/RDS", "DBInstanceIdentifier", d["DBInstanceIdentifier"]))
        if targets:
            _fill_cpu(session.client("cloudwatch", region_name=region), targets, now)
        optimizer[region] = _apply_optimizer(session, region, {r.metadata["aws_id"]: r for r in out if r.region == region and r.type != "rds_instance"}, account_id)
    bad = next((s for s, _ in optimizer.values() if s != "ok"), "ok")
    return out, {"compute_optimizer": {"status": bad, "message": _OPTIMIZER_NOTES.get(bad), "regions": {r: s for r, (s, _) in optimizer.items()},
                                      "recommendations": sum(n for _, n in optimizer.values())}}


def role_template(principal: str, external_id: str) -> str:
    """A CloudFormation template for a read-only role. Every action is a Describe, Get or List call."""
    return f"""AWSTemplateFormatVersion: "2010-09-09"
Description: Read-only role for Optelos. Nothing in it can change or delete a resource.
Resources:
  OptelosReadOnly:
    Type: AWS::IAM::Role
    Properties:
      RoleName: OptelosReadOnly
      MaxSessionDuration: 3600
      AssumeRolePolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Principal:
              AWS: "{principal}"
            Action: sts:AssumeRole
            Condition:
              StringEquals:
                sts:ExternalId: "{external_id}"
      Policies:
        - PolicyName: OptelosReadOnly
          PolicyDocument:
            Version: "2012-10-17"
            Statement:
              - Effect: Allow
                Action:
                  - ec2:DescribeInstances
                  - ec2:DescribeVolumes
                  - ec2:DescribeSnapshots
                  - rds:DescribeDBInstances
                  - cloudwatch:GetMetricData
                  - cloudwatch:ListMetrics
                  - ce:GetCostAndUsage
                  - compute-optimizer:GetEC2InstanceRecommendations
                  - compute-optimizer:GetEBSVolumeRecommendations
                  - tag:GetResources
                Resource: "*"
Outputs:
  RoleArn:
    Value: !GetAtt OptelosReadOnly.Arn
"""
