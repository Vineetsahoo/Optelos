"""O7: no application module above 400 lines, so each stays readable in one sitting. Tests and migrations are not counted."""
from pathlib import Path

ROOT = Path(__file__).parent


def test_no_application_module_is_longer_than_400_lines():
    modules = [ROOT / "main.py", *(ROOT / "app").rglob("*.py")]
    too_long = {str(p.relative_to(ROOT)): n for p in modules if (n := len(p.read_text().splitlines())) > 400}
    assert not too_long, f"split these: {too_long}"
