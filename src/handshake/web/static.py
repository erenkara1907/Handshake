"""Serves the built web app with an SPA fallback; the API namespace is never shadowed."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, Response

INDEX_FILE = "index.html"
API_PREFIX = "api"
NO_CACHE = {"Cache-Control": "no-cache"}
BUILD_HINT = (
    "<!doctype html><title>Handshake</title>"
    "<p>The web app is not built yet. Run <code>npm install && npm run build</code> "
    "in the <code>web/</code> directory, then reload this page.</p>"
)


def _inside(root: Path, candidate: Path) -> bool:
    return candidate == root or root in candidate.parents


def _is_hidden(root: Path, target: Path) -> bool:
    return any(part.startswith(".") for part in target.relative_to(root).parts)


def _resolve_file(root: Path, request_path: str) -> Path | None:
    try:
        target = (root / request_path).resolve()
        is_servable = _inside(root, target) and not _is_hidden(root, target) and target.is_file()
    except (OSError, ValueError):
        return None
    return target if is_servable else None


def install_static(app: FastAPI, static_dir: Path | None) -> None:
    root = static_dir.resolve() if static_dir is not None else None

    @app.get("/{request_path:path}", include_in_schema=False)
    async def serve(request_path: str) -> Response:
        if request_path == API_PREFIX or request_path.startswith(f"{API_PREFIX}/"):
            raise HTTPException(status_code=404)
        if root is not None:
            asset = _resolve_file(root, request_path) if request_path else None
            if asset is not None and asset.name != INDEX_FILE:
                return FileResponse(asset)
            index = root / INDEX_FILE
            if index.is_file() and _inside(root, index.resolve()):
                return FileResponse(index, headers=NO_CACHE)
        if root is None and request_path:
            raise HTTPException(status_code=404)
        return HTMLResponse(BUILD_HINT, headers=NO_CACHE)
