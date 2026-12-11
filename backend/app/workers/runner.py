"""Redis-backed background worker.

Run with: python -m app.workers.runner
"""
import json
import logging
import time

from app.core.config import settings
from app.core.logging import configure_logging
from app.services.queue import _run_task

logger = logging.getLogger(__name__)


def main() -> None:
    configure_logging()
    if not settings.redis_url:
        raise SystemExit("REDIS_URL is required to run the worker")
    import redis

    client = redis.Redis.from_url(settings.redis_url)
    logger.info("MinuteWay worker listening on mw:tasks")
    while True:
        item = client.blpop("mw:tasks", timeout=5)
        if not item:
            time.sleep(0.2)
            continue
        try:
            message = json.loads(item[1])
            _run_task(message["task"], message.get("payload", {}))
        except Exception:
            logger.exception("Worker task failed")


if __name__ == "__main__":
    main()
