import math
import secrets
import string
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentUser
from app.core.errors import Forbidden, NotFound, ValidationError
from app.core.constants import HANDOFF_TTL_HOURS
from app.core.utils import new_id, paginate, utcnow
from app.models import (
    Enquiry,
    EnquiryHandoff,
    EnquiryItem,
    EnquiryMessage,
    Product,
    ProductVariant,
    SavedProduct,
    SavedSeller,
    Seller,
    User,
    WhatsAppConnection,
    WhatsAppHandoff,
)
from app.schemas.models import (
    EnquiryCreateIn,
    EnquiryCreateOut,
    EnquiryDetailOut,
    EnquiryOut,
    EnquiryMessageOut,
    HandoffOut,
    MessageIn,
    Page,
    ProductOut,
    SellerCard,
)
from app.services import audit, trust, webhooks
from app.services.enquiry_lifecycle import record_event
from app.services.notifications import notify
from app.services.serializers import enquiry_out, hydrate_product
from app.services.whatsapp import build_enquiry_message, build_whatsapp_link

router = APIRouter(tags=["enquiries"])

ALPHABET = string.ascii_uppercase + string.digits


def _require_customer(user: User) -> None:
    if user.role != "customer":
        raise Forbidden("Only customer accounts can send enquiries. Sign in with a buyer account.")


def _enquiry_number(db: Session) -> str:
    stamp = datetime.now(timezone.utc).strftime("%y%m%d")
    for _ in range(20):
        suffix = "".join(secrets.choice(ALPHABET) for _ in range(6))
        number = f"MW-{stamp}-{suffix}"
        if not db.query(Enquiry).filter(Enquiry.number == number).first():
            return number
    raise ValidationError("Could not allocate an enquiry number; try again")


def _unit_price(product: Product, variant: ProductVariant | None, quantity: int) -> tuple[int, int]:
    if variant:
        price = variant.price_paise
        if variant.wholesale_price_paise and quantity >= variant.moq and product.product_type in ("wholesale", "both"):
            price = variant.wholesale_price_paise
        return price, variant.moq
    price = product.price_paise
    if product.wholesale_price_paise and quantity >= product.moq and product.product_type in ("wholesale", "both"):
        price = product.wholesale_price_paise
    return price, product.moq


def _detail_with_whatsapp(db: Session, enquiry: Enquiry) -> EnquiryDetailOut:
    data = enquiry_out(db, enquiry, detail=True)
    seller = db.get(Seller, enquiry.seller_id)
    if seller and seller.whatsapp_number:
        items = db.query(EnquiryItem).filter(EnquiryItem.enquiry_id == enquiry.id).all()
        data.whatsapp_url = build_whatsapp_link(
            seller.whatsapp_number, build_enquiry_message(enquiry, seller, items)
        )
    return data


