"""Read-only API routes. Task-specific routers are mounted by `create_app`."""

from collections.abc import Mapping
from importlib.metadata import PackageNotFoundError, version
from typing import Any

from fastapi import APIRouter, HTTPException

from handshake.records import RunRecord, read_records
from handshake.web.catalog_cache import CatalogCache
from handshake.web.manager import SweepManager
from handshake.web.providers import GROQ_KEY_ENV
from handshake.web.redact import redact_detail
from handshake.web.results import find_run, run_list, summarize
from handshake.web.store import SweepStore

REFRESH_VALUES = ("true", "1")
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


def _add_catalog_routes(
    router: APIRouter, *, manager: SweepManager, catalog: CatalogCache, env: Mapping[str, str]
) -> None:
    @router.get("/status")
    async def status() -> dict[str, Any]:
        current = await catalog.get()
        return {
            "groq_key_configured": bool(env.get(GROQ_KEY_ENV)),
            "ollama_reachable": current.ollama.reachable,
            "active_sweep_id": manager.active_id(),
            "version": _package_version(),
        }

    @router.get("/models")
    async def models(refresh: str | None = None) -> dict[str, Any]:
        should_refresh = refresh in REFRESH_VALUES
        return (await catalog.get(refresh=should_refresh)).model_dump(mode="json")


def build_read_router(
    *,
    store: SweepStore,
    manager: SweepManager,
    catalog: CatalogCache,
    env: Mapping[str, str],
) -> APIRouter:
    router = APIRouter(prefix="/api")

    _add_catalog_routes(router, manager=manager, catalog=catalog, env=env)

    @router.get("/sweeps")
    def list_sweeps() -> list[dict[str, Any]]:
        return [meta.model_dump(mode="json") for meta in store.list()]

    @router.get("/sweeps/{sweep_id}")
    def sweep_detail(sweep_id: str) -> dict[str, Any]:
        try:
            return redact_detail(manager.detail(sweep_id), env)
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
