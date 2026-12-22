from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query

from app import repo
from app.auth import require
from app.models import User

router = APIRouter()


@router.get("/api/audit")
async def get_audit(action: Optional[str] = Query(None, max_length=64), limit: int = Query(50, ge=1, le=200),
                    before: Optional[datetime] = None, current_user: User = Depends(require("view_audit_logs"))):
    """Newest first, this organization only. Read only: there is no way to change or remove an event."""
    return repo.list_audit(current_user.org_id, action, limit, before)
