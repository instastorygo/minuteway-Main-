import math
from datetime import timedelta

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentSeller, CurrentUser
from app.core.errors import NotFound, ValidationError
from app.core.utils import paginate, utcnow
from app.models import Enquiry, EnquiryItem, EnquiryMessage, Quotation, QuotationItem, Seller, User
from app.schemas.models import (
    EnquiryDetailOut,
    EnquiryOut,
    EnquiryStatusIn,
    EnquiryMessageOut,
    MessageIn,
    Page,
    QuoteCreateIn,
    QuotationOut,
)
from app.services import audit, trust, webhooks
from app.services.enquiry_lifecycle import apply_seller_status, record_event
from app.services.notifications import notify
from app.services.serializers import enquiry_out
from app.services.whatsapp import build_whatsapp_link

router = APIRouter(prefix="/seller", tags=["seller-enquiries"])


def _buyer_enquiries(db: Session, seller: Seller):
    return (
        db.query(Enquiry)
        .join(User, User.id == Enquiry.customer_id)
        .filter(Enquiry.seller_id == seller.id, User.role == "customer")
    )


def _owned_enquiry(db: Session, seller: Seller, enquiry_id: str) -> Enquiry:
    enquiry = db.get(Enquiry, enquiry_id)
    customer = db.get(User, enquiry.customer_id) if enquiry else None
    if not enquiry or enquiry.seller_id != seller.id or not customer or customer.role != "customer":
        raise NotFound("Enquiry not found")
    return enquiry


