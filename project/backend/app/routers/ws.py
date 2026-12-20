from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Optional
from datetime import datetime
import json, logging

from app.auth import verify_token
from app.realtime import manager
logger = logging.getLogger(__name__)

router = APIRouter()

# WebSocket endpoint
@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: Optional[str] = None):
    # Browsers cannot set headers on a WebSocket, so the token comes as ?token=
    if not token or not verify_token(token):
        await websocket.close(code=1008)
        return
    await manager.connect(websocket)
    try:
        # Send initial connection confirmation
        await websocket.send_text(json.dumps({
            "type": "connection_established",
            "timestamp": datetime.now().isoformat()
        }))
        
        while True:
            # Keep connection alive and handle incoming messages
            data = await websocket.receive_text()
            message = json.loads(data)
            
            if message.get("type") == "heartbeat":
                await websocket.send_text(json.dumps({
                    "type": "heartbeat_ack",
                    "timestamp": datetime.now().isoformat()
                }))
                
    except (WebSocketDisconnect, ValueError, AttributeError):  # bad JSON or a non-object message
        pass
    finally:
        manager.disconnect(websocket)

