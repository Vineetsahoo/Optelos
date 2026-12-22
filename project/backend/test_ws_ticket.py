"""WebSocket tickets: short-lived, single use, bound to a session, with an Origin check."""
import time
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import orm
from app.db import session_scope
from app.routers import ws as ws_router
from sqlalchemy import select
from main import app

client = TestClient(app, raise_server_exceptions=False)
GOOD = {"origin": "http://localhost:3000"}


def login(email="analyst@company.com"):
    r = client.post("/api/auth/login", json={"email": email, "password": "password123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def ticket(headers):
    r = client.post("/api/auth/ws-ticket", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["ticket"]


def refused(url, headers=GOOD):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(url, headers=headers) as ws:
            ws.receive_json()


def test_ticket_needs_a_session():
    assert client.post("/api/auth/ws-ticket").status_code == 401


def test_a_ticket_opens_a_socket_once():
    t = ticket(login())
    with client.websocket_connect(f"/ws?ticket={t}", headers=GOOD) as ws:
        assert ws.receive_json()["type"] == "connection_established"
    refused(f"/ws?ticket={t}")


def test_an_expired_ticket_fails():
    t = ticket(login())
    with session_scope() as s:
        for row in s.scalars(select(orm.WsTicketRow)):
            row.expires_at = datetime.now() - timedelta(seconds=1)
    refused(f"/ws?ticket={t}")


def test_the_ticket_is_stored_hashed_and_lives_thirty_seconds():
    t = ticket(login())
    with session_scope() as s:
        rows = list(s.scalars(select(orm.WsTicketRow)))
    assert rows and all(t not in (r.ticket_hash or "") for r in rows)
    assert max(r.expires_at for r in rows) - datetime.now() <= timedelta(seconds=30)


@pytest.mark.parametrize("headers", [{}, {"origin": "https://evil.test"}, {"origin": "null"}, {"origin": "http://localhost:3000.evil.test"}])
def test_a_missing_or_foreign_origin_is_refused_and_the_ticket_survives(headers):
    t = ticket(login())
    refused(f"/ws?ticket={t}", headers)
    with client.websocket_connect(f"/ws?ticket={t}", headers=GOOD) as ws:  # refused before it was consumed
        assert ws.receive_json()["type"] == "connection_established"


def test_a_session_token_in_the_url_is_refused():
    token = login()["Authorization"].split()[1]
    refused(f"/ws?token={token}", GOOD)


def test_a_revoked_session_loses_its_socket(monkeypatch):
    monkeypatch.setattr(ws_router, "RECHECK_SECONDS", 0.2)
    h = login()
    t = ticket(h)
    with client.websocket_connect(f"/ws?ticket={t}", headers=GOOD) as ws:
        assert ws.receive_json()["type"] == "connection_established"
        client.post("/api/auth/logout", headers=h)
        with pytest.raises(WebSocketDisconnect):
            for _ in range(20):
                ws.receive_json()


def test_a_chatty_client_still_loses_its_socket_when_the_session_ends(monkeypatch):
    monkeypatch.setattr(ws_router, "RECHECK_SECONDS", 0.3)
    h = login()
    with client.websocket_connect(f"/ws?ticket={ticket(h)}", headers=GOOD) as ws:
        assert ws.receive_json()["type"] == "connection_established"
        client.post("/api/auth/logout", headers=h)
        with pytest.raises(WebSocketDisconnect):
            for _ in range(40):  # a heartbeat every 0.1 s never lets the receive time out
                ws.send_json({"type": "heartbeat"})
                ws.receive_json()
                time.sleep(0.1)


def test_a_user_may_hold_only_a_few_sockets(monkeypatch):
    monkeypatch.setattr(ws_router, "MAX_SOCKETS_PER_USER", 2)
    h = login()
    a = client.websocket_connect(f"/ws?ticket={ticket(h)}", headers=GOOD).__enter__()
    b = client.websocket_connect(f"/ws?ticket={ticket(h)}", headers=GOOD).__enter__()
    try:
        refused(f"/ws?ticket={ticket(h)}")
    finally:
        a.close(); b.close()
