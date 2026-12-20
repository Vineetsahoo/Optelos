from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime, timedelta
import logging, os

from app.models import PlaybookExecution, User
from app.auth import get_current_user
from app.store import data_store
logger = logging.getLogger(__name__)

router = APIRouter()

# Playbook Executions
# The demo has no real runner: an execution is "completed" EXECUTION_SECONDS after it starts.
EXECUTION_SECONDS = float(os.getenv("EXECUTION_SECONDS", "5"))

def settle_executions() -> None:
    now = datetime.now()
    for e in data_store.executions:
        if e.status == "running" and e.started_at and (now - e.started_at).total_seconds() >= EXECUTION_SECONDS:
            e.status = "completed"
            e.completed_at = e.started_at + timedelta(seconds=EXECUTION_SECONDS)
            e.duration = round(EXECUTION_SECONDS)
            rec = next((r for r in data_store.recommendations
                        if r.playbook_template == e.playbook_id and r.resource_ids == e.resources_affected), None)
            e.actual_savings = rec.impact if rec else None

@router.get("/api/executions", response_model=List[PlaybookExecution])
async def get_executions(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get playbook executions with optional status filtering"""
    settle_executions()
    executions = data_store.executions
    
    if status:
        executions = [e for e in executions if e.status == status]
    
    return sorted(executions, key=lambda x: x.started_at or datetime.min, reverse=True)

@router.get("/api/executions/{execution_id}")
async def get_execution(
    execution_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get specific execution by ID"""
    settle_executions()
    execution = next((e for e in data_store.executions if e.id == execution_id), None)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    
    return execution

