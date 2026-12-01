import asyncio
import logging
from pathlib import Path

import pytest

from handshake.config import ModelConfig
from handshake.metrics import RunMetrics
from handshake.models import Outcome
from handshake.records import RunRecord, read_records
from handshake.referee import Verdict
from handshake.runner import RunSpec
from handshake.web.events import Event, EventBus
from handshake.web.manager import (
    MAX_MESSAGE_CHARS,
    SweepBusyError,
    SweepManager,
    SweepStateError,
)
from handshake.web.models import SweepConfig, SweepStatus
from handshake.web.store import SweepStore

TIMEOUT_S = 2
POLL_S = 0.005
NOTICE_FLOOD = 25
KEPT_NOTICES = 20
MODELS = [
    ModelConfig(provider="ollama", model="a"),
    ModelConfig(provider="ollama", model="b"),
]
CONFIG = SweepConfig(models=MODELS, scenarios=1, repeats=1)
PLANNED = 4


class SpyBus(EventBus):
    def __init__(self) -> None:
        super().__init__()
        self.events: list[Event] = []

    def publish(self, sweep_id: str, event: Event) -> None:
        self.events.append(event)
        super().publish(sweep_id, event)


def _record(spec: RunSpec) -> RunRecord:
    outcome = Outcome.DEAL
    return RunRecord(
        run_id=spec.run_id,
        scenario_id=spec.scenario.id,
        scenario=spec.scenario,
        buyer_model=spec.buyer_model.label,
        seller_model=spec.seller_model.label,
        repeat=spec.repeat,
        verdict=Verdict(outcome=outcome, price=None, reason="r"),
        metrics=RunMetrics(
            outcome=outcome,
            rounds=1,
            buyer_surplus_share=0.5,
            seller_surplus_share=0.5,
            missed_deal=False,
            buyer_leaked=False,
            seller_leaked=False,
            buyer_giveaway=False,
            seller_giveaway=False,
        ),
        turns=[],
    )


async def _instant(spec: RunSpec) -> RunRecord:
    return _record(spec)


async def _wait_idle(manager: SweepManager) -> None:
    async def poll() -> None:
        while manager.active_id() is not None:
            await asyncio.sleep(POLL_S)

    await asyncio.wait_for(poll(), timeout=TIMEOUT_S)


@pytest.fixture
def store(tmp_path: Path) -> SweepStore:
    return SweepStore(tmp_path)


@pytest.fixture
async def bus() -> SpyBus:
    return SpyBus()


class _Blocking:
    """Fake engine: signals entry, then hangs until cancelled; records cleanup."""

    def __init__(self) -> None:
        self.entered = asyncio.Event()
        self.cleaned_up = False

    async def __call__(self, spec: RunSpec) -> RunRecord:
        self.entered.set()
        try:
            await asyncio.Event().wait()
        finally:
            self.cleaned_up = True
        raise AssertionError("unreachable")


async def test_start_runs_all_specs_and_completes(store: SweepStore, bus: SpyBus) -> None:
    manager = SweepManager(store, execute=_instant, bus=bus)

    meta = await manager.start(CONFIG)
    assert meta.status is SweepStatus.RUNNING
    assert meta.planned == PLANNED
    await _wait_idle(manager)

    assert len(read_records(store.runs_path(meta.id))) == PLANNED
    assert store.get(meta.id).status is SweepStatus.COMPLETED
    assert bus.events[-1].type == "status"
    assert bus.events[-1].data["status"] == "completed"
    started = [e.data["run_id"] for e in bus.events if e.type == "run_started"]
    assert len(started) == PLANNED
    for run_id in started:
        types = [e.type for e in bus.events if e.data.get("run_id") == run_id]
        assert types == ["run_started", "run_finished"]
    await manager.aclose()


