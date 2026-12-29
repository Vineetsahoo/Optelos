from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import DataError
from contextlib import asynccontextmanager
import asyncio, logging, os, time, uuid

from app import limits, logs
from app.auth import cookies_enabled, COOKIE_NAME, allowed_origins
from app.seed import init_db
from app.realtime import generate_periodic_alerts
from app.awssync import auto_sync_loop
from app.routers import system, auth, resources, recommendations, executions, alerts, analytics, providers, playbooks, dashboard, users, audit, ws, aws, settings

# Set up logging
logs.configure()
logger = logging.getLogger(__name__)
access_log = logging.getLogger("app.access")

# Lifespan event handler
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    alerts_task = asyncio.create_task(generate_periodic_alerts())  # keep a reference or it can be garbage collected
    sync_task = asyncio.create_task(auto_sync_loop())  # does nothing unless AWS_AUTO_SYNC_HOURS is set
    logger.info("AI Cloud Cost Optimizer API started successfully")
    yield
    # Shutdown
    alerts_task.cancel()
    sync_task.cancel()
    logger.info("AI Cloud Cost Optimizer API shutting down")

app = FastAPI(
    title="AI Cloud Cost Optimizer API",
    description="Backend API for AI-powered cloud cost optimization platform",
    version="1.0.0",
    lifespan=lifespan
)

# Registered before CORS so CORS stays outermost: a crash then still reaches the browser as a readable
# 500 with the request's id to find in the log, instead of a bare network/CORS error.
MAX_BODY_BYTES = int(os.getenv("MAX_BODY_BYTES", "1000000"))
SECURITY_HEADERS = {"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer"}
# The API returns only data, so nothing may load from it or frame it. The interactive docs need their CDN viewer.
API_CSP = "default-src 'none'; frame-ancestors 'none'"
DOCS_PATHS = {"/docs", "/docs/oauth2-redirect", "/redoc"}

@app.middleware("http")
async def log_unhandled_errors(request: Request, call_next):
    try:
        # shortcut: only the Content-Length header is checked, so a chunked upload is not capped; put a proxy limit in front for production
        if int(request.headers.get("content-length") or 0) > MAX_BODY_BYTES:
            response = JSONResponse(status_code=413, content={"detail": f"Request body is larger than {MAX_BODY_BYTES} bytes"})
        else:
            response = await call_next(request)
    except Exception:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        response = JSONResponse(status_code=500, content={"detail": f"Internal server error (id {logs.request_id.get()}). See the backend log."})
    return response

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
CLIENT_HEADER = "x-optelos-client"

@app.middleware("http")
async def csrf_guard(request: Request, call_next):
    """With AUTH_COOKIES on, a state-changing request that relies on the cookie (or signs in) must come from a listed
    origin, matched exactly, and carry a custom header a plain cross-site form cannot set. Bearer-token requests
    without the cookie are not exposed to CSRF and pass."""
    if cookies_enabled() and request.method not in SAFE_METHODS:
        signs_in = request.url.path in ("/api/auth/login", "/api/auth/register")
        if signs_in or COOKIE_NAME in request.cookies:
            if request.headers.get("origin") not in CORS_ORIGINS or CLIENT_HEADER not in request.headers:
                return JSONResponse(status_code=403, content={"detail": "Cross-site request refused"})
    return await call_next(request)

@app.exception_handler(RequestValidationError)
async def validation_failed(request: Request, exc: RequestValidationError):
    # FastAPI's default body echoes the submitted value, and fails to serialise it when it is Infinity or NaN; send only where and why
    return JSONResponse(status_code=422, content={"detail": [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in exc.errors()]})

@app.exception_handler(DataError)
async def unstorable_value(request: Request, exc: DataError):
    # e.g. a NUL byte in text: Postgres refuses it, SQLite accepts it; either way the client gets a 400, not a 500
    return JSONResponse(status_code=400, content={"detail": "The request contains a value the database cannot store"})

@app.exception_handler(RecursionError)
async def too_deeply_nested(request: Request, exc: RecursionError):
    return JSONResponse(status_code=400, content={"detail": "Request body is nested too deeply"})


# Inside CORS, so the page can read the refusal and its Retry-After
@app.middleware("http")
async def general_rate_limit(request: Request, call_next):
    if request.method != "OPTIONS" and request.url.path not in limits.EXEMPT_PATHS:
        wait = limits.over_limit(auth.client_address(request))
        if wait:
            return JSONResponse(status_code=429, content={"detail": "Too many requests. Wait a minute and try again."}, headers={"Retry-After": str(wait)})
    return await call_next(request)


# CORS middleware: comma-separated CORS_ORIGINS env var, defaulting to the local dev servers
CORS_ORIGINS = allowed_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After", "X-Request-ID"],  # so a page on another origin can say how long to wait, and quote the id
)

# Added last so it is outermost: refusals and preflights get an id and a log line too
@app.middleware("http")
async def request_context(request: Request, call_next):
    sent = request.headers.get("x-request-id", "")
    rid = sent if logs.SAFE_ID.fullmatch(sent) else uuid.uuid4().hex[:12]
    token = logs.request_id.set(rid)
    start = time.perf_counter()
    try:
        response = await call_next(request)
        response.headers["X-Request-ID"] = rid
        response.headers.update(SECURITY_HEADERS)
        if request.url.path not in DOCS_PATHS:
            response.headers["Content-Security-Policy"] = API_CSP
        duration = round((time.perf_counter() - start) * 1000, 1)
        access_log.log(logging.ERROR if response.status_code >= 500 else logging.INFO, "%s %s %s", request.method, request.url.path,
                       response.status_code, extra={"method": request.method, "path": request.url.path, "status": response.status_code, "duration_ms": duration})
        return response
    finally:
        logs.request_id.reset(token)


for _r in (system, auth, resources, recommendations, executions, alerts, analytics, providers, playbooks, dashboard, users, audit, ws, aws, settings):
    app.include_router(_r.router)

init_db()
