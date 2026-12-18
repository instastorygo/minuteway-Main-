from sqlalchemy.orm import Session

from app.models import WebhookDelivery, WebhookEndpoint
from app.services.queue import enqueue


def dispatch_event(db: Session, seller_id: str, event: str, payload: dict) -> int:
    endpoints = (
        db.query(WebhookEndpoint)
        .filter(
            WebhookEndpoint.seller_id == seller_id,
            WebhookEndpoint.is_active.is_(True),
        )
        .all()
    )
    count = 0
    for endpoint in endpoints:
        if event not in (endpoint.events or []):
            continue
        delivery = WebhookDelivery(endpoint_id=endpoint.id, event=event, payload=payload)
        db.add(delivery)
        db.flush()
        enqueue("deliver_webhook", {"delivery_id": delivery.id})
        count += 1
    return count
