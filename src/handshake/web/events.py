import asyncio
import logging
from collections.abc import Callable
from typing import Any, Self

from pydantic import BaseModel, ConfigDict

QUEUE_BOUND = 100


class Event(BaseModel):
    model_config = ConfigDict(frozen=True)

    type: str
    data: dict[str, Any]


_CLOSED = Event(type="__closed__", data={})


class Subscription:
    """Registered from construction; `aclose` (or `async with`) unregisters it."""

    def __init__(self, queue: asyncio.Queue[Event], unregister: Callable[[], None]) -> None:
        self._queue = queue
        self._unregister = unregister
        self._is_closed = False

    def __aiter__(self) -> Self:
        return self

    async def __anext__(self) -> Event:
        if self._is_closed:
            raise StopAsyncIteration
        event = await self._queue.get()
        if event is _CLOSED:
            raise StopAsyncIteration
        return event

    async def aclose(self) -> None:
        if self._is_closed:
            return
        self._is_closed = True
        self._unregister()
        while not self._queue.empty():
            self._queue.get_nowait()
        self._queue.put_nowait(_CLOSED)

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        await self.aclose()


class EventBus:
    """Per-sweep fan-out. Publishing never blocks: a full queue drops its oldest event."""

    def __init__(self) -> None:
        self._queues: dict[str, set[asyncio.Queue[Event]]] = {}

    def publish(self, sweep_id: str, event: Event) -> None:
        for queue in tuple(self._queues.get(sweep_id, ())):
            if queue.full():
                queue.get_nowait()
            queue.put_nowait(event)

    def subscribe(self, sweep_id: str) -> Subscription:
        queue: asyncio.Queue[Event] = asyncio.Queue(maxsize=QUEUE_BOUND)
        self._queues.setdefault(sweep_id, set()).add(queue)
        return Subscription(queue, lambda: self._unregister(sweep_id, queue))

    def _unregister(self, sweep_id: str, queue: asyncio.Queue[Event]) -> None:
        subscribers = self._queues[sweep_id]
        subscribers.discard(queue)
        if not subscribers:
            del self._queues[sweep_id]

    def subscriber_count(self, sweep_id: str) -> int:
        return len(self._queues.get(sweep_id, ()))


class NoticeLogHandler(logging.Handler):
    """Hands the plain message of each log record to a callback."""

    def __init__(self, on_message: Callable[[str], None]) -> None:
        super().__init__()
        self._on_message = on_message

    def emit(self, record: logging.LogRecord) -> None:
        self._on_message(record.getMessage())
