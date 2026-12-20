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
    repo.connect_provider(provider, credentials.region, credentials.is_active)  # secrets are accepted here and never stored
    await manager.broadcast({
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
    repo.disconnect_provider(provider)
    await manager.broadcast({
        "type": "provider_disconnected",
        "provider": provider,
        "timestamp": datetime.now().isoformat()
    })
    return {"message": f"Disconnected from {provider}", "status": "disconnected"}

@router.get("/api/providers")
async def get_providers(current_user: User = Depends(get_current_user)):
    return {
        "connected_providers": repo.connected_providers(),
        "available_providers": PROVIDERS
    }
