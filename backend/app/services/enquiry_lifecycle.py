from sqlalchemy.orm import Session

from app.core.utils import utcnow
from app.models import Enquiry, EnquiryEvent, User

SELLER_STATUSES = {
    "viewed",
    "contacted",
    "quotation_sent",
    "negotiation",
    "converted_externally",
    "closed",
    "spam",
}
TERMINAL_STATUSES = {"converted_externally", "closed", "cancelled", "spam"}


def record_event(
    db: Session,
    enquiry: Enquiry,
    event_type: str,
    *,
    actor: User | None = None,
    actor_role: str = "system",
    from_status: str = "",
    to_status: str = "",
    note: str = "",
    meta: dict | None = None,
) -> EnquiryEvent:
    event = EnquiryEvent(
        enquiry_id=enquiry.id,
        actor_user_id=actor.id if actor else None,
        actor_role=actor_role,
        event_type=event_type,
        from_status=from_status,
        to_status=to_status,
        note=note,
        meta=meta or {},
    )
    db.add(event)
    db.flush()
    return event


def apply_seller_status(
    db: Session,
    enquiry: Enquiry,
    status: str,
    actor: User,
    note: str = "",
) -> EnquiryEvent:
    if status not in SELLER_STATUSES:
        raise ValueError("Unsupported seller status")
    previous = enquiry.status
    if previous == "cancelled":
        raise ValueError("A cancelled enquiry cannot be reopened")
    if previous in {"converted_externally"} and status != "closed":
        raise ValueError("A converted enquiry can only be closed")
    enquiry.status = status
    now = utcnow()
    if status == "viewed" and not enquiry.viewed_at:
        enquiry.viewed_at = now
    if status in {"contacted", "quotation_sent", "negotiation", "converted_externally"} and not enquiry.responded_at:
        enquiry.responded_at = now
    if status == "contacted" and not enquiry.contacted_at:
        enquiry.contacted_at = now
    if status == "quotation_sent" and not enquiry.quoted_at:
        enquiry.quoted_at = now
    if status == "converted_externally" and not enquiry.converted_at:
        enquiry.converted_at = now
    if status in {"closed", "spam"} and not enquiry.closed_at:
        enquiry.closed_at = now
    return record_event(
        db,
        enquiry,
        "status_changed",
        actor=actor,
        actor_role="seller",
        from_status=previous,
        to_status=status,
        note=note,
    )
