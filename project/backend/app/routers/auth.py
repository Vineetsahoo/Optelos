from fastapi import APIRouter, HTTPException, Depends, Request, Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List, Optional, Dict
from datetime import datetime
import hmac, logging, os, secrets, uuid, time
from app.models import User, UserCreate, UserLogin, Token
from app.auth import get_current_user, create_access_token, _token_key, request_token, cookies_enabled, set_session_cookie, clear_session_cookie
from app.passwords import hash_password, verify_password
from app import repo
from app.roles import get_role_permissions

logger = logging.getLogger(__name__)

router = APIRouter()

# Authentication endpoints
LOGIN_MAX_FAILURES = int(os.getenv("LOGIN_MAX_FAILURES", "5"))

LOGIN_WINDOW_SECONDS = 60
failed_logins: Dict[str, List[float]] = {}  # "ip|email" -> times of recent failures (in memory, per process)

_DUMMY_HASH = hash_password("not-a-real-password")  # lets unknown emails cost the same time as known ones

def _recent_failures(key: str) -> List[float]:
    cutoff = time.monotonic() - LOGIN_WINDOW_SECONDS
    recent = [t for t in failed_logins.get(key, []) if t > cutoff]
    if recent:
        failed_logins[key] = recent
    else:
        failed_logins.pop(key, None)
    return recent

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
    key = f"{client_address(request)}|{email}"
    if len(_recent_failures(key)) >= LOGIN_MAX_FAILURES:
        raise HTTPException(status_code=429, detail="Too many failed sign-ins. Wait a minute and try again.", headers={"Retry-After": str(LOGIN_WINDOW_SECONDS)})
    user = repo.get_user_by_email(email)
    stored_password = repo.get_password_hash(email) or _DUMMY_HASH
    password_ok = verify_password(user_login.password, stored_password)
    if not user or not password_ok:
        if len(failed_logins) > 10_000:  # forget stale keys so random emails cannot grow this forever
            for k in list(failed_logins):
                _recent_failures(k)
        failed_logins.setdefault(key, []).append(time.monotonic())
        raise HTTPException(status_code=401, detail="Invalid email or password")
    failed_logins.pop(key, None)
    if not user.is_active:
        raise HTTPException(status_code=401, detail="User account is disabled")
    # Update last login
    user.last_login_at = datetime.now()
    repo.save_user(user)
    # Create token
    access_token = create_access_token(user)
    if cookies_enabled():
        set_session_cookie(response, access_token)
    return Token(access_token=access_token, user=user)

@router.post("/api/auth/register", response_model=User)
async def register(user_create: UserCreate):
    """Register new user"""
    email = user_create.email.strip().lower()
    if repo.get_user_by_email(email):
        raise HTTPException(status_code=400, detail="Email already registered")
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
    # Store user and password
    try:
        repo.add_user(new_user, hash_password(user_create.password))
    except repo.EmailTaken:  # a simultaneous request won the race; the unique key decides
        raise HTTPException(status_code=400, detail="Email already registered")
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
async def logout_all(response: Response, current_user: User = Depends(get_current_user)):
    """Sign out of every device"""
    repo.delete_user_sessions(current_user.id)
    clear_session_cookie(response)
    return {"message": "Signed out everywhere"}

@router.post("/api/auth/logout")
async def logout(request: Request, response: Response, credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Logout user and revoke the token server-side"""
    token = request_token(request, credentials)
    if token:
        repo.delete_session(_token_key(token))
    clear_session_cookie(response)
    return {"message": "Logged out successfully"}
