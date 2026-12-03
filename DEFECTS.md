# Defect log

Every defect found in this project, where it lived, why it happened, how it was fixed and how to
notice it coming back. Add a row to the right table and a section below whenever you find a new one.

**How to use it:** when something breaks, search the *Symptom* column first. If it looks like an old
defect, check the *Regression test* before debugging from scratch.

Status: **Fixed** (has a test or a check), **Open** (known, not fixed).
Fix references are pull requests in `Vineetsahoo/Optelos`.

## Summary

| ID | Area | Severity | Symptom | Status | Fixed in |
|---|---|---|---|---|---|
| D-01 | Auth | High | Wrong password wipes the page / bounces to login | Fixed | #1 |
| D-02 | Auth | Critical | A hand-forged token was accepted | Fixed | #1 |
| D-03 | Auth | High | Logging out did not end the session on the server | Fixed | #1 |
| D-04 | Auth | Critical | Anyone could register as admin | Fixed | #1 |
| D-05 | API | High | Generate Playbook returned 422; sync ignored the provider | Fixed | #1 |
| D-06 | Security | High | Viewers could change data (apply, sync, connect providers) | Fixed | #2 |
| D-07 | Dependencies | High | Vulnerable packages in the install | Fixed | #2, #6 |
| D-08 | Repo | Low | `__pycache__` committed | Fixed | #2 |
| D-09 | UI | Medium | Buttons that did nothing | Fixed | #3 |
| D-10 | Docs | Low | README too long and partly wrong | Fixed | #3 |
| D-11 | Backend | Medium | Sync reported "1 added" while adding nothing (provider case) | Fixed | #5 |
| D-12 | Backend | Medium | Applying a recommendation twice duplicated executions | Fixed | #5 |
| D-13 | Backend | High | `days=1000000000` hangs the server | Fixed | #5 |
| D-14 | Backend | High | User update accepted any role/name; admin could lock themselves out | Fixed | #5 |
| D-15 | Backend | Medium | Empty password allowed; emails case-sensitive | Fixed | #5 |
| D-16 | Backend | High | `/ws` required no login | Fixed | #5 |
| D-17 | Backend | Low | Background alert task not referenced (can be garbage collected) | Fixed | #5 |
| D-18 | Frontend | Medium | Inventory and Playbooks showed made-up numbers | Fixed | #5 |
| D-19 | UI | Low | Sidebar user block floated mid-page | Fixed | #5 |
| D-20 | Dependencies | High | `socket.io-client` (high-severity `ws` advisory), could never connect to this backend | Fixed | #6 |
| D-21 | Config | Medium | `.env.example` ignored; API URL and CORS hardcoded | Fixed | #6 |
| D-22 | Repo | Medium | ~2,700 lines of unused mock code in `services/`, `hooks/` | Fixed | #6 |
| D-23 | Tooling | Medium | `npm test`, `lint` and `type-check` all failed; no CI | Fixed | #6 |
| D-24 | Diagnosability | Medium | A server crash showed in the browser as a CORS/network error with no cause | Fixed | this PR |
| D-25 | Repo | Low | More dead code: store, utils, auth/audit/MFA classes, 5 unused packages | Fixed | this PR |
| D-26 | Security | High | Passwords hashed with plain SHA-256 | Fixed | this PR |
| D-27 | Backend | Medium | Applied executions stay "running" forever | Fixed | this PR |
| D-28 | Backend | Low | Optimization score is random on every request | Fixed | this PR |
| D-29 | Dependencies | Low | Dev-only Vite/esbuild advisory (needs a major Vite upgrade) | Fixed | this PR |
| D-30 | Backend | Medium | All data and sessions live in memory; a restart logs everyone out and resets data | Fixed | this PR |
| D-31 | Runtime | Medium | `pydantic<2` is not supported on Python 3.14; install or start-up can fail there | Fixed | this PR |
| D-32 | Frontend | Low | Monitoring, Optimizations and Analytics show frontend sample data | Fixed | this PR |
| O-08 | Local run | Unknown | "Internal server error" when running locally | **Open**, not reproduced; see below | |

## Details

### Auth

