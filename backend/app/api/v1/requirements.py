import math
import secrets
import string
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentSeller, CurrentUser
from app.core.errors import NotFound, ValidationError
from app.core.utils import paginate, utcnow
from app.models import Category, Product, Requirement, RequirementQuote, Seller, User
from app.schemas.models import (
    CategoryOut,
    Page,
    RequirementCreateIn,
    RequirementDetailOut,
    RequirementOut,
    RequirementQuoteCreateIn,
    RequirementQuoteOut,
    SellerCard,
)
from app.services import audit
from app.services.notifications import notify

router = APIRouter(tags=["requirements"])

ALPHABET = string.ascii_uppercase + string.digits


def _requirement_number(db: Session) -> str:
    stamp = datetime.now(timezone.utc).strftime("%y%m%d")
    for _ in range(20):
        suffix = "".join(secrets.choice(ALPHABET) for _ in range(6))
        number = f"MW-RFQ-{stamp}-{suffix}"
        if not db.query(Requirement).filter(Requirement.number == number).first():
            return number
    raise ValidationError("Could not allocate a requirement number; try again")


def _is_expired(value: datetime | None) -> bool:
    if not value:
        return False
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value < utcnow()


def _quote_out(db: Session, quote: RequirementQuote) -> RequirementQuoteOut:
    data = RequirementQuoteOut.model_validate(quote)
    seller = db.get(Seller, quote.seller_id)
    data.seller = SellerCard.model_validate(seller) if seller else None
    return data


def _requirement_out(
    db: Session,
    requirement: Requirement,
    *,
    detail: bool = False,
    viewer_seller_id: str | None = None,
    include_contact: bool = True,
) -> RequirementOut:
    data = RequirementOut.model_validate(requirement)
    category = db.get(Category, requirement.category_id) if requirement.category_id else None
    data.category = CategoryOut.model_validate(category) if category else None
    customer = db.get(User, requirement.customer_id)
    data.customer_name = customer.name if customer else ""
    if not include_contact:
        data.contact_email = ""
        data.contact_phone = ""

    quote_query = db.query(RequirementQuote).filter(RequirementQuote.requirement_id == requirement.id)
    if viewer_seller_id:
        own = quote_query.filter(RequirementQuote.seller_id == viewer_seller_id).first()
        data.my_quote = _quote_out(db, own) if own else None
        if detail:
            detail_data = RequirementDetailOut.model_validate(data.model_dump())
            detail_data.quotes = [_quote_out(db, own)] if own else []
            return detail_data
        return data

    if detail:
        quotes = quote_query.order_by(RequirementQuote.total_paise.asc(), RequirementQuote.created_at.asc()).all()
        detail_data = RequirementDetailOut.model_validate(data.model_dump())
        detail_data.quotes = [_quote_out(db, quote) for quote in quotes]
        return detail_data
    return data


def _notify_matching_sellers(db: Session, requirement: Requirement) -> None:
    query = db.query(Seller).filter(Seller.status == "active")
    if requirement.category_id:
        query = query.filter(
            db.query(Product.id)
            .filter(
                Product.seller_id == Seller.id,
                Product.category_id == requirement.category_id,
                Product.status == "active",
            )
            .exists()
        )
    if requirement.delivery_city:
        query = query.filter(Seller.city.ilike(requirement.delivery_city.strip()))
    sellers = query.limit(50).all()
    if not sellers:
        sellers = db.query(Seller).filter(Seller.status == "active").limit(50).all()
    for seller in sellers:
        notify(
            db,
            seller.user_id,
            "requirement.new",
            f"New requirement {requirement.number}",
            f"{requirement.title} · {requirement.quantity} {requirement.unit}",
            f"/seller/requirements/{requirement.id}",
        )


