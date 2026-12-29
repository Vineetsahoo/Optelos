<div align="center">
  <img src="docs/images/logo.svg" alt="Optelos logo" width="96" height="96">
  <h1>Optelos</h1>
  <p><strong>Audit the bill. Keep the change.</strong><br>Cloud spend read like a receipt: the waste is struck out, and a person approves each fix.</p>
  <p>
    <img alt="Node.js 22" src="https://img.shields.io/badge/Node.js-22-0B0B0C">
    <img alt="React 18" src="https://img.shields.io/badge/React-18-0B0B0C">
    <img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-0B0B0C">
    <img alt="FastAPI" src="https://img.shields.io/badge/API-FastAPI-0B0B0C">
    <img alt="PostgreSQL or SQLite" src="https://img.shields.io/badge/PostgreSQL-or_SQLite-0B0B0C">
    <a href="https://github.com/Vineetsahoo/Optelos/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Vineetsahoo/Optelos/actions/workflows/ci.yml/badge.svg"></a>
    <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-FF5B1F"></a>
  </p>
  <p>
    <a href="https://optelos.vercel.app">Live demo</a> |
    <a href="#features">Features</a> |
    <a href="#run-it-on-your-computer">Run it</a> |
    <a href="#put-it-online">Put it online</a> |
    <a href="TESTING.md">Testing</a>
  </p>
</div>

![The front page: "Audit the bill. Keep the change." on a dark background](docs/images/landing.webp)

> **This is a demo.** It starts from sample data and changes no cloud resource. AWS discovery and cost reading are built, but have only been tested against stand-ins, not a real AWS account.

## Why Optelos

Cloud bills grow through things nobody is watching: a server left idle, a disk attached to nothing, a database several sizes too big. Optelos puts them in one list, with the money each one costs:

- Every saving shows the evidence behind it and what could go wrong.
- Nothing is applied without a dry run that a person reads and approves.
- Every approval is written to an audit log with the name of who gave it.

## Try it

