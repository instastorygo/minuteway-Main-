import csv
import io
import math
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentSeller, CurrentUser
from app.core.errors import NotFound, ValidationError
from app.core.utils import paginate, utcnow
from app.models import InventoryMovement, Order, OrderEvent, OrderItem, Product
from app.schemas.models import (
    InventoryAdjustIn,
    InventoryMovementOut,
    InventoryRowOut,
    InventoryUpdateIn,
    OrderOut,
    OrderUpdateIn,
    OrderVerifyIn,
    Page,
)
from app.services import apps as app_service
from app.services import audit, webhooks
from app.services.commerce import invoice_html, order_out
from app.services.storage import save_image
from app.services.trust_engine import record_order_status

router = APIRouter(prefix="/seller", tags=["seller commerce"])


def _owned_order(db: Session, seller_id: str, order_id: str) -> Order:
    order = db.get(Order, order_id)
    if not order or order.seller_id != seller_id:
        raise NotFound("Order not found")
    return order


def _owned_product(db: Session, seller_id: str, product_id: str) -> Product:
    product = db.get(Product, product_id)
    if not product or product.seller_id != seller_id:
        raise NotFound("Product not found")
    return product


def _inventory_row(product: Product) -> InventoryRowOut:
    return InventoryRowOut(
        product_id=product.id,
        name=product.name,
        sku=product.sku,
        unit=product.unit,
        status=product.status,
        stock_status=product.stock_status,
        track_inventory=product.track_inventory,
        stock_quantity=product.stock_quantity,
        low_stock=product.track_inventory and product.stock_quantity <= 5,
        updated_at=product.updated_at,
    )


