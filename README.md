# Optelos – AI Cloud Cost Optimizer

A dashboard for finding and applying cloud cost savings across AWS, Azure and Google Cloud. It shows your resources and AI cost-saving recommendations, and generates an Ansible playbook for each change.

> **Status: demo.** The backend runs on built-in sample data held in memory. It does not connect to real cloud accounts yet, and anything you change resets when the backend restarts.

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, GSAP, Axios |
| Backend | Python, FastAPI, Pydantic, Uvicorn |

## Quick start

You need **Node.js 18+** and **Python 3.9+**. Run the backend and frontend in two terminals.

**1. Backend** (http://localhost:8000)

```bash
cd project/backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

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
| `CORS_ORIGINS` | Backend env, comma-separated | `http://localhost:3000,http://localhost:5173` |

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
- **Playbooks and Settings:** playbooks load from the backend (view and download); providers can be connected and disconnected (managers and admins).

**Not built yet.** Some buttons are greyed out with a "Coming soon" tooltip because the backend has no endpoint for them yet: 2FA, API keys, bulk "execute all safe", retrying failed optimizations, and the sample alerts on the Monitoring page. Most charts and summary numbers are also still sample data in the frontend.

## Project structure

```
project/
├── backend/
│   ├── main.py            # FastAPI app: API routes, auth, sample data
│   ├── test_main.py       # Backend tests (pytest)
│   └── requirements.txt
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
| `pytest backend/test_main.py` | Backend tests (17): auth, permissions, validation and API checks |

## API

The backend serves interactive API docs at **http://localhost:8000/docs**. The main endpoints are:

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `/register`, `/logout`, `GET /api/auth/me` |
| Resources | `GET /api/resources`, `POST /api/resources/sync?provider=aws` |
| Recommendations | `GET /api/recommendations`, `POST /api/recommendations/generate`, `POST /api/recommendations/{id}/apply` |
| Playbooks | `POST /api/playbooks/generate?recommendation_id=...` |
| Alerts | `GET /api/alerts`, `POST /api/alerts/{id}/acknowledge`, `/resolve` |
| Providers | `GET /api/providers`, `POST /api/providers/{name}/connect`, `DELETE /api/providers/{name}/disconnect` |
| Live updates | WebSocket at `ws://localhost:8000/ws?token=<access token>` |

Every endpoint except login and register needs an `Authorization: Bearer <token>` header.

## Known defects

See [DEFECTS.md](DEFECTS.md) for every defect found so far, how it was fixed and what to check if something similar appears.

## Before using this in production

- Connect the real cloud SDKs (boto3, Azure SDK, Google Cloud client) instead of the sample data.
- Store users and data in a database. Right now everything lives in memory.
- Hash passwords with bcrypt or argon2 instead of SHA-256.
- Build the endpoints behind the "Coming soon" buttons.
- Upgrade Vite (a major-version upgrade) to fix a known security issue in its dev server.
- Make applied executions finish (they stay "running" in the demo).
