from fastapi import APIRouter, HTTPException, Depends
from datetime import datetime
import logging
from app.models import CloudCredentials, User
from app.auth import get_current_user, require
from app import repo
from app.realtime import manager
from app.roles import PROVIDERS

logger = logging.getLogger(__name__)

router = APIRouter()

# Cloud Provider Management
@router.post("/api/providers/{provider}/connect")
async def connect_provider(
    provider: str,
    credentials: CloudCredentials,
    current_user: User = Depends(require("manage_settings"))
):
    """Connect to a cloud provider"""
    if provider not in PROVIDERS:
        raise HTTPException(status_code=400, detail="Unsupported provider")
    # Mock provider connection validation
    credentials.provider = provider
    repo.connect_provider(current_user.org_id, provider, credentials.region, credentials.is_active)  # secrets are accepted here and never stored
    repo.audit(current_user.org_id, "provider.connect", actor=current_user, target=provider, detail={"region": credentials.region})
    await manager.broadcast(current_user.org_id, {
        "type": "provider_connected",
        "provider": provider,
        "timestamp": datetime.now().isoformat()
    })
    return {"message": f"Connected to {provider}", "status": "connected"}

@router.delete("/api/providers/{provider}/disconnect")
async def disconnect_provider(
    provider: str,
    current_user: User = Depends(require("manage_settings"))
):
    """Disconnect from a cloud provider"""
    repo.disconnect_provider(current_user.org_id, provider)
    repo.audit(current_user.org_id, "provider.disconnect", actor=current_user, target=provider)
    await manager.broadcast(current_user.org_id, {
        "type": "provider_disconnected",
        "provider": provider,
        "timestamp": datetime.now().isoformat()
    })
    return {"message": f"Disconnected from {provider}", "status": "disconnected"}

@router.get("/api/providers")
async def get_providers(current_user: User = Depends(get_current_user)):
    return {
        "connected_providers": repo.connected_providers(current_user.org_id),
        "available_providers": PROVIDERS
    }
