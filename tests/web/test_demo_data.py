"""Contract guard: the committed demo data must equal what the real backend serves for it."""

import importlib.util
import json
import sys
from pathlib import Path
from types import ModuleType

SCRIPT = Path(__file__).resolve().parents[2] / "web" / "scripts" / "export_demo.py"
REGEN_HINT = "run `uv run python web/scripts/export_demo.py`"
MAX_BYTES = 600_000
OUTCOMES = {"deal", "no_deal", "invalid_deal", "protocol_error", "max_rounds"}


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("export_demo", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


EXPORT = _load()


def _committed() -> str:
    return EXPORT.OUT_FILE.read_text(encoding="utf-8")


def test_committed_demo_data_matches_backend(tmp_path: Path) -> None:
    expected = EXPORT.render(EXPORT.build_payload(tmp_path))
    assert _committed() == expected, f"demo data is stale: {REGEN_HINT}"


def test_demo_data_is_small() -> None:
    assert len(_committed().encode("utf-8")) < MAX_BYTES


def test_demo_data_covers_every_outcome_and_a_stopped_experiment() -> None:
    routes = json.loads(_committed())["routes"]
    statuses = {sweep["status"] for sweep in routes["/sweeps"]}
    assert {"completed", "stopped"} <= statuses
    outcomes = {body["verdict"]["outcome"] for path, body in routes.items() if "/runs/" in path}
    assert outcomes == OUTCOMES


def test_demo_data_is_labelled_sample_and_holds_no_secrets() -> None:
    text = _committed()
    routes = json.loads(text)["routes"]
    assert all("Sample" in (s["config"]["name"] or "") for s in routes["/sweeps"])
    for needle in ("gsk_", "sk-", "/Users/", "/home/", "API_KEY"):
        assert needle not in text
