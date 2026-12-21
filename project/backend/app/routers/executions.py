from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime, timedelta
import logging, os
from app.models import PlaybookExecution, User
from app.auth import get_current_user
from app import repo

logger = logging.getLogger(__name__)

router = APIRouter()

# Playbook Executions
# The demo has no real runner: an execution is "completed" EXECUTION_SECONDS after it starts.
EXECUTION_SECONDS = float(os.getenv("EXECUTION_SECONDS", "5"))

def settle_executions(org_id: str) -> None:
    now = datetime.now()
    recs = repo.list_recommendations(org_id)
    for e in repo.list_executions(org_id, "running"):
        if e.status == "running" and e.started_at and (now - e.started_at).total_seconds() >= EXECUTION_SECONDS:
            e.status = "completed"
            e.completed_at = e.started_at + timedelta(seconds=EXECUTION_SECONDS)
            e.duration = round(EXECUTION_SECONDS)
            rec = next((r for r in recs
                        if r.playbook_template == e.playbook_id and r.resource_ids == e.resources_affected), None)
            e.actual_savings = rec.impact if rec else None
            repo.save_execution(org_id, e)

@router.get("/api/executions", response_model=List[PlaybookExecution])
async def get_executions(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get playbook executions with optional status filtering"""
    settle_executions(current_user.org_id)
    executions = repo.list_executions(current_user.org_id, status or None)
    return sorted(executions, key=lambda x: x.started_at or datetime.min, reverse=True)

@router.get("/api/executions/{execution_id}")
async def get_execution(
    execution_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get specific execution by ID"""
    settle_executions(current_user.org_id)
    execution = repo.get_execution(current_user.org_id, execution_id)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    return execution
