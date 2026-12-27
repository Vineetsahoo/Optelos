"""E5: turns an organization's resources into cost recommendations. Pure functions: nothing here reads the database or AWS.

Every saving is an estimate. A resource that reports its own monthly cost uses that; AWS discovery cannot report a cost
per resource, so for those the saving comes from the list prices below. The table is us-east-1, on-demand, Linux (or
single-AZ MySQL, PostgreSQL and MariaDB for RDS) and is dated, so a reader can see how old the numbers are.

shortcut: prices are a hand-kept table of common types (unverified against the AWS price list API); a type missing from it
gets no recommendation instead of a guess. Upgrade to the Price List API when real accounts show which types matter."""
import hashlib
from datetime import datetime, timedelta
from typing import Optional

from app.models import AIRecommendation, CloudResource, Evidence

PRICES_AS_OF = "2026-12-25"
PRICE_REGION = "us-east-1"
HOURS = 730

# USD per hour
EC2 = {"t3.nano": .0052, "t3.micro": .0104, "t3.small": .0208, "t3.medium": .0416, "t3.large": .0832, "t3.xlarge": .1664, "t3.2xlarge": .3328,
       "m5.large": .096, "m5.xlarge": .192, "m5.2xlarge": .384, "m5.4xlarge": .768,
       "c5.large": .085, "c5.xlarge": .17, "c5.2xlarge": .34,
       "r5.large": .126, "r5.xlarge": .252, "r5.2xlarge": .504}
RDS = {"db.t3.micro": .017, "db.t3.small": .034, "db.t3.medium": .068, "db.t3.large": .136,
       "db.m5.large": .171, "db.m5.xlarge": .342, "db.m5.2xlarge": .684,
       "db.r5.large": .24, "db.r5.xlarge": .48}
RDS_ENGINES = {"mysql", "postgres", "mariadb"}
# USD per GiB-month
EBS = {"gp3": .08, "gp2": .10, "io1": .125, "io2": .125, "st1": .045, "sc1": .015, "standard": .05}
LADDER = ["nano", "micro", "small", "medium", "large", "xlarge", "2xlarge", "4xlarge"]

IDLE_CPU, OVERSIZED_CPU, LOW_DB_CPU, MIN_VOLUME_AGE_DAYS = 5.0, 30.0, 10.0, 7


def _reports_cost(r: CloudResource) -> bool:
    return r.metadata.get("cost_known") is not False and r.cost > 0


def _table_price(r: CloudResource) -> Optional[float]:
    """Monthly list price from the table, or None when the type is not in it"""
    if r.type == "ec2_instance":
        hourly = EC2.get(r.size)
        return hourly and hourly * HOURS
    if r.type == "rds_instance":
        hourly = RDS.get(r.size)
        if not hourly or str(r.metadata.get("engine", "")).lower() not in RDS_ENGINES:
            return None
        return hourly * HOURS * (2 if r.metadata.get("multi_az") else 1)
    if r.type == "ebs_volume":
        rate, gib = EBS.get(str(r.metadata.get("volume_type"))), r.metadata.get("size_gib")
        return rate * gib if rate and gib else None
    return None


def monthly_price(r: CloudResource) -> Optional[float]:
    return r.cost if _reports_cost(r) else _table_price(r)


def _smaller(size: str) -> Optional[str]:
    """The next size down in the same family, only if the price table has it"""
    family, _, step = size.rpartition(".")
    if step not in LADDER or LADDER.index(step) == 0:
        return None
    nxt = f"{family}.{LADDER[LADDER.index(step) - 1]}"
    return nxt if nxt in EC2 or nxt in RDS else None


def _step_down_saving(r: CloudResource) -> Optional[tuple[str, float]]:
    smaller, table = _smaller(r.size), EC2 if r.type == "ec2_instance" else RDS
    cur, price = table.get(r.size), monthly_price(r)
    if not smaller or not cur or price is None:
        return None
    return smaller, price * (1 - table[smaller] / cur)


def _basis(r: CloudResource) -> str:
    if _reports_cost(r):
        return "The saving uses the monthly cost reported for this resource."
    note = f"Saving is an estimate: AWS list price in {PRICE_REGION}, on-demand, from a price table dated {PRICES_AS_OF}."
    if r.region != PRICE_REGION:
        note += f" Prices for {r.region} are not in the table, so the {PRICE_REGION} price is used and the real saving may differ."
    return note


def _confidence(r: CloudResource, base: int, optimizer_agrees: bool) -> float:
    c = base + (15 if optimizer_agrees else 0) - (10 if not _reports_cost(r) and r.region != PRICE_REGION else 0)
    return float(max(1, min(95, c)))


def _priority(impact: float) -> str:
    return "critical" if impact >= 1000 else "high" if impact >= 100 else "medium" if impact >= 25 else "low"


def _price_source(r: CloudResource) -> str:
    if _reports_cost(r):
        return "Monthly cost reported for this resource"
    source = f"AWS on-demand list price, {PRICE_REGION}, table dated {PRICES_AS_OF}"
    return source if r.region == PRICE_REGION else f"{source} (the resource is in {r.region})"


def _rec(org_id: str, rule: str, r: CloudResource, *, measured: tuple[str, str, str, str], **kw) -> AIRecommendation:
    key = hashlib.sha256(f"{org_id}|{rule}|{r.id}".encode()).hexdigest()[:24]
    impact = round(kw.pop("impact"), 2)
    metric, value, threshold, window = measured
    before = round(monthly_price(r), 2)
    proof = Evidence(metric=metric, value=value, rule=threshold, window=window, price_source=_price_source(r),
                     monthly_before=before, monthly_after=round(before - impact, 2))
    return AIRecommendation(id=f"rec-auto-{key}", impact=impact, evidence=proof, priority=_priority(impact), resource_ids=[r.id],
                            reasoning=kw.pop("evidence") + " " + _basis(r), created_at=datetime.now(), **kw)


