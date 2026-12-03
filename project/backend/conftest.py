import os

# Tests must never read or write the real data file
os.environ["DATA_FILE"] = ""
os.environ.setdefault("EXECUTION_SECONDS", "0")
