import math
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.constants import canonical_seller_type
from app.core.deps import OptionalUser
from app.core.errors import Conflict, NotFound, ValidationError
from app.core.utils import paginate
from app.models import (
    SellerWebsite,
    App,
    Catalogue,
    Category,
    Enquiry,
    Order,
    Product,
    Report,
    Seller,
    SiteReview,
    SiteVisit,
    User,
)
from app.schemas.models import (
    PublicSiteReviewsOut,
    PublicWebsiteOut,
    SellerWebsiteOut,
    SiteReviewCreateIn,
    SiteReviewOut,
    SiteReviewSummary,
    AppOut,
    CatalogueOut,
    CategoryOut,
    Page,
    ProductOut,
    ReportIn,
    SellerCard,
    SellerOut,
    MessageOut,
    SiteVisitIn,
)
from app.services import audit
from app.services.moderation import evaluate_report_target
from app.services.serializers import catalogue_out, hydrate_product, seller_card
from app.services.trust_engine import seller_trust_summary
from app.services.website import public_website_payload, published_reviews, review_summary

router = APIRouter(tags=["public"])


def _effective_price(product: Product) -> int:
    return product.price_paise


def _product_query(db: Session):
    return (
        db.query(Product, Seller)
        .join(Seller, Product.seller_id == Seller.id)
        .filter(Product.status == "active", Seller.status == "active")
    )


@router.get("/categories", response_model=list[CategoryOut])
def categories(db: Session = Depends(get_db)):
    rows = (
        db.query(Category)
        .filter(Category.is_active.is_(True))
        .order_by(Category.sort_order, Category.name)
        .all()
    )
    return [CategoryOut.model_validate(c) for c in rows]


@router.get("/products", response_model=Page[ProductOut])
def products(
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=100),
    city: str | None = Query(default=None, max_length=80),
    seller_type: str | None = Query(default=None, max_length=30),
    product_type: str | None = Query(default=None, max_length=20),
    min_price_paise: int | None = Query(default=None, ge=0),
    max_price_paise: int | None = Query(default=None, ge=0),
    verified: bool | None = None,
    sort: str = Query(default="newest", pattern="^(newest|price_asc|price_desc|popular|relevance)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=48),
):
    query = _product_query(db)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(like),
                Product.description.ilike(like),
                Product.sku.ilike(like),
                Seller.business_name.ilike(like),
            )
        )
    if category:
        query = query.join(Category, Product.category_id == Category.id).filter(Category.slug == category)
    if city:
        query = query.filter(or_(Seller.city.ilike(city), Product.city.ilike(city)))
    if seller_type:
        query = query.filter(Seller.seller_type == canonical_seller_type(seller_type))
    if product_type in ("retail", "wholesale"):
        query = query.filter(Product.product_type.in_((product_type, "both")))
    if min_price_paise is not None:
        query = query.filter(Product.price_paise >= min_price_paise)
    if max_price_paise is not None:
        query = query.filter(Product.price_paise <= max_price_paise)
    if verified:
        query = query.filter(Seller.verification_status == "verified")

    if sort == "price_asc":
        query = query.order_by(Product.price_paise.asc())
    elif sort == "price_desc":
        query = query.order_by(Product.price_paise.desc())
    elif sort == "popular":
        query = query.order_by(Product.view_count.desc(), Product.created_at.desc())
    else:
        query = query.order_by(Product.is_featured.desc(), Product.created_at.desc())

    rows, total = paginate(query, page, page_size)
    items = [hydrate_product(db, product) for product, _seller in rows]
    pages = max(1, math.ceil(total / page_size))
    return Page[ProductOut](items=items, total=total, page=page, page_size=page_size, pages=pages)


@router.get("/products/{product_id}", response_model=ProductOut)
def product_detail(product_id: str, db: Session = Depends(get_db)):
    row = (
        db.query(Product, Seller)
        .join(Seller, Product.seller_id == Seller.id)
        .filter(Product.id == product_id, Product.status == "active", Seller.status == "active")
        .first()
    )
    if not row:
        raise NotFound("Product not found")
    product, _seller = row
    product.view_count += 1
    db.commit()
    return hydrate_product(db, product)


