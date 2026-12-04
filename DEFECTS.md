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
| D-33 | Security | Medium | Login was faster for unknown emails, so timing revealed which accounts exist | Fixed | this PR |
| D-34 | Security | High | No limit on wrong passwords; unlimited guessing | Fixed | this PR |
| D-35 | Backend | Medium | A deeply nested JSON body crashed with an unhandled 500 | Fixed | this PR |
| D-36 | Security | Medium | No request size or field length limits (a 5 MB name was accepted) | Fixed | this PR |
| D-37 | Security | Low | No security headers on API responses | Fixed | this PR |
| D-38 | Backend | Medium | A failed disk write turned an already-applied change into a 500, inviting duplicate retries | Fixed | this PR |
| D-39 | Backend | Low | Expired login tokens were never removed, so memory grew without limit | Fixed | this PR |
| D-40 | Frontend | High | A non-JSON or wrong-shaped API response blanked the whole app (white screen) | Fixed | this PR |
| D-41 | Frontend | Medium | Analytics scrolled sideways at 320 px wide | Fixed | this PR |
| D-42 | Frontend | Medium | Dimmed headline words on the landing page failed the contrast check | Fixed | this PR |
| D-43 | Security | Medium | `python main.py` listened on all network interfaces, exposing the demo accounts | Fixed | this PR |
| D-44 | CI | Medium | `npm run lint` failed after the dev-dependency bump (stricter react-hooks rules) | Fixed | #10 |
| D-45 | Backend | Medium | `Infinity` or `NaN` in a JSON body made the validation error response crash with a 500 | Fixed | this PR |
| O-08 | Local run | Unknown | "Internal server error" when running locally | Resolved: gone after reinstalling dependencies (reported by the owner) | |
| O-10 | Tooling | Low | 18 moderate `npm audit` advisories in the Jest test toolchain (dev only, nothing shipped) | **Open**, accepted; see below | |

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

### Found by the testing campaign (see TESTING.md)

**D-33 Login timing.** Unknown emails skipped the password hash, so they answered much faster than known ones.
Now every attempt verifies against a dummy hash. Test: `test_login_takes_similar_time_for_unknown_and_known_users`.

**D-34 No brute-force limit.** Now 5 wrong passwords per sign-in name and client address in 60 seconds returns 429 with
`Retry-After`; a good sign-in clears the count. `LOGIN_MAX_FAILURES` changes it. The counter is in memory and per process,
and it keys on the client address, so behind a proxy configure the proxy to pass the real address. Tests:
`test_repeated_failed_logins_are_throttled`, `test_throttle_is_per_account_and_clears_after_a_good_login`.

**D-35 Nested JSON crash.** 5,000 nested brackets raised `RecursionError`. Now a 400. Test: `test_deeply_nested_json_is_handled`.

**D-36 No size limits.** Requests over `MAX_BODY_BYTES` (1 MB) get 413 (the check uses the Content-Length header, so put a
proxy limit in front for production). Email 254, name 100, password 128 and provider fields 512 characters at most.
Tests: `test_oversized_request_body_is_refused`, `test_field_length_limits`.

**D-37 Security headers.** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` on every
response, including errors. Test: `test_security_headers_are_present`.

**D-38 Save failure became a 500.** If the data file could not be written, the client saw an error although the change had
happened. The failure is now logged and the request succeeds. Test: `test_a_failed_save_does_not_turn_a_successful_request_into_a_500`.
*Spot it again:* "Could not save state" in the backend log.

**D-39 Token leak.** Expired tokens are removed whenever a new one is created. Test: `test_expired_tokens_are_cleaned_up_so_memory_cannot_grow_forever`.

**D-40 White screen on a bad response.** Every page assumed lists. An HTML error page from a proxy, or `null`, crashed React and
unmounted everything. Now non-JSON answers are rejected in `apiService` (the page shows its normal "Couldn't load" message) and an
`ErrorBoundary` keeps any other crash inside the page, with a "Try again" button. Tests: `e2e/failures.spec.ts` (6 failure modes x 8 pages).
*Spot it again:* a blank page after the backend or a proxy misbehaves.

**D-41 Analytics at 320 px.** Grid children need `min-w-0` or a wide child pushes the page sideways. Test: `e2e/responsive.spec.ts`.

**D-42 Landing contrast.** Inactive headline words were at 35% opacity (about 2.9:1). Now 55%. Test: `e2e/a11y.spec.ts`.

**D-43 Binding.** `python main.py` now listens on 127.0.0.1; set `HOST=0.0.0.0` to expose it. Found by bandit (B104).

**D-44 CI lint.** Fixed in PR #10 (effects that set state synchronously, an error thrown without its cause).

**D-45 Non-finite numbers.** FastAPI's default 422 body echoes the submitted value, and JSON cannot hold `Infinity`, so the error reply failed to serialise. Errors now return only `loc`, `msg` and `type`, which also stops them echoing input back. Found by fuzzing. Test: `test_non_finite_numbers_in_json_get_a_422_and_the_input_is_not_echoed`.

## Open items

**O-08 Local "Internal server error": resolved.** It stopped after a fresh `git pull`, `npm install` and
`pip install -r requirements.txt`, so the cause was stale packages from before the fixes. If it returns, copy the traceback from the
backend terminal (it carries an error id) and add it here.

**O-09 Real cloud data.** Resources, recommendations and analytics are still built-in sample data; there are no real
cloud SDK calls.

**O-10 Jest toolchain advisories.** `npm audit` reports 18 moderate advisories, all dev only (inside Jest's coverage and
glob tooling). Production dependencies report 0. `npm audit fix` cannot resolve them without a breaking Jest/ts-jest
major change, so they are accepted for now. Recheck when ts-jest publishes support for the newer Jest packages.
