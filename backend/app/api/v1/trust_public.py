import io

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import OptionalUser
from app.core.errors import NotFound, ValidationError
from app.models import Order, OrderItem, Product, Seller, WarrantyRegistration
from app.schemas.models import PublicTrustRecordOut, TrustSubjectOut, WarrantyOut, WarrantyRegisterIn
from app.services import apps as app_service
from app.services.trust_engine import (
    order_trust,
    product_payload,
    register_warranty,
    subject_payload,
)

router = APIRouter(tags=["public trust"])


def _order_by_token(db: Session, token: str) -> Order:
    order = db.query(Order).filter(Order.public_token == token).first()
    if not order:
        raise NotFound("Order not found")
    return order


def _warranty_app_enabled(db: Session, seller: Seller) -> bool:
    return any(
        ext["kind"] == "warranty"
        for ext in app_service.website_extensions(db, seller, "order")
    )


@router.get("/public/trust/{public_id}", response_model=TrustSubjectOut)
def public_trust(public_id: str, db: Session = Depends(get_db)):
    data = subject_payload(db, public_id)
    if not data:
        raise NotFound("Trust record not found")
    return TrustSubjectOut(
        subject_type=data["subject_type"],
        subject_id=data["subject_id"],
        public_id=data["public_id"],
        status=data["status"],
        title=data["title"],
        summary=data["summary"],
        seller=data["seller"],
        records=[PublicTrustRecordOut.model_validate(row) for row in data["records"]],
        qr_url=data["qr_url"],
        verification_url=data["verification_url"],
    )


@router.get("/public/trust/products/{public_id}")
def public_product_trust(public_id: str, db: Session = Depends(get_db)):
    data = product_payload(db, public_id)
    if not data:
        raise NotFound("Product trust record not found")
    return {
        **data,
        "records": [PublicTrustRecordOut.model_validate(row).model_dump() for row in data["records"]],
    }


@router.get("/public/trust/{public_id}/qr.svg", response_class=Response)
def subject_qr(public_id: str, db: Session = Depends(get_db)):
    data = subject_payload(db, public_id)
    if not data:
        raise NotFound("Trust record not found")
    import segno

    url = data["verification_url"]
    if url.startswith("/"):
        url = f"{settings.public_base_url.rstrip('/')}{url}"
    qr = segno.make(url, error="m")
    out = io.BytesIO()
    qr.save(out, kind="svg", scale=6, border=2, dark="#143c6b", light="#ffffff")
    return Response(content=out.getvalue(), media_type="image/svg+xml")


@router.get("/public/trust/products/{public_id}/qr.svg", response_class=Response)
def product_qr(public_id: str, db: Session = Depends(get_db)):
    data = product_payload(db, public_id)
    if not data:
        raise NotFound("Product trust record not found")
    import segno

    url = f"{settings.public_base_url.rstrip('/')}/trust/product/{public_id}"
    qr = segno.make(url, error="m")
    out = io.BytesIO()
    qr.save(out, kind="svg", scale=6, border=2, dark="#143c6b", light="#ffffff")
    return Response(content=out.getvalue(), media_type="image/svg+xml")


@router.get("/public/orders/{token}/trust")
def public_order_trust(token: str, db: Session = Depends(get_db)):
    order = _order_by_token(db, token)
    data = order_trust(db, order)
    seller = db.get(Seller, order.seller_id)
    return {
        "order_id": order.id,
        "number": order.number,
        "status": data["status"],
        "verification_code": data["verification_code"],
        "verification_status": data["verification_status"],
        "warranty_enabled": bool(seller and _warranty_app_enabled(db, seller)),
        "records": [PublicTrustRecordOut.model_validate(row).model_dump() for row in data["records"]],
        "warranties": [WarrantyOut.model_validate(row).model_dump() for row in data["warranties"]],
    }


@router.get("/public/orders/{token}/warranties", response_model=list[WarrantyOut])
def public_order_warranties(token: str, db: Session = Depends(get_db)):
    order = _order_by_token(db, token)
    rows = (
        db.query(WarrantyRegistration)
        .filter(WarrantyRegistration.order_id == order.id)
        .order_by(WarrantyRegistration.created_at)
        .all()
    )
    return [WarrantyOut.model_validate(row) for row in rows]


@router.post("/public/orders/{token}/warranty", response_model=WarrantyOut, status_code=201)
def register_order_warranty(
    token: str,
    payload: WarrantyRegisterIn,
    user: OptionalUser,
    db: Session = Depends(get_db),
):
    order = _order_by_token(db, token)
    seller = db.get(Seller, order.seller_id)
    if not seller:
        raise NotFound("Seller not found")
    if not _warranty_app_enabled(db, seller):
        raise ValidationError("This seller has not enabled warranty registration")
    item: OrderItem | None = None
    if payload.order_item_id:
        item = db.get(OrderItem, payload.order_item_id)
        if not item or item.order_id != order.id:
            raise ValidationError("That item does not belong to this order")
    elif payload.product_id:
        item = (
            db.query(OrderItem)
            .filter(OrderItem.order_id == order.id, OrderItem.product_id == payload.product_id)
            .first()
        )
        if not item:
            raise ValidationError("That product is not part of this order")
    else:
        raise ValidationError("Choose an order item to register")
    existing = (
        db.query(WarrantyRegistration)
        .filter(WarrantyRegistration.order_item_id == item.id)
        .first()
    )
    if existing:
        raise ValidationError("This item already has a warranty registration")
    product = db.get(Product, item.product_id) if item.product_id else None
    warranty = register_warranty(
        db,
        order=order,
        order_item=item,
        product=product,
        customer_user_id=user.id if user else None,
        serial_number=payload.serial_number,
        notes=payload.notes,
    )
    db.commit()
    db.refresh(warranty)
    return WarrantyOut.model_validate(warranty)
