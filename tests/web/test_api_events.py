import asyncio
import json
from collections.abc import Callable
from typing import Any

import httpx

from handshake.records import RunRecord
from handshake.runner import RunSpec
from handshake.web.events import Event
from handshake.web.manager import SweepManager
from handshake.web.models import SweepConfig
from handshake.web.store import SweepStore

PORT = 8765
ORIGIN = f"http://127.0.0.1:{PORT}"
SECRET = "gsk_TESTSECRET1234567890"
ENV = {"GROQ_API_KEY": SECRET}
TIMEOUT_S = 2
BODY = {
    "models": [{"provider": "ollama", "model": "a"}, {"provider": "ollama", "model": "b"}],
    "scenarios": 1,
    "repeats": 1,
}
HEADERS = {"Origin": ORIGIN, "X-Handshake-Client": "web", "Content-Type": "application/json"}


class SseClient:
    """Drives the ASGI app directly so streamed frames are observed as they are sent."""

    def __init__(self, app: Any, path: str) -> None:
        self._sent: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self._disconnect = asyncio.Event()
        self._buffer = ""
        scope = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": path,
            "raw_path": path.encode(),
            "query_string": b"",
            "root_path": "",
            "headers": [(b"host", f"127.0.0.1:{PORT}".encode())],
            "server": ("127.0.0.1", PORT),
            "client": ("127.0.0.1", 50000),
        }
        self.task = asyncio.create_task(app(scope, self._receive, self._sent.put))

    async def _receive(self) -> dict[str, Any]:
        await self._disconnect.wait()
        return {"type": "http.disconnect"}

    def disconnect(self) -> None:
        self._disconnect.set()

    async def start_message(self) -> dict[str, Any]:
        return await asyncio.wait_for(self._sent.get(), TIMEOUT_S)

    async def frame(self) -> str:
        while "\n\n" not in self._buffer:
            message = await asyncio.wait_for(self._sent.get(), TIMEOUT_S)
            self._buffer += message.get("body", b"").decode()
        raw, _, self._buffer = self._buffer.partition("\n\n")
        return raw

    async def finished(self) -> None:
        await asyncio.wait_for(self.task, TIMEOUT_S)


def _parse(raw: str) -> tuple[str, Any]:
    event_line, data_line = raw.split("\n")
    assert event_line.startswith("event: ")
    assert data_line.startswith("data: ")
    return event_line.removeprefix("event: "), json.loads(data_line.removeprefix("data: "))


async def _started(manager: SweepManager) -> str:
    return (await manager.start(SweepConfig.model_validate(BODY))).id


async def test_events_unknown_sweep_is_404(client: httpx.AsyncClient) -> None:
    for sweep_id in ("abcdef123456", "bad"):
        response = await client.get(f"/api/sweeps/{sweep_id}/events")

        assert response.status_code == 404
        assert response.json() == {"detail": "experiment not found"}


async def test_events_stream_starts_with_snapshot_then_progress_then_status(
    manager: SweepManager, bus: Any, gate: asyncio.Event, make_app: Callable[..., Any]
) -> None:
    sweep_id = await _started(manager)
    sse = SseClient(make_app(manager), f"/api/sweeps/{sweep_id}/events")

    start = await sse.start_message()
    first_type, first = _parse(await sse.frame())
    bus.publish(sweep_id, Event(type="progress", data={"done": 0, "failed": 0, "planned": 4}))
    gate.set()
    seen = []
    while True:
        event_type, data = _parse(await sse.frame())
        seen.append(event_type)
        if event_type == "status" and data["status"] == "completed":
            break
    await sse.finished()

    assert start["status"] == 200
    assert (b"content-type", b"text/event-stream; charset=utf-8") in start["headers"]
    assert (b"cache-control", b"no-cache") in start["headers"]
    assert (b"x-accel-buffering", b"no") in start["headers"]
    assert first_type == "snapshot"
    assert first["id"] == sweep_id and first["status"] == "running"
    assert "progress" in seen
    assert "run_finished" in seen
    assert bus.subscriber_count(sweep_id) == 0


async def test_finished_sweep_streams_snapshot_then_ends(
    manager: SweepManager, gate: asyncio.Event, idle: Any, make_app: Callable[..., Any]
) -> None:
    sweep_id = await _started(manager)
    gate.set()
    await idle(manager)
    sse = SseClient(make_app(manager), f"/api/sweeps/{sweep_id}/events")

    await sse.start_message()
    event_type, data = _parse(await sse.frame())
    await sse.finished()

    assert event_type == "snapshot"
    assert data["status"] == "completed"


