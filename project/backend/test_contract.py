"""The frontend's response types (src/services/apiTypes.ts) against what the API really sends. Each interface there is
compared with a live response, field names and JSON types both, so renaming or retyping a field fails here."""
import json
import re
from pathlib import Path

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)
SOURCE = (Path(__file__).parent.parent / "src" / "services" / "apiTypes.ts").read_text()
# one field per line, no inline object types: that is all this reads
TYPES = {name: dict(re.findall(r"^  (\w+)\??: (.+);$", body, re.M))
         for name, body in re.findall(r"^export interface (\w+) \{\n(.*?)\n\}", SOURCE, re.M | re.S)}
ALIASES = {name: " ".join(body.split()).lstrip("| ") for name, body in re.findall(  # string unions such as UserRole
    r"^export type (\w+) =([^;]+);", (Path(__file__).parent.parent / "src" / "types" / "index.ts").read_text(), re.M)}
checked = set()


def fits(value, ts: str) -> bool:
    ts = ALIASES.get(ts, ts)
    if ts.endswith(" | null"):
        return value is None or fits(value, ts[: -len(" | null")])
    if ts.endswith("[]"):
        return isinstance(value, list) and all(fits(v, ts[:-2]) for v in value)
    record = re.fullmatch(r"Record<string, (\w+)>", ts)
    if record:
        return isinstance(value, dict) and all(fits(v, record[1]) for v in value.values())
    if ts in TYPES:
        matches(value, ts)
        return True
    if ts.startswith("'"):
        return value in re.findall(r"'(\w+)'", ts)
    kinds = {"string": str, "number": (int, float), "boolean": bool, "unknown": object}
    return isinstance(value, kinds[ts]) and not (ts == "number" and isinstance(value, bool))


def matches(body, name: str):
    fields = TYPES[name]
    assert isinstance(body, dict), f"{name}: got {body!r}"
    assert set(body) == set(fields), f"{name}: server sends {sorted(body)}, type says {sorted(fields)}"
    for key, ts in fields.items():
        assert fits(body[key], ts), f"{name}.{key}: {json.dumps(body[key])} is not {ts}"
    checked.add(name)


def call(method: str, path: str, **kw):
    r = client.request(method, "/api" + path, **kw)
    assert r.status_code == 200, f"{method} {path}: {r.status_code} {r.text}"
    return r.json()


def each(rows, name: str):
    assert rows, f"no {name} rows to check"
    for row in rows:
        matches(row, name)


def test_the_frontend_types_match_the_responses():
    token = call("POST", "/auth/login", json={"email": "admin@company.com", "password": "password123"})
    matches(token, "LoginResult")
    client.headers["Authorization"] = f"Bearer {token['access_token']}"
    client.cookies.clear()
    matches(call("POST", "/auth/register", json={"email": "contract@example.com", "name": "Contract", "password": "a-long-password"}), "BackendUser")
    matches(call("GET", "/auth/me"), "BackendUser")

    each(call("GET", "/resources"), "Resource")
    matches(call("POST", "/resources/sync"), "SyncResult")

    recs = call("GET", "/recommendations")
    each(recs, "Recommendation")
    pending = next(r for r in recs if r["status"] == "pending")
    dry = call("POST", f"/recommendations/{pending['id']}/dry-run")
    matches(dry, "DryRun")
    applied = call("POST", f"/recommendations/{pending['id']}/apply", json={"dry_run_id": dry["id"]})
    matches(applied, "ApplyResult")
    matches(call("POST", "/recommendations/generate"), "GenerateResult")
    each([r for r in call("GET", "/recommendations") if r["evidence"]], "Recommendation")

    each(call("GET", "/executions"), "Execution")
    matches(call("GET", f"/executions/{applied['execution_id']}"), "Execution")

    alerts = call("GET", "/alerts")
    each(alerts, "Alert")
    matches(call("POST", f"/alerts/{alerts[0]['id']}/acknowledge"), "Message")
    matches(call("POST", f"/alerts/{alerts[0]['id']}/resolve"), "Message")

    matches(call("GET", "/dashboard/overview"), "Overview")
    each(call("GET", "/analytics/cost-metrics?days=3"), "CostMetric")
    each(call("GET", "/analytics/cost-breakdown"), "CostShare")
    matches(call("GET", "/analytics/optimization-impact"), "OptimizationImpact")
    each(call("GET", "/analytics/savings-forecast?months=3"), "ForecastPoint")

    playbooks = call("GET", "/playbooks")
    each(playbooks, "Playbook")
    matches(call("GET", f"/playbooks/{playbooks[0]['id']}"), "Playbook")

    matches(call("GET", "/providers"), "Providers")
    matches(call("POST", "/providers/aws/connect", json={"provider": "aws", "region": "us-east-1"}), "ProviderStatus")
    matches(call("DELETE", "/providers/aws/disconnect"), "ProviderStatus")

    prefs = call("GET", "/settings/notifications")
    matches(prefs, "NotificationPrefs")
    matches(call("POST", "/auth/logout"), "Message")

    # a type added without a line above would go unchecked
    assert checked == set(TYPES), f"not checked: {sorted(set(TYPES) - checked)}"
