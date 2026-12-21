from fastapi import WebSocket
from typing import Dict, List, Tuple
from datetime import datetime
import asyncio, json, logging
from app.models import Alert
from app import repo

logger = logging.getLogger(__name__)

class ConnectionManager:
    """Open sockets, each tagged with the organization it belongs to; a broadcast reaches only that organization"""
    def __init__(self):
        self.active_connections: List[Tuple[WebSocket, str]] = []
    async def connect(self, websocket: WebSocket, org_id: str):
        await websocket.accept()
        self.active_connections.append((websocket, org_id))
        logger.info(f"WebSocket connected. Total connections: {len(self.active_connections)}")
    def disconnect(self, websocket: WebSocket):
        self.active_connections = [c for c in self.active_connections if c[0] is not websocket]
        logger.info(f"WebSocket disconnected. Total connections: {len(self.active_connections)}")
    async def broadcast(self, org_id: str, data: dict):
        targets = [ws for ws, org in self.active_connections if org == org_id]
        if targets:
            message = json.dumps(data, default=str)
            for connection in targets:
                try:
                    await connection.send_text(message)
                except Exception as e:
                    logger.error(f"Error sending message to WebSocket: {e}")
                    self.disconnect(connection)
manager = ConnectionManager()

# Background tasks
async def generate_periodic_alerts():
    """Background task to generate periodic cost alerts"""
    while True:
        await asyncio.sleep(300)  # Check every 5 minutes
        for org_id in repo.list_org_ids():
            resources = repo.list_resources(org_id)
            high_cost_resources = [r for r in resources if r.cost > 100 and r.utilization < 30]
            for resource in high_cost_resources[:1]:  # Limit to 1 alert per organization per cycle
                alert = Alert(
                    id=f"alert-{datetime.now().timestamp()}",
                    type="underutilization",
                    severity="medium",
                    title="Underutilized Resource Detected",
                    message=f"Resource {resource.name} showing {resource.utilization}% utilization",
                    resource_id=resource.id,
                    created_at=datetime.now(),
                    metadata={"provider": resource.provider, "cost": resource.cost}
                )
                repo.add_alert(org_id, alert)
                await manager.broadcast(org_id, {
                    "type": "alert_created",
                    "alert": alert.model_dump(mode="json"),
                    "timestamp": datetime.now().isoformat()
                })
