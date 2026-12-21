from fastapi import HTTPException, Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional
from datetime import datetime, timedelta
import hashlib, os, secrets

from app import repo
from app.models import User

security = HTTPBearer(auto_error=False)
COOKIE_NAME = "__Host-session"  # the __Host- prefix makes browsers refuse it unless Secure, Path=/ and no Domain


def cookies_enabled() -> bool:
    """AUTH_COOKIES switch, read per request so it can be turned off without a code change"""
    return os.getenv("AUTH_COOKIES", "").lower() in ("1", "true", "yes", "on")


def set_session_cookie(response, token: str) -> None:
    response.set_cookie(COOKIE_NAME, token, max_age=int(repo.SESSION_ABSOLUTE.total_seconds()), path="/",
                        secure=True, httponly=True, samesite="lax")


def clear_session_cookie(response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", secure=True, httponly=True, samesite="lax")


def _token_key(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_access_token(user: User) -> str:
    """Create an opaque random token; only its sha256 is stored, so nothing in the database can be used to sign in"""
    token = secrets.token_urlsafe(32)
    repo.add_session(_token_key(token), user.id)
    return token


def allowed_origins() -> list:
    """Exact origins that may call the API or open a WebSocket (comma-separated CORS_ORIGINS)"""
    return [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",") if o.strip()]


def verify_token(token: str) -> Optional[User]:
    """The user a live token belongs to, or None"""
    return repo.get_session_user(_token_key(token))


def request_token(request: Request, credentials: Optional[HTTPAuthorizationCredentials]) -> Optional[str]:
    """The bearer token if sent, else the session cookie (only while AUTH_COOKIES is on)"""
    if credentials:
        return credentials.credentials
    return request.cookies.get(COOKIE_NAME) if cookies_enabled() else None


async def get_current_user(request: Request, credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    """Get current authenticated user"""
    token = request_token(request, credentials)
    user = verify_token(token) if token else None
    if not user:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    return user


def require(permission: str):
    """Dependency: the logged-in user must hold this permission (see get_role_permissions)"""
    async def check(current_user: User = Depends(get_current_user)) -> User:
        if permission not in current_user.permissions:
            raise HTTPException(status_code=403, detail=f"Missing permission: {permission}")
        return current_user
    return check


async def get_current_user_optional(credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Get current user but allow unauthenticated access"""
    if not credentials:
        return None
    return verify_token(credentials.credentials)
