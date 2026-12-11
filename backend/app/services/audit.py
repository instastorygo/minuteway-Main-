from sqlalchemy.orm import Session

from app.models import AuditLog, User


def record(
    db: Session,
    actor: User | None,
    action: str,
    target_type: str = "",
    target_id: str = "",
    meta: dict | None = None,
    ip: str = "",
) -> AuditLog:
    row = AuditLog(
        actor_user_id=actor.id if actor else None,
        action=action,
        target_type=target_type,
        target_id=target_id,
        meta=meta or {},
        ip=ip,
    )
    db.add(row)
    return row
