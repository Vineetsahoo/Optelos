# Testing

What has been tested in this project, how to run each kind of test, what it found, and what has **not** been tested.
Update the tables whenever you run a test type again. Defects found are in [DEFECTS.md](DEFECTS.md) (IDs D-33 to D-45).

Last full run: 2026-12-05, Python 3.13, Node 22, Chromium (Playwright 1.63).

## Result at a glance

| Test type | Tool | Tests | Result |
|---|---|---|---|
| Unit and API (functional) | pytest, Jest | 23 + 2 | Pass |
| Security: authentication, authorization, injection, limits, CORS, headers, WebSocket | pytest | 160 | Pass |
| Fuzzing (random bodies, queries, paths, methods) | pytest + Hypothesis | 2 | Pass |
| Concurrency and race conditions | pytest (threads) | 6 | Pass |
| Resilience and chaos (crash, bad files, full disk) | pytest | 13 | Pass |
| Performance smoke | pytest | 2 | Pass |
| Load, spike and soak | `backend/loadtest.py` | 35,000 requests | Pass |
| Static analysis (backend) | bandit | 1 file | Pass (low findings accepted) |
| Static analysis (frontend) | TypeScript, ESLint | whole `src` | Pass, 0 warnings |
| Dependency vulnerabilities | pip-audit, npm audit | all | Pass for shipped code; see "Known issues" |
| Secrets scan | regex scan of tracked files | all | Pass |
| End to end (real backend and frontend) | Playwright | 5 | Pass |
| Failure injection in the UI (mocked API) | Playwright | 57 | Pass |
| Cross-site scripting in the UI | Playwright | 3 | Pass |
| Accessibility (WCAG 2.1 A/AA) | Playwright + axe-core | 10 | Pass |
| Responsive layout (320 to 1920 px) | Playwright | 8 | Pass |
| Keyboard, focus, reduced motion, zoom | Playwright | 5 | Pass |
| Build and bundle size | Vite | 1 | 393 kB JS (136 kB gzip), 37 kB CSS |

Backend total: 202 tests (23 of them are the original functional tests). Browser total: 91 tests (`npx playwright test --list`) plus 4 in cookie-session mode (`npm run test:e2e:cookies`, its own ports 3001 and 8001). Unit tests: 22 (`npm test`).

## How to run

```bash
# Backend (from project/backend, with requirements.txt installed plus: pip install -r requirements-dev.txt)
python -m pytest -q                      # all 202 tests, about 2 minutes
bandit -q -r main.py -ll                 # static security scan
pip-audit -r requirements.txt            # known vulnerabilities in dependencies

# Frontend (from project)
npm run type-check && npm run lint && npm test && npm run build
npm audit --omit=dev

# Browser tests (starts both servers itself; set PYTHON if "python" is not the one with the backend packages)
npx playwright install chromium         # first time only
npx playwright test                      # about 6 minutes
npx playwright test a11y                 # one file

# Load and soak (start the backend first with LOGIN_MAX_FAILURES=100000)
python loadtest.py --requests 3000 --concurrency 50
python loadtest.py --requests 30000 --pid <uvicorn pid>     # also reports memory growth (Linux)
```

CI runs the frontend checks, the whole backend suite with bandit and pip-audit, and the browser tests on every pull request.

## What each type covers

### Security
Files: `backend/test_security.py`

