"""Logging: one JSON object per line, each carrying the ID of the request being served. LOG_FORMAT=text for reading by eye."""
import json
import logging
import os
import re
from contextvars import ContextVar
from datetime import datetime, timezone

request_id: ContextVar[str] = ContextVar("request_id", default="-")
SAFE_ID = re.compile(r"[A-Za-z0-9._-]{8,64}")  # an ID from outside goes into logs and a response header
ACCESS_FIELDS = ("method", "path", "status", "duration_ms")


class JsonFormatter(logging.Formatter):
    def format(self, record):
        line = {"time": datetime.fromtimestamp(record.created, timezone.utc).isoformat(timespec="milliseconds"),
                "level": record.levelname, "logger": record.name, "request_id": record.request_id, "message": record.getMessage(),
                **{f: getattr(record, f) for f in ACCESS_FIELDS if hasattr(record, f)}}
        if record.exc_info:
            line["exception"] = self.formatException(record.exc_info)
        return json.dumps(line)


def configure() -> None:
    make = logging.getLogRecordFactory()

    def stamped(*args, **kwargs):  # at creation, so every handler sees it, not only ours
        record = make(*args, **kwargs)
        record.request_id = request_id.get()
        return record

    logging.setLogRecordFactory(stamped)
    handler = logging.StreamHandler()
    text = os.getenv("LOG_FORMAT", "json") == "text"
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s [%(request_id)s] %(name)s: %(message)s") if text else JsonFormatter())
    logging.basicConfig(level=logging.INFO, handlers=[handler], force=True)
    for name in ("uvicorn", "uvicorn.error"):  # uvicorn gives these their own handlers
        logging.getLogger(name).handlers = []
        logging.getLogger(name).propagate = True
    logging.getLogger("uvicorn.access").disabled = True  # app.access replaces it, without query strings
