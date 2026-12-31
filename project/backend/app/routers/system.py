from fastapi import APIRouter
from fastapi.responses import JSONResponse
from datetime import datetime
import logging
import os
from sqlalchemy import text

from app.db import engine
from app.seed import head_revision

logger = logging.getLogger(__name__)

router = APIRouter()

# API Routes
@router.get("/")
async def root():
    return {"message": "AI Cloud Cost Optimizer API", "version": "1.0.0"}

@router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(), "commit": os.getenv("RENDER_GIT_COMMIT", "")}

# /health says the process is up (Render's health check). /ready says it can serve: a database outage should not restart it.
@router.get("/ready")
def ready():
    try:
        with engine.connect() as conn:
            current = conn.execute(text("SELECT version_num FROM alembic_version")).scalar()
    except Exception:
        logger.exception("Readiness check could not reach the database")
        return JSONResponse(status_code=503, content={"status": "not ready", "reason": "database"})
    if current != head_revision():
        return JSONResponse(status_code=503, content={"status": "not ready", "reason": "migrations"})
    return {"status": "ready"}
