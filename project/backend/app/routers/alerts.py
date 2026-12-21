from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime
import logging
from app.models import Alert, User
from app.auth import get_current_user, require
from app import repo

logger = logging.getLogger(__name__)

router = APIRouter()

# Alerts
@router.get("/api/alerts", response_model=List[Alert])
async def get_alerts(
    severity: Optional[str] = None,
    resolved: Optional[bool] = None,
    current_user: User = Depends(get_current_user)
):
    """Get alerts with optional filtering"""
    alerts = repo.list_alerts(current_user.org_id)
    if severity:
        alerts = [a for a in alerts if a.severity == severity]
    if resolved is not None:
        if resolved:
            alerts = [a for a in alerts if a.resolved_at is not None]
        else:
            alerts = [a for a in alerts if a.resolved_at is None]
    return sorted(alerts, key=lambda x: x.created_at, reverse=True)

@router.post("/api/alerts/{alert_id}/acknowledge")
async def acknowledge_alert(
    alert_id: str,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Acknowledge an alert"""
    alert = repo.get_alert(current_user.org_id, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged_at = datetime.now()
    repo.save_alert(current_user.org_id, alert)
    return {"message": "Alert acknowledged"}

@router.post("/api/alerts/{alert_id}/resolve")
async def resolve_alert(
    alert_id: str,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Resolve an alert"""
    alert = repo.get_alert(current_user.org_id, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.resolved_at = datetime.now()
    repo.save_alert(current_user.org_id, alert)
    return {"message": "Alert resolved"}
