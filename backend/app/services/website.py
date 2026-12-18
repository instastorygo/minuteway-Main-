import re

from sqlalchemy.orm import Session

from app.models import (
    App,
    AppInstallation,
    Category,
    Product,
    ProductImage,
    Report,
    Seller,
    SellerWebsite,
    SiteReview,
)
from app.schemas.models import (
    PublicWebsiteOut,
    PublicWebsiteProduct,
    SellerOut,
    SellerWebsiteOut,
    SiteReviewOut,
    SiteReviewSummary,
    SiteSafetyCheck,
    SiteSafetyOut,
    WebsiteExtensionOut,
)
from app.services.apps import website_extensions
from app.services.trust_engine import product_trust_id, seller_trust_summary


def whatsapp_url_for(seller: Seller, website: SellerWebsite) -> str:
    number = (seller.whatsapp_number or website.contact_phone or seller.phone or "").strip()
    digits = re.sub(r"\D", "", number)
    return f"https://wa.me/{digits}" if digits else ""


def published_reviews(db: Session, website: SellerWebsite, limit: int = 12) -> list[SiteReview]:
    return (
        db.query(SiteReview)
        .filter(SiteReview.website_id == website.id, SiteReview.status == "published")
        .order_by(SiteReview.created_at.desc())
        .limit(limit)
        .all()
    )


def review_summary(reviews: list[SiteReview]) -> SiteReviewSummary:
    if not reviews:
        return SiteReviewSummary()
    return SiteReviewSummary(
        count=len(reviews),
        average=round(sum(review.rating for review in reviews) / len(reviews), 1),
        five_star=sum(1 for review in reviews if review.rating == 5),
        verified=sum(1 for review in reviews if review.is_verified),
    )


def installed_app_names(db: Session, seller: Seller) -> list[str]:
    rows = (
        db.query(App.name)
        .join(AppInstallation, AppInstallation.app_id == App.id)
        .filter(
            AppInstallation.seller_id == seller.id,
            AppInstallation.status == "active",
            AppInstallation.enabled.is_(True),
        )
        .order_by(App.name)
        .all()
    )
    return [row[0] for row in rows]


def site_safety(
    db: Session,
    website: SellerWebsite,
    seller: Seller,
    products: list[Product],
    reviews: list[SiteReview],
    apps: list[str],
) -> SiteSafetyOut:
    summary = review_summary(reviews)
    product_ids = [product.id for product in products]
    open_reports = 0
    if product_ids:
        open_reports = (
            db.query(Report)
            .filter(
                Report.target_type == "product",
                Report.target_id.in_(product_ids),
                Report.status == "open",
            )
            .count()
        )
    checks: list[SiteSafetyCheck] = []
    score = 0

    def check(key: str, label: str, passed: bool, points: int, detail: str) -> None:
        nonlocal score
        if passed:
            score += points
        checks.append(
            SiteSafetyCheck(
                key=key,
                label=label,
                status="pass" if passed else "todo",
                detail=detail,
                points=points,
            )
        )

    check(
        "identity",
        "Business identity verified",
        seller.verification_status == "verified",
        20,
        "MinuteWay has reviewed the seller's business identity."
        if seller.verification_status == "verified"
        else "Seller has not completed verification yet.",
    )
    check(
        "gstin",
        "GSTIN shown on profile",
        bool(seller.gstin),
        10,
        seller.gstin or "No GSTIN added.",
    )
    check(
        "contact",
        "Phone or email visible",
        bool(website.contact_phone or website.contact_email or seller.phone or seller.notification_email),
        10,
        "Buyers can reach the seller directly."
        if (website.contact_phone or website.contact_email or seller.phone or seller.notification_email)
        else "Add a contact phone or email.",
    )
    check(
        "catalogue",
        "Active products listed",
        bool(products),
        10,
        f"{len(products)} active product{'s' if len(products) != 1 else ''}.",
    )
    check(
        "checkout",
        "Checkout path configured",
        bool(website.checkout_url or website.accept_orders),
        15,
        "Buyers can complete checkout on the seller's website."
        if website.checkout_url or website.accept_orders
        else "Add an external checkout link or enable website orders.",
    )
    check(
        "reviews",
        "Buyer reviews available",
        len(reviews) >= 3,
        15,
        f"{len(reviews)} published review{'s' if len(reviews) != 1 else ''}.",
    )
    check(
        "rating",
        "Average rating 4.0 or higher",
        summary.average >= 4.0,
        10,
        f"Average {summary.average}/5." if summary.count else "No rating yet.",
    )
    check(
        "apps",
        "Website apps connected",
        bool(apps),
        5,
        ", ".join(apps) if apps else "No apps installed.",
    )
    check(
        "reports",
        "No open listing reports",
        open_reports == 0,
        5,
        "No open buyer reports." if open_reports == 0 else f"{open_reports} open report(s).",
    )

    level = "strong" if score >= 80 else "good" if score >= 60 else "basic"
    return SiteSafetyOut(score=score, level=level, checks=checks)


def public_website_payload(db: Session, website: SellerWebsite) -> PublicWebsiteOut:
    seller = db.get(Seller, website.seller_id)
    if not seller:
        raise ValueError("Seller not found")
    products = (
        db.query(Product)
        .filter(Product.seller_id == seller.id, Product.status == "active")
        .order_by(Product.is_featured.desc(), Product.created_at.desc())
        .limit(60)
        .all()
    )
    items = []
    for product in products:
        image = (
            db.query(ProductImage)
            .filter(ProductImage.product_id == product.id)
            .order_by(ProductImage.sort_order)
            .first()
        )
        category = db.get(Category, product.category_id) if product.category_id else None
        items.append(
            PublicWebsiteProduct(
                id=product.id,
                name=product.name,
                slug=product.slug,
                sku=product.sku,
                description=product.description[:300],
                price_paise=product.price_paise,
                wholesale_price_paise=product.wholesale_price_paise,
                moq=product.moq,
                unit=product.unit,
                product_type=product.product_type,
                stock_status=product.stock_status,
                track_inventory=product.track_inventory,
                stock_quantity=product.stock_quantity,
                image_path=image.path if image else "",
                category_name=category.name if category else "",
                trust_id=product_trust_id(db, product),
                warranty_policy=product.warranty_policy,
            )
        )
    reviews = published_reviews(db, website)
    apps = installed_app_names(db, seller)
    extensions = [WebsiteExtensionOut(**row) for row in website_extensions(db, seller)]
    return PublicWebsiteOut(
        website=SellerWebsiteOut.model_validate(website),
        seller=SellerOut.model_validate(seller),
        products=items,
        whatsapp_url=whatsapp_url_for(seller, website),
        reviews=[SiteReviewOut.model_validate(review) for review in reviews],
        review_summary=review_summary(reviews),
        safety=site_safety(db, website, seller, products, reviews, apps),
        installed_apps=apps,
        extensions=extensions,
        trust_badge=seller_trust_summary(db, seller),
    )
