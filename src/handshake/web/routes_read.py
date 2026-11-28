"""Read-only API routes. Task-specific routers are mounted by `create_app`."""

from collections.abc import Awaitable, Callable, Mapping
from importlib.metadata import PackageNotFoundError, version
from typing import Any

from fastapi import APIRouter, HTTPException

from handshake.records import RunRecord, read_records
from handshake.web.manager import SweepManager
from handshake.web.providers import GROQ_KEY_ENV, ModelCatalog
from handshake.web.results import find_run, run_list, summarize
from handshake.web.store import SweepStore

FetchModels = Callable[[], Awaitable[ModelCatalog]]
UNKNOWN_VERSION = "unknown"
RUN_NOT_FOUND = "run not found"
RESULTS_UNREADABLE = "results file is unreadable"
_STATUS_NOT_FOUND = 404
_STATUS_SERVER_ERROR = 500


def _package_version() -> str:
    try:
        return version("handshake")
    except PackageNotFoundError:
        return UNKNOWN_VERSION


def read_records_or_500(store: SweepStore, sweep_id: str) -> list[RunRecord]:
    try:
        return read_records(store.runs_path(sweep_id))
    except ValueError:
        raise HTTPException(_STATUS_SERVER_ERROR, RESULTS_UNREADABLE) from None


def build_read_router(
    *,
    store: SweepStore,
    manager: SweepManager,
    fetch_models: FetchModels,
    env: Mapping[str, str],
) -> APIRouter:
    router = APIRouter(prefix="/api")

    @router.get("/status")
    async def status() -> dict[str, Any]:
        catalog = await fetch_models()
        return {
            "groq_key_configured": bool(env.get(GROQ_KEY_ENV)),
            "ollama_reachable": catalog.ollama.reachable,
            "active_sweep_id": manager.active_id(),
            "version": _package_version(),
        }

    @router.get("/models")
    async def models() -> dict[str, Any]:
        return (await fetch_models()).model_dump(mode="json")

    @router.get("/sweeps")
    def list_sweeps() -> list[dict[str, Any]]:
        return [meta.model_dump(mode="json") for meta in store.list()]

    @router.get("/sweeps/{sweep_id}")
    def sweep_detail(sweep_id: str) -> dict[str, Any]:
        try:
            return manager.detail(sweep_id).model_dump(mode="json")
        except ValueError:
            raise HTTPException(_STATUS_SERVER_ERROR, RESULTS_UNREADABLE) from None

    @router.get("/sweeps/{sweep_id}/summary")
    def summary(sweep_id: str) -> dict[str, Any]:
        return summarize(read_records_or_500(store, sweep_id))

    @router.get("/sweeps/{sweep_id}/runs")
    def runs(
        sweep_id: str,
        scenario: str | None = None,
        outcome: str | None = None,
        model: str | None = None,
    ) -> list[dict[str, Any]]:
        records = read_records_or_500(store, sweep_id)
        return run_list(records, scenario=scenario, outcome=outcome, model=model)

    # `path` converter: run ids contain "/", "|" and ":".
    @router.get("/sweeps/{sweep_id}/runs/{run_id:path}")
    def run_detail(sweep_id: str, run_id: str) -> dict[str, Any]:
        record = find_run(read_records_or_500(store, sweep_id), run_id)
        if record is None:
            raise HTTPException(_STATUS_NOT_FOUND, RUN_NOT_FOUND)
        return record.model_dump(mode="json")

    return router