@router.get("/sellers", response_model=Page[SellerCard])
def sellers(
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=120),
    city: str | None = Query(default=None, max_length=80),
    seller_type: str | None = Query(default=None, max_length=30),
    category: str | None = Query(default=None, max_length=100),
    verified: bool | None = None,
    sort: str = Query(default="trust", pattern="^(trust|newest|response)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=48),
):
    query = db.query(Seller).filter(Seller.status == "active")
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(Seller.business_name.ilike(like), Seller.description.ilike(like), Seller.city.ilike(like))
        )
    if city:
        query = query.filter(Seller.city.ilike(city))
    if seller_type:
        query = query.filter(Seller.seller_type == canonical_seller_type(seller_type))
    if category:
        query = query.filter(
            db.query(Product.id)
            .join(Category, Product.category_id == Category.id)
            .filter(
                Product.seller_id == Seller.id,
                Product.status == "active",
                Category.slug == category,
            )
            .exists()
        )
    if verified:
        query = query.filter(Seller.verification_status == "verified")
    if sort == "newest":
        query = query.order_by(Seller.created_at.desc())
    elif sort == "response":
        query = query.order_by(Seller.response_rate.desc(), Seller.avg_response_minutes.asc())
    else:
        query = query.order_by(
            (Seller.verification_status == "verified").desc(),
            Seller.response_rate.desc(),
            Seller.total_enquiries.desc(),
        )
    rows, total = paginate(query, page, page_size)
    pages = max(1, math.ceil(total / page_size))
    return Page[SellerCard](
        items=[SellerCard.model_validate(s) for s in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def _public_seller(db: Session, slug: str) -> Seller:
    seller = db.query(Seller).filter(Seller.slug == slug, Seller.status == "active").first()
    if not seller:
        raise NotFound("Seller not found")
    return seller


@router.get("/sellers/{slug}")
def seller_detail(slug: str, db: Session = Depends(get_db)):
    seller = _public_seller(db, slug)
    product_count = db.query(Product).filter(Product.seller_id == seller.id, Product.status == "active").count()
    catalogue_count = db.query(Catalogue).filter(Catalogue.seller_id == seller.id, Catalogue.is_public.is_(True)).count()
    open_reports = db.query(Report).filter(
        Report.target_type == "seller", Report.target_id == seller.id, Report.status == "open"
    ).count()
    website = (
        db.query(SellerWebsite)
        .filter(SellerWebsite.seller_id == seller.id, SellerWebsite.status == "published")
        .first()
    )
    return {
        "seller": SellerOut.model_validate(seller),
        "website": SellerWebsiteOut.model_validate(website) if website else None,
        "stats": {
            "product_count": product_count,
            "catalogue_count": catalogue_count,
            "open_reports": open_reports,
            "member_since": seller.created_at,
        },
    }


@router.get("/public/sites/{slug}", response_model=PublicWebsiteOut)
def public_site(slug: str, db: Session = Depends(get_db)):
    website = (
        db.query(SellerWebsite)
        .filter(SellerWebsite.slug == slug, SellerWebsite.status == "published")
        .first()
    )
    if not website:
        raise NotFound("Website not found")
    seller = db.get(Seller, website.seller_id)
    if not seller or seller.status != "active":
        raise NotFound("Website not found")
    return public_website_payload(db, website)


def _published_site(db: Session, slug: str) -> SellerWebsite:
    website = (
        db.query(SellerWebsite)
        .filter(SellerWebsite.slug == slug, SellerWebsite.status == "published")
        .first()
    )
    if not website:
        raise NotFound("Website not found")
    seller = db.get(Seller, website.seller_id)
    if not seller or seller.status != "active":
        raise NotFound("Website not found")
    return website


@router.get("/public/sites/{slug}/reviews", response_model=PublicSiteReviewsOut)
def site_reviews(slug: str, db: Session = Depends(get_db)):
    website = _published_site(db, slug)
    reviews = published_reviews(db, website)
    return PublicSiteReviewsOut(
        reviews=[SiteReviewOut.model_validate(review) for review in reviews],
        summary=review_summary(reviews),
    )


@router.post("/public/sites/{slug}/visits", response_model=MessageOut, status_code=202)
def track_site_visit(
    slug: str,
    payload: SiteVisitIn,
    request: Request,
    user: OptionalUser,
    db: Session = Depends(get_db),
):
    website = _published_site(db, slug)
    product_id = payload.product_id
    if product_id:
        product = db.get(Product, product_id)
        if not product or product.seller_id != website.seller_id:
            product_id = None
    db.add(
        SiteVisit(
            website_id=website.id,
            seller_id=website.seller_id,
            user_id=user.id if user else None,
            visitor_id=payload.visitor_id.strip(),
            event=payload.event,
            path=payload.path.strip(),
            product_id=product_id,
            referrer=(payload.referrer or request.headers.get("referer", ""))[:400],
        )
    )
    db.commit()
    return MessageOut(message="Visit recorded")


@router.post("/public/sites/{slug}/reviews", response_model=SiteReviewOut, status_code=201)
def create_site_review(
    slug: str,
    payload: SiteReviewCreateIn,
    db: Session = Depends(get_db),
):
    website = _published_site(db, slug)
    order: Order | None = None
    if payload.order_token:
        order = (
            db.query(Order)
            .filter(Order.public_token == payload.order_token, Order.seller_id == website.seller_id)
            .first()
        )
        if not order:
            raise ValidationError("We could not match that order to this website")
        if db.query(SiteReview).filter(SiteReview.order_id == order.id).first():
            raise Conflict("This order already has a review")
    review = SiteReview(
        website_id=website.id,
        seller_id=website.seller_id,
        order_id=order.id if order else None,
        customer_name=(order.customer_name if order and order.customer_name else payload.customer_name).strip(),
        rating=payload.rating,
        title=payload.title.strip(),
        body=payload.body.strip(),
        is_verified=order is not None,
        status="published",
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return review


@router.get("/sellers/{slug}/products", response_model=Page[ProductOut])
def seller_products(
    slug: str,
    db: Session = Depends(get_db),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=48),
):
    seller = _public_seller(db, slug)
    query = (
        db.query(Product)
        .filter(Product.seller_id == seller.id, Product.status == "active")
        .order_by(Product.is_featured.desc(), Product.created_at.desc())
    )
    rows, total = paginate(query, page, page_size)
    pages = max(1, math.ceil(total / page_size))
    return Page[ProductOut](
        items=[hydrate_product(db, p) for p in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/sellers/{slug}/catalogues", response_model=list[CatalogueOut])
def seller_catalogues(slug: str, db: Session = Depends(get_db)):
    seller = _public_seller(db, slug)
    rows = (
        db.query(Catalogue)
        .filter(Catalogue.seller_id == seller.id, Catalogue.is_public.is_(True))
        .order_by(Catalogue.created_at.desc())
        .all()
    )
    return [catalogue_out(db, c) for c in rows]


@router.get("/catalogues/{catalogue_id}", response_model=CatalogueOut)
def catalogue_detail(catalogue_id: str, db: Session = Depends(get_db)):
    catalogue = db.get(Catalogue, catalogue_id)
    if not catalogue or not catalogue.is_public:
        raise NotFound("Catalogue not found")
    seller = db.get(Seller, catalogue.seller_id)
    if not seller or seller.status != "active":
        raise NotFound("Catalogue not found")
    return catalogue_out(db, catalogue, include_products=True)


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(a))


@router.get("/discovery/nearby")
def nearby(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=25, ge=1, le=100),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    lat_delta = radius_km / 111.0
    lng_delta = radius_km / max(0.1, 111.0 * math.cos(math.radians(lat)))
    candidates = (
        db.query(Seller)
        .filter(
            Seller.status == "active",
            Seller.lat.isnot(None),
            Seller.lng.isnot(None),
            Seller.lat.between(lat - lat_delta, lat + lat_delta),
            Seller.lng.between(lng - lng_delta, lng + lng_delta),
        )
        .all()
    )
    results = []
    for seller in candidates:
        distance = _haversine_km(lat, lng, seller.lat, seller.lng)
        if distance <= radius_km:
            product_count = db.query(Product).filter(Product.seller_id == seller.id, Product.status == "active").count()
            results.append(
                {
                    "seller": SellerCard.model_validate(seller),
                    "distance_km": round(distance, 2),
                    "product_count": product_count,
                }
            )
    results.sort(key=lambda item: item["distance_km"])
    return {"items": results[:limit], "radius_km": radius_km}


@router.get("/discovery/featured")
def featured(db: Session = Depends(get_db)):
    products = (
        db.query(Product)
        .join(Seller, Product.seller_id == Seller.id)
        .filter(Product.status == "active", Seller.status == "active", Product.is_featured.is_(True))
        .order_by(Product.created_at.desc())
        .limit(8)
        .all()
    )
    if len(products) < 4:
        products = (
            db.query(Product)
            .join(Seller, Product.seller_id == Seller.id)
            .filter(Product.status == "active", Seller.status == "active")
            .order_by(Product.view_count.desc(), Product.created_at.desc())
            .limit(8)
            .all()
        )
    sellers = (
        db.query(Seller)
        .filter(Seller.status == "active")
        .order_by((Seller.verification_status == "verified").desc(), Seller.response_rate.desc(), Seller.total_enquiries.desc())
        .limit(6)
        .all()
    )
    categories = db.query(Category).filter(Category.is_active.is_(True)).order_by(Category.sort_order).limit(10).all()
    return {
        "products": [hydrate_product(db, p) for p in products],
        "sellers": [SellerCard.model_validate(s) for s in sellers],
        "categories": [CategoryOut.model_validate(c) for c in categories],
    }


@router.get("/discovery/stats")
def public_stats(db: Session = Depends(get_db)):
    return {
        "sellers": db.query(Seller).filter(Seller.status == "active").count(),
        "verified_sellers": db.query(Seller).filter(Seller.status == "active", Seller.verification_status == "verified").count(),
        "products": db.query(Product).filter(Product.status == "active").count(),
        "categories": db.query(Category).filter(Category.is_active.is_(True)).count(),
        "enquiries": db.query(Enquiry).count(),
    }


@router.get("/trust/{slug}")
def seller_trust(slug: str, db: Session = Depends(get_db)):
    seller = _public_seller(db, slug)
    open_reports = db.query(Report).filter(
        Report.target_type == "seller", Report.target_id == seller.id, Report.status == "open"
    ).count()
    resolved_reports = db.query(Report).filter(
        Report.target_type == "seller", Report.target_id == seller.id, Report.status == "resolved"
    ).count()
    return {
        "seller_id": seller.id,
        "verification_status": seller.verification_status,
        "status": seller.status,
        "member_since": seller.created_at,
        "response_rate": seller.response_rate,
        "avg_response_minutes": seller.avg_response_minutes,
        "total_enquiries": seller.total_enquiries,
        "open_reports": open_reports,
        "resolved_reports": resolved_reports,
        "signals": [
            "Business identity reviewed" if seller.verification_status == "verified" else "Identity not yet verified",
            f"{seller.response_rate:.0f}% enquiry response rate" if seller.total_enquiries else "New seller",
            "No open reports" if open_reports == 0 else f"{open_reports} open report(s)",
        ],
        "trust_ledger": seller_trust_summary(db, seller),
    }


@router.get("/apps", response_model=list[AppOut])
def public_apps(db: Session = Depends(get_db)):
    rows = db.query(App).filter(App.status == "approved").order_by(App.install_count.desc(), App.name).all()
    return [AppOut.model_validate(a) for a in rows]


@router.get("/apps/categories")
def public_app_categories(db: Session = Depends(get_db)):
    from app.services.apps import CATEGORY_META

    rows = (
        db.query(App.category, func.count(App.id))
        .filter(App.status == "approved")
        .group_by(App.category)
        .all()
    )
    return [
        {
            "slug": slug,
            "label": CATEGORY_META[slug][0],
            "description": CATEGORY_META[slug][1],
            "app_count": count,
        }
        for slug, count in rows
        if slug in CATEGORY_META
    ]


@router.get("/apps/{slug}", response_model=AppOut)
def public_app(slug: str, db: Session = Depends(get_db)):
    app = db.query(App).filter(App.slug == slug, App.status == "approved").first()
    if not app:
        raise NotFound("App not found")
    return AppOut.model_validate(app)


@router.post("/reports", status_code=201)
def create_report(payload: ReportIn, request: Request, user: OptionalUser, db: Session = Depends(get_db)):
    if payload.target_type == "product":
        target = db.get(Product, payload.target_id)
    else:
        target = db.get(Seller, payload.target_id)
    if not target:
        raise NotFound("Reported item not found")

    duplicate_window = datetime.now(timezone.utc) - timedelta(hours=1)
    existing = (
        db.query(Report)
        .filter(
            Report.target_type == payload.target_type,
            Report.target_id == payload.target_id,
            Report.status == "open",
            Report.created_at >= duplicate_window,
            Report.reason == payload.reason,
        )
        .first()
    )
    if existing and user and existing.reporter_user_id == user.id:
        raise ValidationError("You already reported this item recently")

    report = Report(
        reporter_user_id=user.id if user else None,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=payload.reason,
        details=payload.details,
    )
    db.add(report)
    db.flush()
    action = evaluate_report_target(db, report)
    audit.record(db, user, "report.created", payload.target_type, payload.target_id, {"reason": payload.reason, "action": action}, request.client.host if request.client else "")
    db.commit()
    return {"message": "Report received. Our moderation team will review it.", "id": report.id}
