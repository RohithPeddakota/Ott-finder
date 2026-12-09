import asyncio
from collections.abc import Awaitable, Callable
from typing import Any

from cachetools import TTLCache


class AsyncTTL:
    """TTL cache with per-key locks so concurrent identical requests share one upstream call."""

    def __init__(self, maxsize: int = 2048, ttl: float = 600) -> None:
        self._cache: TTLCache[Any, Any] = TTLCache(maxsize=maxsize, ttl=ttl)
        self._locks: dict[Any, asyncio.Lock] = {}

    async def get_or_set(self, key: Any, factory: Callable[[], Awaitable[Any]]) -> Any:
        if key in self._cache:
            return self._cache[key]
        lock = self._locks.setdefault(key, asyncio.Lock())
        async with lock:
            if key in self._cache:
                return self._cache[key]
            try:
                value = await factory()
            finally:
                self._locks.pop(key, None)
            self._cache[key] = value
            return value
