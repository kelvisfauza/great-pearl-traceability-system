"""Sliding one-minute limits, kept in memory (one process)."""
from __future__ import annotations

import threading
from collections import defaultdict, deque
from typing import Callable


class RateLimiter:
    def __init__(self, clock: Callable[[], float]) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def _trim(self, key: tuple[str, str]) -> deque[float]:
        hits = self._hits[key]
        cutoff = self._clock() - 60
        while hits and hits[0] <= cutoff:
            hits.popleft()
        return hits

    def allow(self, bucket: str, who: str, limit: int) -> bool:
        with self._lock:
            hits = self._trim((bucket, who))
            if len(hits) >= limit:
                return False
            hits.append(self._clock())
            return True

    def blocked(self, bucket: str, who: str, limit: int) -> bool:
        with self._lock:
            return len(self._trim((bucket, who))) >= limit

    def record(self, bucket: str, who: str) -> None:
        with self._lock:
            self._trim((bucket, who)).append(self._clock())
