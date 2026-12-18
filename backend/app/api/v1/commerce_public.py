import math

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentUser, OptionalUser
from app.core.errors import Forbidden, NotFound
from app.core.utils import paginate
from app.models import Order, SellerWebsite
from app.schemas.models import (
    HandoffItemOut,
    OrderOut,
    Page,
    PublicCheckoutOut,
    PublicOrderCreateIn,
    PublicOrderOut,
)
from app.services.commerce import checkout_from_handoff, invoice_html, place_order, public_order_out

router = APIRouter(tags=["public commerce"])


def _require_customer(user) -> None:
    if user and user.role != "customer":
        raise Forbidden("Only customer accounts can place or view website orders")


def _published_website(db: Session, slug: str) -> SellerWebsite:
    website = (
        db.query(SellerWebsite)
        .filter(SellerWebsite.slug == slug, SellerWebsite.status == "published")
        .first()
    )
    if not website:
        raise NotFound("Website not found")
    return website


@router.get("/public/sites/{slug}/checkout", response_model=PublicCheckoutOut)
def checkout(
    slug: str,
    db: Session = Depends(get_db),
    handoff: str | None = Query(default=None, max_length=48),
):
    website = _published_website(db, slug)
    items = []
    if handoff:
        _handoff, _enquiry, raw_items = checkout_from_handoff(db, website, handoff)
        items = [HandoffItemOut(**row) for row in raw_items]
    return PublicCheckoutOut(
        website=website,
        seller=website.seller if hasattr(website, "seller") else _seller(db, website.seller_id),
        items=items,
        handoff_token=handoff,
        accept_orders=website.accept_orders,
    )


def _seller(db: Session, seller_id: str):
    from app.models import Seller

    seller = db.get(Seller, seller_id)
    if not seller:
        raise NotFound("Seller not found")
    return seller


@router.post("/public/sites/{slug}/orders", response_model=PublicOrderOut, status_code=201)
def create_order(
    slug: str,
    payload: PublicOrderCreateIn,
    user: OptionalUser,
    db: Session = Depends(get_db),
):
    _require_customer(user)
    website = _published_website(db, slug)
    order = place_order(db, website, payload, user.id if user else None)
    return public_order_out(db, order)


@router.get("/public/orders/{token}", response_model=PublicOrderOut)
def track_order(token: str, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.public_token == token).first()
    if not order:
        raise NotFound("Order not found")
    return public_order_out(db, order)


@router.get("/public/orders/{token}/invoice", response_class=Response)
def public_invoice(token: str, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.public_token == token).first()
    if not order:
        raise NotFound("Order not found")
    return Response(content=invoice_html(db, order), media_type="text/html")


@router.get("/account/orders", response_model=Page[OrderOut])
def my_orders(
    user: CurrentUser,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=30),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    _require_customer(user)
    query = db.query(Order).filter(
        or_(
            Order.customer_user_id == user.id,
            and_(Order.customer_user_id.is_(None), Order.customer_email == user.email),
        )
    )
    if status:
        query = query.filter(Order.status == status)
    query = query.order_by(Order.placed_at.desc())
    rows, total = paginate(query, page, page_size)
    from app.services.commerce import order_out

    items = []
    for row in rows:
        item = order_out(db, row)
        item.internal_notes = ""
        items.append(item)
    return Page[OrderOut](
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.get("/public/sites/{slug}/orders", response_model=Page[OrderOut])
def my_site_orders(
    slug: str,
    user: OptionalUser,
    db: Session = Depends(get_db),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    if not user:
        raise Forbidden("Sign in to view your orders")
    _require_customer(user)
    website = _published_website(db, slug)
    query = (
        db.query(Order)
        .filter(
            Order.seller_id == website.seller_id,
            or_(
                Order.customer_user_id == user.id,
                and_(Order.customer_user_id.is_(None), Order.customer_email == user.email),
            ),
        )
        .order_by(Order.placed_at.desc())
    )
    rows, total = paginate(query, page, page_size)
    from app.services.commerce import order_out

    items = []
    for row in rows:
        item = order_out(db, row)
        item.internal_notes = ""
        items.append(item)
    return Page[OrderOut](
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )
