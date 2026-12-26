# Optelos – AI Cloud Cost Optimizer

A dashboard for finding and applying cloud cost savings across AWS, Azure and Google Cloud. It shows your resources and AI cost-saving recommendations, and generates an Ansible playbook for each change.

> **Status: demo.** The backend stores its data in a SQL database (SQLite by default, Postgres in Docker and on Render when `DATABASE_URL` is set) and starts from built-in sample data. It does not connect to real cloud accounts yet. Without a database URL on Render's free instance, changes are lost when it restarts.

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, GSAP, Axios |
| Backend | Python, FastAPI, Pydantic, Uvicorn |

## Quick start

You need **Node.js 20.19+** (or 22.12+) and **Python 3.10+**. Run the backend and frontend in two terminals.

**1. Backend** (http://localhost:8000)

```bash
cd project/backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt   # exact pinned versions; add -r requirements-dev.txt to run the tests
python -m uvicorn main:app --reload --port 8000
```

Or run the API and Postgres in Docker: `docker compose up` from `project/`. Without `DATABASE_URL` the API uses a local SQLite file; see [docs/database.md](docs/database.md).

**2. Frontend** (http://localhost:3000)

```bash
cd project
npm install
npm run dev
```

Open http://localhost:3000 and sign in with a demo account. Logging in needs the backend running.

## Demo accounts

All demo accounts use the password `password123`.

| Email | Role | What it can do |
|---|---|---|
| `admin@company.com` | Admin | Everything, including managing users |
| `analyst@company.com` | Analyst | View everything; sync resources, generate recommendations and playbooks, handle alerts |

Accounts created with **Register** are always **Viewer** (read only). An admin can change a user's role.

## Configuration

| Setting | Where | Default |
|---|---|---|
| `VITE_API_BASE_URL` | Frontend env (see `project/.env.example`) | `http://localhost:8000/api` |
| `VITE_AUTH_COOKIES` | Frontend env, build time: `1` signs in with the server's HttpOnly cookie instead of a token kept in the browser. Needs `AUTH_COOKIES=1` on the API and the frontend and API on the same site | off |
| `CORS_ORIGINS` | Backend env, comma-separated | `http://localhost:3000,http://localhost:5173` |
| `DATABASE_URL` | Backend env: SQLAlchemy URL; `postgres://` URLs are accepted | SQLite file `project/backend/optelos.db` |
| `AUTH_COOKIES` | Backend env: `1` also signs in with a `__Host-session` cookie and enforces Origin plus `X-Optelos-Client` on cookie writes. The frontend does not use it yet | off |
| `OPTELOS_AWS_PRINCIPAL_ARN` | Backend env: the IAM role or user ARN that customers' read-only roles trust. Not a secret. The server also needs its own AWS credentials in the usual `AWS_*` environment variables, set on the host and never stored by the app. Unset: the AWS connection can be saved but not tested | unset |
| `COST_MIN_REFRESH_HOURS` | Backend env: least hours between two Cost Explorer refreshes for one organization (AWS bills about $0.01 per request) | 6 |
| `AWS_AUTO_SYNC_HOURS` | Backend env: a number of hours above 0 turns on a background re-sync of every connected AWS account, using the regions of its last good manual sync, when its last attempt is older than that. It runs only while the server is awake (a sleeping free Render service skips it). Each organization is claimed with one atomic database update, so several server processes never sync the same one at once | off |
| `PROXY_SECRET` | Backend env **and** a Vercel project env var of the same name (Production and Preview): a long random value, e.g. `openssl rand -hex 32`. `vercel.json` makes Vercel send it as `X-Proxy-Secret` on `/api` requests; the API then trusts `X-Forwarded-For` for the sign-in limits. Never commit it | unset (the socket address is used, which behind the proxy is the proxy's) |
| `SEED_DEMO` | Backend env: `1` seeds the demo accounts into an empty database, `0` never does | on for SQLite, off for Postgres |
| `LOGIN_MAX_FAILURES`, `LOGIN_MAX_ACCOUNT`, `LOGIN_MAX_ADDRESS`, `REGISTER_MAX` | Backend env: failed sign-ins per minute for one address and account (5), per account (20), per address (30), and registrations per address (10). Counters are stored in the database | 5, 20, 30, 10 |
| `EXECUTION_SECONDS` | Backend env: how long a demo execution "runs" | `5` |
| `LOGIN_MAX_FAILURES` | Backend env: wrong passwords allowed per account and address per minute | `5` |
| `MAX_BODY_BYTES` | Backend env: largest request body accepted | `1000000` |
| `HOST` | Backend env: address `python main.py` listens on (`0.0.0.0` exposes it on the network) | `127.0.0.1` |

## Roles and permissions

The backend checks these on every request that changes something.

| Action | Viewer | Analyst | Manager | Admin |
|---|:-:|:-:|:-:|:-:|
| View dashboards, resources, recommendations | ✓ | ✓ | ✓ | ✓ |
| Sync resources, generate recommendations and playbooks, acknowledge alerts | | ✓ | ✓ | ✓ |
| Apply an optimization | | | ✓ | ✓ |
| Connect or disconnect cloud providers | | | ✓ | ✓ |
| Manage users | | | | ✓ |

## What works today

- **Login and roles:** real accounts and tokens issued by the backend; logout ends the session on the server.
- **Cloud Inventory:** lists the backend's resources with search and provider filter, and syncs them by provider.
- **AI Recommendations:** loaded from the backend; you can generate new ones, view the Ansible playbook for each and apply it.
- **Dashboard:** the top 3 open recommendations, each with a working Apply button.
- **Monitoring, Optimizations and Analytics:** load alerts (acknowledge and resolve), executions and analytics from the backend.
- **Playbooks and Settings:** playbooks load from the backend (view and download); providers can be connected and disconnected (managers and admins).

**Not built yet.** Some buttons are greyed out with a "Coming soon" tooltip because the backend has no endpoint for them yet: 2FA, API keys and bulk "execute all safe". The Analytics numbers come from the backend but are generated demo data, and applying a recommendation records an execution that completes after a few seconds without changing any real cloud resource.

## Project structure

```
project/
├── backend/
│   ├── main.py            # entry point (main:app); re-exports from app/
│   ├── app/               # models, orm, repo (all database access), auth, seed, realtime, factory
│   ├── migrations/        # Alembic migrations
│   │   └── routers/       # one file per API area (auth, resources, alerts, ...)
│   ├── test_main.py       # Backend tests (pytest)
│   ├── requirements.txt      (locked runtime set; edit requirements.in and re-freeze)
│   ├── requirements-dev.txt  (test and scan tools)
│   └── Dockerfile
├── src/
│   ├── components/
│   │   ├── dashboard/     # One file per page (Overview, Inventory, Recommendations, ...)
│   │   └── ui/            # Shared cards and widgets
│   ├── services/          # apiService (HTTP client) and authService
│   ├── utils/
│   └── types/
├── package.json
└── .env.example
```

## Useful commands

Run these from the `project/` folder.

| Command | What it does |
|---|---|
| `npm run dev` | Start the frontend on port 3000 |
| `npm run build` | Production build into `dist/` |
| `npm run lint` | ESLint |
| `npm run type-check` | TypeScript check |
| `npm run backend:dev` | Start the backend (with the venv active) |
| `npm test` | Frontend smoke test (Jest) |
| `pytest backend` | All 202 backend tests: functional, security, fuzz, concurrency, resilience, performance (about 2 minutes) |
| `npx playwright test` | 88 browser tests: end to end, failure injection, XSS, accessibility, responsive, keyboard (starts both servers) |

## API

The backend serves interactive API docs at **http://localhost:8000/docs**. The main endpoints are:

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `/register`, `/logout`, `GET /api/auth/me` |
| Resources | `GET /api/resources`, `POST /api/resources/sync?provider=aws` |
| Recommendations | `GET /api/recommendations`, `POST /api/recommendations/generate`, `POST /api/recommendations/{id}/dry-run`, `POST /api/recommendations/{id}/apply` (needs the `dry_run_id`) |
| Playbooks | `POST /api/playbooks/generate?recommendation_id=...` |
| Alerts | `GET /api/alerts`, `POST /api/alerts/{id}/acknowledge`, `/resolve` |
| Providers | `GET /api/providers`, `POST /api/providers/{name}/connect`, `DELETE /api/providers/{name}/disconnect` |
| Live updates | `POST /api/auth/ws-ticket` returns a 30-second, single-use ticket; open `ws://localhost:8000/ws?ticket=<ticket>` from an allowed origin |

Every endpoint except login and register needs an `Authorization: Bearer <token>` header.

## Testing and known defects

See [TESTING.md](TESTING.md) for every kind of test that has been run, its result, and what has not been tested.

See [DEFECTS.md](DEFECTS.md) for every defect found so far, how it was fixed and what to check if something similar appears.

## Deploying

The frontend runs on Vercel and the backend on Render (both free plans).

| Part | Where | Settings |
|---|---|---|
| Frontend | Vercel project `optelos`, root directory `project` | `VITE_API_BASE_URL` = the backend URL plus `/api` (read at build time) |
| Backend | Render web service `optelos-api`, root directory `project/backend` | build `pip install -r requirements.txt`, start `uvicorn main:app --host 0.0.0.0 --port $PORT`, health check `/health`, `CORS_ORIGINS` = the frontend URL |

Both deploy automatically when `main` changes. Things to know about the free plans:

- The backend sleeps after about 15 minutes without traffic, so the first request afterwards takes up to a minute.
- The backend keeps its data in a file on a disk that is wiped on every restart or deploy, so accounts, recommendations and executions reset to the sample data. A database is the fix (see the roadmap).
- Changing `VITE_API_BASE_URL` needs a new frontend build; changing `CORS_ORIGINS` needs a backend restart.

## Before using this in production

- Connect the real cloud SDKs (boto3, Azure SDK, Google Cloud client) instead of the sample data.
- Build the endpoints behind the "Coming soon" buttons.