Open the [live demo](https://optelos.vercel.app) and sign in. The free server sleeps when unused, so the first sign-in can take up to a minute.

| Email | Password | Role |
|---|---|---|
| `admin@company.com` | `password123` | Admin |
| `analyst@company.com` | `password123` | Analyst |

Accounts you register yourself get their own empty workspace and the Viewer role.

## Screenshots

These show the real app, filled with sample data.

| Overview | Cloud inventory |
|---|---|
| ![Overview: the monthly bill as a receipt, with open savings struck out](docs/images/overview.webp) | ![A sortable table of resources with cost and utilization](docs/images/inventory.webp) |
| **Dry run before approval** | **Analytics** |
| ![A recommendation opened with its reasoning, risks and dry run](docs/images/dry-run.webp) | ![Savings totals and a chart of cost over time](docs/images/analytics.webp) |

<p align="center">
  <img src="docs/images/phone-overview.webp" alt="Overview on a phone" width="30%">
  <img src="docs/images/phone-inventory.webp" alt="Cloud inventory on a phone" width="30%">
  <img src="docs/images/phone-recommendations.webp" alt="Recommendations on a phone" width="30%">
</p>

## Features

| Area | What you get |
|---|---|
| **Overview** | The monthly bill by provider, open savings, and the biggest ones to review |
| **Cloud inventory** | Search, filter, sort and page through resources |
| **Recommendations** | Ranked savings with reasoning and risks, then dry run, approval and a simulated execution |
| **Playbooks** | The Ansible playbook for each kind of change, to read and download |
| **Monitoring** | Alerts to acknowledge and resolve, sorted by age or severity |
| **AWS account** | Connect with a read-only role (no access keys), find EC2, EBS and RDS, read CPU from CloudWatch and spend from Cost Explorer |
| **Access** | Four roles, separate workspaces, an audit log, and sign-out from every device |
| **Settings** | Your name and notification choices are saved. Optelos sends no notifications yet |

### What the rules look for

Recommendations come from fixed rules in [`recommend.py`](project/backend/app/recommend.py), not from a model. They run on AWS resources:

| Finding | When |
|---|---|
| Idle instance | Average CPU under 5% |
| Oversized instance | Average CPU under 30% and a smaller size exists |
| Unattached volume | Attached to nothing and more than 7 days old |
| Low-use database | Average CPU under 10% and a smaller size exists |

Savings are estimates from a hand-kept table of `us-east-1` list prices, dated in the same file.

### Not built yet

- Running a playbook against a real account. Approving records the approval and simulates the run.
- Azure and Google Cloud discovery. Their resources are sample data.
- Two-factor sign-in, API keys and sending notifications.
- The Analytics figures are generated demo data.

## Built with

| Part | Tools |
|---|---|
| Screens | React 18, TypeScript, Vite, Tailwind CSS, GSAP, Lenis, a WebGL shader |
| Server | Python, FastAPI, Pydantic, Uvicorn |
| Database | SQLAlchemy and Alembic, on PostgreSQL or SQLite |
| Cloud | boto3 (AWS) |
| Tests | Jest, pytest, Playwright with axe, Bandit, pip-audit, on every pull request |

```mermaid
flowchart LR
  B[Browser] -->|pages| V[Vercel]
  B -->|"/api, session cookie"| V
  V -->|"/api, proxied"| F[Render: FastAPI]
  F --> D[(PostgreSQL or SQLite)]
  F -->|read-only role| A[AWS: EC2, EBS, RDS, CloudWatch, Cost Explorer]
```

## Run it on your computer

You need [Node.js 22](https://nodejs.org) and Python 3.12. Use two terminals.

```sh
# API on http://localhost:8000
cd project/backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt   # add -r requirements-dev.txt to run the tests
python -m uvicorn main:app --reload --port 8000
```

```sh
# Screens on http://localhost:3000
cd project
npm install
npm run dev
```

Without `DATABASE_URL`, the API keeps its data in a local SQLite file and fills it with the demo accounts. To run the API with PostgreSQL in Docker instead, use `docker compose up` from `project/`.

## Settings

Nothing is required to run it locally.

<details>
<summary><strong>All settings</strong></summary>

| Setting | What it does | Default |
|---|---|---|
| `VITE_API_BASE_URL` | Frontend, at build time: where the API is | `http://localhost:8000/api` |
| `VITE_AUTH_COOKIES` | Frontend, at build time: `1` signs in with an HttpOnly cookie instead of a token kept in the browser. Needs `AUTH_COOKIES=1` and one site for both | off |
| `AUTH_COOKIES` | API: `1` also signs in with a `__Host-session` cookie, and checks Origin and `X-Optelos-Client` on writes | off |
| `DATABASE_URL` | API: your database. `postgres://` URLs work | SQLite file `project/backend/optelos.db` |
| `SEED_DEMO` | API: `1` adds the demo accounts to an empty database, `0` never does | on for SQLite, off for PostgreSQL |
| `CORS_ORIGINS` | API: allowed frontend addresses, comma separated | `http://localhost:3000,http://localhost:5173` |
| `PROXY_SECRET` | API **and** Vercel, same value (for example `openssl rand -hex 32`). Lets the API trust the visitor's address behind the proxy. Never commit it | unset |
| `OPTELOS_AWS_PRINCIPAL_ARN` | API: the role or user that customers' read-only roles trust. The server also needs its own AWS credentials in the usual `AWS_*` variables | unset: a connection can be saved, not tested |
| `COST_MIN_REFRESH_HOURS` | API: least hours between Cost Explorer refreshes per organization (AWS bills each request) | `6` |
| `AWS_AUTO_SYNC_HOURS` | API: above 0, re-syncs connected AWS accounts in the background while the server is awake | off |
| `LOGIN_MAX_FAILURES`, `LOGIN_MAX_ACCOUNT`, `LOGIN_MAX_ADDRESS`, `REGISTER_MAX` | API: per-minute limits on failed sign-ins and registrations | `5`, `20`, `30`, `10` |
| `RATE_LIMIT_MAX` | API: requests per visitor address per minute, on everything except `/health` and `/ready`. Over it, the answer is 429 with `Retry-After`. Counted per server process | `600` |
| `EXECUTION_SECONDS` | API: how long a simulated execution takes | `5` |
| `MAX_BODY_BYTES` | API: largest request accepted | `1000000` |
| `HOST` | API: address `python main.py` listens on | `127.0.0.1` |

</details>

## Put it online

The screens run on Vercel and the API on Render. Both have free plans and deploy when `main` changes.

1. **Render:** create a web service with root directory `project/backend`, build command `pip install -r requirements.txt`, start command `uvicorn main:app --host 0.0.0.0 --port $PORT` and health check `/health`. Set `CORS_ORIGINS` to your frontend address and `AUTH_COOKIES=1`.
2. **Database:** set `DATABASE_URL` to a PostgreSQL database (Neon has a free plan). Without it, data is wiped on every restart. For a public demo, also set `SEED_DEMO=1`; leave it off if the database will hold real data, because the demo passwords are public.
3. **Vercel:** import the repository with root directory `project`. Set `VITE_API_BASE_URL=/api` and `VITE_AUTH_COOKIES=1`. In [`project/vercel.json`](project/vercel.json), change the two `onrender.com` addresses to yours.
4. **Proxy secret:** set the same `PROXY_SECRET` on Vercel and Render. Without it the API cannot tell visitors apart, so they all share one rate limit.

## Tests

```sh
cd project
npm run type-check && npm run lint && npm test
npx playwright install chromium   # once
npx playwright test               # browser tests; starts both servers
npx playwright test -c playwright.csp.config.ts   # production build under the Content-Security-Policy
pytest backend                    # API tests, with requirements-dev.txt installed
```

[TESTING.md](TESTING.md) records what has been tested and what has not. [DEFECTS.md](DEFECTS.md) records each defect found and how it was fixed.

## How sign-in and approval work

- Passwords are stored as scrypt hashes. A session ends after it sits idle, after a fixed maximum age, or when you sign out.
- Each organization sees only its own data, and the server checks the role on every change.
- A dry run builds the playbook, checks that it uses only allowed Ansible modules, and lists what would change. It can be approved once, within 24 hours, and only if nothing has changed since.
- AWS access is by a role you create, with an external ID. Optelos stores no access keys.

The API describes itself at `http://localhost:8000/docs`. The database is explained in [docs/database.md](docs/database.md); health checks, logs, backups and rollback are in [docs/runbook.md](docs/runbook.md).

## Where things are

| Folder | What's in it |
|---|---|
| `project/src/components/dashboard` | The app: one file for each screen |
| `project/src/components/landing` | The front page |
| `project/src/components/ui` | Shared pieces, the logo and the icons |
| `project/src/services`, `project/src/utils` | API calls, session and helpers |
| `project/backend/app` | The API: routes, database, sign-in, AWS, rules, playbooks |
| `project/backend/migrations` | Database changes, in order |
| `project/e2e`, `project/e2e-cookies` | Browser tests |
| `docs` | Database notes and the images on this page |

## Licence

[MIT](LICENSE).
