"""General request limit: at most RATE_LIMIT_MAX requests per visitor address in each window. Sign-in and
registration have their own stricter counters in the database (routers/auth.py).
shortcut: counted in memory, so each server process counts on its own and a restart forgets; move to
repo.counter_hit (one database write per request) if the API ever runs more than one process."""
import math
import os
import time

RATE_LIMIT_MAX = int(os.getenv("RATE_LIMIT_MAX", "600"))
WINDOW_SECONDS = 60
EXEMPT_PATHS = {"/health", "/ready"}  # the host and monitors poll these

_window_start = 0.0
_counts: dict[str, int] = {}


def reset() -> None:
    global _window_start
    _window_start = time.monotonic()
    _counts.clear()


def over_limit(address: str) -> int:
    """Counts one request. Returns 0 if it is allowed, else the seconds until the window starts again."""
    now = time.monotonic()
    if now - _window_start >= WINDOW_SECONDS:
        reset()  # one shared window, so the table never holds more than a minute of addresses
    _counts[address] = _counts.get(address, 0) + 1
    return 0 if _counts[address] <= RATE_LIMIT_MAX else max(1, math.ceil(WINDOW_SECONDS - (now - _window_start)))
