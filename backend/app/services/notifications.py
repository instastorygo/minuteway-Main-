import logging

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Notification, User
from app.services.queue import enqueue

logger = logging.getLogger(__name__)


def notify(
    db: Session,
    user_id: str,
    type: str,
    title: str,
    body: str = "",
    link: str = "",
) -> Notification:
    row = Notification(user_id=user_id, type=type, title=title, body=body, link=link)
    db.add(row)
    db.flush()
    enqueue("deliver_notification", {"notification_id": row.id})
    return row


def notify_admins(db: Session, type: str, title: str, body: str = "", link: str = "") -> None:
    admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).all()
    for admin in admins:
        notify(db, admin.id, type, title, body, link)
