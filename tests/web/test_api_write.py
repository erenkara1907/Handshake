import asyncio
import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx
import pytest

from handshake.records import RunRecord
from handshake.runner import RunSpec
from handshake.web.manager import SweepManager
from handshake.web.store import SweepStore

ORIGIN = "http://127.0.0.1:8765"
SECRET = "gsk_TESTSECRET1234567890"
HEADERS = {"Origin": ORIGIN, "X-Handshake-Client": "web", "Content-Type": "application/json"}
BODY = {
    "models": [{"provider": "ollama", "model": "a"}, {"provider": "ollama", "model": "b"}],
    "scenarios": 1,
    "repeats": 1,
}
UNKNOWN_ID = "abcdef123456"
BUSY = {"detail": "another experiment is already running"}


async def _start(client: httpx.AsyncClient, body: dict[str, Any] = BODY) -> httpx.Response:
    return await client.post("/api/sweeps", content=json.dumps(body), headers=HEADERS)


async def test_start_returns_201_and_meta(client: httpx.AsyncClient) -> None:
    response = await _start(client)

    assert response.status_code == 201
    meta = response.json()
    assert meta["status"] == "running"
    assert meta["planned"] == 4
    assert len(meta["id"]) == 12


async def test_start_while_running_is_409_and_starts_nothing(
    client: httpx.AsyncClient, store: SweepStore
) -> None:
    await _start(client)

    second = await _start(client)

    assert second.status_code == 409
    assert second.json() == BUSY
    assert len(store.list()) == 1


@pytest.mark.parametrize(
    "patch",
    [
        {"scenarios": 51},
        {"repeats": 11},
        {"concurrency": 4},
        {"models": []},
        {"bogus": 1},
        {"models": [{"provider": "ollama", "model": "a", "evil": 1}]},
    ],
)
async def test_start_validation_errors_are_422_and_start_nothing(
    client: httpx.AsyncClient, manager: SweepManager, store: SweepStore, tmp_path: Path, patch: Any
) -> None:
    response = await _start(client, {**BODY, **patch})

    assert response.status_code == 422
    assert manager.active_id() is None
    assert store.list() == []
    assert not (tmp_path / "sweeps").exists()


async def test_start_groq_without_key_is_422_and_starts_nothing(
    store: SweepStore, manager: SweepManager, make_app: Callable[..., Any], tmp_path: Path
) -> None:
    body = {**BODY, "models": [{"provider": "groq", "model": "openai/gpt-oss-20b"}]}
    transport = httpx.ASGITransport(app=make_app(manager, env={}))
    async with httpx.AsyncClient(transport=transport, base_url=ORIGIN) as http:
        response = await _start(http, body)

    assert response.status_code == 422
    assert response.json() == {"detail": "groq models need GROQ_API_KEY in .env"}
    assert not (tmp_path / "sweeps").exists()


async def test_stop_and_resume_roundtrip(
    client: httpx.AsyncClient, manager: SweepManager, gate: asyncio.Event, idle: Any
) -> None:
    sweep_id = (await _start(client)).json()["id"]

    stopped = await client.post(f"/api/sweeps/{sweep_id}/stop", headers=HEADERS)
    again = await client.post(f"/api/sweeps/{sweep_id}/stop", headers=HEADERS)
    resumed = await client.post(f"/api/sweeps/{sweep_id}/resume", headers=HEADERS)
    busy = await client.post(f"/api/sweeps/{sweep_id}/resume", headers=HEADERS)
    gate.set()
    await idle(manager)
    complete = await client.post(f"/api/sweeps/{sweep_id}/resume", headers=HEADERS)

    assert stopped.status_code == 200 and stopped.json()["status"] == "stopped"
    assert again.status_code == 200 and again.json()["status"] == "stopped"
    assert resumed.status_code == 200 and resumed.json()["status"] == "running"
    assert busy.status_code == 409 and busy.json() == BUSY
    assert complete.status_code == 409
    assert complete.json() == {"detail": "this experiment is already complete"}


async def test_stop_and_resume_unknown_sweep_are_404(client: httpx.AsyncClient) -> None:
    stop = await client.post(f"/api/sweeps/{UNKNOWN_ID}/stop", headers=HEADERS)
    resume = await client.post("/api/sweeps/not-an-id/resume", headers=HEADERS)

    assert stop.status_code == resume.status_code == 404
    assert stop.json() == {"detail": "experiment not found"}