**D-01 Wrong password wipes the page.** The Axios response interceptor treated every 401 as an expired
session, cleared storage and redirected, so a mistyped password reloaded the app. Fix: skip `/auth/login`
in the interceptor (`apiService.ts`). *Spot it again:* the login form shows no error and the page reloads.

**D-02 Forged tokens accepted.** The token was parsed from its own text, so anyone could write one.
Fix: opaque random tokens stored server-side in `active_tokens`. Test: `test_forged_token_is_rejected`.

**D-03 Logout did not revoke.** The token stayed valid after sign-out. Fix: logout deletes it. Test:
`test_logout_revokes_token`.

**D-04 Self-assigned admin.** `POST /auth/register` trusted the `role` in the body. Fix: new accounts are
always `viewer`. Test: `test_register_cannot_self_assign_admin`.

### API contract mismatches

**D-05 422 on Generate Playbook, sync ignored provider.** The frontend sent a JSON body; the backend reads
query parameters. Fix: the frontend uses `params`. Test: `test_generate_playbook_accepts_query_param`.
*Spot it again:* a 422 from a POST that "should work"; compare the OpenAPI schema (`/docs`) with the call.

**D-11 Sync casing.** The UI sent `AWS`; the backend compared to `aws`, added nothing and still answered
`resources_added: 1`. Fix: lower-case the provider, return the real count, 400 on unknown providers.
Test: `test_sync_normalises_provider_and_reports_real_count`.

### Permissions and validation

**D-06 No permission checks on writes.** Fix: a `require(permission)` dependency on every mutating
route. Tests: `test_viewer_cannot_change_anything`, `test_analyst_can_approve_but_not_execute`.

**D-12 Double apply.** No status check, so each click created another execution. Fix: 409 unless the
recommendation is `pending`. Test: `test_apply_twice_is_rejected`.

**D-13 Unbounded query parameters.** `days` and `months` drove loops with no limit. Fix: `Query(ge, le)`
(`days` 1–365, `months` 1–60). Test: `test_unbounded_query_params_are_rejected`.
*Rule:* every numeric query parameter that drives a loop needs a bound.

**D-14 User update accepted anything.** `updates: dict` let any role string through and let an admin
demote or deactivate themselves. Fix: a `UserUpdate` model, role must be in `ROLES`, self-lockout is a 400.
Test: `test_update_user_validates_input`.

**D-15 Weak registration.** Empty password accepted; `A@x.com` and `a@x.com` were different accounts. Fix:
password min 8, name required, emails lower-cased. Test: `test_register_rejects_weak_input_and_duplicate_email_case`.

**D-16 Open WebSocket.** `/ws` accepted anyone. Fix: it needs `?token=`. Test:
`test_websocket_requires_a_valid_token`. A bad-JSON message also leaked the connection (fixed earlier,
`test_websocket_bad_json_is_cleaned_up`).

**D-17 Un-referenced background task.** `asyncio.create_task(...)` with no reference can be collected
mid-run. Fix: keep the reference and cancel on shutdown.

### Dependencies and tooling

**D-07 Vulnerable packages.** Fixed in #2 (removed unused vulnerable ones) and #6 (see D-20).
*Spot it again:* `npm audit --omit=dev` (CI now fails on high).

**D-20 socket.io-client.** Pulled in a high-severity `ws` flaw, and the backend speaks plain WebSocket,
not Socket.IO, so the client could never connect. Removed.

**D-21 Config ignored.** `VITE_API_BASE_URL` was documented but never read. Now read by `apiService.ts`;
the backend reads `CORS_ORIGINS`.

**D-23 Failing scripts, no CI.** 67 lint errors, 16 type errors, no tests. Fixed with real types, 2 Jest
tests and `.github/workflows/ci.yml` (type-check, lint, test, build, audit, backend pytest).

### Dead and misleading code

**D-09 Dead buttons.** Buttons with no handler. Now wired to endpoints, or disabled with a "Coming soon"
note where no endpoint exists.

**D-18 Made-up numbers.** Inventory stats and Playbooks success rates were hardcoded. Both pages now load
from the API. *Rule:* nothing that looks like a measurement may be hardcoded without a "sample data" label.

