import asyncio
import logging
from collections import deque
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any, Literal

from handshake.execute import execute_run
from handshake.records import RunRecord, read_records
from handshake.runner import RunSpec, build_specs, run_all
from handshake.scenarios import generate_scenarios
from handshake.web.events import Event, EventBus, NoticeLogHandler, Subscription
from handshake.web.models import (
    Notice,
    Progress,
    SweepConfig,
    SweepDetail,
    SweepMeta,
    SweepStatus,
)
from handshake.web.store import SweepStore

logger = logging.getLogger(__name__)

BACKOFF_LOGGER = "handshake.backoff"
MAX_NOTICES = 20
MAX_MESSAGE_CHARS = 300
WITHHELD_MESSAGE = "[message withheld]"

NoticeKind = Literal["rate_limit", "run_failed"]
Execute = Callable[[RunSpec], Awaitable[RunRecord]]


class SweepBusyError(Exception):
    pass


class SweepStateError(Exception):
    pass


class _Run:
    """Mutable runtime state of the one active sweep, owned by the manager."""

    def __init__(self, sweep_id: str, planned: int, done: int) -> None:
        self.sweep_id = sweep_id
        self.planned = planned
        self.done = done
        self.failed = 0
        self.in_flight: dict[str, str] = {}
        self.notices: deque[Notice] = deque(maxlen=MAX_NOTICES)
        self.task: asyncio.Task[None] | None = None

    @property
    def current(self) -> str | None:
        return next(reversed(self.in_flight.values()), None)

    def progress(self) -> Progress:
        return Progress(done=self.done, failed=self.failed, planned=self.planned)


def _identity(text: str) -> str:
    return text


def _label(spec: RunSpec) -> str:
    return f"{spec.scenario.id}: {spec.buyer_model.label} vs {spec.seller_model.label}"


