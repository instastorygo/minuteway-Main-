import hashlib
import hmac
import json
import logging
import smtplib
from email.message import EmailMessage

import httpx

from app.core.config import settings
from app.core.db import SessionLocal
from app.models import App, AppEvent, AppInstallation, Notification, Seller, User, WebhookDelivery, WebhookEndpoint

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


def deliver_app_webhook(payload: dict) -> None:
    db = SessionLocal()
    try:
        installation = db.get(AppInstallation, payload.get("installation_id"))
        app = db.get(App, payload.get("app_id"))
        seller = db.get(Seller, payload.get("seller_id"))
        if not installation or not app or not seller:
            return
        url = (payload.get("url") or "").strip()
        if not url:
            return
        body = json.dumps(payload.get("payload") or {}, separators=(",", ":"), sort_keys=True).encode()
        secret = payload.get("secret") or ""
        signature = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest() if secret else ""
        headers = {
            "Content-Type": "application/json",
            "X-MinuteWay-App": app.slug,
            "X-MinuteWay-Event": payload.get("event", ""),
        }
        if signature:
            headers["X-MinuteWay-Signature"] = signature
        event = AppEvent(
            app_id=app.id,
            seller_id=seller.id,
            installation_id=installation.id,
            event_type="webhook_sent",
            status="ok",
            message=f"Delivering {payload.get('event')} to {url}",
            payload={"event": payload.get("event"), "url": url},
        )
        try:
            response = httpx.post(url, content=body, headers=headers, timeout=10)
            event.payload = {**event.payload, "response_code": response.status_code}
            if not 200 <= response.status_code < 300:
                event.status = "error"
                event.event_type = "webhook_failed"
                event.message = f"HTTP {response.status_code}: {response.text[:300]}"
                installation.last_error = event.message
                from app.core.utils import utcnow

                installation.last_error_at = utcnow()
        except Exception as exc:
            event.status = "error"
            event.event_type = "webhook_failed"
            event.message = str(exc)[:400]
            installation.last_error = event.message
            from app.core.utils import utcnow

            installation.last_error_at = utcnow()
        db.add(event)
        from app.core.utils import utcnow

        installation.last_event_at = utcnow()
        db.commit()
    finally:
        db.close()
