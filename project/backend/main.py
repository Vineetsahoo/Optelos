# AI Cloud Cost Optimizer - Backend API
# Entry point kept as `main:app` for uvicorn, Render and the tests. The code lives in the app/ package.
import os

from app.factory import app  # noqa: F401
from app.realtime import manager  # noqa: F401

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=os.getenv("HOST", "127.0.0.1"), port=8000, reload=True)  # set HOST=0.0.0.0 to expose it on the network
