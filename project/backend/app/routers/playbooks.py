from fastapi import APIRouter, HTTPException, Depends
from typing import List
from datetime import datetime
import logging, uuid
from app.models import User, AnsiblePlaybook
from app.auth import get_current_user, require
from app import playbook, repo

logger = logging.getLogger(__name__)

router = APIRouter()

# Playbook Management
@router.get("/api/playbooks", response_model=List[AnsiblePlaybook])
async def get_playbooks(current_user: User = Depends(get_current_user)):
    """Get all Ansible playbooks"""
    return repo.list_playbooks(current_user.org_id)

@router.get("/api/playbooks/{playbook_id}", response_model=AnsiblePlaybook)
async def get_playbook(playbook_id: str, current_user: User = Depends(get_current_user)):
    """Get specific playbook by ID"""
    playbook = repo.get_playbook(current_user.org_id, playbook_id)
    if not playbook:
        raise HTTPException(status_code=404, detail="Playbook not found")
    return playbook

@router.post("/api/playbooks/generate")
async def generate_playbook(
    recommendation_id: str,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Generate Ansible playbook for a recommendation"""
    recommendation = repo.get_recommendation(current_user.org_id, recommendation_id)
    if not recommendation:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    have = {r.id: r for r in repo.list_resources(current_user.org_id)}
    if any(i not in have for i in recommendation.resource_ids):
        raise HTTPException(status_code=409, detail="A resource in this recommendation no longer exists. Generate recommendations again.")
    # the same generator and lint the dry run uses, so what is saved here is what would be approved
    plan = playbook.build(recommendation, [have[i] for i in recommendation.resource_ids])
    if plan["lint"]:
        raise HTTPException(status_code=409, detail="The generated playbook did not pass lint: " + "; ".join(plan["lint"]))
    playbook_content = plan["playbook"]
    new_playbook = AnsiblePlaybook(
        id=f"pb-{uuid.uuid4().hex[:8]}",
        name=f"Generated: {recommendation.title}",
        description=f"Auto-generated playbook for {recommendation.title}",
        content=playbook_content,
        created_at=datetime.now(),
        updated_at=datetime.now(),
        created_by=current_user.email
    )
    repo.add_playbook(current_user.org_id, new_playbook)
    return {"message": "Playbook generated", "playbook_id": new_playbook.id, "content": playbook_content}
