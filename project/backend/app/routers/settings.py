from fastapi import APIRouter, Depends

from app import repo
from app.auth import get_current_user
from app.models import NotificationPrefs, User

router = APIRouter()

# Each person's own preferences. Optelos sends no notifications yet; these are stored for when it does.
_DEFAULTS = {"cost_alerts": True, "recommendations": True, "security_alerts": True}


@router.get("/api/settings/notifications", response_model=NotificationPrefs)
async def get_notifications(current_user: User = Depends(get_current_user)):
    return {**_DEFAULTS, **(repo.get_notification_prefs(current_user.id) or {})}


@router.put("/api/settings/notifications", response_model=NotificationPrefs)
async def save_notifications(prefs: NotificationPrefs, current_user: User = Depends(get_current_user)):
    repo.save_notification_prefs(current_user.id, prefs.model_dump())
    return prefs
