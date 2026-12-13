import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.utils import utcnow
from app.models import (
    Order,
    OrderEvent,
    OrderItem,
    Product,
    ProductImage,
    Seller,
    TrustRecord,
    WarrantyRegistration,
)


def _public_id(prefix: str = "tr") -> str:
    return f"{prefix}_{secrets.token_urlsafe(18)}"


def _public_url(path: str) -> str:
    return f"{settings.public_base_url.rstrip('/')}{path}"


def _hash(payload: dict) -> str:
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode()
    return hashlib.sha256(raw).hexdigest()



def _as_aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def record(
    db: Session,
    *,
    seller_id: str,
    subject_type: str,
    subject_id: str,
    event_type: str,
    status: str,
    title: str,
    summary: str = "",
    evidence: dict | None = None,
    created_by: str | None = None,
    public_id: str | None = None,
) -> TrustRecord:
    evidence = evidence or {}
    row = TrustRecord(
        public_id=public_id or _public_id(),
        seller_id=seller_id,
        subject_type=subject_type,
        subject_id=subject_id,
        event_type=event_type,
        status=status,
        title=title,
        summary=summary,
        evidence=evidence,
        payload_hash=_hash(evidence),
        created_by=created_by,
        verified_at=utcnow() if status == "verified" else None,
    )
    db.add(row)
    db.flush()
    return row


def ensure_product_identity(db: Session, product: Product) -> TrustRecord:
    existing = (
        db.query(TrustRecord)
        .filter(
            TrustRecord.subject_type == "product",
            TrustRecord.subject_id == product.id,
            TrustRecord.event_type == "product.identity",
        )
        .order_by(TrustRecord.created_at)
        .first()
    )
    if existing:
        return existing
    return record(
        db,
        seller_id=product.seller_id,
        subject_type="product",
        subject_id=product.id,
        event_type="product.identity",
        status="verified" if product.status == "active" else "pending",
        title=product.name,
        summary=f"Product identity for {product.name} ({product.sku or 'no SKU'})",
        evidence={
            "product_id": product.id,
            "name": product.name,
            "sku": product.sku,
            "seller_id": product.seller_id,
            "category_id": product.category_id,
            "price_paise": product.price_paise,
            "warranty_policy": product.warranty_policy,
        },
    )


def product_trust_id(db: Session, product: Product) -> str:
    return ensure_product_identity(db, product).public_id


def sync_product_identity(db: Session, product: Product) -> TrustRecord:
    row = ensure_product_identity(db, product)
    row.status = "verified" if product.status == "active" else "pending"
    row.title = product.name
    row.summary = f"Product identity for {product.name} ({product.sku or 'no SKU'})"
    row.evidence = {
        "product_id": product.id,
        "name": product.name,
        "sku": product.sku,
        "seller_id": product.seller_id,
        "category_id": product.category_id,
        "price_paise": product.price_paise,
        "warranty_policy": product.warranty_policy,
    }
    row.payload_hash = _hash(row.evidence)
    if row.status == "verified" and not row.verified_at:
        row.verified_at = utcnow()
    return row


def record_order_created(db: Session, order: Order, user_id: str | None = None) -> None:
    customer_hash = hashlib.sha256(
        f"{order.customer_email}|{order.customer_phone}".encode()
    ).hexdigest()[:24]
    record(
        db,
        seller_id=order.seller_id,
        subject_type="order",
        subject_id=order.id,
        event_type="order.placed",
        status="verified",
        title=f"Order {order.number}",
        summary=f"Order placed on {order.placed_at:%d %b %Y} for {order.total_paise / 100:.2f} INR",
        evidence={
            "order_id": order.id,
            "number": order.number,
            "total_paise": order.total_paise,
            "payment_method": order.payment_method,
            "customer_identity": customer_hash,
            "website_id": order.website_id,
        },
        created_by=user_id,
    )
    record(
        db,
        seller_id=order.seller_id,
        subject_type="payment",
        subject_id=order.id,
        event_type="payment.recorded",
        status="verified" if order.payment_status == "paid" else "pending",
        title=f"Payment for {order.number}",
        summary=f"{order.payment_method.upper()} · {order.payment_status}",
        evidence={
            "order_id": order.id,
            "payment_method": order.payment_method,
            "payment_status": order.payment_status,
            "total_paise": order.total_paise,
        },
        created_by=user_id,
    )
    record(
        db,
        seller_id=order.seller_id,
        subject_type="fulfilment",
        subject_id=order.id,
        event_type="fulfilment.started",
        status="pending",
        title=f"Fulfilment for {order.number}",
        summary="Order received by the seller.",
        evidence={"order_id": order.id, "status": order.status},
        created_by=user_id,
    )