class SweepManager:
    def __init__(
        self,
        store: SweepStore,
        execute: Execute = execute_run,
        bus: EventBus | None = None,
        *,
        redact: Callable[[str], str] | None = None,
    ) -> None:
        self._redact = redact if redact is not None else _identity
        self._store = store
        self._execute = execute
        self._bus = bus if bus is not None else EventBus()
        self._lock = asyncio.Lock()
        self._active: _Run | None = None
        self._last: _Run | None = None

    def active_id(self) -> str | None:
        return self._active.sweep_id if self._active else None

    def subscribe(self, sweep_id: str) -> Subscription:
        return self._bus.subscribe(sweep_id)

    async def start(self, config: SweepConfig) -> SweepMeta:
        async with self._lock:
            self._ensure_idle()
            meta = self._store.create(config)
            return self._launch(meta)

    async def resume(self, sweep_id: str) -> SweepMeta:
        async with self._lock:
            self._ensure_idle()
            meta = self._store.get(sweep_id)
            if meta.status is SweepStatus.COMPLETED:
                raise SweepStateError("this experiment is already finished")
            return self._launch(meta)

    async def stop(self, sweep_id: str) -> SweepMeta:
        async with self._lock:
            run = self._active
            if run is None or run.sweep_id != sweep_id:
                return self._store.get(sweep_id)
            await self._cancel(run)
            return self._set_status(sweep_id, SweepStatus.STOPPED)

    async def aclose(self) -> None:
        run = self._active
        if run is None:
            return
        await self._cancel(run)
        self._set_status(run.sweep_id, SweepStatus.INTERRUPTED)

    def detail(self, sweep_id: str) -> SweepDetail:
        meta = self._store.get(sweep_id)
        run = self._active if self._active and self._active.sweep_id == sweep_id else None
        if run is None:
            last = self._last if self._last and self._last.sweep_id == sweep_id else None
            done = len(read_records(self._store.runs_path(sweep_id)))
            progress = Progress(done=done, failed=last.failed if last else 0, planned=meta.planned)
            return SweepDetail(
                **meta.model_dump(),
                progress=progress,
                notices=list(last.notices) if last else [],
            )
        return SweepDetail(
            **meta.model_dump(),
            progress=run.progress(),
            current=run.current,
            notices=list(run.notices),
        )

    def _ensure_idle(self) -> None:
        if self._active is not None:
            raise SweepBusyError("another experiment is already running")

    def _launch(self, meta: SweepMeta) -> SweepMeta:
        config = meta.config
        specs = build_specs(
            generate_scenarios(config.seed, config.scenarios), config.models, config.repeats
        )
        done = len(read_records(self._store.runs_path(meta.id)))
        run = _Run(meta.id, len(specs), done)
        running = self._set_status(meta.id, SweepStatus.RUNNING)
        self._active = run
        run.task = asyncio.create_task(self._run(run, config, specs))
        return running

    async def _cancel(self, run: _Run) -> None:
        if run.task is not None:
            run.task.cancel()
            await asyncio.wait({run.task})
        self._clear(run)

    def _clear(self, run: _Run) -> None:
        if self._active is run:
            self._active = None
            self._last = run

    async def _run(self, run: _Run, config: SweepConfig, specs: list[RunSpec]) -> None:
        handler = NoticeLogHandler(lambda message: self._notice(run, "rate_limit", message))
        backoff_logger = logging.getLogger(BACKOFF_LOGGER)
        backoff_logger.addHandler(handler)
        try:
            await run_all(
                specs,
                self._store.runs_path(run.sweep_id),
                self._tracked(run),
                concurrency=config.concurrency,
                on_error=lambda spec, error: self._on_failure(run, spec, error),
            )
            finished = SweepStatus.COMPLETED if run.done == run.planned else SweepStatus.STOPPED
            self._set_status(run.sweep_id, finished)
        except Exception as error:
            logger.exception("sweep %s crashed", run.sweep_id)
            message = self._safe(f"The experiment stopped unexpectedly: {error}")
            self._notice(run, "run_failed", message)
            self._set_status(run.sweep_id, SweepStatus.STOPPED)
        finally:
            backoff_logger.removeHandler(handler)
            self._clear(run)

    def _tracked(self, run: _Run) -> Execute:
        async def execute(spec: RunSpec) -> RunRecord:
            label = self._safe(_label(spec))
            run.in_flight[spec.run_id] = label
            self._emit(run, "run_started", {"run_id": spec.run_id, "label": label})
            try:
                record = await self._execute(spec)
            finally:
                del run.in_flight[spec.run_id]
            run.done += 1
            outcome = record.verdict.outcome.value
            self._emit(run, "run_finished", {"run_id": spec.run_id, "outcome": outcome})
            self._emit_progress(run)
            return record

        return execute

    def _on_failure(self, run: _Run, spec: RunSpec, error: Exception) -> None:
        message = self._safe(str(error))
        run.failed += 1
        run.notices.append(Notice(at=datetime.now(UTC), kind="run_failed", message=message))
        self._emit(run, "run_failed", {"run_id": spec.run_id, "message": message})
        self._emit_progress(run)

    def _safe(self, text: str) -> str:
        try:
            safe = self._redact(text)
        except Exception as exc:  # noqa: BLE001 - the hook must never break the sweep loop
            # Type name only: the hook's own message may echo the unredacted text.
            logger.error("redaction hook failed: %s", type(exc).__name__)
            safe = WITHHELD_MESSAGE
        return safe[:MAX_MESSAGE_CHARS]

    def _notice(self, run: _Run, kind: NoticeKind, message: str) -> None:
        at = datetime.now(UTC)
        run.notices.append(Notice(at=at, kind=kind, message=message))
        self._emit(run, "notice", {"at": at.isoformat(), "kind": kind, "message": message})

    def _emit_progress(self, run: _Run) -> None:
        self._emit(run, "progress", run.progress().model_dump())

    def _emit(self, run: _Run, event_type: str, data: dict[str, Any]) -> None:
        self._bus.publish(run.sweep_id, Event(type=event_type, data=data))

    def _set_status(self, sweep_id: str, status: SweepStatus) -> SweepMeta:
        current = self._store.get(sweep_id)
        updated = current.model_copy(update={"status": status, "updated_at": datetime.now(UTC)})
        self._store.save(updated)
        self._bus.publish(sweep_id, Event(type="status", data={"status": status.value}))
        return updated
