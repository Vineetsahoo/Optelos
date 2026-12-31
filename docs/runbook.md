# Runbook

## Where things run

| Part | Where | Notes |
| --- | --- | --- |
| Site | Vercel project `optelos` | deploys on every push to `main`; `/api/*`, `/health` and `/ready` are passed to the API |
| API | Render service `optelos-api` (free plan) | sleeps after 15 idle minutes; the first request then takes about a minute |
| Database | Postgres at `DATABASE_URL` | without it, SQLite on the instance, wiped on every restart |

## Is it working?

| Check | Meaning |
| --- | --- |
| `GET /health` | the API process is running. Use this as Render's health check path |
| `GET /ready` | 200: the database answers and is fully migrated. 503 gives the reason: `database` or `migrations` |

`/health` stays 200 during a database outage on purpose, so Render does not restart a healthy process in a loop.

After every merge to `main`, the **Live site** workflow waits for the deployment and checks the page and its security
header, `/ready`, the running API version (when the backend changed) and that data needs a sign-in. A red run means the
live site is broken or did not update. Run it by hand from the Actions tab to check at any time.

## Logs

The API writes one JSON object per line to Render's **Logs** tab. Every response has an `X-Request-ID` header, and every
line written while serving that request has the same `request_id`.

- **A user reports an error:** the message contains `(id …)`. Search the logs for that ID; the `exception` field has the traceback.
- **How often is it failing?** Search for `"level": "ERROR"`. Every 5xx response is logged at that level. There is no alerting.
- Query strings are not logged. `LOG_FORMAT=text` gives plain lines for local reading.

## Common problems

| Symptom | Check |
| --- | --- |
| First load is slow or times out | the API was asleep; wait a minute and retry |
| `/ready` says `database` | the database provider's status page, then `DATABASE_URL` on Render |
| `/ready` says `migrations` | the last deploy's log for an Alembic error; roll back if needed |
| Data disappeared after a restart | `DATABASE_URL` is not set on Render |
| Everyone is refused sign-in with "Too many attempts" | `PROXY_SECRET` differs between Vercel and Render, so all users share one address |
| Pages say "Too many requests" | One address passed `RATE_LIMIT_MAX` in a minute. If it hits every visitor, `PROXY_SECRET` is unset or differs, so they share one allowance |
| Something is missing only on the live site, and the console reports a Content Security Policy violation | The new script, font, image or API host is not allowed by the header in `project/vercel.json` |

## Roll back

- **Site:** Vercel → Deployments → the last good one → Promote to Production.
- **API:** Render → `optelos-api` → Deploys → the last good one → Rollback.
- Migrations only move forward. Rolling the code back leaves a newer schema, which `/ready` reports as `migrations`;
  restore a backup only if the older code cannot work with it.

## Backups

The **Backup** workflow runs only when you start it: nothing is backed up automatically. That suits demo data; before
real data goes in, add a `schedule` trigger to `.github/workflows/backup.yml`. It dumps the database, encrypts the dump
(AES-256), restores it into a throwaway Postgres to prove it can be restored, and keeps the encrypted file for 30 days
as the `database-dump` artifact. The tests run the same script against a temporary database on every pull request.

**This repository is public, so anyone signed in to GitHub can download that file.** Its only protection is the
passphrase: generate it, never type one.

### Set up (once)

1. Create the database and set `DATABASE_URL` on Render (see `docs/database.md`).
2. GitHub → Settings → Secrets and variables → Actions, add:
   - `BACKUP_DATABASE_URL`: the database's **direct** (not pooled) connection string.
   - `BACKUP_PASSPHRASE`: the output of `openssl rand -hex 32`. Keep a copy in a password manager; without it the backups cannot be opened.
3. Actions → Backup → Run workflow. Check that the dump, restore drill and upload steps all ran.

Without both secrets the run fails, so a green run means a backup was taken.

## Keep-alive: not used

The API is left to sleep. Render gives each workspace 750 free hours a month, shared by all its free services, and one
service kept awake uses about 730 of them. A pinger that touches the database (such as `/ready`) would also keep a free
Neon database from sleeping and use up its monthly compute. Revisit if a cold start of about a minute becomes a problem;
the fix then is a paid instance.
