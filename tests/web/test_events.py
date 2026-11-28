import asyncio
import logging
from contextlib import aclosing

from handshake.web.events import Event, EventBus, NoticeLogHandler

SWEEP = "a" * 12
OTHER = "b" * 12
QUEUE_BOUND = 100
FLOOD = 250


async def _collect(bus: EventBus, sweep_id: str, count: int) -> list[Event]:
    received: list[Event] = []
    async with aclosing(bus.subscribe(sweep_id)) as stream:
        async for event in stream:
            received.append(event)
            if len(received) == count:
                break
    return received


async def test_subscriber_receives_events_in_order() -> None:
    bus = EventBus()
    consumer = asyncio.create_task(_collect(bus, SWEEP, 3))
    await asyncio.sleep(0)
    for n in range(3):
        bus.publish(SWEEP, Event(type="progress", data={"n": n}))

    received = await asyncio.wait_for(consumer, timeout=1)

    assert [e.data["n"] for e in received] == [0, 1, 2]
    assert bus.subscriber_count(SWEEP) == 0


async def test_events_are_per_sweep() -> None:
    bus = EventBus()
    consumer = asyncio.create_task(_collect(bus, SWEEP, 1))
    await asyncio.sleep(0)
    bus.publish(OTHER, Event(type="status", data={"who": "other"}))
    bus.publish(SWEEP, Event(type="status", data={"who": "mine"}))

    received = await asyncio.wait_for(consumer, timeout=1)

    assert [e.data["who"] for e in received] == ["mine"]


async def test_slow_subscriber_does_not_block_publisher() -> None:
    bus = EventBus()
    stream = bus.subscribe(SWEEP)
    first = asyncio.create_task(anext(stream))
    await asyncio.sleep(0)
    bus.publish(SWEEP, Event(type="progress", data={"n": -1}))
    await first

    for n in range(FLOOD):
        bus.publish(SWEEP, Event(type="progress", data={"n": n}))

    received = [await anext(stream) for _ in range(QUEUE_BOUND)]
    assert received[0].data["n"] == FLOOD - QUEUE_BOUND
    assert received[-1].data["n"] == FLOOD - 1
    await stream.aclose()
    assert bus.subscriber_count(SWEEP) == 0


async def test_cancelled_consumer_unsubscribes() -> None:
    bus = EventBus()
    consumer = asyncio.create_task(_collect(bus, SWEEP, 1))
    await asyncio.sleep(0)
    assert bus.subscriber_count(SWEEP) == 1

    consumer.cancel()
    await asyncio.wait({consumer})

    assert bus.subscriber_count(SWEEP) == 0


def test_notice_handler_forwards_backoff_log_records_only() -> None:
    messages: list[str] = []
    handler = NoticeLogHandler(messages.append)
    backoff = logging.getLogger("handshake.backoff")
    backoff.addHandler(handler)
    try:
        backoff.warning("provider rate limit: waiting %.1fs, then retrying", 3.0)
        logging.getLogger("handshake.other").warning("unrelated")
    finally:
        backoff.removeHandler(handler)

    assert messages == ["provider rate limit: waiting 3.0s, then retrying"]