async def test_client_disconnect_closes_subscription(
    manager: SweepManager, bus: Any, make_app: Callable[..., Any]
) -> None:
    sweep_id = await _started(manager)
    sse = SseClient(make_app(manager), f"/api/sweeps/{sweep_id}/events")
    await sse.start_message()
    await sse.frame()
    assert bus.subscriber_count(sweep_id) == 1

    sse.disconnect()
    await sse.finished()

    assert bus.subscriber_count(sweep_id) == 0


async def test_idle_stream_sends_keepalive_comments(
    manager: SweepManager, make_app: Callable[..., Any]
) -> None:
    sweep_id = await _started(manager)
    sse = SseClient(make_app(manager, keepalive_s=0.01), f"/api/sweeps/{sweep_id}/events")
    await sse.start_message()
    await sse.frame()
    frame = await sse.frame()
    while frame.startswith("event:"):  # queued run_started events come first
        frame = await sse.frame()

    assert frame == ": keep-alive"

    sse.disconnect()
    await sse.finished()


async def test_no_secret_in_any_event(
    store: SweepStore, bus: Any, make_app: Callable[..., Any], idle: Any
) -> None:
    async def failing(spec: RunSpec) -> RunRecord:
        raise RuntimeError(f"Incorrect API key provided: {SECRET}")

    manager = SweepManager(store, failing, bus)
    sweep_id = await _started(manager)
    await idle(manager)
    sse = SseClient(
        make_app(manager, env={"GROQ_API_KEY": SECRET}), f"/api/sweeps/{sweep_id}/events"
    )
    await sse.start_message()
    snapshot = await sse.frame()
    await sse.finished()

    assert "[redacted]" in snapshot
    assert SECRET not in snapshot


async def test_live_failure_and_notice_events_are_redacted(
    store: SweepStore, bus: Any, make_app: Callable[..., Any]
) -> None:
    release = asyncio.Event()

    async def failing(spec: RunSpec) -> RunRecord:
        await release.wait()
        raise RuntimeError(f"Incorrect API key provided: {SECRET}")

    manager = SweepManager(store, failing, bus)
    sweep_id = await _started(manager)
    sse = SseClient(
        make_app(manager, env={"GROQ_API_KEY": SECRET}), f"/api/sweeps/{sweep_id}/events"
    )
    await sse.start_message()
    await sse.frame()
    bus.publish(sweep_id, Event(type="notice", data={"message": f"retry {SECRET}"}))
    release.set()
    frames = []
    while True:
        raw = await sse.frame()
        frames.append(raw)
        if raw.startswith("event: status"):
            break
    await sse.finished()

    joined = "\n".join(frames)
    assert "event: run_failed" in joined and "event: notice" in joined
    assert "[redacted]" in joined
    assert SECRET not in joined


async def test_early_disconnect_before_body_closes_subscription(
    manager: SweepManager, bus: Any, make_app: Callable[..., Any]
) -> None:
    sweep_id = await _started(manager)
    app = make_app(manager)
    path = f"/api/sweeps/{sweep_id}/events"
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "root_path": "",
        "headers": [(b"host", f"127.0.0.1:{PORT}".encode())],
        "server": ("127.0.0.1", PORT),
        "client": ("127.0.0.1", 50000),
    }

    async def receive() -> dict[str, Any]:
        await asyncio.sleep(0)
        return {"type": "http.disconnect"}

    async def send(_message: dict[str, Any]) -> None:
        await asyncio.sleep(0)

    await asyncio.wait_for(app(scope, receive, send), TIMEOUT_S)

    assert bus.subscriber_count(sweep_id) == 0


async def test_events_frames_are_valid_sse(
    manager: SweepManager, bus: Any, make_app: Callable[..., Any]
) -> None:
    sweep_id = await _started(manager)
    sse = SseClient(make_app(manager, keepalive_s=0.01), f"/api/sweeps/{sweep_id}/events")
    await sse.start_message()
    await sse.frame()
    nasty = "line1\nline2\u2028end\nevent: injected"
    bus.publish(sweep_id, Event(type="progress", data={"text": nasty}))
    frames = []
    while len(frames) < 12:
        frames.append(await sse.frame())
        if any(f.startswith("event: progress") and "line1" in f for f in frames):
            break
    keepalive = await sse.frame()
    while keepalive.startswith("event:"):
        keepalive = await sse.frame()
    sse.disconnect()
    await sse.finished()

    event_frames = [f for f in frames if not f.startswith(":")]
    assert keepalive == ": keep-alive"
    for raw in event_frames:
        assert len(raw.split("\n")) == 2  # exactly one event line and one data line
        _parse(raw)
    carrying = next(f for f in event_frames if "line1" in f)
    assert json.loads(carrying.split("data: ", 1)[1])["text"] == nasty
    assert "event: injected" not in carrying.split("\n")[0]
    assert all(not f.startswith("event: injected") for f in frames)
