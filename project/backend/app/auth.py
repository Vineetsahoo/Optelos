from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional, Dict
from datetime import datetime, timedelta
import hashlib, secrets

from app.models import User
from app.store import data_store

security = HTTPBearer()

# shortcut: opaque tokens kept in memory, lost on restart; switch to signed JWTs when there is a real DB
active_tokens: Dict[str, tuple] = {}  # sha256(token) -> (email, expires_at); only hashes are stored or saved

def _token_key(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_access_token(user: User) -> str:
    """Create an opaque random token; nothing in it can be forged or edited by the client"""
    now = datetime.now()
    for k in [k for k, (_, exp) in active_tokens.items() if exp < now]:  # drop expired tokens so the dict cannot grow forever
        del active_tokens[k]
    token = secrets.token_urlsafe(32)
    active_tokens[_token_key(token)] = (user.email, datetime.now() + timedelta(hours=24))
    return token

def verify_token(token: str) -> Optional[User]:
    """Verify access token and return user"""
    entry = active_tokens.get(_token_key(token))
    if not entry:
        return None
    email, expires_at = entry
    if datetime.now() > expires_at:
        active_tokens.pop(_token_key(token), None)
        return None
    user = data_store.users.get(email)
    return user if user and user.is_active else None

# Authentication dependency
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

# Optional authentication (allows unauthenticated access)
async def get_current_user_optional(credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Get current user but allow unauthenticated access"""
    if not credentials:
        return None
    
    return verify_token(credentials.credentials)
