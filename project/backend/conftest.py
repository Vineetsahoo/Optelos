import os

# Tests must never read or write the real data file
os.environ["DATA_FILE"] = ""
os.environ.setdefault("EXECUTION_SECONDS", "0")
# Many tests sign in with wrong passwords on purpose; the throttle has its own test
os.environ.setdefault("LOGIN_MAX_FAILURES", "100000")


import copy

import pytest

import main

_PRISTINE = {k: copy.deepcopy(getattr(main.data_store, k)) for k in ("resources", "recommendations", "executions", "alerts", "playbooks")}


@pytest.fixture(autouse=True, scope="module")
def fresh_demo_data():
    """Each test file starts from the built-in sample data, so what one file applies or resolves cannot change another's results"""
    for k, v in _PRISTINE.items():
        setattr(main.data_store, k, copy.deepcopy(v))
    yield