@router.get("/orders", response_model=Page[OrderOut])
def list_orders(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=30),
    source: str | None = Query(default=None, max_length=20),
    website_id: str | None = Query(default=None, max_length=36),
    q: str | None = Query(default=None, max_length=120),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    updated_since: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    query = db.query(Order).filter(Order.seller_id == seller.id)
    if status:
        query = query.filter(Order.status == status)
    if source:
        query = query.filter(Order.source == source)
    if website_id:
        query = query.filter(Order.website_id == website_id)
    if date_from:
        query = query.filter(Order.placed_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        query = query.filter(Order.placed_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=timezone.utc))
    if updated_since:
        query = query.filter(Order.updated_at >= updated_since)
    if q:
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Order.number.ilike(term),
                Order.customer_name.ilike(term),
                Order.customer_phone.ilike(term),
                Order.tracking_number.ilike(term),
            )
        )
    query = query.order_by(Order.placed_at.desc())
    rows, total = paginate(query, page, page_size)
    return Page[OrderOut](
        items=[order_out(db, row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.get("/orders/{order_id}", response_model=OrderOut)
def get_order(order_id: str, seller: CurrentSeller, db: Session = Depends(get_db)):
    return order_out(db, _owned_order(db, seller.id, order_id))


@router.post("/orders/{order_id}/package-photos", response_model=OrderOut)
def upload_package_photo(
    order_id: str,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
):
    order = _owned_order(db, seller.id, order_id)
    photos = list(order.package_photos or [])
    if len(photos) >= 8:
        raise ValidationError("You can add up to 8 package photos per order")
    path = save_image(file, "orders")
    photos.append(path)
    order.package_photos = photos
    db.add(
        OrderEvent(
            order_id=order.id,
            event_type="order.package_photo",
            actor_role="seller",
            note="Seller added a package-ready photo",
            meta={"path": path},
        )
    )
    audit.record(db, user, "order.package_photo_added", "order", order.id, {"path": path})
    db.commit()
    db.refresh(order)
    return order_out(db, order)


@router.delete("/orders/{order_id}/package-photos/{index}", response_model=OrderOut)
def delete_package_photo(
    order_id: str,
    index: int,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    order = _owned_order(db, seller.id, order_id)
    photos = list(order.package_photos or [])
    if index < 0 or index >= len(photos):
        raise NotFound("Package photo not found")
    path = photos.pop(index)
    order.package_photos = photos
    db.add(
        OrderEvent(
            order_id=order.id,
            event_type="order.package_photo_removed",
            actor_role="seller",
            note="Seller removed a package-ready photo",
            meta={"path": path},
        )
    )
    audit.record(db, user, "order.package_photo_removed", "order", order.id, {"path": path})
    db.commit()
    db.refresh(order)
    return order_out(db, order)


@router.get("/orders/{order_id}/invoice", response_class=Response)
def seller_invoice(order_id: str, seller: CurrentSeller, db: Session = Depends(get_db)):
    order = _owned_order(db, seller.id, order_id)
    return Response(content=invoice_html(db, order), media_type="text/html")


@router.patch("/orders/{order_id}", response_model=OrderOut)
def update_order(
    order_id: str,
    payload: OrderUpdateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    order = _owned_order(db, seller.id, order_id)
    data = payload.model_dump(exclude_unset=True)
    previous_status = order.status
    new_status = data.get("status")

    if new_status and new_status != previous_status:
        now = utcnow()
        if new_status == "confirmed":
            order.confirmed_at = now
        elif new_status == "shipped":
            order.shipped_at = now
        elif new_status == "delivered":
            order.delivered_at = now
            if order.payment_method == "cod":
                order.payment_status = "paid"
        elif new_status == "cancelled":
            order.cancelled_at = now
        elif new_status == "returned":
            order.cancelled_at = order.cancelled_at or now
            order.payment_status = "refunded"

        if new_status in ("cancelled", "returned") and previous_status not in ("cancelled", "returned"):
            items = db.query(OrderItem).filter(OrderItem.order_id == order.id).all()
            for item in items:
                if not item.product_id:
                    continue
                product = db.get(Product, item.product_id)
                if not product or not product.track_inventory:
                    continue
                product.stock_quantity += item.quantity
                if product.stock_status == "out_of_stock" and product.stock_quantity > 0:
                    product.stock_status = "in_stock"
                db.add(
                    InventoryMovement(
                        seller_id=seller.id,
                        product_id=product.id,
                        order_id=order.id,
                        delta=item.quantity,
                        reason="return" if new_status == "returned" else "correction",
                        note=f"Order {order.number} {new_status}",
                    )
                )

    for field in ("status", "payment_status", "courier", "tracking_number", "tracking_url", "internal_notes"):
        if field in data and data[field] is not None:
            value = data[field]
            setattr(order, field, value.strip() if isinstance(value, str) else value)

    if new_status and new_status != previous_status:
        db.add(
            OrderEvent(
                order_id=order.id,
                event_type=f"order.{new_status}",
                actor_role="seller",
                note=f"Status changed from {previous_status} to {new_status}",
                meta={"from": previous_status, "to": new_status},
            )
        )
    elif data:
        db.add(
            OrderEvent(
                order_id=order.id,
                event_type="order.updated",
                actor_role="seller",
                note="Order details updated",
                meta={"fields": sorted(data)},
            )
        )

    if new_status and new_status != previous_status:
        trust_events = {
            "confirmed": ("fulfilment.confirmed", "verified", "Seller confirmed the order."),
            "packed": ("fulfilment.packed", "verified", "Order packed and ready for handover."),
            "shipped": ("shipment.dispatched", "verified", "Order handed to the courier."),
            "delivered": ("shipment.delivered", "verified", "Order delivered to the buyer."),
            "cancelled": ("fulfilment.cancelled", "failed", "Order cancelled by the seller."),
            "returned": ("fulfilment.returned", "verified", "Order returned and processed."),
        }
        event = trust_events.get(new_status)
        if event:
            record_order_status(
                db, order, event[0], event[1], event[2],
                {"courier": order.courier, "tracking_number": order.tracking_number},
                user.id,
            )
    if data.get("payment_status") in ("paid", "refunded"):
        record_order_status(
            db, order,
            "payment.captured" if data["payment_status"] == "paid" else "payment.refunded",
            "verified",
            f"Payment marked {data['payment_status']} by the seller.",
            {"payment_status": data["payment_status"]},
            user.id,
        )

    audit.record(db, user, "order.updated", "order", order.id, {"fields": sorted(data)})
    event_payload = {
        "order_id": order.id,
        "number": order.number,
        "status": order.status,
        "payment_status": order.payment_status,
        "courier": order.courier,
        "tracking_number": order.tracking_number,
        "tracking_url": order.tracking_url,
    }
    webhooks.dispatch_event(db, seller.id, "order.status_changed", event_payload)
    app_service.dispatch_app_event(db, seller.id, "order.status_changed", event_payload)
    db.commit()
    db.refresh(order)
    return order_out(db, order)


@router.post("/orders/{order_id}/verify", response_model=OrderOut)
def verify_order(
    order_id: str,
    payload: OrderVerifyIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    order = _owned_order(db, seller.id, order_id)
    if not order.verification_code:
        raise ValidationError("This order does not need verification")
    if order.verification_status == "verified":
        raise ValidationError("This order is already verified")
    if payload.code.strip() != order.verification_code:
        raise ValidationError("Verification code does not match")
    order.verification_status = "verified"
    db.add(
        OrderEvent(
            order_id=order.id,
            event_type="order.verified",
            actor_role="seller",
            note="Seller verified the handover code.",
            meta={"verification_status": "verified"},
        )
    )
    record_order_status(
        db, order, "order.verified", "verified", "Buyer handover code verified.",
        {"verification_status": "verified"}, user.id,
    )
    audit.record(db, user, "order.verified", "order", order.id)
    db.commit()
    db.refresh(order)
    return order_out(db, order)


@router.get("/inventory", response_model=Page[InventoryRowOut])
def list_inventory(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=120),
    low_stock: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
):
    query = db.query(Product).filter(Product.seller_id == seller.id)
    if q:
        term = f"%{q.strip()}%"
        query = query.filter(or_(Product.name.ilike(term), Product.sku.ilike(term)))
    if low_stock:
        query = query.filter(Product.track_inventory.is_(True), Product.stock_quantity <= 5)
    query = query.order_by(Product.updated_at.desc())
    rows, total = paginate(query, page, page_size)
    return Page[InventoryRowOut](
        items=[_inventory_row(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.patch("/inventory/{product_id}", response_model=InventoryRowOut)
def update_inventory(
    product_id: str,
    payload: InventoryUpdateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    product = _owned_product(db, seller.id, product_id)
    data = payload.model_dump(exclude_unset=True)
    if "track_inventory" in data and data["track_inventory"] is not None:
        product.track_inventory = data["track_inventory"]
    if "stock_quantity" in data and data["stock_quantity"] is not None:
        delta = data["stock_quantity"] - product.stock_quantity
        product.stock_quantity = data["stock_quantity"]
        if delta:
            db.add(
                InventoryMovement(
                    seller_id=seller.id,
                    product_id=product.id,
                    delta=delta,
                    reason="adjustment",
                    note="Stock set from inventory page",
                )
            )
    if "stock_status" in data and data["stock_status"] is not None:
        product.stock_status = data["stock_status"]
    if product.track_inventory:
        if product.stock_quantity <= 0:
            product.stock_status = "out_of_stock"
        elif product.stock_status == "out_of_stock":
            product.stock_status = "in_stock"
    audit.record(db, user, "inventory.updated", "product", product.id, {"fields": sorted(data)})
    db.commit()
    db.refresh(product)
    return _inventory_row(product)


@router.post("/inventory/{product_id}/adjust", response_model=InventoryRowOut)
def adjust_inventory(
    product_id: str,
    payload: InventoryAdjustIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    product = _owned_product(db, seller.id, product_id)
    new_quantity = product.stock_quantity + payload.delta
    if new_quantity < 0:
        raise ValidationError("Stock cannot go below zero")
    product.track_inventory = True
    product.stock_quantity = new_quantity
    product.stock_status = "out_of_stock" if new_quantity == 0 else "in_stock"
    db.add(
        InventoryMovement(
            seller_id=seller.id,
            product_id=product.id,
            delta=payload.delta,
            reason=payload.reason,
            note=payload.note.strip(),
        )
    )
    audit.record(db, user, "inventory.adjusted", "product", product.id, {"delta": payload.delta})
    db.commit()
    db.refresh(product)
    return _inventory_row(product)


@router.get("/inventory/{product_id}/movements", response_model=list[InventoryMovementOut])
def inventory_movements(
    product_id: str,
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=200),
):
    _owned_product(db, seller.id, product_id)
    return (
        db.query(InventoryMovement)
        .filter(InventoryMovement.product_id == product_id)
        .order_by(InventoryMovement.created_at.desc())
        .limit(limit)
        .all()
    )
