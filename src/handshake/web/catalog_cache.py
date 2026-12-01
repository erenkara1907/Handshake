import asyncio
import time
from collections.abc import Awaitable, Callable

from handshake.web.providers import ModelCatalog

CATALOG_TTL_S = 30.0


class CatalogCache:
    """TTL cache around a catalog fetch; concurrent callers share one fetch."""

    def __init__(
        self,
        fetch: Callable[[], Awaitable[ModelCatalog]],
        ttl_s: float = CATALOG_TTL_S,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._fetch = fetch
        self._ttl_s = ttl_s
        self._clock = clock
        self._lock = asyncio.Lock()
        self._value: ModelCatalog | None = None
        self._stored_at = 0.0

    def _is_fresh(self) -> bool:
        return self._value is not None and self._clock() - self._stored_at < self._ttl_s

    async def get(self, refresh: bool = False) -> ModelCatalog:
        if not refresh and self._value is not None and self._is_fresh():
            return self._value
        async with self._lock:
            # A fetch that finished while we waited for the lock is reused.
            if not refresh and self._value is not None and self._is_fresh():
                return self._value
            value = await self._fetch()
            self._value = value
            self._stored_at = self._clock()
            return value
