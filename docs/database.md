# Database design (v2, epic E2)

The API stores everything in a SQL database through SQLAlchemy. `DATABASE_URL` chooses which one:

| Where | DATABASE_URL | Notes |
| --- | --- | --- |
| Local development | not set | SQLite file `project/backend/optelos.db` (git-ignored) |
| Tests | temporary SQLite file; CI also runs the suite on Postgres 18 | set by `conftest.py` unless you set it |
| Docker Compose | `postgresql://optelos:…@db:5432/optelos` | see `project/docker-compose.yml` |
| Render / Neon | the connection string the provider gives you | `postgres://` and `postgresql://` are accepted |

Without `DATABASE_URL` on Render the API falls back to a SQLite file on the instance. The free instance has no persistent disk, so that file is lost on every restart and the demo data is seeded again; point `DATABASE_URL` at a Postgres database to keep data.

On start the API runs `alembic upgrade head`, then seeds the sample data if the users table is empty. `python -m app.seed` does the same by hand and `python -m app.seed --reset` wipes and reseeds. All seeded records are sample data.

## Tables

```
organizations 1───* users 1───* sessions
      │
      ├───* resources
      ├───* recommendations
      ├───* executions
      ├───* alerts
      ├───* playbooks
      └───* provider_connections   (primary key: org_id + provider)
```

| Table | Holds | Notes |
| --- | --- | --- |
| organizations | one row per tenant | the baseline migration creates `org-demo`; every self-registration adds one (`org-<12 hex>`) holding its own copy of the sample data, whose record ids carry that prefix because ids are primary keys across the table |
| users | account, role, scrypt password hash, notification preferences | email is unique; permissions come from the role, they are not stored. `notification_prefs` is each person's own choice (empty means everything on), read and written with `/api/settings/notifications`; nothing is sent from it yet |
| sessions | sign-in tokens | only the sha256 of the token is stored; rows end after 30 minutes idle or 8 hours total; expired rows are deleted when a new session is created |
| ws_tickets | one-time WebSocket tickets | sha256 only; valid 30 seconds; deleted when used |
| login_counters | rate-limit counts shared by all server processes | key is a sha256 of address and/or email, so none is stored; rows older than an hour are deleted |
| audit_events | append-only trail: sign-in, failed sign-in, sign-out, role or status change, provider connect or disconnect, recommendation applied | no secrets; `actor_id` has no foreign key so deleting a user keeps their history; `org_id` is null for a failed sign-in of an unknown email, which no organization can read. Read with `GET /api/audit` (permission `view_audit_logs`) |
| aws_connections | one row per organization: IAM role ARN, random external ID, status (`pending`, `connected`, `failed`), the account id AWS reported, last check time and a short error | also holds the last sync's time, status, error and summary, the regions to re-sync, and `sync_claimed_at` (set while a scheduled sync runs; a claim older than 15 minutes counts as abandoned). Holds no access key and no temporary credentials; the external ID is an anti-impersonation token, shown only to users who may manage settings. Managed with `/api/aws/connection` |
| aws_cost_cache | one row per organization: the last Cost Explorer answer (30-day window, total, currency, cost by service, fetched time) | Cost Explorer bills per request, so `GET /api/aws/costs` reads this and `POST /api/aws/costs/refresh` calls AWS at most once per `COST_MIN_REFRESH_HOURS` (default 6). Dropped when the connection is removed or pointed at another role. Per-resource cost is not available from this API; `resources.cost` stays 0 with `cost_known` false |
| dry_runs | one row per dry run: recommendation, who ran it, time, a fingerprint of the recommendation and its resources, the plan (steps, playbook, lint result) and `used_at` | `POST /api/recommendations/{id}/dry-run` writes it; `POST .../apply` must name one. It is accepted once, within 24 hours, and only if the fingerprint still matches. Nothing contacts a cloud account |
| resources, recommendations, executions, alerts, playbooks | the dashboard data | list fields (tags, resource ids, risks) and `metadata` are JSON (JSONB on Postgres). Rows found in AWS have ids starting `aws-` (a hash of organization, account, region and AWS id) and `metadata.source = "aws"`; `utilization` is the 14-day average CPU from CloudWatch (running instances and available databases; `utilization_known` true), otherwise 0 with `utilization_known` false; `cost` is 0 with `cost_known` false until the Cost Explorer slice lands. `POST /api/aws/sync` replaces them per region and never touches the sample rows. A generated recommendation also stores `evidence` (measured value, rule, time window, price source, monthly cost before and after); sample ones have none. Instances and volumes also carry `metadata.compute_optimizer` (finding, best-ranked recommended type, estimated monthly saving, savings percent, performance risk, idle) when AWS Compute Optimizer has one; a saving is not a price, so `cost` is not touched. Compute Optimizer is optional: not opted in, no permission or an AWS error never fails a sync, and the sync summary says which |
| provider_connections | which providers are connected and their region | secrets are accepted on connect and never stored |

Every domain table has `org_id` already, filled with `org-demo`. Epic E3 turns that into a real per-request filter and adds memberships and per-org roles, so it needs no data migration.

## Rules the code relies on

- All access goes through `app/repo.py`; routers do not write SQL.
- Each repository call is one transaction. Applying a recommendation is one conditional `UPDATE … WHERE status = 'pending'`, so of several simultaneous requests exactly one wins, even across workers. Registering an email is decided by the unique key.
- Text containing a NUL byte cannot be stored in Postgres: sign-in treats such an email as unknown, and any other field returns 400.
- Schema changes are Alembic migrations in `project/backend/migrations/`; a test checks that the models and the migrations describe the same schema and that migrations can be undone.

## Known limits

- Timestamps are stored without a time zone, in the server's local time, as before. Moving to UTC is planned for E8.
- Handlers are `async` but call the database synchronously; that is fine at demo scale and gets revisited with the performance work.
- Neon's free plan keeps 6 hours of restore history and Render's free Postgres expires after 30 days; an encrypted dump with a restore drill can be run by hand (docs/runbook.md).
