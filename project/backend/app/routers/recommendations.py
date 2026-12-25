from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime
import logging
from app.models import AIRecommendation, PlaybookExecution, User
from app.auth import get_current_user, require
from app import recommend, repo
from app.realtime import manager

logger = logging.getLogger(__name__)

router = APIRouter()

# AI Recommendations
@router.get("/api/recommendations", response_model=List[AIRecommendation])
async def get_recommendations(
    priority: Optional[str] = None,
    category: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get AI recommendations with optional filtering"""
    recommendations = repo.list_recommendations(current_user.org_id)
    if priority:
        recommendations = [r for r in recommendations if r.priority == priority]
    if category:
        recommendations = [r for r in recommendations if r.category == category]
    return sorted(recommendations, key=lambda x: x.created_at, reverse=True)

@router.post("/api/recommendations/generate")
async def generate_recommendations(
    current_user: User = Depends(require("approve_optimizations"))
):
    """Applies the rules in app/recommend.py to this organization's resources. Pending generated recommendations are
    replaced, so running it twice never duplicates; applied ones are kept."""
    found = recommend.evaluate(repo.list_resources(current_user.org_id), current_user.org_id)
    result = repo.replace_generated_recommendations(current_user.org_id, found)
    repo.audit(current_user.org_id, "recommendations.generate", actor=current_user,
               detail={"found": len(found), "added": len(result["added"]), "updated": result["updated"], "removed": result["removed"]})
    for rec in result["added"]:
        await manager.broadcast(current_user.org_id, {
            "type": "new_recommendation",
            "recommendation": rec.model_dump(mode="json"),
            "timestamp": datetime.now().isoformat()
        })
    return {"message": "Recommendations generated", "count": len(found), "added": len(result["added"]),
            "updated": result["updated"], "removed": result["removed"]}

@router.post("/api/recommendations/{recommendation_id}/apply")
async def apply_recommendation(
    recommendation_id: str,
    current_user: User = Depends(require("execute_playbooks"))
):
    recommendation = repo.get_recommendation(current_user.org_id, recommendation_id)
    if not recommendation:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    # One conditional UPDATE decides which of several simultaneous requests wins
    if not repo.claim_recommendation(current_user.org_id, recommendation_id):
        current = repo.get_recommendation(current_user.org_id, recommendation_id)
        raise HTTPException(status_code=409, detail=f"Recommendation is already {current.status if current else 'applied'}")
    repo.audit(current_user.org_id, "recommendation.apply", actor=current_user, target=recommendation_id)
    # Create execution record
    execution = PlaybookExecution(
        id=f"exec-{datetime.now().timestamp()}",
        playbook_id=recommendation.playbook_template,
        status="running",
        started_at=datetime.now(),
        resources_affected=recommendation.resource_ids,
        triggered_by="user",
        approved_by=current_user.email
    )
    repo.add_execution(current_user.org_id, execution)
    # Broadcast execution started
    await manager.broadcast(current_user.org_id, {
        "type": "execution_started",
        "execution": execution.model_dump(mode="json"),
        "timestamp": datetime.now().isoformat()
    })
    return {"message": "Recommendation applied", "execution_id": execution.id}
