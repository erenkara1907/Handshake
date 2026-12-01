"""Write routes for sweeps: start, stop, resume, delete."""

from collections.abc import Mapping
from typing import Any

from fastapi import APIRouter
from fastapi.responses import JSONResponse, Response

from handshake.web.manager import SweepBusyError, SweepManager, SweepStateError
from handshake.web.models import SweepConfig
from handshake.web.providers import GROQ_KEY_ENV
from handshake.web.store import SweepStore

BUSY_DETAIL = "another experiment is already running"
COMPLETE_DETAIL = "this experiment is already complete"
RUNNING_DELETE_DETAIL = "stop the experiment before deleting it"
GROQ_KEY_DETAIL = "groq models need GROQ_API_KEY in .env"
_STATUS_CREATED = 201
_STATUS_NO_CONTENT = 204
_STATUS_CONFLICT = 409
_STATUS_UNPROCESSABLE = 422


def _error(status: int, detail: str) -> JSONResponse:
    return JSONResponse({"detail": detail}, status_code=status)


def build_write_router(
    *, store: SweepStore, manager: SweepManager, env: Mapping[str, str]
) -> APIRouter:
    router = APIRouter(prefix="/api")

    @router.post("/sweeps", status_code=_STATUS_CREATED)
    async def start(config: SweepConfig) -> Any:
        if any(m.provider == "groq" for m in config.models) and not env.get(GROQ_KEY_ENV):
            return _error(_STATUS_UNPROCESSABLE, GROQ_KEY_DETAIL)
        try:
            meta = await manager.start(config)
        except SweepBusyError:
            return _error(_STATUS_CONFLICT, BUSY_DETAIL)
        return meta.model_dump(mode="json")

    @router.post("/sweeps/{sweep_id}/stop")
    async def stop(sweep_id: str) -> dict[str, Any]:
        return (await manager.stop(sweep_id)).model_dump(mode="json")

    @router.post("/sweeps/{sweep_id}/resume")
    async def resume(sweep_id: str) -> Any:
        try:
            meta = await manager.resume(sweep_id)
        except SweepBusyError:
            return _error(_STATUS_CONFLICT, BUSY_DETAIL)
        except SweepStateError:
            return _error(_STATUS_CONFLICT, COMPLETE_DETAIL)
        return meta.model_dump(mode="json")

    @router.delete("/sweeps/{sweep_id}")
    async def delete(sweep_id: str) -> Response:
        store.get(sweep_id)
        if manager.active_id() == sweep_id:
            return _error(_STATUS_CONFLICT, RUNNING_DELETE_DETAIL)
        store.delete(sweep_id)
        return Response(status_code=_STATUS_NO_CONTENT)

    return router
