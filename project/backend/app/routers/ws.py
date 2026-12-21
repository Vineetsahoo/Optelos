from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict, Optional
from datetime import datetime
import asyncio, json, logging
from app import repo
from app.auth import verify_token, allowed_origins, _token_key
from app.realtime import manager

logger = logging.getLogger(__name__)

router = APIRouter()

RECHECK_SECONDS = 30        # how often an open socket checks that its session is still alive
MAX_SOCKETS_PER_USER = 5
_open: Dict[str, int] = {}  # user id -> open sockets (this process)


def _who(websocket: WebSocket, ticket: Optional[str], token: Optional[str]):
    """(user, session_hash) for a ticket or, for now, a session token in the URL; None if neither is good.
    A ticket needs an exact allowed Origin and is checked before it is used up."""
    if ticket:
        if websocket.headers.get("origin") not in allowed_origins():
            return None
        found = repo.consume_ws_ticket(_token_key(ticket))
        if not found:
            return None
        session_hash, user_id, org_id = found
        user = repo.get_user_by_id(org_id, user_id)
        return (user, session_hash) if user and user.is_active and repo.session_alive(session_hash) else None
    if token:  # shortcut: the old way, removed with the bearer path in the cleanup release
        user = verify_token(token)
        return (user, _token_key(token)) if user else None
    return None

# WebSocket endpoint
@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, ticket: Optional[str] = None, token: Optional[str] = None):
    who = _who(websocket, ticket, token)
    if not who or _open.get(who[0].id, 0) >= MAX_SOCKETS_PER_USER:
        await websocket.close(code=1008)
        return
    user, session_hash = who
    await manager.connect(websocket, user.org_id)
    _open[user.id] = _open.get(user.id, 0) + 1
    try:
        # Send initial connection confirmation
        await websocket.send_text(json.dumps({
            "type": "connection_established",
            "timestamp": datetime.now().isoformat()
        }))
        while True:
            try:
                data = await asyncio.wait_for(websocket.receive_text(), RECHECK_SECONDS)
            except asyncio.TimeoutError:
                if not repo.session_alive(session_hash):  # signed out or expired: end the socket
                    await websocket.close(code=1008)
                    return
                continue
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
        _open[user.id] = max(0, _open.get(user.id, 1) - 1)
