"""Builds the production app: store, manager, shared HTTP client, static files."""

import os
from collections.abc import AsyncIterator, Awaitable, Callable, Mapping
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI

from handshake.execute import execute_run
from handshake.web.api import create_app
from handshake.web.manager import Execute, SweepManager
from handshake.web.providers import ModelCatalog
from handshake.web.providers import fetch_models as fetch_catalog
from handshake.web.redact import redact
from handshake.web.store import SweepStore

CLIENT_TIMEOUT_S = 3.0
DATA_DIR_MODE = 0o700
DEFAULT_STATIC_DIR = Path(__file__).resolve().parents[3] / "web" / "dist"
_DEV_ORIGIN_SCHEMES = ("http", "https")


def validate_dev_origin(origin: str) -> str:
    parts = urlsplit(origin)
    try:
        _ = parts.port  # raises ValueError for a malformed port
    except ValueError as error:
        raise ValueError(f"invalid dev origin {origin!r}: {error}") from error
    is_bare = (
        parts.scheme in _DEV_ORIGIN_SCHEMES
        and bool(parts.hostname)
        and not (parts.path or parts.query or parts.fragment or parts.username)
        and origin == f"{parts.scheme}://{parts.netloc}"
    )
    if not is_bare:
        raise ValueError(f"invalid dev origin {origin!r}: expected e.g. http://localhost:5173")
    return origin


def build_app(
    data_dir: Path,
    port: int,
    dev_origin: str | None = None,
    static_dir: Path | None = None,
    *,
    execute: Execute | None = None,
    fetch_models: Callable[[], Awaitable[ModelCatalog]] | None = None,
    env: Mapping[str, str] | None = None,
) -> FastAPI:
    environment = env if env is not None else os.environ
    data_dir.mkdir(mode=DATA_DIR_MODE, parents=True, exist_ok=True)
    store = SweepStore(data_dir)
    manager = SweepManager(
        store,
        execute if execute is not None else execute_run,
        redact=lambda text: redact(text, environment),
    )
    clients: list[httpx.AsyncClient] = []

    async def default_fetch() -> ModelCatalog:
        return await fetch_catalog(environment, clients[0])

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        store.mark_interrupted()
        client = httpx.AsyncClient(timeout=CLIENT_TIMEOUT_S, follow_redirects=False)
        clients.append(client)
        try:
            yield
        finally:
            try:
                await manager.aclose()
            finally:
                await client.aclose()
                clients.clear()

    return create_app(
        store=store,
        manager=manager,
        fetch_models=fetch_models if fetch_models is not None else default_fetch,
        env=environment,
        port=port,
        dev_origin=dev_origin,
        static_dir=static_dir,
        lifespan=lifespan,
    )
