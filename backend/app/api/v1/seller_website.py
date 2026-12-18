import csv
import io
import re
from collections import Counter
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.constants import WEBSITE_RESERVED_SLUGS
from app.core.db import get_db
from app.core.deps import CurrentSeller, CurrentUser
from app.core.errors import Conflict, NotFound, ValidationError
from app.models import Order, OrderItem, Product, SellerWebsite, SiteVisit
from app.schemas.models import (
    PublicWebsiteOut,
    SellerSiteSafetyOut,
    SellerWebsiteAnalyticsOut,
    SellerWebsiteCreateIn,
    SellerWebsiteOut,
    SellerWebsiteUpdateIn,
    SiteAnalyticsDay,
    SiteAnalyticsOrder,
    SiteAnalyticsProduct,
)
from app.services import audit
from app.services.website import public_website_payload

router = APIRouter(prefix="/seller", tags=["seller website"])


def _slug_error(value: str) -> str:
    value = (value or "").strip().lower()
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])", value):
        return "Use 3-40 lowercase letters, numbers or hyphens"
    if value in WEBSITE_RESERVED_SLUGS:
        return "This URL is reserved"
    return ""


def _owned_website(db: Session, seller_id: str) -> SellerWebsite:
    website = db.query(SellerWebsite).filter(SellerWebsite.seller_id == seller_id).first()
    if not website:
        raise NotFound("Website not found")
    return website


def _slug_taken(db: Session, slug: str, exclude_id: str | None = None) -> bool:
    query = db.query(SellerWebsite).filter(SellerWebsite.slug == slug)
    if exclude_id:
        query = query.filter(SellerWebsite.id != exclude_id)
    return query.first() is not None


@router.get("/website", response_model=SellerWebsiteOut | None)
def get_website(seller: CurrentSeller, db: Session = Depends(get_db)):
    return db.query(SellerWebsite).filter(SellerWebsite.seller_id == seller.id).first()


@router.get("/website/slug-available")
def slug_available(slug: str, _seller: CurrentSeller, db: Session = Depends(get_db)):
    reason = _slug_error(slug)
    if reason:
        return {"available": False, "slug": slug.strip().lower(), "reason": reason}
    normalised = slug.strip().lower()
    own = db.query(SellerWebsite).filter(SellerWebsite.seller_id == _seller.id).first()
    available = not _slug_taken(db, normalised, own.id if own else None)
    return {
        "available": available,
        "slug": normalised,
        "reason": "" if available else "That website URL is already taken",
    }


