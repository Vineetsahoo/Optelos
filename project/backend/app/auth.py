from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional
from datetime import datetime, timedelta
import hashlib, secrets

from app import repo
from app.models import User

security = HTTPBearer()


def _token_key(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_access_token(user: User) -> str:
    """Create an opaque random token; only its sha256 is stored, so nothing in the database can be used to sign in"""
    token = secrets.token_urlsafe(32)
    repo.add_session(_token_key(token), user.id, datetime.now() + timedelta(hours=24))
    return token


def verify_token(token: str) -> Optional[User]:
    """The user a live token belongs to, or None"""
    return repo.get_session_user(_token_key(token))


async def get_current_user(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    """Get current authenticated user"""
    user = verify_token(credentials.credentials) if credentials else None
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