def record_order_status(
    db: Session,
    order: Order,
    event_type: str,
    status: str,
    summary: str,
    evidence: dict | None = None,
    user_id: str | None = None,
) -> None:
    subject = "order"
    if event_type.startswith("payment."):
        subject = "payment"
    elif event_type.startswith("shipment."):
        subject = "shipment"
    elif event_type.startswith("fulfilment."):
        subject = "fulfilment"
    record(
        db,
        seller_id=order.seller_id,
        subject_type=subject,
        subject_id=order.id,
        event_type=event_type,
        status=status,
        title=f"{subject.title()} · {order.number}",
        summary=summary,
        evidence={"order_id": order.id, **(evidence or {})},
        created_by=user_id,
    )


def record_seller_verification(
    db: Session, seller: Seller, request_id: str, status: str, user_id: str | None = None
) -> None:
    record(
        db,
        seller_id=seller.id,
        subject_type="seller",
        subject_id=seller.id,
        event_type="seller.verification",
        status="verified" if status == "approved" else "failed",
        title="Seller identity",
        summary=(
            "MinuteWay reviewed the seller's business identity."
            if status == "approved"
            else "Seller identity verification was rejected."
        ),
        evidence={
            "seller_id": seller.id,
            "business_name": seller.business_name,
            "gstin": seller.gstin,
            "pan": seller.pan,
            "verification_request_id": request_id,
        },
        created_by=user_id,
    )


def register_warranty(
    db: Session,
    *,
    order: Order,
    order_item: OrderItem | None,
    product: Product | None,
    customer_user_id: str | None,
    serial_number: str,
    notes: str,
) -> WarrantyRegistration:
    purchased = _as_aware(order.placed_at) or utcnow()
    months = 12
    if product and product.warranty_policy:
        lower = product.warranty_policy.lower()
        numbers = [int(token) for token in lower.replace("-", " ").split() if token.isdigit()]
        if numbers:
            months = numbers[0] * 12 if "year" in lower else numbers[0]
    warranty = WarrantyRegistration(
        public_id=_public_id("wr"),
        seller_id=order.seller_id,
        order_id=order.id,
        order_item_id=order_item.id if order_item else None,
        product_id=product.id if product else (order_item.product_id if order_item else None),
        customer_user_id=customer_user_id,
        serial_number=serial_number.strip(),
        status="active",
        purchased_at=purchased,
        expires_at=purchased + timedelta(days=30 * months),
        notes=notes.strip(),
    )
    db.add(warranty)
    db.flush()
    record(
        db,
        seller_id=order.seller_id,
        subject_type="warranty",
        subject_id=warranty.id,
        event_type="warranty.registered",
        status="verified",
        title=f"Warranty for {product.name if product else order.number}",
        summary=f"Active until {warranty.expires_at:%d %b %Y}",
        evidence={
            "warranty_id": warranty.id,
            "order_id": order.id,
            "product_id": warranty.product_id,
            "serial_number": warranty.serial_number,
            "expires_at": warranty.expires_at.isoformat() if warranty.expires_at else None,
        },
        created_by=customer_user_id,
        public_id=warranty.public_id,
    )
    return warranty


def seller_trust_summary(db: Session, seller: Seller) -> dict:
    rows = (
        db.query(TrustRecord.status, func.count(TrustRecord.id))
        .filter(TrustRecord.seller_id == seller.id)
        .group_by(TrustRecord.status)
        .all()
    )
    counts = {status: count for status, count in rows}
    product_count = (
        db.query(func.count(TrustRecord.id))
        .filter(
            TrustRecord.seller_id == seller.id,
            TrustRecord.subject_type == "product",
            TrustRecord.event_type == "product.identity",
        )
        .scalar()
        or 0
    )
    verified_orders = (
        db.query(func.count(Order.id))
        .filter(
            Order.seller_id == seller.id,
            Order.status.in_(("confirmed", "packed", "shipped", "delivered")),
        )
        .scalar()
        or 0
    )
    return {
        "status": seller.verification_status,
        "verified": seller.verification_status == "verified",
        "records": sum(counts.values()),
        "verified_records": counts.get("verified", 0),
        "pending_records": counts.get("pending", 0),
        "failed_records": counts.get("failed", 0),
        "product_identities": int(product_count),
        "verified_orders": int(verified_orders),
        "label": (
            "MinuteWay verified seller"
            if seller.verification_status == "verified"
            else "Identity verification pending"
        ),
    }


