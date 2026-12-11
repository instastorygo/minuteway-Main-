import hashlib
import hmac
import json
import logging
import smtplib
from email.message import EmailMessage

import httpx

from app.core.config import settings
from app.core.db import SessionLocal
from app.models import Notification, User, WebhookDelivery, WebhookEndpoint

logger = logging.getLogger(__name__)


def deliver_notification(payload: dict) -> None:
    db = SessionLocal()
    try:
        notification = db.get(Notification, payload.get("notification_id"))
        if not notification:
            return
        user = db.get(User, notification.user_id)
        if not user:
            return
        if settings.smtp_host and user.email:
            message = EmailMessage()
            message["Subject"] = notification.title
            message["From"] = settings.smtp_from
            message["To"] = user.email
            message.set_content(f"{notification.body}\n\nOpen MinuteWay: {settings.public_base_url}{notification.link}")
            try:
                with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
                    smtp.starttls()
                    if settings.smtp_user:
                        smtp.login(settings.smtp_user, settings.smtp_password)
                    smtp.send_message(message)
            except Exception:
                logger.exception("Email delivery failed for notification %s", notification.id)
        else:
            logger.info(
                "notification.console user=%s title=%s body=%s",
                user.email,
                notification.title,
                notification.body,
            )
    finally:
        db.close()


def deliver_webhook(payload: dict) -> None:
    db = SessionLocal()
    try:
        delivery = db.get(WebhookDelivery, payload.get("delivery_id"))
        if not delivery or delivery.status == "delivered":
            return
        endpoint = db.get(WebhookEndpoint, delivery.endpoint_id)
        if not endpoint or not endpoint.is_active:
            delivery.status = "skipped"
            db.commit()
            return
        body = json.dumps(delivery.payload, separators=(",", ":"), sort_keys=True).encode()
        signature = hmac.new(endpoint.secret.encode(), body, hashlib.sha256).hexdigest()
        delivery.attempts += 1
        try:
            response = httpx.post(
                endpoint.url,
                content=body,
                headers={
                    "Content-Type": "application/json",
                    "X-MinuteWay-Event": delivery.event,
                    "X-MinuteWay-Signature": signature,
                },
                timeout=10,
            )
            delivery.response_code = response.status_code
            if 200 <= response.status_code < 300:
                delivery.status = "delivered"
                from app.core.utils import utcnow

                delivery.delivered_at = utcnow()
                delivery.last_error = ""
            else:
                delivery.last_error = f"HTTP {response.status_code}: {response.text[:300]}"
                delivery.status = "failed"
        except Exception as exc:
            delivery.last_error = str(exc)[:400]
            delivery.status = "failed"
        db.commit()
    finally:
        db.close()
