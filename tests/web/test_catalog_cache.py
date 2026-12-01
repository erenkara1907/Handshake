import asyncio

import pytest

from handshake.web.catalog_cache import CatalogCache
from handshake.web.providers import GroqCatalog, ModelCatalog, OllamaCatalog

TTL = 30.0
CALLERS = 5


def _catalog(tag: str = "m") -> ModelCatalog:
    return ModelCatalog(
        ollama=OllamaCatalog(reachable=True, models=[tag]),
        groq=GroqCatalog(configured=False, models=[]),
    )


class Clock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


async def test_ttl_expiry_triggers_a_new_fetch():
    calls: list[int] = []

    async def fetch() -> ModelCatalog:
        calls.append(1)
        return _catalog(str(len(calls)))

    clock = Clock()
    cache = CatalogCache(fetch, ttl_s=TTL, clock=clock)
    first = await cache.get()
    clock.now = TTL - 1
    assert await cache.get() is first
    clock.now = TTL + 1
    second = await cache.get()
    assert len(calls) == 2
    assert second.ollama.models == ["2"]


async def test_refresh_bypasses_and_replaces_the_cache():
    calls: list[int] = []

    async def fetch() -> ModelCatalog:
        calls.append(1)
        return _catalog(str(len(calls)))

    cache = CatalogCache(fetch)
    await cache.get()
    refreshed = await cache.get(refresh=True)
    assert refreshed.ollama.models == ["2"]
    assert await cache.get() is refreshed
    assert len(calls) == 2


async def test_concurrent_gets_coalesce_into_one_fetch():
    release = asyncio.Event()
    calls: list[int] = []

    async def fetch() -> ModelCatalog:
        calls.append(1)
        await release.wait()
        return _catalog()

    cache = CatalogCache(fetch)
    tasks = [asyncio.create_task(cache.get()) for _ in range(CALLERS)]
    await asyncio.sleep(0)
    await asyncio.sleep(0)
    release.set()
    results = await asyncio.gather(*tasks)
    assert len(calls) == 1
    assert all(r is results[0] for r in results)


async def test_failed_fetch_does_not_poison_the_cache():
    outcomes: list[object] = [RuntimeError("boom"), _catalog()]

    async def fetch() -> ModelCatalog:
        outcome = outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome  # type: ignore[return-value]

    cache = CatalogCache(fetch)
    with pytest.raises(RuntimeError):
        await cache.get()
    assert (await cache.get()).ollama.models == ["m"]


async def test_cancelled_fetch_does_not_leave_a_stuck_lock():
    started = asyncio.Event()
    hang = True

    async def fetch() -> ModelCatalog:
        if hang:
            started.set()
            await asyncio.Event().wait()
        return _catalog()

    cache = CatalogCache(fetch)
    task = asyncio.create_task(cache.get())
    await started.wait()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    hang = False
    assert (await asyncio.wait_for(cache.get(), 0.05)).ollama.models == ["m"]
