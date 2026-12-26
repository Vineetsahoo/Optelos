from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime
import logging
from app.models import AIRecommendation, PlaybookExecution, User
from app.auth import get_current_user, require
from pydantic import BaseModel, ConfigDict, Field
import uuid
from app import playbook, recommend, repo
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

def _resources_of(org_id: str, rec) -> list:
    have = {r.id: r for r in repo.list_resources(org_id)}
    if any(i not in have for i in rec.resource_ids):
        raise HTTPException(status_code=409, detail="A resource in this recommendation no longer exists. Generate recommendations again.")
    return [have[i] for i in rec.resource_ids]


@router.post("/api/recommendations/{recommendation_id}/dry-run")
async def dry_run(recommendation_id: str, current_user: User = Depends(require("approve_optimizations"))):
    """Builds and lints the playbook and lists what would change. Changes nothing and contacts no cloud account; the saved
    plan is what a later apply has to name."""
    rec = repo.get_recommendation(current_user.org_id, recommendation_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    if rec.status != "pending":
        raise HTTPException(status_code=409, detail=f"Recommendation is already {rec.status}")
    resources = _resources_of(current_user.org_id, rec)
    plan = playbook.build(rec, resources)
    now = datetime.now()
    dr_id = f"dr-{uuid.uuid4().hex[:12]}"
    repo.add_dry_run(current_user.org_id, {"id": dr_id, "recommendation_id": rec.id, "created_by": current_user.email, "created_at": now,
                                           "fingerprint": playbook.fingerprint(rec, resources), "plan": plan})
    repo.audit(current_user.org_id, "recommendation.dry_run", actor=current_user, target=rec.id, detail={"dry_run_id": dr_id, "lint_ok": not plan["lint"], "steps": len(plan["steps"])})
    return {"id": dr_id, "recommendation_id": rec.id, "contacts_cloud": False, "expires_at": (now + playbook.DRY_RUN_TTL).isoformat(), **plan}


class ApplyBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dry_run_id: str = Field(min_length=1, max_length=64)


@router.post("/api/recommendations/{recommendation_id}/apply")
async def apply_recommendation(
    recommendation_id: str,
    body: ApplyBody,
    current_user: User = Depends(require("execute_playbooks"))
):
    """Approves one dry run. The approval names who gave it, and holds only while the dry run is fresh, unused, lint-clean and
    the recommendation and its resources are as they were."""
    recommendation = repo.get_recommendation(current_user.org_id, recommendation_id)
    if not recommendation:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    dry = repo.get_dry_run(current_user.org_id, body.dry_run_id)
    if not dry or dry["recommendation_id"] != recommendation.id:
        raise HTTPException(status_code=404, detail="Dry run not found for this recommendation")
    if recommendation.status != "pending":
        raise HTTPException(status_code=409, detail=f"Recommendation is already {recommendation.status}")
    if dry["plan"]["lint"]:
        raise HTTPException(status_code=409, detail="The playbook in this dry run did not pass lint")
    if datetime.now() - dry["created_at"] > playbook.DRY_RUN_TTL:
        raise HTTPException(status_code=409, detail="This dry run has expired. Run it again.")
    if dry["fingerprint"] != playbook.fingerprint(recommendation, _resources_of(current_user.org_id, recommendation)):
        raise HTTPException(status_code=409, detail="The recommendation or its resources changed since the dry run. Run it again.")
    if not repo.claim_dry_run(current_user.org_id, dry["id"]):
        raise HTTPException(status_code=409, detail="This dry run was already used")
    # One conditional UPDATE decides which of several simultaneous requests wins
    if not repo.claim_recommendation(current_user.org_id, recommendation_id):
        current = repo.get_recommendation(current_user.org_id, recommendation_id)
        raise HTTPException(status_code=409, detail=f"Recommendation is already {current.status if current else 'applied'}")
    repo.audit(current_user.org_id, "recommendation.apply", actor=current_user, target=recommendation_id,
               detail={"dry_run_id": dry["id"], "dry_run_by": dry["created_by"], "mode": "simulated"})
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