@router.post("/website", response_model=SellerWebsiteOut, status_code=201)
def create_website(
    payload: SellerWebsiteCreateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    if db.query(SellerWebsite).filter(SellerWebsite.seller_id == seller.id).first():
        raise Conflict("You already have a website")
    if _slug_taken(db, payload.slug):
        raise Conflict("That website URL is already taken")
    if payload.mode == "external" and payload.external_url and not payload.external_url.startswith(("http://", "https://")):
        raise ValidationError("External website URL must start with http:// or https://")
    website = SellerWebsite(
        seller_id=seller.id,
        name=payload.name.strip(),
        slug=payload.slug,
        description=payload.description.strip(),
        mode=payload.mode,
        accept_orders=payload.accept_orders,
        require_login=payload.require_login,
        external_url=payload.external_url.strip(),
        checkout_url=payload.checkout_url.strip(),
        checkout_label=payload.checkout_label.strip() or "Buy on seller website",
        show_reviews=payload.show_reviews,
        status="draft",
        logo_path=seller.logo_path,
        banner_path=seller.banner_path,
        contact_phone=payload.contact_phone.strip() or seller.phone,
        contact_email=payload.contact_email.strip() or seller.notification_email,
        theme=payload.theme.model_dump(),
        seo=payload.seo.model_dump(),
        homepage=payload.homepage.model_dump(),
    )
    db.add(website)
    audit.record(db, user, "seller.website_created", "seller_website", website.id, {"mode": website.mode})
    db.commit()
    db.refresh(website)
    return website


@router.patch("/website", response_model=SellerWebsiteOut)
def update_website(
    payload: SellerWebsiteUpdateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    website = _owned_website(db, seller.id)
    data = payload.model_dump(exclude_unset=True)
    if "slug" in data and data["slug"]:
        if _slug_taken(db, data["slug"], website.id):
            raise Conflict("That website URL is already taken")
    if data.get("mode") == "external" and data.get("external_url"):
        if not data["external_url"].startswith(("http://", "https://")):
            raise ValidationError("External website URL must start with http:// or https://")
    for field in (
        "name",
        "slug",
        "description",
        "mode",
        "accept_orders",
        "require_login",
        "external_url",
        "checkout_url",
        "checkout_label",
        "show_reviews",
        "contact_phone",
        "contact_email",
    ):
        if field in data and data[field] is not None:
            value = data[field]
            setattr(website, field, value.strip() if isinstance(value, str) else value)
    for field in ("theme", "seo", "homepage"):
        if field in data and data[field] is not None:
            setattr(website, field, data[field])
    audit.record(db, user, "seller.website_updated", "seller_website", website.id, {"fields": sorted(data)})
    db.commit()
    db.refresh(website)
    return website


@router.post("/website/publish", response_model=SellerWebsiteOut)
def publish_website(
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    website = _owned_website(db, seller.id)
    if website.mode == "external":
        if not website.external_url:
            raise ValidationError("Add your external website URL before publishing")
    else:
        active_products = (
            db.query(Product)
            .filter(Product.seller_id == seller.id, Product.status == "active")
            .count()
        )
        if not active_products:
            raise ValidationError("Add at least one active product before publishing your MinuteWay website")
        if not (website.contact_phone or website.contact_email or seller.phone or seller.notification_email):
            raise ValidationError("Add a contact phone or email before publishing")
    website.status = "published"
    website.published_at = website.published_at or datetime.now(timezone.utc)
    audit.record(db, user, "seller.website_published", "seller_website", website.id, {"mode": website.mode})
    db.commit()
    db.refresh(website)
    return website


@router.post("/website/unpublish", response_model=SellerWebsiteOut)
def unpublish_website(
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    website = _owned_website(db, seller.id)
    website.status = "unpublished"
    audit.record(db, user, "seller.website_unpublished", "seller_website", website.id)
    db.commit()
    db.refresh(website)
    return website


@router.get("/website/preview", response_model=PublicWebsiteOut)
def preview_website(seller: CurrentSeller, db: Session = Depends(get_db)):
    website = _owned_website(db, seller.id)
    return public_website_payload(db, website)


@router.get("/website/analytics", response_model=SellerWebsiteAnalyticsOut)
def website_analytics(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    days: int = Query(default=30, ge=1, le=365),
):
    website = _owned_website(db, seller.id)
    since = datetime.now(timezone.utc) - timedelta(days=days)
    visits = (
        db.query(SiteVisit)
        .filter(SiteVisit.website_id == website.id, SiteVisit.created_at >= since)
        .all()
    )
    order_rows = (
        db.query(Order)
        .filter(Order.website_id == website.id, Order.placed_at >= since)
        .order_by(Order.placed_at.desc())
        .all()
    )

    view_rows = [row for row in visits if row.event == "view"]
    product_views = [row for row in visits if row.event == "product_view"]
    checkout_starts = [row for row in visits if row.event == "checkout_start"]
    unique_visitors = len({row.visitor_id for row in visits if row.visitor_id})
    cancelled_rows = [row for row in order_rows if row.status == "cancelled"]
    returned_rows = [row for row in order_rows if row.status == "returned"]
    revenue = sum(
        row.total_paise for row in order_rows if row.status not in ("cancelled", "returned")
    )

    product_counts = Counter(row.product_id for row in product_views if row.product_id)
    product_names = {
        product.id: product.name
        for product in db.query(Product).filter(Product.id.in_(list(product_counts))).all()
    } if product_counts else {}
    top_products = [
        SiteAnalyticsProduct(
            product_id=product_id,
            name=product_names.get(product_id, "Product"),
            views=count,
        )
        for product_id, count in product_counts.most_common(5)
    ]

    visit_days = Counter(row.created_at.date() for row in visits if row.event == "view")
    order_days = Counter(row.placed_at.date() for row in order_rows)
    today = datetime.now(timezone.utc).date()
    daily = [
        SiteAnalyticsDay(
            date=(today - timedelta(days=offset)).isoformat(),
            visits=visit_days.get(today - timedelta(days=offset), 0),
            orders=order_days.get(today - timedelta(days=offset), 0),
        )
        for offset in range(min(days, 14) - 1, -1, -1)
    ]

    def summary(row: Order) -> SiteAnalyticsOrder:
        return SiteAnalyticsOrder(
            id=row.id,
            number=row.number,
            customer_name=row.customer_name,
            customer_email=row.customer_email,
            customer_phone=row.customer_phone,
            status=row.status,
            payment_status=row.payment_status,
            total_paise=row.total_paise,
            placed_at=row.placed_at,
            cancelled_at=row.cancelled_at,
        )

    return SellerWebsiteAnalyticsOut(
        days=days,
        visits=len(view_rows),
        unique_visitors=unique_visitors,
        product_views=len(product_views),
        checkout_starts=len(checkout_starts),
        orders=len(order_rows),
        cancelled=len(cancelled_rows),
        returned=len(returned_rows),
        revenue_paise=revenue,
        conversion_rate=round(len(order_rows) / unique_visitors * 100, 1) if unique_visitors else 0,
        recent_orders=[summary(row) for row in order_rows[:8]],
        recent_cancelled=[summary(row) for row in (cancelled_rows + returned_rows)[:8]],
        top_products=top_products,
        daily=daily,
    )


@router.get("/website/orders/export")
def export_website_orders(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=30),
    q: str | None = Query(default=None, max_length=120),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    updated_since: datetime | None = Query(default=None),
):
    website = _owned_website(db, seller.id)
    query = db.query(Order).filter(Order.website_id == website.id)
    if status:
        query = query.filter(Order.status == status)
    if q:
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Order.number.ilike(term),
                Order.customer_name.ilike(term),
                Order.customer_email.ilike(term),
                Order.customer_phone.ilike(term),
                Order.tracking_number.ilike(term),
            )
        )
    if date_from:
        query = query.filter(Order.placed_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        query = query.filter(Order.placed_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=timezone.utc))
    if updated_since:
        query = query.filter(Order.updated_at >= updated_since)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "order_number", "placed_at", "updated_at", "source", "status", "payment_status",
        "customer_name", "customer_email", "customer_phone", "shipping_address",
        "shipping_city", "shipping_state", "shipping_pincode", "items", "total_paise",
        "courier", "tracking_number", "tracking_url", "notes",
    ])
    for order in query.order_by(Order.placed_at.desc()).all():
        items = db.query(OrderItem).filter(OrderItem.order_id == order.id).all()
        writer.writerow([
            order.number,
            order.placed_at.isoformat() if order.placed_at else "",
            order.updated_at.isoformat() if order.updated_at else "",
            order.source,
            order.status,
            order.payment_status,
            order.customer_name,
            order.customer_email,
            order.customer_phone,
            order.shipping_address,
            order.shipping_city,
            order.shipping_state,
            order.shipping_pincode,
            " | ".join(f"{item.product_name} x{item.quantity}" for item in items),
            order.total_paise,
            order.courier,
            order.tracking_number,
            order.tracking_url,
            order.notes,
        ])
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{website.slug}-orders.csv"'},
    )


@router.get("/website/safety", response_model=SellerSiteSafetyOut)
def website_safety(seller: CurrentSeller, db: Session = Depends(get_db)):
    website = _owned_website(db, seller.id)
    payload = public_website_payload(db, website)
    return SellerSiteSafetyOut(
        safety=payload.safety,
        review_summary=payload.review_summary,
        reviews=payload.reviews,
    )


@router.delete("/website")
def delete_website(
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    website = _owned_website(db, seller.id)
    audit.record(db, user, "seller.website_deleted", "seller_website", website.id)
    db.delete(website)
    db.commit()
    return {"message": "Website deleted"}
