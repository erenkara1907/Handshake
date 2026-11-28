"""FastAPI app factory. Route groups live in `routes_*.py` and are mounted here."""

from collections.abc import Awaitable, Callable, Mapping
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from handshake.web.catalog_cache import CatalogCache
from handshake.web.manager import SweepManager
from handshake.web.providers import ModelCatalog
from handshake.web.routes_read import build_read_router
from handshake.web.routes_sweeps import build_write_router
from handshake.web.security import install_security
from handshake.web.sse import SSE_KEEPALIVE_S, build_events_router
from handshake.web.store import SweepNotFound, SweepStore

SWEEP_NOT_FOUND = "sweep not found"
_STATUS_NOT_FOUND = 404


def _sweep_not_found(_request: Request, _error: Exception) -> JSONResponse:
    return JSONResponse({"detail": SWEEP_NOT_FOUND}, status_code=_STATUS_NOT_FOUND)


def create_app(
    *,
    store: SweepStore,
    manager: SweepManager,
    fetch_models: Callable[[], Awaitable[ModelCatalog]],
    env: Mapping[str, str],
    port: int,
    dev_origin: str | None = None,
    static_dir: Path | None = None,  # accepted for the static-files task; unused here
    sse_keepalive_s: float = SSE_KEEPALIVE_S,
) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_exception_handler(SweepNotFound, _sweep_not_found)
    app.include_router(
        build_read_router(store=store, manager=manager, catalog=CatalogCache(fetch_models), env=env)
    )
    app.include_router(build_write_router(store=store, manager=manager, env=env))
    app.include_router(
        build_events_router(store=store, manager=manager, env=env, keepalive_s=sse_keepalive_s)
    )
    install_security(app, port=port, dev_origin=dev_origin)
    return app
