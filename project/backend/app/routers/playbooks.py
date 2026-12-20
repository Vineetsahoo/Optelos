from fastapi import APIRouter, HTTPException, Depends
from typing import List
from datetime import datetime
import logging, uuid

from app.models import User, AnsiblePlaybook
from app.auth import get_current_user, require
from app.store import data_store
logger = logging.getLogger(__name__)

router = APIRouter()

# Playbook Management
@router.get("/api/playbooks", response_model=List[AnsiblePlaybook])
async def get_playbooks(current_user: User = Depends(get_current_user)):
    """Get all Ansible playbooks"""
    return data_store.playbooks

@router.get("/api/playbooks/{playbook_id}", response_model=AnsiblePlaybook)
async def get_playbook(playbook_id: str, current_user: User = Depends(get_current_user)):
    """Get specific playbook by ID"""
    playbook = next((p for p in data_store.playbooks if p.id == playbook_id), None)
    if not playbook:
        raise HTTPException(status_code=404, detail="Playbook not found")
    return playbook

@router.post("/api/playbooks/generate")
async def generate_playbook(
    recommendation_id: str,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Generate Ansible playbook for a recommendation"""
    recommendation = next((r for r in data_store.recommendations if r.id == recommendation_id), None)
    if not recommendation:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    
    # Mock playbook generation
    playbook_content = f"""---
- name: {recommendation.title}
  hosts: localhost
  gather_facts: no
  vars:
    resource_ids: {recommendation.resource_ids}
    estimated_savings: {recommendation.impact}
    
  tasks:
    - name: Execute optimization
      debug:
        msg: "Executing {recommendation.title}"
    
    - name: Log optimization
      uri:
        url: "http://localhost:8000/api/executions/log"
        method: POST
        body_format: json
        body:
          recommendation_id: "{recommendation.id}"
          status: "completed"
          savings: {recommendation.impact}
"""
    
    new_playbook = AnsiblePlaybook(
        id=f"pb-{uuid.uuid4().hex[:8]}",
        name=f"Generated: {recommendation.title}",
        description=f"Auto-generated playbook for {recommendation.title}",
        content=playbook_content,
        created_at=datetime.now(),
        updated_at=datetime.now(),
        created_by=current_user.email
    )
    
    data_store.playbooks.append(new_playbook)
    return {"message": "Playbook generated", "playbook_id": new_playbook.id, "content": playbook_content}

