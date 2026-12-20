from fastapi import APIRouter
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

router = APIRouter()

# API Routes

@router.get("/")
async def root():
    return {"message": "AI Cloud Cost Optimizer API", "version": "1.0.0"}

@router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now()}