- **Every route is discovered from the app**, so a new endpoint added without a login check fails the test.
- Authentication: no token, malformed tokens (nine kinds), wrong scheme, tampered, expired, logged out and deactivated users all get 401 on every protected route. Tokens are random and unique.
- Authorization: the role matrix (viewer, analyst, manager, admin) against every guarded action; no one can edit another user; no privilege escalation through your own profile; registration ignores `role`, `permissions`, `id` and other extra fields; an admin cannot lock themselves out.
- Information leaks: password hashes and provider secrets never appear in any response; errors never contain stack traces or file paths; a crash returns only an error id.
- Injection: 30 hostile strings (SQL, NoSQL, script tags, template, JNDI, path traversal, CRLF, null bytes, RTL and emoji, 10,000 characters, `NaN`, `1e999`) sent through login, register, every query parameter the routes read, hostile path values, JSON bodies and headers. Nothing crashes, nothing logs in, nothing is reflected.
- Malformed input: invalid JSON, wrong content types, arrays and `null` as bodies, 5,000-level nesting, `Infinity`/`NaN`, invalid UTF-8.
- Limits: 5 MB body refused, field length limits, numeric ranges bounded.
- Brute force: the sixth wrong password inside a minute gets 429; the throttle is per account and clears after a good sign-in.
- Timing: unknown and known emails take a similar time to answer.
- CORS: only the dev origin is allowed; look-alike origins (`localhost:3000.evil.example`, `null`, https) are refused.
- Headers: `nosniff`, `X-Frame-Options: DENY`, `no-referrer`.
- WebSocket: no token, empty token, garbage and injection tokens are all refused; hostile messages do not crash it.

Static scan: `bandit` reports no medium or high issues. Seven low findings remain on purpose: `random` is used only for demo data, and one is a false positive on a placeholder string.

### Fuzzing
`backend/test_fuzz.py`. Hypothesis generates random JSON (nested, huge integers, floats, NaN) and random query strings for every route, with and without a token, and random paths and HTTP methods. The only rule is "never a 5xx". It found that an `Infinity` or `NaN` value in a JSON body made the error response itself crash with a 500 (fixed: errors no longer echo the submitted value).

### Concurrency
`backend/test_concurrency.py`. 16 parallel apply requests create exactly one execution; 16 parallel registrations of one email create one account; 32 parallel logins get 32 unique tokens; reads and writes at the same time never fail; double acknowledge and resolve are safe; logout during in-flight requests only gives 200 or 401.

### Resilience and chaos
`backend/test_resilience.py`. A server is started for real, written to, and killed with `kill -9`; the data file is still valid JSON and the restarted server accepts a sign-in. Nine kinds of broken data file (empty, truncated, wrong types, binary, 100 kB of text, bad token dates) all fall back to sample data. A failed disk write no longer fails the request. Expired tokens and failed-login records are cleaned up so memory is bounded.

### Performance
- Smoke (`test_performance.py`): 300 parallel reads, p95 under 1 second, no errors; password hash cost in a safe range.
- Load, `loadtest.py`, 50 at a time: **704 requests per second, median 49 ms, p95 200 ms, p99 307 ms, 0 errors** (3,000 requests).
- Spike, 200 at a time: 373 requests per second, p95 1.6 s, p99 2.6 s, max 4.9 s, **0 errors** (2,000 requests). It slows down but does not fail.
- Soak, 30,000 requests: **673 requests per second, p95 219 ms, 0 errors, memory 69 MB before and after** (no leak).
- Measured on a single shared sandbox CPU with one uvicorn worker, so treat the numbers as a baseline for comparing future changes, not as a capacity plan.

### Browser tests
Files in `project/e2e/`. They run against the real backend and frontend, in Chromium.

- `smoke.spec.ts`: landing page, sign-in, every one of the 8 sections loads with no console errors and no failed requests; wrong password; sign-out; a viewer is refused a write by the server.
- `failures.spec.ts`: the API is intercepted after sign-in and made to return a 500, drop the connection, return an HTML page, an empty list, `null` or a number, for **each of the 8 sections** (48 tests). The page must never be blank and the sidebar must keep working. Also: slow responses show a loading state; a 401 signs the user out; 3,000 resources still render in under 5 s; 400-character and empty names do not break the layout.
- `xss.spec.ts`: every text field the API returns is replaced with `<img onerror>` and `<script>` payloads, on all 8 pages; nothing runs and no dialog opens. A registered name containing markup is shown as text. The login form and URL cannot inject script.
- `a11y.spec.ts`: axe-core, WCAG 2.0/2.1 A and AA, on the landing page, the sign-in page and all 8 sections. Serious and critical findings fail the test.
- `responsive.spec.ts`: no sideways scroll at 320, 375, 768, 1024, 1440 and 1920 px on the landing page, sign-in and all 8 sections; the sidebar's user block stays at the bottom of the window while scrolling; buttons on a phone are at least 24 px tall.
- `keyboard.spec.ts`: sign in using only the keyboard; focus rings are visible; the reduced-motion setting leaves all content visible; the sign-in form works at 200% zoom.

