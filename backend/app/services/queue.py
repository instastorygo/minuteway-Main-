import json
import logging
import queue
import threading

from app.core.config import settings

logger = logging.getLogger(__name__)
_memory_queue: "queue.Queue[str]" = queue.Queue()
_worker_started = False
_lock = threading.Lock()


def _run_task(task_name: str, payload: dict) -> None:
    from app.services import tasks

    handler = getattr(tasks, task_name, None)
    if handler is None:
        logger.warning("Unknown task %s", task_name)
        return
    handler(payload)


def _memory_loop() -> None:
    while True:
        raw = _memory_queue.get()
        try:
            message = json.loads(raw)
            _run_task(message["task"], message.get("payload", {}))
        except Exception:
            logger.exception("Background task failed")
        finally:
            _memory_queue.task_done()


def _ensure_memory_worker() -> None:
    global _worker_started
    with _lock:
        if _worker_started:
            return
        thread = threading.Thread(target=_memory_loop, name="mw-inline-worker", daemon=True)
        thread.start()
        _worker_started = True


def enqueue(task: str, payload: dict) -> None:
    message = json.dumps({"task": task, "payload": payload})
    if settings.redis_url:
        try:
            import redis

            client = redis.Redis.from_url(settings.redis_url)
            client.rpush("mw:tasks", message)
            return
        except Exception:
            logger.exception("Redis enqueue failed; falling back to in-process queue")
    _ensure_memory_worker()
    _memory_queue.put(message)
