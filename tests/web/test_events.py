import asyncio
import logging

import pytest

from handshake.web.events import Event, EventBus, NoticeLogHandler

SWEEP = "a" * 12
OTHER = "b" * 12
QUEUE_BOUND = 100
FLOOD = 250


async def _collect(bus: EventBus, sweep_id: str, count: int) -> list[Event]:
    received: list[Event] = []
    async with bus.subscribe(sweep_id) as stream:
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


async def test_event_published_between_subscribe_and_first_anext_is_received() -> None:
    bus = EventBus()
    stream = bus.subscribe(SWEEP)
    bus.publish(SWEEP, Event(type="status", data={"status": "completed"}))

    event = await asyncio.wait_for(anext(stream), timeout=1)

    assert event.data == {"status": "completed"}
    await stream.aclose()


async def test_unstarted_subscription_is_unregistered_by_aclose() -> None:
    bus = EventBus()
    stream = bus.subscribe(SWEEP)
    assert bus.subscriber_count(SWEEP) == 1

    await stream.aclose()

    assert bus.subscriber_count(SWEEP) == 0


async def test_async_with_unregisters_on_exit_even_when_consumer_is_cancelled() -> None:
    bus = EventBus()
    consumer = asyncio.create_task(_collect(bus, SWEEP, 5))
    await asyncio.sleep(0)
    assert bus.subscriber_count(SWEEP) == 1

    consumer.cancel()
    await asyncio.wait({consumer})

    assert consumer.cancelled()
    assert bus.subscriber_count(SWEEP) == 0


async def test_aclose_is_idempotent_and_ends_iteration() -> None:
    bus = EventBus()
    stream = bus.subscribe(SWEEP)
    pending = asyncio.create_task(anext(stream))
    await asyncio.sleep(0)

    await stream.aclose()
    await stream.aclose()

    with pytest.raises(StopAsyncIteration):
        await asyncio.wait_for(pending, timeout=1)
    with pytest.raises(StopAsyncIteration):
        await anext(stream)
    assert bus.subscriber_count(SWEEP) == 0
