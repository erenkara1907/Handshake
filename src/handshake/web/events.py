import asyncio
import logging
from collections.abc import AsyncIterator, Callable
from typing import Any

from pydantic import BaseModel, ConfigDict

QUEUE_BOUND = 100


class Event(BaseModel):
    model_config = ConfigDict(frozen=True)

    type: str
    data: dict[str, Any]


class EventBus:
    """Per-sweep fan-out. Publishing never blocks: a full queue drops its oldest event."""

    def __init__(self) -> None:
        self._queues: dict[str, set[asyncio.Queue[Event]]] = {}

    def publish(self, sweep_id: str, event: Event) -> None:
        for queue in tuple(self._queues.get(sweep_id, ())):
            if queue.full():
                queue.get_nowait()
            queue.put_nowait(event)

    async def subscribe(self, sweep_id: str) -> AsyncIterator[Event]:
        queue: asyncio.Queue[Event] = asyncio.Queue(maxsize=QUEUE_BOUND)
        self._queues.setdefault(sweep_id, set()).add(queue)
        try:
            while True:
                yield await queue.get()
        finally:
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