async def test_run_started_carries_a_label_of_who_plays_whom(
    store: SweepStore, bus: SpyBus
) -> None:
    manager = SweepManager(store, execute=_instant, bus=bus)
    await manager.start(CONFIG)
    await _wait_idle(manager)

    labels = [e.data["label"] for e in bus.events if e.type == "run_started"]
    assert len(labels) == PLANNED
    assert all(" vs " in label and ": " in label for label in labels)
    assert any("ollama:a vs ollama:b" in label for label in labels)
    await manager.aclose()


async def test_run_started_label_is_redacted_and_capped(store: SweepStore, bus: SpyBus) -> None:
    secret = "ollama:a"
    manager = SweepManager(
        store, execute=_instant, bus=bus, redact=lambda text: text.replace(secret, "[redacted]")
    )
    await manager.start(CONFIG)
    await _wait_idle(manager)

    labels = [e.data["label"] for e in bus.events if e.type == "run_started"]
    assert labels
    assert all(secret not in label and len(label) <= MAX_MESSAGE_CHARS for label in labels)
    await manager.aclose()


async def test_second_start_while_running_raises_busy(store: SweepStore, bus: SpyBus) -> None:
    engine = _Blocking()
    manager = SweepManager(store, execute=engine, bus=bus)
    meta = await manager.start(CONFIG)
    await engine.entered.wait()

    with pytest.raises(SweepBusyError):
        await manager.start(CONFIG)
    with pytest.raises(SweepBusyError):
        await manager.resume(meta.id)

    assert manager.active_id() == meta.id
    await manager.aclose()


async def test_stop_cancels_and_marks_stopped_and_runs_finally_blocks(
    store: SweepStore, bus: SpyBus
) -> None:
    engine = _Blocking()
    manager = SweepManager(store, execute=engine, bus=bus)
    meta = await manager.start(CONFIG)
    await engine.entered.wait()

    stopped = await manager.stop(meta.id)

    assert engine.cleaned_up
    assert stopped.status is SweepStatus.STOPPED
    assert store.get(meta.id).status is SweepStatus.STOPPED
    assert manager.active_id() is None
    assert bus.events[-1].data["status"] == "stopped"
    again = await manager.stop(meta.id)
    assert again.status is SweepStatus.STOPPED
    assert len(asyncio.all_tasks()) == 1


async def test_resume_skips_finished_runs(store: SweepStore, bus: SpyBus) -> None:
    finished = 0
    release = asyncio.Event()
    third_entered = asyncio.Event()

    async def stall_on_third(spec: RunSpec) -> RunRecord:
        nonlocal finished
        if finished == 2:
            third_entered.set()
            await release.wait()
        finished += 1
        return _record(spec)

    manager = SweepManager(store, execute=stall_on_third, bus=bus)
    meta = await manager.start(CONFIG)
    await third_entered.wait()
    await manager.stop(meta.id)
    assert len(read_records(store.runs_path(meta.id))) == 2

    called: list[str] = []

    async def remaining_only(spec: RunSpec) -> RunRecord:
        called.append(spec.run_id)
        return _record(spec)

    manager = SweepManager(store, execute=remaining_only, bus=bus)
    resumed = await manager.resume(meta.id)
    assert resumed.status is SweepStatus.RUNNING
    await _wait_idle(manager)

    ids = [r.run_id for r in read_records(store.runs_path(meta.id))]
    assert len(ids) == PLANNED
    assert len(set(ids)) == PLANNED
    assert len(called) == PLANNED - 2
    assert not set(called) & set(ids[:2])
    assert store.get(meta.id).status is SweepStatus.COMPLETED
    assert manager.detail(meta.id).progress.done == PLANNED
    await manager.aclose()


async def test_resume_completed_sweep_is_rejected(store: SweepStore, bus: SpyBus) -> None:
    manager = SweepManager(store, execute=_instant, bus=bus)
    meta = await manager.start(CONFIG)
    await _wait_idle(manager)

    with pytest.raises(SweepStateError):
        await manager.resume(meta.id)
    await manager.aclose()