**D-22, D-25 Unused code.** Services for AI, analytics, cloud providers, config, playbooks and monitoring,
the `hooks/` folder, the Zustand store, a 400-line utils file, and the auth/audit/MFA/session classes were
never reached by any screen. Removed, along with `zustand`, three `@testing-library/*` packages,
and the unused Python packages `requests`, `python-dotenv`, `python-multipart`, `websockets`.
*Spot it again:* `vulture main.py` for Python; for the frontend, grep each export for importers.

### Diagnosability

**D-24 Crashes looked like CORS errors.** An unhandled exception is answered by Starlette's outermost
middleware, which sits outside CORS, so the browser sees a missing-header failure rather than a 500.
Fix: a middleware registered before CORS logs the full traceback with an id and returns a JSON 500 that
still carries CORS headers. Test: `test_unhandled_error_is_logged_and_keeps_cors_headers`.
*How to use it:* the UI/network tab shows `Internal server error (id abc12345)`; search the backend
terminal for that id to get the traceback.

### Fixed after the first log

**D-26 (was O-01) SHA-256 passwords.** Plain unsalted SHA-256 is fast to brute-force and identical passwords
gave identical hashes. Now salted scrypt from the standard library (`scrypt$salt$hash`). Test:
`test_passwords_are_salted_scrypt`.

**D-27 (was O-02) Executions never finished.** Applied executions stayed `running`. They now become
`completed` after `EXECUTION_SECONDS` (default 5), with `completed_at`, `duration` and `actual_savings`. The demo
has no real runner, so nothing in a cloud account changes. Test: `test_execution_runs_then_completes`.

**D-28 (was O-03) Random optimization score.** It was `random.uniform(75, 95)` on every request. Now the share
of identified monthly savings that has been applied. Test: `test_optimization_score_is_stable_and_rises_when_applied`.

**D-29 (was O-04) Vite/esbuild advisory.** Upgraded to Vite 7 and `@vitejs/plugin-react` 5 (needs Node 20.19+ or 22.12+).
`npm audit` reports 0 vulnerabilities.

**D-30 (was O-05) Everything lost on restart.** State is saved to one JSON file after each successful write and loaded
at start-up, so users, sessions, recommendations and executions survive a restart. Provider secrets are never
written, and only a hash of each token is saved. A corrupt file is logged and ignored. Tests:
`test_state_survives_a_restart_without_storing_secrets`, `test_corrupt_state_file_does_not_stop_start_up`.
*Spot it again:* data resets after a restart, or the file contains a secret. Single JSON file: use a database before
running more than one backend process.

**D-31 (was O-06) pydantic 1 on Python 3.14.** Migrated to pydantic 2 (`model_dump`, `model_config`); requirements are
now `pydantic>=2,<3` and `fastapi>=0.115`. All backend tests pass on pydantic 2.14 / FastAPI 0.165, Python 3.13. Python 3.14 itself
was not available to test.

**D-32 (was O-07) Sample data on three pages.** Monitoring (alerts with acknowledge and resolve), Optimizations
(executions, polling while one runs) and Analytics now read from the API. Analytics numbers are generated by the
backend and are labelled "Demo data".

## Open items

**O-08 Local "Internal server error".** Reported when running locally; not reproduced. On a clean clone
with the README steps: all backend tests pass, about 150 endpoint and parameter combinations returned no
5xx, and all 1,482 modules served by the Vite dev server returned 200. Likely causes to rule out, in order:
1. Old `node_modules` or Python packages after pulling (run `npm install` and `pip install -r requirements.txt` again; the Python
   requirements changed to pydantic 2, so reinstall inside the virtual environment).
2. Python older than 3.10 (`python --version`).
3. Backend not running or on another port (the frontend calls `http://localhost:8000/api`).
4. An older copy of the repo from before the fixes.

If it happens again, copy the traceback from the backend terminal (it includes an error id, D-24) or the red
error from the Vite terminal, and add it here.

**O-09 Real cloud data.** Resources, recommendations and analytics are still built-in sample data; there are no real
cloud SDK calls.