@router.get("/enquiries", response_model=Page[EnquiryOut])
def inbox(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=30),
    enquiry_type: str | None = Query(default=None, max_length=30),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    query = _buyer_enquiries(db, seller)
    if status:
        query = query.filter(Enquiry.status == status)
    if enquiry_type:
        query = query.filter(Enquiry.enquiry_type == enquiry_type)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Enquiry.number.ilike(like),
                Enquiry.contact_name.ilike(like),
                Enquiry.company_name.ilike(like),
                Enquiry.contact_phone.ilike(like),
            )
        )
    query = query.order_by(Enquiry.created_at.desc())
    rows, total = paginate(query, page, page_size)
    pages = max(1, math.ceil(total / page_size))
    return Page[EnquiryOut](
        items=[enquiry_out(db, e) for e in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/enquiries/{enquiry_id}", response_model=EnquiryDetailOut)
def detail(enquiry_id: str, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    enquiry = _owned_enquiry(db, seller, enquiry_id)
    if enquiry.status in ("submitted", "delivered_to_seller"):
        previous = enquiry.status
        enquiry.status = "viewed"
        enquiry.viewed_at = utcnow()
        record_event(
            db,
            enquiry,
            "viewed",
            actor=user,
            actor_role="seller",
            from_status=previous,
            to_status="viewed",
            note="Seller opened the enquiry.",
        )
        trust.recompute_seller_stats(db, seller)
        db.commit()
    data = enquiry_out(db, enquiry, detail=True)
    return data


@router.post("/enquiries/{enquiry_id}/status", response_model=EnquiryDetailOut)
def update_status(
    enquiry_id: str,
    payload: EnquiryStatusIn,
    seller: CurrentSeller,
    user: CurrentUser,
    request: Request,
    db: Session = Depends(get_db),
):
    enquiry = _owned_enquiry(db, seller, enquiry_id)
    try:
        apply_seller_status(db, enquiry, payload.status, user, payload.note)
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc
    trust.recompute_seller_stats(db, seller)
    customer = db.get(User, enquiry.customer_id)
    if customer and payload.status != "spam":
        notify(
            db,
            customer.id,
            f"enquiry.{payload.status}",
            f"Enquiry {enquiry.number} updated",
            f"The seller marked this enquiry as {payload.status}.",
            f"/account/enquiries/{enquiry.id}",
        )
    webhooks.dispatch_event(
        db,
        seller.id,
        "enquiry.status_changed",
        {"enquiry_id": enquiry.id, "number": enquiry.number, "status": enquiry.status},
    )
    audit.record(
        db, user, "enquiry.status_changed", "enquiry", enquiry.id,
        {"status": payload.status}, request.client.host if request.client else "",
    )
    db.commit()
    return enquiry_out(db, enquiry, detail=True)


@router.post("/enquiries/{enquiry_id}/quote", response_model=QuotationOut, status_code=201)
def create_quote(
    enquiry_id: str,
    payload: QuoteCreateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    enquiry = _owned_enquiry(db, seller, enquiry_id)
    if enquiry.status in ("cancelled", "spam", "closed", "converted_externally"):
        raise ValidationError("This enquiry is closed")

    enquiry_items = db.query(EnquiryItem).filter(EnquiryItem.enquiry_id == enquiry.id).all()
    if payload.items:
        provided_ids = {i.enquiry_item_id for i in payload.items if i.enquiry_item_id}
        known_ids = {i.id for i in enquiry_items}
        if provided_ids - known_ids:
            raise ValidationError("Quote item does not belong to this enquiry")
        quote_lines = [
            {
                "enquiry_item_id": item.enquiry_item_id,
                "description": item.description or next(
                    (e.product_name for e in enquiry_items if e.id == item.enquiry_item_id), ""
                ),
                "quantity": item.quantity,
                "unit_price_paise": item.unit_price_paise,
                "line_total_paise": item.quantity * item.unit_price_paise,
            }
            for item in payload.items
        ]
    else:
        quote_lines = [
            {
                "enquiry_item_id": item.id,
                "description": f"{item.product_name}{f' ({item.variant})' if item.variant else ''}",
                "quantity": item.quantity,
                "unit_price_paise": item.unit_price_paise,
                "line_total_paise": item.line_total_paise,
            }
            for item in enquiry_items
        ]
    if not quote_lines:
        raise ValidationError("An enquiry must have at least one item to quote")

    subtotal = sum(line["line_total_paise"] for line in quote_lines)
    quotation = Quotation(
        enquiry_id=enquiry.id,
        seller_id=seller.id,
        message=payload.message.strip(),
        subtotal_paise=subtotal,
        tax_paise=payload.tax_paise,
        shipping_paise=payload.shipping_paise,
        total_paise=subtotal + payload.tax_paise + payload.shipping_paise,
        valid_until=utcnow() + timedelta(days=payload.valid_days),
        status="sent",
    )
    db.add(quotation)
    db.flush()
    for line in quote_lines:
        db.add(
            QuotationItem(
                quotation_id=quotation.id,
                enquiry_item_id=line["enquiry_item_id"],
                description=line["description"],
                quantity=line["quantity"],
                unit_price_paise=line["unit_price_paise"],
                line_total_paise=line["line_total_paise"],
            )
        )
    previous = enquiry.status
    enquiry.status = "quotation_sent"
    enquiry.responded_at = utcnow()
    enquiry.quoted_at = utcnow()
    record_event(
        db,
        enquiry,
        "quotation_sent",
        actor=user,
        actor_role="seller",
        from_status=previous,
        to_status="quotation_sent",
        note="Quotation sent to the buyer.",
        meta={"quotation_id": quotation.id, "total_paise": quotation.total_paise},
    )
    trust.recompute_seller_stats(db, seller)
    customer = db.get(User, enquiry.customer_id)
    if customer:
        notify(
            db,
            customer.id,
            "quotation.received",
            f"Quotation for {enquiry.number}",
            f"{seller.business_name} sent a quotation of ₹{quotation.total_paise / 100:,.2f}.",
            f"/account/enquiries/{enquiry.id}",
        )
    webhooks.dispatch_event(
        db,
        seller.id,
        "quotation.sent",
        {
            "enquiry_id": enquiry.id,
            "number": enquiry.number,
            "quotation_id": quotation.id,
            "total_paise": quotation.total_paise,
        },
    )
    audit.record(db, user, "quotation.created", "quotation", quotation.id, {"total_paise": quotation.total_paise})
    db.commit()
    db.refresh(quotation)
    data = QuotationOut.model_validate(quotation)
    q_items = db.query(QuotationItem).filter(QuotationItem.quotation_id == quotation.id).all()
    from app.schemas.models import QuotationItemOut
    data.items = [QuotationItemOut.model_validate(i) for i in q_items]
    return data


@router.post("/enquiries/{enquiry_id}/messages", response_model=EnquiryMessageOut, status_code=201)
def add_message(
    enquiry_id: str,
    payload: MessageIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    enquiry = _owned_enquiry(db, seller, enquiry_id)
    if enquiry.status in ("cancelled", "spam"):
        raise ValidationError("This enquiry is closed for messages")
    row = EnquiryMessage(
        enquiry_id=enquiry.id,
        sender_user_id=user.id,
        sender_role="seller",
        body=payload.body.strip(),
    )
    db.add(row)
    if enquiry.status in ("submitted", "delivered_to_seller"):
        previous = enquiry.status
        enquiry.status = "viewed"
        enquiry.viewed_at = utcnow()
        record_event(
            db,
            enquiry,
            "viewed",
            actor=user,
            actor_role="seller",
            from_status=previous,
            to_status="viewed",
            note="Seller replied to the enquiry.",
        )
    notify(
        db,
        enquiry.customer_id,
        "enquiry.message",
        f"New message from {seller.business_name}",
        payload.body[:200],
        f"/account/enquiries/{enquiry.id}",
    )
    db.commit()
    db.refresh(row)
    return EnquiryMessageOut.model_validate(row)


@router.get("/enquiries/{enquiry_id}/whatsapp")
def customer_whatsapp(enquiry_id: str, seller: CurrentSeller, db: Session = Depends(get_db)):
    enquiry = _owned_enquiry(db, seller, enquiry_id)
    if not enquiry.contact_phone:
        return {"url": "", "message": "The customer did not share a phone number."}
    text = (
        f"Hello {enquiry.contact_name}, this is {seller.business_name} about your MinuteWay enquiry "
        f"{enquiry.number}. Please confirm price, availability and delivery directly with us."
    )
    record_event(
        db,
        enquiry,
        "whatsapp_contact_opened",
        actor_role="seller",
        note="Seller opened a WhatsApp handoff to the buyer. Message delivery is not confirmed.",
    )
    db.commit()
    return {"url": build_whatsapp_link(enquiry.contact_phone, text)}
