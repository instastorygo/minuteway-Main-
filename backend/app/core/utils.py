import re
import unicodedata
import uuid
from datetime import datetime, timezone
from typing import Any, Sequence


def new_id() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def slugify(value: str, fallback: str = "item") -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    value = re.sub(r"[^\w\s-]", "", value).strip().lower()
    value = re.sub(r"[-\s]+", "-", value)
    return value[:80] or fallback


def unique_slug(
    db, model, base: str, column_name: str = "slug", max_tries: int = 50, exclude_id: str | None = None
) -> str:
    base = slugify(base)
    candidate = base
    for index in range(1, max_tries):
        query = db.query(model).filter(getattr(model, column_name) == candidate)
        if exclude_id:
            query = query.filter(model.id != exclude_id)
        if not query.first():
            return candidate
        candidate = f"{base}-{index}"
    return f"{base}-{uuid.uuid4().hex[:6]}"


def paginate(query, page: int, page_size: int) -> tuple[Sequence[Any], int]:
    total = query.order_by(None).count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return items, total


def mask_email(email: str) -> str:
    if "@" not in email:
        return "***"
    name, domain = email.split("@", 1)
    return f"{name[:2]}***@{domain}"


def mask_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    return f"******{digits[-4:]}" if len(digits) >= 4 else "******"