## Defects found by this campaign

| ID | Found by | Short description |
|---|---|---|
| D-33 | Security | Login timing revealed which emails exist |
| D-34 | Security | Unlimited password guesses |
| D-35 | Security | Nested JSON gave an unhandled 500 |
| D-36 | Security | No request size or field length limits |
| D-37 | Security | No security headers |
| D-38 | Resilience | Failed disk write turned a success into a 500 |
| D-39 | Resilience | Expired tokens never removed |
| D-40 | Browser failure injection | A bad API response blanked the whole app |
| D-41 | Responsive | Analytics scrolled sideways at 320 px |
| D-42 | Accessibility | Landing headline words failed contrast |
| D-43 | bandit | `python main.py` listened on every network interface |
| D-45 | Fuzzing | An `Infinity` or `NaN` JSON value made the error response crash; error replies no longer echo submitted values |

Each has a regression test; the test that caught it is named in DEFECTS.md.

## Not tested, and why

These are normal in larger organisations and were **not** done. Do not read their absence from the tables as a pass.

| Not done | Why | What to do |
|---|---|---|
| Firefox and Safari (WebKit) | Only Chromium was available | Add `firefox` and `webkit` projects to `playwright.config.ts` and run `npx playwright install` in CI |
| Visual regression (screenshot comparison) | Baselines depend on the operating system and fonts | Generate baselines in CI on Linux and commit them |
| Screen reader testing by a person | Automated checks (axe) find about a third of accessibility problems | Test sign-in and the Recommendations page with NVDA or VoiceOver |
| Real devices and slow networks | Only emulated viewports | Test on a real phone; throttle the network in browser devtools |
| Penetration test by a human, and a dynamic scanner such as OWASP ZAP | Not available here; the tests above are hand-written equivalents | Run ZAP against the running app before any public launch |
| Python 3.10, 3.11, 3.14 and Node 20 | Only Python 3.13 and Node 22 here (CI uses Python 3.12 and Node 22) | Add a version matrix to CI |
| Multiple backend processes | Data is in the database, so workers share it | Counters live in the database, so workers share them |
| Real cloud accounts | The app has no real cloud connector yet | Contract and integration tests come with the first connector |
| Large-scale load (thousands of users, several machines) | One shared CPU | Use k6 or Locust against a staging deployment |
| Mutation testing | Slow and not set up | Try `mutmut` on the security-critical functions |
| Licence compliance, user acceptance and usability studies | Need a decision or real people | Run a licence checker before distribution; watch five people use it |
| Internationalisation and right-to-left | The app is English only | Out of scope until needed |

## Known issues (open)

- **O-10:** `npm audit` shows 18 moderate advisories, all inside the Jest test toolchain; production dependencies show 0. Not shipped. See DEFECTS.md.
- The login and registration limits are kept in the database and use the address the server sees. Behind the Vercel proxy that is the proxy's, so per-address limits apply to everyone together until `PROXY_SECRET` is set on both Vercel and the API (see the README).
- Each registration creates an organization with its own copy of the sample data and no way to invite others. The number of organizations is not capped except by the registration limit, so a public deployment on a small database can be filled with them.
- A SQLite database is seeded with the demo accounts (`admin@company.com`, password `password123`) when empty. A Postgres database is seeded only with `SEED_DEMO=1`; keep that off wherever real data lives.
- The body size limit checks the `Content-Length` header only; put a limit in the reverse proxy for chunked uploads.
