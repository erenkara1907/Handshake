"""Writes web/src/demo/demo-data.json: sample API replies for the read-only demo build.

    uv run python web/scripts/export_demo.py

The sample experiments come from build_demo.py; every reply is read through the real
FastAPI app (GET only), so the shapes match the backend exactly. No key, no network.
tests/web/test_demo_data.py fails until the committed file matches this output.
"""

import importlib.util
import json
import sys
import tempfile
from pathlib import Path
from types import ModuleType
from typing import Any
from urllib.parse import quote

from fastapi.testclient import TestClient

from handshake.web.api import create_app
from handshake.web.manager import SweepManager
from handshake.web.models import SweepConfig, SweepStatus
from handshake.web.providers import GroqCatalog, ModelCatalog, OllamaCatalog
from handshake.web.store import SweepStore

SCRIPTS = Path(__file__).resolve().parent
OUT_FILE = SCRIPTS.parent / "src" / "demo" / "demo-data.json"
PORT = 8765
BASE_URL = f"http://127.0.0.1:{PORT}"
STATUS_OK = 200
COMPLETED_ID = "5a3c9e1f0b72"
STOPPED_ID = "9d04b6e2c8a1"
STOPPED_DONE = 9


def _load_build_demo() -> ModuleType:
    spec = importlib.util.spec_from_file_location("build_demo", SCRIPTS / "build_demo.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


DEMO = _load_build_demo()
CATALOG = ModelCatalog(
    ollama=OllamaCatalog(reachable=True, models=[DEMO.LLAMA.model, DEMO.QWEN.model]),
    groq=GroqCatalog(configured=False, models=[]),
)


async def _catalog() -> ModelCatalog:
    return CATALOG


def _write_sweeps(root: Path) -> None:
    every = SweepConfig(
        name="Sample data: every outcome, two AIs",
        models=[DEMO.LLAMA, DEMO.GPT],
        scenarios=6,
        repeats=1,
        seed=3,
    )
    DEMO.write(root, COMPLETED_ID, SweepStatus.COMPLETED, every, DEMO.records(every), 2)
    stopped = SweepConfig(
        name="Sample data: stopped part way",
        models=[DEMO.QWEN, DEMO.GPT],
        scenarios=6,
        repeats=2,
        seed=5,
    )
    recs = DEMO.records(stopped, STOPPED_DONE)
    DEMO.write(root, STOPPED_ID, SweepStatus.STOPPED, stopped, recs, 50)


def _get(client: TestClient, path: str) -> Any:
    response = client.get(f"/api{path}")
    assert response.status_code == STATUS_OK, f"GET {path}: {response.status_code}"
    return response.json()


def _sweep_routes(client: TestClient, sweep_id: str) -> dict[str, Any]:
    base = f"/sweeps/{sweep_id}"
    routes = {base: _get(client, base), f"{base}/summary": _get(client, f"{base}/summary")}
    runs = _get(client, f"{base}/runs")
    routes[f"{base}/runs"] = runs
    for run in runs:
        run_id = run["run_id"]
        routes[f"{base}/runs/{run_id}"] = _get(client, f"{base}/runs/{quote(run_id, safe='')}")
    return routes


def build_payload(root: Path) -> dict[str, Any]:
    _write_sweeps(root)
    store = SweepStore(root)
    app = create_app(
        store=store, manager=SweepManager(store), fetch_models=_catalog, env={}, port=PORT
    )
    with TestClient(app, base_url=BASE_URL) as client:
        routes: dict[str, Any] = {
            "/status": _get(client, "/status"),
            "/models": _get(client, "/models"),
            "/sweeps": _get(client, "/sweeps"),
        }
        for sweep in routes["/sweeps"]:
            routes.update(_sweep_routes(client, sweep["id"]))
    return {"routes": routes}


def render(payload: dict[str, Any]) -> str:
    return json.dumps(payload, indent=1, sort_keys=True) + "\n"


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        text = render(build_payload(Path(tmp)))
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
