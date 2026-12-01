"""Contract guard: committed front-end fixtures must equal what the real backend emits."""

import importlib.util
import sys
from pathlib import Path
from types import ModuleType

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "dump_frontend_fixtures.py"
REGEN_HINT = "run `uv run python scripts/dump_frontend_fixtures.py` and update web/src/api/types.ts"


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("dump_frontend_fixtures", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


DUMP = _load()


@pytest.mark.parametrize("name", sorted(DUMP.build_fixtures()))
def test_committed_fixture_matches_backend(name: str) -> None:
    expected = DUMP.render(DUMP.build_fixtures()[name])
    committed = (DUMP.FIXTURE_DIR / f"{name}.json").read_text(encoding="utf-8")
    assert committed == expected, f"fixture {name} is stale: {REGEN_HINT}"


def test_no_orphan_fixture_files() -> None:
    on_disk = {p.stem for p in DUMP.FIXTURE_DIR.glob("*.json")}
    assert on_disk == set(DUMP.build_fixtures())
