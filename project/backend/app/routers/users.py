from fastapi import APIRouter, HTTPException, Depends
from typing import List
import logging
from app.models import User, UserUpdate
from app.auth import get_current_user
from app import repo
from app.roles import ROLES, get_role_permissions

logger = logging.getLogger(__name__)

router = APIRouter()

# User Management Endpoints
@router.get("/api/users", response_model=List[User])
async def get_users(current_user: User = Depends(get_current_user)):
    """Get all users (admin only)"""
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return repo.list_users(current_user.org_id)

@router.put("/api/users/{user_id}", response_model=User)
async def update_user(
    user_id: str,
    updates: UserUpdate,
    current_user: User = Depends(get_current_user)
):
    """Update user (admin only or own profile)"""
    if current_user.role != "admin" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    # Find user by ID
    target_user = repo.get_user_by_id(current_user.org_id, user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    changes = updates.model_dump(exclude_unset=True)
    is_admin = current_user.role == "admin"
    if "role" in changes:
        if changes["role"] not in ROLES:
            raise HTTPException(status_code=422, detail=f"Role must be one of {ROLES}")
    # Admin-only fields are ignored for non-admins; an admin may not remove their own admin access
    if target_user.id == current_user.id and (changes.get("is_active") is False or changes.get("role", "admin") != "admin") and is_admin:
        raise HTTPException(status_code=400, detail="You cannot demote or deactivate your own admin account")
    before = {"role": target_user.role, "is_active": target_user.is_active, "name": target_user.name}
    if "name" in changes:
        target_user.name = changes["name"]
    if "role" in changes and is_admin:
        target_user.role = changes["role"]
        target_user.permissions = get_role_permissions(changes["role"])
    if "is_active" in changes and is_admin:
        target_user.is_active = changes["is_active"]
    repo.save_user(target_user)
    diff = {k: {"from": before[k], "to": v} for k, v in
            {"role": target_user.role, "is_active": target_user.is_active, "name": target_user.name}.items() if v != before[k]}
    if diff:
        repo.audit(current_user.org_id, "user.update", actor=current_user, target=target_user.id, detail=diff)
    if ("role" in changes and is_admin) or ("is_active" in changes and is_admin):
        repo.delete_user_sessions(target_user.id)  # new rights or a lock-out take effect at once; they sign in again
    return target_user
