from fastapi import WebSocket
from typing import List
from datetime import datetime
import asyncio, json, logging

from app.models import Alert
from app.store import data_store
logger = logging.getLogger(__name__)

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"WebSocket connected. Total connections: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        logger.info(f"WebSocket disconnected. Total connections: {len(self.active_connections)}")

    async def broadcast(self, data: dict):
        if self.active_connections:
            message = json.dumps(data, default=str)
            for connection in self.active_connections.copy():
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
        
        # Mock alert generation
        if len(data_store.resources) > 0:
            high_cost_resources = [r for r in data_store.resources if r.cost > 100 and r.utilization < 30]
            
            for resource in high_cost_resources[:1]:  # Limit to 1 alert per cycle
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
                
                data_store.alerts.append(alert)
                
                await manager.broadcast({
                    "type": "alert_created",
                    "alert": alert.model_dump(mode="json"),
                    "timestamp": datetime.now().isoformat()
                })
                
                break