@router.post("/enquiries", response_model=EnquiryCreateOut, status_code=201)
def create_enquiries(
    payload: EnquiryCreateIn,
    request: Request,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    from app.core.rate_limit import limit_enquiry

    _require_customer(user)
    limit_enquiry(request)

    existing = (
        db.query(Enquiry)
        .filter(Enquiry.customer_id == user.id, Enquiry.idempotency_key == payload.idempotency_key)
        .order_by(Enquiry.created_at)
        .all()
    )
    if existing:
        return EnquiryCreateOut(
            enquiries=[_detail_with_whatsapp(db, e) for e in existing],
            skipped_sellers=[],
        )

    product_ids = {item.product_id for item in payload.items}
    products = {
        p.id: p
        for p in db.query(Product).filter(Product.id.in_(product_ids), Product.status == "active").all()
    }
    missing = product_ids - set(products)
    if missing:
        raise ValidationError("Some products are no longer available", {"product_ids": sorted(missing)})

    sellers = {
        s.id: s
        for s in db.query(Seller).filter(Seller.id.in_({p.seller_id for p in products.values()})).all()
    }
    inactive = [s.id for s in sellers.values() if s.status != "active"]
    if inactive:
        raise ValidationError("Some sellers are not accepting enquiries right now", {"seller_ids": inactive})

    grouped: dict[str, list[dict]] = {}
    for item in payload.items:
        product = products[item.product_id]
        variant = None
        if item.variant_id:
            variant = db.get(ProductVariant, item.variant_id)
            if not variant or variant.product_id != product.id:
                raise ValidationError("Invalid variant for product", {"product_id": product.id})
        unit_price, moq = _unit_price(product, variant, item.quantity)
        line_total = unit_price * item.quantity
        grouped.setdefault(product.seller_id, []).append(
            {
                "product": product,
                "variant": variant,
                "quantity": item.quantity,
                "unit_price": unit_price,
                "moq": moq,
                "line_total": line_total,
            }
        )

    submission_id = new_id()
    created: list[Enquiry] = []
    for seller_id, lines in grouped.items():
        seller = sellers[seller_id]
        enquiry = Enquiry(
            number=_enquiry_number(db),
            customer_id=user.id,
            seller_id=seller_id,
            enquiry_type=payload.enquiry_type,
            buyer_type=payload.buyer_type,
            message=payload.message.strip(),
            requirements=payload.requirements.strip(),
            contact_name=payload.contact_name.strip(),
            contact_email=str(payload.contact_email).lower(),
            contact_phone=payload.contact_phone.strip(),
            company_name=payload.company_name.strip(),
            gstin=payload.gstin.strip(),
            delivery_city=payload.delivery_city.strip(),
            delivery_pincode=payload.delivery_pincode.strip(),
            target_price_paise=payload.target_price_paise,
            needed_by=payload.needed_by,
            sample_required=payload.sample_required,
            gst_invoice_required=payload.gst_invoice_required,
            payment_terms_preference=payload.payment_terms_preference.strip(),
            delivery_preference=payload.delivery_preference.strip(),
            idempotency_key=payload.idempotency_key,
            submission_id=submission_id,
            estimated_total_paise=sum(line["line_total"] for line in lines),
        )
        db.add(enquiry)
        db.flush()
        record_event(
            db,
            enquiry,
            "submitted",
            actor=user,
            actor_role="customer",
            to_status="submitted",
            note="Enquiry submitted by the buyer.",
        )
        for line in lines:
            product = line["product"]
            variant = line["variant"]
            db.add(
                EnquiryItem(
                    enquiry_id=enquiry.id,
                    product_id=product.id,
                    product_name=product.name,
                    sku=variant.sku if variant and variant.sku else product.sku,
                    variant=variant.name if variant else "",
                    quantity=line["quantity"],
                    unit=product.unit,
                    unit_price_paise=line["unit_price"],
                    moq=line["moq"],
                    line_total_paise=line["line_total"],
                )
            )
        created.append(enquiry)
        trust.recompute_seller_stats(db, seller)
        enquiry.status = "delivered_to_seller"
        enquiry.delivered_at = utcnow()
        record_event(
            db,
            enquiry,
            "delivered_to_seller",
            actor_role="system",
            from_status="submitted",
            to_status="delivered_to_seller",
            note="Enquiry delivered to the seller inbox.",
        )
        notify(
            db,
            seller.user_id,
            "enquiry.new",
            f"New enquiry {enquiry.number}",
            f"{payload.contact_name} sent an enquiry for {len(lines)} product(s).",
            f"/seller/enquiries/{enquiry.id}",
        )
        webhooks.dispatch_event(
            db,
            seller_id,
            "enquiry.created",
            {
                "enquiry_id": enquiry.id,
                "number": enquiry.number,
                "status": enquiry.status,
                "items": [
                    {
                        "product_id": line["product"].id,
                        "name": line["product"].name,
                        "quantity": line["quantity"],
                        "unit_price_paise": line["unit_price"],
                    }
                    for line in lines
                ],
                "estimated_total_paise": enquiry.estimated_total_paise,
            },
        )

    notify(
        db,
        user.id,
        "enquiry.submitted",
        "Enquiry sent",
        f"Your enquiry reached {len(created)} seller(s). This is an enquiry, not an order.",
        "/account/enquiries",
    )
    audit.record(
        db,
        user,
        "enquiry.created",
        "submission",
        submission_id,
        {"enquiries": [e.number for e in created], "sellers": len(created)},
        request.client.host if request.client else "",
    )
    db.commit()
    return EnquiryCreateOut(
        enquiries=[_detail_with_whatsapp(db, e) for e in created],
        skipped_sellers=[],
    )


@router.get("/enquiries", response_model=Page[EnquiryOut])
def my_enquiries(
    user: CurrentUser,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=30),
    enquiry_type: str | None = Query(default=None, max_length=30),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    _require_customer(user)
    query = db.query(Enquiry).filter(Enquiry.customer_id == user.id)
    if status:
        query = query.filter(Enquiry.status == status)
    if enquiry_type:
        query = query.filter(Enquiry.enquiry_type == enquiry_type)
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


def _owned_enquiry(db: Session, user: User, enquiry_id: str) -> Enquiry:
    enquiry = db.get(Enquiry, enquiry_id)
    if not enquiry:
        raise NotFound("Enquiry not found")
    if user.role not in ("customer", "admin"):
        raise Forbidden("Only customer accounts can view buyer enquiries.")
    if enquiry.customer_id != user.id and user.role != "admin":
        raise Forbidden("You do not have access to this enquiry")
    return enquiry


@router.get("/enquiries/{enquiry_id}", response_model=EnquiryDetailOut)
def enquiry_detail(enquiry_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    enquiry = _owned_enquiry(db, user, enquiry_id)
    return _detail_with_whatsapp(db, enquiry)


@router.post("/enquiries/{enquiry_id}/handoff", response_model=HandoffOut)
def create_handoff(enquiry_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    enquiry = _owned_enquiry(db, user, enquiry_id)
    if enquiry.customer_id != user.id:
        raise Forbidden("Only the customer can start this order")
    from app.models import SellerWebsite

    website = (
        db.query(SellerWebsite)
        .filter(SellerWebsite.seller_id == enquiry.seller_id, SellerWebsite.status == "published")
        .first()
    )
    if not website:
        raise ValidationError("This seller has not published a website yet")
    if website.mode == "minuteway" and not website.accept_orders:
        raise ValidationError("This seller has not enabled website orders yet")
    token = secrets.token_urlsafe(24)
    expires_at = utcnow() + timedelta(hours=HANDOFF_TTL_HOURS)
    db.add(
        EnquiryHandoff(
            token=token,
            enquiry_id=enquiry.id,
            seller_id=enquiry.seller_id,
            expires_at=expires_at,
        )
    )
    if website.mode == "external" and website.external_url:
        separator = "&" if "?" in website.external_url else "?"
        url = f"{website.external_url}{separator}mw_handoff={token}&mw_source=minuteway"
    else:
        url = f"/site/{website.slug}/checkout?handoff={token}"
    audit.record(db, user, "enquiry.handoff_created", "enquiry", enquiry.id, {"website_id": website.id})
    db.commit()
    return HandoffOut(token=token, url=url, expires_at=expires_at)


@router.post("/enquiries/{enquiry_id}/cancel", response_model=EnquiryDetailOut)
def cancel_enquiry(enquiry_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    enquiry = _owned_enquiry(db, user, enquiry_id)
    if enquiry.customer_id != user.id:
        raise Forbidden("Only the customer can cancel this enquiry")
    if enquiry.status in ("closed", "cancelled", "spam"):
        raise ValidationError("This enquiry can no longer be cancelled")
    previous = enquiry.status
    enquiry.status = "cancelled"
    enquiry.closed_at = utcnow()
    record_event(
        db,
        enquiry,
        "cancelled",
        actor=user,
        actor_role="customer",
        from_status=previous,
        to_status="cancelled",
        note="Enquiry cancelled by the buyer.",
    )
    audit.record(db, user, "enquiry.cancelled", "enquiry", enquiry.id)
    db.commit()
    return _detail_with_whatsapp(db, enquiry)


@router.post("/enquiries/{enquiry_id}/messages", response_model=EnquiryMessageOut, status_code=201)
def add_message(
    enquiry_id: str, payload: MessageIn, user: CurrentUser, db: Session = Depends(get_db)
):
    enquiry = _owned_enquiry(db, user, enquiry_id)
    if enquiry.customer_id != user.id and user.role != "admin":
        raise Forbidden("Only the customer can post here")
    if enquiry.status in ("cancelled", "spam"):
        raise ValidationError("This enquiry is closed for messages")
    row = EnquiryMessage(
        enquiry_id=enquiry.id,
        sender_user_id=user.id,
        sender_role="customer",
        body=payload.body.strip(),
    )
    db.add(row)
    seller = db.get(Seller, enquiry.seller_id)
    if seller:
        notify(
            db,
            seller.user_id,
            "enquiry.message",
            f"New message on {enquiry.number}",
            payload.body[:200],
            f"/seller/enquiries/{enquiry.id}",
        )
    db.commit()
    db.refresh(row)
    return EnquiryMessageOut.model_validate(row)


@router.get("/enquiries/{enquiry_id}/whatsapp")
def whatsapp_handoff(enquiry_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    enquiry = _owned_enquiry(db, user, enquiry_id)
    seller = db.get(Seller, enquiry.seller_id)
    connection = (
        db.query(WhatsAppConnection)
        .filter(WhatsAppConnection.seller_id == enquiry.seller_id)
        .first()
        if seller
        else None
    )
    if connection and connection.status == "disabled":
        return {"url": "", "message": "This seller has disabled WhatsApp contact."}
    if not seller or not seller.whatsapp_number:
        return {"url": "", "message": "This seller has not published a WhatsApp number."}
    items = db.query(EnquiryItem).filter(EnquiryItem.enquiry_id == enquiry.id).all()
    url = build_whatsapp_link(seller.whatsapp_number, build_enquiry_message(enquiry, seller, items))
    row = WhatsAppHandoff(enquiry_id=enquiry.id, user_id=user.id, phone=seller.whatsapp_number, link=url)
    db.add(row)
    record_event(
        db,
        enquiry,
        "whatsapp_handoff_created",
        actor=user,
        actor_role="customer",
        note="Buyer opened a WhatsApp handoff. This does not confirm message delivery.",
    )
    audit.record(db, user, "whatsapp.handoff_created", "enquiry", enquiry.id)
    db.commit()
    return {"url": url, "handoff_id": row.id, "message": "Open WhatsApp to continue with the seller."}


@router.post("/enquiries/{enquiry_id}/whatsapp-clicked")
def whatsapp_clicked(enquiry_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    _owned_enquiry(db, user, enquiry_id)
    row = (
        db.query(WhatsAppHandoff)
        .filter(WhatsAppHandoff.enquiry_id == enquiry_id, WhatsAppHandoff.user_id == user.id)
        .order_by(WhatsAppHandoff.created_at.desc())
        .first()
    )
    if row and not row.clicked_at:
        row.clicked_at = utcnow()
        db.commit()
    return {"message": "Recorded"}


@router.get("/account/saved/products", response_model=list[ProductOut])
def saved_products(user: CurrentUser, db: Session = Depends(get_db)):
    rows = (
        db.query(SavedProduct)
        .filter(SavedProduct.customer_id == user.id)
        .order_by(SavedProduct.created_at.desc())
        .all()
    )
    products = [db.get(Product, r.product_id) for r in rows]
    return [hydrate_product(db, p) for p in products if p and p.status == "active"]


@router.post("/account/saved/products/{product_id}", status_code=201)
def save_product(product_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if not product or product.status != "active":
        raise NotFound("Product not found")
    existing = (
        db.query(SavedProduct)
        .filter(SavedProduct.customer_id == user.id, SavedProduct.product_id == product_id)
        .first()
    )
    if not existing:
        db.add(SavedProduct(customer_id=user.id, product_id=product_id))
        db.commit()
    return {"message": "Saved"}


@router.delete("/account/saved/products/{product_id}")
def unsave_product(product_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    db.query(SavedProduct).filter(
        SavedProduct.customer_id == user.id, SavedProduct.product_id == product_id
    ).delete()
    db.commit()
    return {"message": "Removed"}


@router.get("/account/saved/sellers", response_model=list[SellerCard])
def saved_sellers(user: CurrentUser, db: Session = Depends(get_db)):
    rows = (
        db.query(SavedSeller)
        .filter(SavedSeller.customer_id == user.id)
        .order_by(SavedSeller.created_at.desc())
        .all()
    )
    sellers = [db.get(Seller, r.seller_id) for r in rows]
    return [SellerCard.model_validate(s) for s in sellers if s and s.status == "active"]


@router.post("/account/saved/sellers/{seller_id}", status_code=201)
def save_seller(seller_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    seller = db.get(Seller, seller_id)
    if not seller or seller.status != "active":
        raise NotFound("Seller not found")
    existing = (
        db.query(SavedSeller)
        .filter(SavedSeller.customer_id == user.id, SavedSeller.seller_id == seller_id)
        .first()
    )
    if not existing:
        db.add(SavedSeller(customer_id=user.id, seller_id=seller_id))
        db.commit()
    return {"message": "Saved"}


@router.delete("/account/saved/sellers/{seller_id}")
def unsave_seller(seller_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    db.query(SavedSeller).filter(
        SavedSeller.customer_id == user.id, SavedSeller.seller_id == seller_id
    ).delete()
    db.commit()
    return {"message": "Removed"}
