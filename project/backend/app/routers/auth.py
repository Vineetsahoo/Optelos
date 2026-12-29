from fastapi.concurrency import run_in_threadpool
from fastapi import APIRouter, HTTPException, Depends, Request, Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List, Optional, Dict
from datetime import datetime
import hashlib, hmac, logging, os, secrets, threading, uuid
from app.models import User, UserCreate, UserLogin, Token
from app.auth import get_current_user, create_access_token, _token_key, request_token, verify_token, cookies_enabled, set_session_cookie, clear_session_cookie
from app.passwords import hash_password, needs_rehash, verify_password
from app import repo
from app.roles import get_role_permissions

logger = logging.getLogger(__name__)

router = APIRouter()

# Authentication endpoints. Counters live in the database (repo.counter_*), so every server process shares them.
LOGIN_MAX_FAILURES = int(os.getenv("LOGIN_MAX_FAILURES", "5"))    # per address and account
LOGIN_MAX_ACCOUNT = int(os.getenv("LOGIN_MAX_ACCOUNT", "20"))     # per account, from any address
LOGIN_MAX_ADDRESS = int(os.getenv("LOGIN_MAX_ADDRESS", "30"))     # per address, for any account
REGISTER_MAX = int(os.getenv("REGISTER_MAX", "10"))               # registrations per address
LOGIN_WINDOW_SECONDS = 60

_DUMMY_HASH = hash_password("not-a-real-password")  # lets unknown emails cost the same time as known ones
_HASHING = threading.BoundedSemaphore(2)  # at most two password hashes at once: each needs 32 MiB, and the free tier has 512 MB


def _key(*parts: str) -> str:
    """Counter keys are hashed, so the table holds no email or address"""
    return hashlib.sha256("|".join(parts).encode()).hexdigest()


def _reserve_attempt(limits) -> None:
    """limits: (key, maximum) pairs. Counts this attempt now, before any slow hashing, so a burst of simultaneous
    requests cannot all pass the check. 429 with Retry-After when any counter is over its maximum."""
    counts = [(key, maximum, repo.counter_hit(key, LOGIN_WINDOW_SECONDS)) for key, maximum in limits]
    for key, maximum, count in counts:
        if count > maximum:
            _, wait = repo.counter_state(key, LOGIN_WINDOW_SECONDS)
            raise HTTPException(status_code=429, detail="Too many attempts. Wait a minute and try again.", headers={"Retry-After": str(wait)})


def _limited(fn, *args):
    with _HASHING:  # waits in a worker thread, never on the event loop
        return fn(*args)


async def _hash_work(fn, *args):
    return await run_in_threadpool(_limited, fn, *args)  # off the event loop, so a slow hash does not stall other requests

def client_address(request: Request) -> str:
    """The caller's address. X-Forwarded-For is believed only when X-Proxy-Secret matches PROXY_SECRET (set on the
    Vercel proxy and here), because anyone can send that header. The last entry is the one the proxy added."""
    secret = os.getenv("PROXY_SECRET", "")
    forwarded = request.headers.get("x-forwarded-for", "")
    if secret and forwarded and hmac.compare_digest(request.headers.get("x-proxy-secret", "").encode(), secret.encode()):
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "?"

@router.post("/api/auth/login", response_model=Token)
async def login(user_login: UserLogin, request: Request, response: Response):
    """Authenticate user and return token"""
    email = user_login.email.strip().lower()
    address = client_address(request)
    pair, account, whole = _key("pair", address, email), _key("account", email), _key("address", address)
    _reserve_attempt([(pair, LOGIN_MAX_FAILURES), (account, LOGIN_MAX_ACCOUNT), (whole, LOGIN_MAX_ADDRESS)])
    user = repo.get_user_by_email(email)
    stored_password = repo.get_password_hash(email) or _DUMMY_HASH
    password_ok = await _hash_work(verify_password, user_login.password, stored_password)
    if not user or not password_ok:
        # An unknown email may be a mistyped password, so it is not stored; no organization can read this row
        repo.audit(user.org_id if user else None, "auth.login_failed", actor=user, address=address)
        raise HTTPException(status_code=401, detail="Invalid email or password")
    repo.counter_clear(pair)
    repo.counter_refund(account)  # only failures count against the account and the address
    repo.counter_refund(whole)
    if needs_rehash(stored_password):  # parameters were raised since this hash was made
        repo.set_password_hash(email, await _hash_work(hash_password, user_login.password))
    user = repo.get_user_by_email(email)  # read again: an admin may have changed it while the password was being checked
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User account is disabled")
    # Update last login
    user.last_login_at = datetime.now()
    repo.set_last_login(user.id, user.last_login_at)
    # Create token
    access_token = create_access_token(user)
    repo.audit(user.org_id, "auth.login", actor=user, address=address)
    if cookies_enabled():
        set_session_cookie(response, access_token)
    return Token(access_token=access_token, user=user)

@router.post("/api/auth/register", response_model=User)
async def register(user_create: UserCreate, request: Request):
    """Register new user"""
    if repo.counter_hit(_key("register", client_address(request)), LOGIN_WINDOW_SECONDS) > REGISTER_MAX:
        raise HTTPException(status_code=429, detail="Too many attempts. Wait a minute and try again.", headers={"Retry-After": str(LOGIN_WINDOW_SECONDS)})
    email = user_create.email.strip().lower()
    password_hash = await _hash_work(hash_password, user_create.password)  # before the lookup, so a taken email costs the same time
    # Self-registration is always "viewer"; an admin can raise the role via PUT /api/users/{id}
    new_user = User(
        id=f"user-{uuid.uuid4().hex[:8]}",
        email=email,
        name=user_create.name,
        role="viewer",
        permissions=get_role_permissions("viewer"),
        created_at=datetime.now(),
        is_active=True
    )
    try:
        if repo.get_user_by_email(email):
            raise repo.EmailTaken(email)
        repo.create_workspace(new_user, password_hash)
    except repo.EmailTaken:  # also when a simultaneous request won the race; the unique key decides
        # shortcut: the 400 still tells a caller the address is taken; hiding that needs email confirmation
        raise HTTPException(status_code=400, detail="This account could not be created")
    return new_user

@router.get("/api/auth/me", response_model=User)
async def get_current_user_profile(current_user: User = Depends(get_current_user)):
    """Get current user profile"""
    return current_user

@router.post("/api/auth/ws-ticket")
async def ws_ticket(request: Request, current_user: User = Depends(get_current_user),
                    credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """A 30-second, single-use ticket for opening a WebSocket (the session token itself never goes in a URL)"""
    ticket = secrets.token_urlsafe(32)
    repo.add_ws_ticket(_token_key(ticket), _token_key(request_token(request, credentials)), current_user)
    return {"ticket": ticket, "expires_in": repo.WS_TICKET_SECONDS}

@router.post("/api/auth/logout-all")
async def logout_all(request: Request, response: Response, current_user: User = Depends(get_current_user)):
    """Sign out of every device"""
    repo.delete_user_sessions(current_user.id)
    repo.audit(current_user.org_id, "auth.logout_all", actor=current_user, address=client_address(request))
    clear_session_cookie(response)
    return {"message": "Signed out everywhere"}

@router.post("/api/auth/logout")
async def logout(request: Request, response: Response, credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Logout user and revoke the token server-side"""
    token = request_token(request, credentials)
    if token:
        who = verify_token(token)
        repo.delete_session(_token_key(token))
        if who:
            repo.audit(who.org_id, "auth.logout", actor=who, address=client_address(request))
    clear_session_cookie(response)
    return {"message": "Logged out successfully"}