async def test_delete_running_is_409_and_finished_is_204_and_removes_files(
    client: httpx.AsyncClient, store: SweepStore, tmp_path: Path
) -> None:
    sweep_id = (await _start(client)).json()["id"]

    running = await client.delete(f"/api/sweeps/{sweep_id}", headers=HEADERS)
    await client.post(f"/api/sweeps/{sweep_id}/stop", headers=HEADERS)
    deleted = await client.delete(f"/api/sweeps/{sweep_id}", headers=HEADERS)
    missing = await client.delete(f"/api/sweeps/{sweep_id}", headers=HEADERS)

    assert running.status_code == 409
    assert running.json() == {"detail": "stop the experiment before deleting it"}
    assert deleted.status_code == 204
    assert not (tmp_path / "sweeps" / sweep_id).exists()
    assert missing.status_code == 404


class _SpyManager(SweepManager):
    def __init__(self, store: SweepStore) -> None:
        super().__init__(store)
        self.calls: list[str] = []

    async def start(self, config: Any) -> Any:
        self.calls.append("start")
        return await super().start(config)

    async def stop(self, sweep_id: str) -> Any:
        self.calls.append("stop")
        return await super().stop(sweep_id)

    async def resume(self, sweep_id: str) -> Any:
        self.calls.append("resume")
        return await super().resume(sweep_id)


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", "/api/sweeps"),
        ("POST", f"/api/sweeps/{UNKNOWN_ID}/stop"),
        ("POST", f"/api/sweeps/{UNKNOWN_ID}/resume"),
        ("DELETE", f"/api/sweeps/{UNKNOWN_ID}"),
    ],
)
async def test_all_write_routes_reject_missing_origin(
    store: SweepStore, make_app: Callable[..., Any], method: str, path: str
) -> None:
    spy = _SpyManager(store)
    headers = {k: v for k, v in HEADERS.items() if k != "Origin"}
    transport = httpx.ASGITransport(app=make_app(spy))
    async with httpx.AsyncClient(transport=transport, base_url=ORIGIN) as http:
        response = await http.request(method, path, content=json.dumps(BODY), headers=headers)

    assert response.status_code == 403
    assert spy.calls == []
    assert store.list() == []


async def test_failure_message_never_leaks_the_key(
    store: SweepStore, bus: Any, make_app: Callable[..., Any], idle: Any
) -> None:
    async def failing(spec: RunSpec) -> RunRecord:
        raise RuntimeError(f"Incorrect API key provided: {SECRET}")

    manager = SweepManager(store, failing, bus)
    transport = httpx.ASGITransport(app=make_app(manager, env={"GROQ_API_KEY": SECRET}))
    async with httpx.AsyncClient(transport=transport, base_url=ORIGIN) as http:
        sweep_id = (await _start(http)).json()["id"]
        await idle(manager)
        detail = await http.get(f"/api/sweeps/{sweep_id}")

    events = [e for e in bus.events if e.type == "run_failed"]
    assert events
    assert "[redacted]" in detail.text
    assert SECRET not in detail.text


async def test_secret_straddling_truncation_boundary_is_fully_removed(
    store: SweepStore, bus: Any, make_app: Callable[..., Any], idle: Any
) -> None:
    from handshake.web.redact import redact

    secret = "Zx9!q.w*e+r(t)y[u]i{o}p$"
    env = {"OTHER_SECRET": secret}

    async def failing(spec: RunSpec) -> RunRecord:
        raise RuntimeError("x" * 277 + " " + secret)

    manager = SweepManager(store, failing, bus, redact=lambda t: redact(t, env))
    transport = httpx.ASGITransport(app=make_app(manager, env=env))
    async with httpx.AsyncClient(transport=transport, base_url=ORIGIN) as http:
        sweep_id = (await _start(http)).json()["id"]
        await idle(manager)
        detail = (await http.get(f"/api/sweeps/{sweep_id}")).text

    texts = [detail] + [json.dumps(e.data) for e in bus.events]
    for text in texts:
        for i in range(len(secret) - 3):
            assert secret[i : i + 4] not in text