def _seller_payload(seller: Seller | None) -> dict:
    if not seller:
        return {}
    return {
        "id": seller.id,
        "business_name": seller.business_name,
        "slug": seller.slug,
        "city": seller.city,
        "state": seller.state,
        "seller_type": seller.seller_type,
        "verification_status": seller.verification_status,
        "gstin": seller.gstin,
    }


def subject_payload(db: Session, public_id: str) -> dict | None:
    first = db.query(TrustRecord).filter(TrustRecord.public_id == public_id).first()
    if not first:
        return None
    records = (
        db.query(TrustRecord)
        .filter(
            TrustRecord.subject_type == first.subject_type,
            TrustRecord.subject_id == first.subject_id,
        )
        .order_by(TrustRecord.created_at)
        .all()
    )
    seller = db.get(Seller, first.seller_id)
    latest = records[-1] if records else first
    qr_url = ""
    verification_url = _public_url(f"/trust/{first.public_id}")
    if first.subject_type == "product":
        qr_url = f"/api/v1/public/trust/products/{first.public_id}/qr.svg"
        verification_url = _public_url(f"/trust/product/{first.public_id}")
    return {
        "subject_type": first.subject_type,
        "subject_id": first.subject_id,
        "public_id": first.public_id,
        "status": latest.status,
        "title": latest.title,
        "summary": latest.summary,
        "seller": _seller_payload(seller),
        "records": records,
        "qr_url": qr_url,
        "verification_url": verification_url,
    }


def product_payload(db: Session, public_id: str) -> dict | None:
    identity = (
        db.query(TrustRecord)
        .filter(TrustRecord.public_id == public_id, TrustRecord.subject_type == "product")
        .first()
    )
    if not identity:
        return None
    product = db.get(Product, identity.subject_id)
    seller = db.get(Seller, identity.seller_id)
    image = (
        db.query(ProductImage)
        .filter(ProductImage.product_id == product.id)
        .order_by(ProductImage.sort_order)
        .first()
        if product
        else None
    )
    records = (
        db.query(TrustRecord)
        .filter(
            TrustRecord.subject_type == "product",
            TrustRecord.subject_id == identity.subject_id,
        )
        .order_by(TrustRecord.created_at)
        .all()
    )
    return {
        "public_id": identity.public_id,
        "status": "verified" if product and product.status == "active" else identity.status,
        "product": (
            {
                "id": product.id,
                "name": product.name,
                "sku": product.sku,
                "description": product.description[:500],
                "price_paise": product.price_paise,
                "warranty_policy": product.warranty_policy,
                "return_policy": product.return_policy,
                "image_path": image.path if image else "",
            }
            if product
            else {}
        ),
        "seller": _seller_payload(seller),
        "records": records,
        "verification_url": _public_url(f"/trust/product/{identity.public_id}"),
        "qr_url": f"/api/v1/public/trust/products/{identity.public_id}/qr.svg",
    }


def order_trust(db: Session, order: Order) -> dict:
    records = (
        db.query(TrustRecord)
        .filter(
            TrustRecord.seller_id == order.seller_id,
            TrustRecord.subject_id == order.id,
        )
        .order_by(TrustRecord.created_at)
        .all()
    )
    warranties = (
        db.query(WarrantyRegistration)
        .filter(WarrantyRegistration.order_id == order.id)
        .order_by(WarrantyRegistration.created_at)
        .all()
    )
    return {
        "status": "verified" if order.status in ("confirmed", "packed", "shipped", "delivered") else "pending",
        "records": records,
        "warranties": warranties,
        "verification_code": order.verification_code,
        "verification_status": order.verification_status,
    }


def order_events_with_trust(db: Session, order: Order) -> list[dict]:
    events = (
        db.query(OrderEvent)
        .filter(OrderEvent.order_id == order.id)
        .order_by(OrderEvent.created_at)
        .all()
    )
    return [
        {
            "id": event.id,
            "event_type": event.event_type,
            "actor_role": event.actor_role,
            "note": event.note,
            "meta": event.meta,
            "created_at": event.created_at,
        }
        for event in events
    ]
