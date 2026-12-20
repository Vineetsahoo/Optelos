from datetime import datetime
import json, logging, os

from app.models import CloudCredentials, CloudResource, AIRecommendation, PlaybookExecution, Alert, User, AnsiblePlaybook
from app.store import data_store
from app.auth import active_tokens
logger = logging.getLogger(__name__)

# --- Persistence ---------------------------------------------------------------------------
# State is saved to one JSON file after every successful write request and loaded at start-up, so a
# restart keeps users, sessions, recommendations and executions. DATA_FILE="" turns it off (tests).
# shortcut: a single JSON file, not a database; move to SQLite/Postgres before running more than one worker.
DATA_FILE = os.getenv("DATA_FILE", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data.json"))
_LISTS = {"resources": CloudResource, "recommendations": AIRecommendation, "executions": PlaybookExecution,
          "alerts": Alert, "playbooks": AnsiblePlaybook}

def save_state() -> None:
    if not DATA_FILE:
        return
    state = {name: [m.model_dump(mode="json") for m in getattr(data_store, name)] for name in _LISTS}
    state["users"] = {k: u.model_dump(mode="json") for k, u in data_store.users.items()}
    state["user_passwords"] = data_store.user_passwords
    # Provider secrets are never written to disk; only which providers are connected and their region
    state["credentials"] = {k: c.model_dump(mode="json", include={"provider", "region", "is_active"}) for k, c in data_store.credentials.items()}
    state["tokens"] = {k: [email, exp.isoformat()] for k, (email, exp) in active_tokens.items()}
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(state, f)
    os.replace(tmp, DATA_FILE)  # atomic: a crash mid-write cannot leave a half-written file

def load_state() -> None:
    if not DATA_FILE or not os.path.exists(DATA_FILE):
        return
    try:
        with open(DATA_FILE) as f:
            state = json.load(f)
        loaded = {name: [model.model_validate(x) for x in state[name]] for name, model in _LISTS.items()}
        users = {k: User.model_validate(u) for k, u in state["users"].items()}
        creds = {k: CloudCredentials.model_validate(c) for k, c in state["credentials"].items()}
        tokens = {k: (email, datetime.fromisoformat(exp)) for k, (email, exp) in state["tokens"].items()}
    except Exception:
        logger.exception("Could not read %s; starting from the built-in sample data", DATA_FILE)
        return
    for name, items in loaded.items():
        setattr(data_store, name, items)
    data_store.users, data_store.credentials, data_store.user_passwords = users, creds, state["user_passwords"]
    active_tokens.update(tokens)
    logger.info("Loaded saved state from %s", DATA_FILE)