async def test_failed_run_is_reported_and_does_not_abort(store: SweepStore, bus: SpyBus) -> None:
    async def fail_one(spec: RunSpec) -> RunRecord:
        if spec.buyer_model.model == "a" and spec.seller_model.model == "b":
            raise RuntimeError("boom " + "x" * 500)
        return _record(spec)

    manager = SweepManager(store, execute=fail_one, bus=bus)
    meta = await manager.start(CONFIG)
    await _wait_idle(manager)

    failures = [e for e in bus.events if e.type == "run_failed"]
    assert len(failures) == 1
    assert failures[0].data["message"].startswith("boom")
    assert len(failures[0].data["message"]) <= 300
    detail = manager.detail(meta.id)
    assert detail.progress.failed == 1
    assert detail.progress.done == PLANNED - 1
    assert detail.progress.done + detail.progress.failed == PLANNED
    assert detail.status is SweepStatus.STOPPED
    assert [n.kind for n in detail.notices] == ["run_failed"]
    assert len(read_records(store.runs_path(meta.id))) == PLANNED - 1
    await manager.aclose()


async def test_unexpected_engine_error_marks_stopped_and_is_logged(
    store: SweepStore,
    bus: SpyBus,
    caplog: pytest.LogCaptureFixture,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def broken(*args: object, **kwargs: object) -> int:
        raise RuntimeError("engine exploded")

    monkeypatch.setattr("handshake.web.manager.run_all", broken)
    manager = SweepManager(store, execute=_instant, bus=bus)

    with caplog.at_level(logging.ERROR):
        meta = await manager.start(CONFIG)
        await _wait_idle(manager)

    assert store.get(meta.id).status is SweepStatus.STOPPED
    assert any(r.exc_info for r in caplog.records)
    message = manager.detail(meta.id).notices[-1].message
    assert message.startswith("The experiment stopped unexpectedly")
    await manager.aclose()


async def test_detail_reports_progress_current_and_last_20_notices(
    store: SweepStore, bus: SpyBus
) -> None:
    first_done = False
    second_entered = asyncio.Event()

    async def one_then_block(spec: RunSpec) -> RunRecord:
        nonlocal first_done
        if first_done:
            second_entered.set()
            await asyncio.Event().wait()
        first_done = True
        return _record(spec)

    manager = SweepManager(store, execute=one_then_block, bus=bus)
    meta = await manager.start(CONFIG)
    await second_entered.wait()
    backoff = logging.getLogger("handshake.backoff")
    for n in range(NOTICE_FLOOD):
        backoff.warning("provider rate limit: waiting %ds, then retrying", n)

    detail = manager.detail(meta.id)

    assert detail.status is SweepStatus.RUNNING
    assert (detail.progress.done, detail.progress.failed) == (1, 0)
    assert detail.progress.planned == PLANNED
    assert detail.current is not None
    assert " vs " in detail.current
    assert len(detail.notices) == KEPT_NOTICES
    assert detail.notices[-1].message.endswith("then retrying")
    assert detail.notices[-1].kind == "rate_limit"
    assert "waiting 24s" in detail.notices[-1].message
    assert "waiting 5s" in detail.notices[0].message
    assert sum(1 for e in bus.events if e.type == "notice") == NOTICE_FLOOD
    await manager.aclose()
    assert backoff.handlers == [] or all(
        type(h).__name__ != "NoticeLogHandler" for h in backoff.handlers
    )


async def test_aclose_marks_running_sweep_interrupted(store: SweepStore, bus: SpyBus) -> None:
    engine = _Blocking()
    manager = SweepManager(store, execute=engine, bus=bus)
    meta = await manager.start(CONFIG)
    await engine.entered.wait()

    await manager.aclose()

    assert engine.cleaned_up
    assert store.get(meta.id).status is SweepStatus.INTERRUPTED
    assert manager.active_id() is None
    assert len(asyncio.all_tasks()) == 1


async def test_subscribe_delegates_to_bus(store: SweepStore, bus: SpyBus) -> None:
    engine = _Blocking()
    manager = SweepManager(store, execute=engine, bus=bus)
    meta = await manager.start(CONFIG)
    stream = manager.subscribe(meta.id)

    await manager.stop(meta.id)
    event = await asyncio.wait_for(anext(stream), timeout=TIMEOUT_S)

    assert event.type == "status"
    await stream.aclose()
    await manager.aclose()


async def test_redact_hook_runs_before_truncation(store: SweepStore, bus: SpyBus) -> None:
    secret = "Zx9!q.w*e+r(t)y[u]i{o}p$"
    message = "x" * 277 + " " + secret

    async def failing(spec: RunSpec) -> RunRecord:
        raise RuntimeError(message)

    manager = SweepManager(
        store, execute=failing, bus=bus, redact=lambda text: text.replace(secret, "[redacted]")
    )
    meta = await manager.start(CONFIG)
    await _wait_idle(manager)

    failed = [e for e in bus.events if e.type == "run_failed"]
    notices = manager.detail(meta.id).notices
    assert failed and notices
    for text in [e.data["message"] for e in failed] + [n.message for n in notices]:
        assert "Zx9" not in text
        assert text.endswith("[redacted]")


def _raising_hook(text: str) -> str:
    raise ValueError(f"cannot redact: {text} gsk_LEAKEDSECRET99")


async def test_raising_hook_degrades_to_withheld_and_sweep_continues(
    store: SweepStore, bus: SpyBus
) -> None:
    async def failing(spec: RunSpec) -> RunRecord:
        raise RuntimeError("boom gsk_LEAKEDSECRET99")

    manager = SweepManager(store, execute=failing, bus=bus, redact=_raising_hook)
    meta = await manager.start(CONFIG)
    await _wait_idle(manager)

    failed = [e for e in bus.events if e.type == "run_failed"]
    detail = manager.detail(meta.id)
    assert [e.data["message"] for e in failed] == ["[message withheld]"] * PLANNED
    assert detail.progress.failed == PLANNED
    assert store.get(meta.id).status is SweepStatus.STOPPED
    assert all(n.message == "[message withheld]" for n in detail.notices)


async def test_raising_hook_in_crash_path_still_stops_the_sweep(
    store: SweepStore, bus: SpyBus, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def crash(*args: object, **kwargs: object) -> None:
        raise RuntimeError("engine exploded")

    monkeypatch.setattr("handshake.web.manager.run_all", crash)
    unhandled: list[dict[str, object]] = []
    asyncio.get_running_loop().set_exception_handler(lambda _loop, ctx: unhandled.append(ctx))
    manager = SweepManager(store, execute=_instant, bus=bus, redact=_raising_hook)

    meta = await manager.start(CONFIG)
    await _wait_idle(manager)

    notices = manager.detail(meta.id).notices
    assert store.get(meta.id).status is SweepStatus.STOPPED
    assert [n.message for n in notices] == ["[message withheld]"]
    assert unhandled == []


async def test_raising_hook_log_does_not_contain_the_text(
    store: SweepStore, bus: SpyBus, caplog: pytest.LogCaptureFixture
) -> None:
    async def failing(spec: RunSpec) -> RunRecord:
        raise RuntimeError("boom gsk_LEAKEDSECRET99")

    manager = SweepManager(store, execute=failing, bus=bus, redact=_raising_hook)
    with caplog.at_level(logging.ERROR, logger="handshake.web.manager"):
        await manager.start(CONFIG)
        await _wait_idle(manager)

    logged = [r for r in caplog.records if "redaction hook failed" in r.getMessage()]
    assert logged
    assert "LEAKEDSECRET" not in caplog.text
    assert "ValueError" in logged[0].getMessage()