def _cpu(r: CloudResource) -> Optional[float]:
    return None if r.metadata.get("utilization_known") is False else r.utilization


def _window(r: CloudResource) -> str:
    return " over 14 days" if r.metadata.get("source") == "aws" else ""


def _cpu_window(r: CloudResource) -> str:
    return "14 days" if r.metadata.get("source") == "aws" else "Not recorded"


def _finding(r: CloudResource) -> str:
    return str((r.metadata.get("compute_optimizer") or {}).get("finding") or "").casefold()


def _instance(org_id: str, r: CloudResource) -> Optional[AIRecommendation]:
    cpu, price = _cpu(r), monthly_price(r)
    if r.status != "running" or cpu is None or price is None or _finding(r) == "optimized":
        return None
    opt = r.metadata.get("compute_optimizer") or {}
    evidence = f"Average CPU {cpu:.1f}%{_window(r)} on {r.size}."
    if cpu < IDLE_CPU:
        return _rec(org_id, "idle-instance", r, measured=("Average CPU", f"{cpu:.1f}%", f"Idle: under {IDLE_CPU:.0f}%", _cpu_window(r)), impact=price, title=f"Stop idle instance {r.name}", category="compute",
                    description=f"{r.name} ({r.size}, {r.region}) is nearly idle. Stopping it would save an estimated ${price:,.2f} a month.",
                    evidence=evidence, confidence=_confidence(r, 75, opt.get("idle") is True),
                    risks=["Check that nothing depends on it: batch hosts and standby servers can look idle",
                           "Its volumes keep costing money after it stops"],
                    estimated_time_hours=0.5, playbook_template="stop-idle-instance.yml")
    step = _step_down_saving(r) if cpu < OVERSIZED_CPU else None
    if step:
        smaller, saving = step
        return _rec(org_id, "oversized-instance", r, measured=("Average CPU", f"{cpu:.1f}%", f"Oversized: under {OVERSIZED_CPU:.0f}%", _cpu_window(r)), impact=saving, title=f"Resize {r.name} to {smaller}", category="compute",
                    description=f"{r.name} ({r.size}, {r.region}) uses a small share of its CPU. Moving to {smaller} would save an estimated ${saving:,.2f} a month.",
                    evidence=evidence, confidence=_confidence(r, 60, _finding(r) in ("overprovisioned", "notoptimized")),
                    risks=["Average CPU hides short peaks; check the maximum before resizing", "Resizing needs a stop and a start"],
                    estimated_time_hours=1.0, playbook_template="downsize-instance.yml")
    return None


def _volume(org_id: str, r: CloudResource) -> Optional[AIRecommendation]:
    price = monthly_price(r)
    if r.status != "available" or price is None or r.created_at > datetime.now() - timedelta(days=MIN_VOLUME_AGE_DAYS):
        return None
    age = (datetime.now() - r.created_at).days
    measured = ("Attachment", "Not attached", f"Unattached for more than {MIN_VOLUME_AGE_DAYS} days", f"Volume created {age} days ago")
    return _rec(org_id, "unattached-volume", r, measured=measured, impact=price, title=f"Remove unattached volume {r.name}", category="storage",
                description=f"{r.name} ({r.size}, {r.region}) is not attached to any instance. Removing it would save an estimated ${price:,.2f} a month.",
                evidence=f"Volume state is available (not attached) and it is older than {MIN_VOLUME_AGE_DAYS} days.", confidence=_confidence(r, 90, False),
                risks=["Take a snapshot first: deleting a volume cannot be undone", "A restore or failover process may expect it"],
                estimated_time_hours=0.25, playbook_template="cleanup-unused-volumes.yml")


def _database(org_id: str, r: CloudResource) -> Optional[AIRecommendation]:
    cpu, step = _cpu(r), _step_down_saving(r)
    if r.status != "available" or cpu is None or cpu >= LOW_DB_CPU or not step:
        return None
    smaller, saving = step
    return _rec(org_id, "low-use-database", r, measured=("Average CPU", f"{cpu:.1f}%", f"Low use: under {LOW_DB_CPU:.0f}%", _cpu_window(r)), impact=saving, title=f"Resize database {r.name} to {smaller}", category="database",
                description=f"{r.name} ({r.size}, {r.region}) uses little CPU. Moving to {smaller} would save an estimated ${saving:,.2f} a month.",
                evidence=f"Average CPU {cpu:.1f}%{_window(r)} on {r.size}.", confidence=_confidence(r, 55, False),
                risks=["Memory and connection limits were not checked, only CPU", "Resizing causes a short outage unless the database is Multi-AZ"],
                estimated_time_hours=2.0, playbook_template="downsize-database.yml")


_RULES = {"ec2_instance": _instance, "ebs_volume": _volume, "rds_instance": _database}


def evaluate(resources: list[CloudResource], org_id: str = "") -> list[AIRecommendation]:
    """At most one recommendation per resource, largest saving first. Ids depend only on organization, rule and resource,
    so running this twice gives the same ids."""
    out = [rec for r in resources if r.provider == "aws" and r.type in _RULES for rec in [_RULES[r.type](org_id, r)] if rec]
    return sorted(out, key=lambda x: (-x.impact, x.id))