@router.post("/requirements", response_model=RequirementDetailOut, status_code=201)
def create_requirement(
    payload: RequirementCreateIn,
    request: Request,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    from app.core.rate_limit import limit_enquiry

    limit_enquiry(request)

    if payload.category_id and not db.get(Category, payload.category_id):
        raise ValidationError("Category not found")
    if (
        payload.budget_min_paise is not None
        and payload.budget_max_paise is not None
        and payload.budget_min_paise > payload.budget_max_paise
    ):
        raise ValidationError("Minimum budget cannot be greater than maximum budget")

    requirement = Requirement(
        number=_requirement_number(db),
        customer_id=user.id,
        category_id=payload.category_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        quantity=payload.quantity,
        unit=payload.unit.strip() or "piece",
        budget_min_paise=payload.budget_min_paise,
        budget_max_paise=payload.budget_max_paise,
        delivery_city=payload.delivery_city.strip(),
        delivery_pincode=payload.delivery_pincode.strip(),
        needed_by=payload.needed_by,
        contact_name=payload.contact_name.strip() or user.name,
        contact_email=str(payload.contact_email or user.email).lower(),
        contact_phone=payload.contact_phone.strip() or user.phone,
        company_name=payload.company_name.strip(),
        gstin=payload.gstin.strip().upper(),
        status="open",
        expires_at=utcnow() + timedelta(days=payload.expires_days),
    )
    db.add(requirement)
    db.flush()
    _notify_matching_sellers(db, requirement)
    audit.record(db, user, "requirement.created", "requirement", requirement.id, {"title": requirement.title})
    db.commit()
    db.refresh(requirement)
    return _requirement_out(db, requirement, detail=True)


@router.get("/requirements", response_model=Page[RequirementOut])
def my_requirements(
    user: CurrentUser,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    query = db.query(Requirement).filter(Requirement.customer_id == user.id)
    if status:
        query = query.filter(Requirement.status == status)
    query = query.order_by(Requirement.created_at.desc())
    rows, total = paginate(query, page, page_size)
    pages = max(1, math.ceil(total / page_size))
    return Page[RequirementOut](
        items=[_requirement_out(db, row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/requirements/{requirement_id}", response_model=RequirementDetailOut)
def my_requirement_detail(requirement_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    requirement = db.get(Requirement, requirement_id)
    if not requirement or requirement.customer_id != user.id:
        raise NotFound("Requirement not found")
    return _requirement_out(db, requirement, detail=True)


@router.post("/requirements/{requirement_id}/close", response_model=RequirementDetailOut)
def close_requirement(requirement_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    requirement = db.get(Requirement, requirement_id)
    if not requirement or requirement.customer_id != user.id:
        raise NotFound("Requirement not found")
    if requirement.status in ("closed", "cancelled"):
        return _requirement_out(db, requirement, detail=True)

    requirement.status = "closed"
    quotes = (
        db.query(RequirementQuote)
        .filter(RequirementQuote.requirement_id == requirement.id, RequirementQuote.status == "sent")
        .all()
    )
    for quote in quotes:
        quote.status = "rejected"
        seller = db.get(Seller, quote.seller_id)
        if seller:
            notify(
                db,
                seller.user_id,
                "requirement.closed",
                f"Requirement {requirement.number} closed",
                "The buyer closed this requirement.",
                f"/seller/requirements/{requirement.id}",
            )
    audit.record(db, user, "requirement.closed", "requirement", requirement.id)
    db.commit()
    db.refresh(requirement)
    return _requirement_out(db, requirement, detail=True)


@router.post(
    "/requirements/{requirement_id}/quotes/{quote_id}/accept",
    response_model=RequirementDetailOut,
)
def accept_quote(
    requirement_id: str,
    quote_id: str,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    requirement = db.get(Requirement, requirement_id)
    if not requirement or requirement.customer_id != user.id:
        raise NotFound("Requirement not found")
    if requirement.status not in ("open", "quoted"):
        raise ValidationError("This requirement is no longer open")

    selected = db.get(RequirementQuote, quote_id)
    if not selected or selected.requirement_id != requirement.id:
        raise NotFound("Quote not found")
    if selected.status != "sent":
        raise ValidationError("This quote can no longer be accepted")

    selected.status = "accepted"
    others = (
        db.query(RequirementQuote)
        .filter(
            RequirementQuote.requirement_id == requirement.id,
            RequirementQuote.id != selected.id,
            RequirementQuote.status == "sent",
        )
        .all()
    )
    for quote in others:
        quote.status = "rejected"
    requirement.status = "awarded"

    selected_seller = db.get(Seller, selected.seller_id)
    if selected_seller:
        notify(
            db,
            selected_seller.user_id,
            "requirement.awarded",
            f"Quote accepted for {requirement.number}",
            f"{user.name} accepted your quote of ₹{selected.total_paise / 100:,.2f}.",
            f"/seller/requirements/{requirement.id}",
        )
    for quote in others:
        seller = db.get(Seller, quote.seller_id)
        if seller:
            notify(
                db,
                seller.user_id,
                "requirement.awarded_elsewhere",
                f"Requirement {requirement.number} awarded",
                "Another seller was selected for this requirement.",
                f"/seller/requirements/{requirement.id}",
            )

    audit.record(db, user, "requirement.quote_accepted", "requirement", requirement.id, {"quote_id": quote_id})
    db.commit()
    db.refresh(requirement)
    return _requirement_out(db, requirement, detail=True)


@router.get("/seller/requirements", response_model=Page[RequirementOut])
def seller_requirements(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=100),
    city: str | None = Query(default=None, max_length=80),
    status: str | None = Query(default=None, max_length=20),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    quoted_ids = db.query(RequirementQuote.requirement_id).filter(RequirementQuote.seller_id == seller.id)
    query = db.query(Requirement).filter(
        or_(Requirement.status.in_(("open", "quoted")), Requirement.id.in_(quoted_ids))
    )
    if status:
        query = query.filter(Requirement.status == status)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Requirement.number.ilike(like),
                Requirement.title.ilike(like),
                Requirement.description.ilike(like),
                Requirement.delivery_city.ilike(like),
            )
        )
    if category:
        query = query.join(Category, Requirement.category_id == Category.id).filter(Category.slug == category)
    if city:
        query = query.filter(Requirement.delivery_city.ilike(city))
    query = query.order_by(Requirement.created_at.desc())
    rows, total = paginate(query, page, page_size)
    pages = max(1, math.ceil(total / page_size))
    return Page[RequirementOut](
        items=[_requirement_out(db, row, viewer_seller_id=seller.id, include_contact=False) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/seller/requirements/{requirement_id}", response_model=RequirementDetailOut)
def seller_requirement_detail(
    requirement_id: str,
    seller: CurrentSeller,
    db: Session = Depends(get_db),
):
    requirement = db.get(Requirement, requirement_id)
    if not requirement:
        raise NotFound("Requirement not found")
    own_quote = (
        db.query(RequirementQuote)
        .filter(
            RequirementQuote.requirement_id == requirement.id,
            RequirementQuote.seller_id == seller.id,
        )
        .first()
    )
    if requirement.status not in ("open", "quoted") and not own_quote:
        raise NotFound("Requirement not found")
    return _requirement_out(
        db,
        requirement,
        detail=True,
        viewer_seller_id=seller.id,
        include_contact=bool(own_quote),
    )


@router.post(
    "/seller/requirements/{requirement_id}/quote",
    response_model=RequirementQuoteOut,
    status_code=201,
)
def submit_requirement_quote(
    requirement_id: str,
    payload: RequirementQuoteCreateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    requirement = db.get(Requirement, requirement_id)
    if not requirement:
        raise NotFound("Requirement not found")
    if requirement.status not in ("open", "quoted"):
        raise ValidationError("This requirement is no longer accepting quotes")
    if _is_expired(requirement.expires_at):
        raise ValidationError("This requirement has expired")

    quote = (
        db.query(RequirementQuote)
        .filter(
            RequirementQuote.requirement_id == requirement.id,
            RequirementQuote.seller_id == seller.id,
        )
        .first()
    )
    if quote and quote.status == "accepted":
        raise ValidationError("This quote was already accepted")

    quantity = payload.quantity or requirement.quantity
    subtotal = payload.unit_price_paise * quantity
    values = {
        "message": payload.message.strip(),
        "quantity": quantity,
        "unit_price_paise": payload.unit_price_paise,
        "subtotal_paise": subtotal,
        "tax_paise": payload.tax_paise,
        "shipping_paise": payload.shipping_paise,
        "total_paise": subtotal + payload.tax_paise + payload.shipping_paise,
        "delivery_days": payload.delivery_days,
        "valid_until": utcnow() + timedelta(days=payload.valid_days),
        "status": "sent",
    }
    if quote:
        for field, value in values.items():
            setattr(quote, field, value)
    else:
        quote = RequirementQuote(requirement_id=requirement.id, seller_id=seller.id, **values)
        db.add(quote)

    if requirement.status == "open":
        requirement.status = "quoted"
    db.flush()
    requirement.quote_count = (
        db.query(RequirementQuote)
        .filter(
            RequirementQuote.requirement_id == requirement.id,
            RequirementQuote.status.in_(("sent", "accepted")),
        )
        .count()
    )
    notify(
        db,
        requirement.customer_id,
        "requirement.quote_received",
        f"New quote for {requirement.number}",
        f"{seller.business_name} quoted ₹{quote.total_paise / 100:,.2f}.",
        f"/account/requirements/{requirement.id}",
    )
    audit.record(db, user, "requirement.quote_sent", "requirement", requirement.id, {"quote_id": quote.id})
    db.commit()
    db.refresh(quote)
    return _quote_out(db, quote)


@router.post("/seller/requirements/{requirement_id}/quote/withdraw", response_model=RequirementQuoteOut)
def withdraw_requirement_quote(
    requirement_id: str,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    quote = (
        db.query(RequirementQuote)
        .filter(
            RequirementQuote.requirement_id == requirement_id,
            RequirementQuote.seller_id == seller.id,
        )
        .first()
    )
    if not quote:
        raise NotFound("Quote not found")
    if quote.status == "accepted":
        raise ValidationError("An accepted quote cannot be withdrawn")
    quote.status = "withdrawn"
    requirement = db.get(Requirement, requirement_id)
    if requirement:
        db.flush()
        requirement.quote_count = (
            db.query(RequirementQuote)
            .filter(
                RequirementQuote.requirement_id == requirement.id,
                RequirementQuote.status.in_(("sent", "accepted")),
            )
            .count()
        )
        if requirement.status == "quoted" and requirement.quote_count == 0:
            requirement.status = "open"
    audit.record(db, user, "requirement.quote_withdrawn", "requirement", requirement_id, {"quote_id": quote.id})
    db.commit()
    db.refresh(quote)
    return _quote_out(db, quote)
