import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import Request

from app.core.config import settings
from app.core.errors import RateLimited


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int) -> None:
        if not settings.rate_limit_enabled:
            return
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, int(window_seconds - (now - bucket[0])))
                raise RateLimited(
                    f"Too many requests. Try again in {retry_after} seconds."
                )
            bucket.append(now)


limiter = SlidingWindowLimiter()


def client_key(request: Request, scope: str) -> str:
    forwarded = request.headers.get("X-Forwarded-For", "")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    return f"{scope}:{ip}"


def limit_auth(request: Request) -> None:
    limiter.check(client_key(request, "auth"), settings.rate_limit_auth_per_minute, 60)


def limit_enquiry(request: Request) -> None:
    limiter.check(client_key(request, "enquiry"), settings.rate_limit_enquiry_per_hour, 3600)
