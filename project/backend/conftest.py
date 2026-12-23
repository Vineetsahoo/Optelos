import os
import tempfile

# Tests run against a throwaway database. CI sets DATABASE_URL to Postgres to run the same suite there.
if not os.environ.get("DATABASE_URL"):
    os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(prefix="optelos-test-"), "test.db")
os.environ.setdefault("SEED_DEMO", "1")  # the suite signs in as the demo accounts, on Postgres too
os.environ.setdefault("EXECUTION_SECONDS", "0")
# Many tests sign in with wrong passwords on purpose; the throttle has its own test
os.environ.setdefault("LOGIN_MAX_FAILURES", "100000")
os.environ.setdefault("LOGIN_MAX_ACCOUNT", "100000")
os.environ.setdefault("LOGIN_MAX_ADDRESS", "100000")
os.environ.setdefault("REGISTER_MAX", "100000")

import pytest

import main  # noqa: F401  (creates the app, which migrates and seeds the database)
from app.seed import reset


@pytest.fixture(autouse=True, scope="module")
def fresh_demo_data():
    """Each test file starts from the built-in sample data, so what one file applies or resolves cannot change another's results"""
    reset()
    yield


def open_socket(client, auth_headers):
    """A WebSocket opened the way the app does it: a single-use ticket and an allowed Origin"""
    t = client.post("/api/auth/ws-ticket", headers=auth_headers).json()["ticket"]
    return client.websocket_connect(f"/ws?ticket={t}", headers={"origin": "http://localhost:3000"})


def make_demo_user(email, name, role, password):
    """A user created straight in the demo organization with a role (registering gives a viewer in a new organization)"""
    import uuid
    from datetime import datetime
    from app import repo
    from app.models import User
    from app.passwords import hash_password
    user = User(id=f"user-{uuid.uuid4().hex[:8]}", email=email, name=name, role=role, org_id="org-demo", created_at=datetime.now(), is_active=True)
    repo.add_user(user, hash_password(password))
    return user
