# AI Cloud Cost Optimizer - Backend API
# Entry point kept as `main:app` for uvicorn, Render and the tests. The code lives in the app/ package.
import os
from datetime import datetime, timedelta  # noqa: F401  (tests read main.datetime / main.timedelta)

from app.factory import app  # noqa: F401
from app.store import data_store  # noqa: F401
from app.realtime import manager  # noqa: F401
from app.auth import active_tokens, _token_key, create_access_token  # noqa: F401
from app.persistence import load_state, save_state  # noqa: F401
from app.routers.auth import failed_logins  # noqa: F401

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=os.getenv("HOST", "127.0.0.1"), port=8000, reload=True)  # set HOST=0.0.0.0 to expose it on the network
