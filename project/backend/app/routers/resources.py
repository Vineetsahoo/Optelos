from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime
import asyncio, logging, uuid, random

from app.models import CloudResource, User
from app.auth import get_current_user, require
from app.store import data_store
from app.realtime import manager
from app.roles import PROVIDERS
logger = logging.getLogger(__name__)

router = APIRouter()

# Cloud Resources
@router.get("/api/resources", response_model=List[CloudResource])
async def get_resources(
    provider: Optional[str] = None,
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get cloud resources with optional filtering"""
    resources = data_store.resources
    
    if provider and provider != "all":
        resources = [r for r in resources if r.provider == provider]
    
    if status:
        resources = [r for r in resources if r.status == status]
    
    return resources

@router.post("/api/resources/sync")
async def sync_resources(
    provider: Optional[str] = None,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Synchronize resources from cloud providers"""
    provider = provider.lower() if provider else None
    if provider and provider not in PROVIDERS:
        raise HTTPException(status_code=400, detail="Unsupported provider")
    await asyncio.sleep(2)  # Simulate API call delay

    # Only AWS has mock discovery; other providers add nothing
    added = 0
    if provider in (None, "aws"):
        added = 1
        new_resource = CloudResource(
            id=f"i-{uuid.uuid4().hex[:16]}",
            name=f"auto-discovered-{random.randint(1000, 9999)}",
            type="ec2_instance",
            provider="aws",
            region="us-west-2",
            size="t3.micro",
            cost=round(random.uniform(15, 45), 2),
            utilization=round(random.uniform(20, 80), 1),
            status="running",
            tags=["auto-discovered"],
            created_at=datetime.now(),
            last_modified=datetime.now(),
            metadata={"instance_type": "t3.micro", "availability_zone": "us-west-2a"}
        )
        data_store.resources.append(new_resource)

    # Broadcast update to WebSocket clients
    await manager.broadcast({
        "type": "resource_sync_completed",
        "provider": provider or "all",
        "new_resources": added,
        "timestamp": datetime.now().isoformat()
    })
    
    return {"message": "Resource sync completed", "provider": provider, "resources_added": added}

