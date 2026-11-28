"""Server-sent events for one sweep: snapshot first, then bus events, until terminal."""

import asyncio
import json
from collections.abc import AsyncIterator, Mapping
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask

from handshake.web.events import Event, Subscription
from handshake.web.manager import SweepManager
from handshake.web.models import SweepStatus
from handshake.web.redact import redact_detail, redact_event
from handshake.web.store import SweepStore

SSE_KEEPALIVE_S = 15.0
KEEPALIVE_FRAME = ": keep-alive\n\n"
TERMINAL_STATUSES = frozenset({"completed", "stopped", "interrupted"})
_SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}


def frame(event_type: str, data: Mapping[str, Any]) -> str:
    return f"event: {event_type}\ndata: {json.dumps(data, separators=(',', ':'))}\n\n"


def _is_terminal(event: Event) -> bool:
    return event.type == "status" and event.data.get("status") in TERMINAL_STATUSES


async def _next_event(sub: Subscription, timeout: float) -> Event | None:
    try:
        return await asyncio.wait_for(anext(sub), timeout)
    except TimeoutError:
        return None


async def _stream(
    request: Request,
    sub: Subscription,
    snapshot: dict[str, Any],
    env: Mapping[str, str],
    keepalive_s: float,
) -> AsyncIterator[str]:
    async with sub:
        yield frame("snapshot", snapshot)
        if snapshot["status"] != SweepStatus.RUNNING.value:
            return
        while not await request.is_disconnected():
            try:
                event = await _next_event(sub, keepalive_s)
            except StopAsyncIteration:
                return
            if event is None:
                yield KEEPALIVE_FRAME
                continue
            safe = redact_event(event, env)
            yield frame(safe.type, safe.data)
            if _is_terminal(safe):
                return


def build_events_router(
    *,
    store: SweepStore,
    manager: SweepManager,
    env: Mapping[str, str],
    keepalive_s: float,
) -> APIRouter:
    router = APIRouter(prefix="/api")

    @router.get("/sweeps/{sweep_id}/events")
    async def events(sweep_id: str, request: Request) -> StreamingResponse:
        store.get(sweep_id)  # 404 before the stream starts
        # Subscribe first, then snapshot, with no await between: no event is lost.
        sub = manager.subscribe(sweep_id)
        try:
            snapshot = redact_detail(manager.detail(sweep_id), env)
        except BaseException:
            await sub.aclose()
            raise
        body = _stream(request, sub, snapshot, env, keepalive_s)
        # The background task closes the subscription even if the body never starts.
        return StreamingResponse(
            body,
            media_type="text/event-stream",
            headers=_SSE_HEADERS,
            background=BackgroundTask(sub.aclose),
        )

    return router
