from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.constants import APP_CATEGORIES
from app.core.errors import ValidationError
from app.core.utils import utcnow
from app.models import (
    App,
    AppEvent,
    AppInstallation,
    Category,
    Enquiry,
    IntegrationConnection,
    Order,
    Product,
    Seller,
    SellerAppProfile,
    SellerWebsite,
)
from app.services.queue import enqueue

CATEGORY_META = {
    "customer-acquisition": ("Customer acquisition", "Find, capture and convert new buyers."),
    "marketing-communication": ("Marketing & communication", "Campaigns, WhatsApp, email and buyer conversations."),
    "catalogue-variants": ("Catalogue & variants", "Organise products, variants, SKUs and bulk pricing."),
    "cart-checkout": ("Cart & checkout", "Improve conversion with checkout and upsell extensions."),
    "payments": ("Payment gateways", "Collect online payments, COD fees and payment evidence."),
    "shipping-logistics": ("Shipping & logistics", "Rates, labels, courier tracking and delivery updates."),
    "customer-crm": ("Customer CRM", "Know buyers, follow up and build repeat business."),
    "loyalty-referrals": ("Loyalty & referrals", "Reward repeat buyers and turn customers into advocates."),
    "b2b-enquiries-quotations": ("B2B enquiries & quotations", "Quote, negotiate and convert wholesale enquiries."),
    "product-authenticity": ("Product authenticity", "Give every product a verifiable MinuteWay identity."),
    "order-verification": ("Order verification", "Verify handover, delivery and buyer identity."),
    "warranty-after-sales": ("Warranty & after-sales", "Register warranties and manage service history."),
    "analytics-reporting": ("Analytics & reporting", "Understand sales, products, channels and trust signals."),
}

GOAL_CATEGORIES = {
    "get-more-customers": {"customer-acquisition", "marketing-communication"},
    "increase-aov": {"cart-checkout", "loyalty-referrals", "catalogue-variants"},
    "reduce-cod-risk": {"order-verification", "payments"},
    "build-trust": {"product-authenticity", "warranty-after-sales", "order-verification"},
    "automate-orders": {"shipping-logistics", "analytics-reporting", "customer-crm"},
    "go-global": {"marketing-communication", "payments", "shipping-logistics"},
    "wholesale": {"b2b-enquiries-quotations", "catalogue-variants"},
    "retention": {"loyalty-referrals", "customer-crm", "warranty-after-sales"},
}

SEGMENT_CATEGORIES = {
    "b2c": {"customer-acquisition", "cart-checkout", "loyalty-referrals", "order-verification"},
    "b2b": {"b2b-enquiries-quotations", "catalogue-variants", "analytics-reporting"},
    "d2c": {"customer-acquisition", "marketing-communication", "product-authenticity"},
}


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def seller_profile(db: Session, seller: Seller) -> dict:
    products = (
        db.query(Product)
        .filter(Product.seller_id == seller.id)
        .order_by(Product.created_at.desc())
        .all()
    )
    active = [p for p in products if p.status == "active"]
    product_types = {p.product_type for p in products}
    sales_modes = []
    if "retail" in product_types or "both" in product_types:
        sales_modes.append("retail")
    if "wholesale" in product_types or "both" in product_types:
        sales_modes.append("wholesale")
    if not sales_modes:
        sales_modes = ["retail"]

    category_counts: Counter[str] = Counter()
    category_names: Counter[str] = Counter()
    if products:
        ids = [p.category_id for p in products if p.category_id]
        categories = {c.id: c for c in db.query(Category).filter(Category.id.in_(ids)).all()} if ids else {}
        for product in products:
            if product.category_id and product.category_id in categories:
                category = categories[product.category_id]
                category_counts[category.slug] += 1
                category_names[category.name] += 1

    orders = db.query(Order).filter(Order.seller_id == seller.id)
    order_count = orders.count()
    paid_orders = orders.filter(Order.payment_status == "paid").count()
    cod_orders = orders.filter(Order.payment_method == "cod").count()
    enquiry_count = db.query(Enquiry).filter(Enquiry.seller_id == seller.id).count()
    website = db.query(SellerWebsite).filter(SellerWebsite.seller_id == seller.id).first()
    integrations = (
        db.query(IntegrationConnection)
        .filter(IntegrationConnection.seller_id == seller.id)
        .count()
    )
    stored = db.query(SellerAppProfile).filter(SellerAppProfile.seller_id == seller.id).first()

    b2b = any(p.product_type in ("wholesale", "both") for p in products) or enquiry_count > 0
    b2c = any(p.product_type in ("retail", "both") for p in products) or order_count > 0
    segments = []
    if b2c:
        segments.append("b2c")
    if b2b:
        segments.append("b2b")
    if seller.seller_type in ("manufacturer", "brand"):
        segments.append("d2c")

    channels = []
    if website:
        channels.append("website")
    if integrations:
        channels.append("external")
    if seller.whatsapp_number:
        channels.append("whatsapp")
    if seller.city:
        channels.append("local")
    if not channels:
        channels.append("website")

    goals = list(stored.goals or []) if stored else []
    target_segments = list(stored.target_segments or segments) if stored else segments
    business_category = (
        stored.business_category
        if stored and stored.business_category
        else (category_names.most_common(1)[0][0] if category_names else "")
    )

    notes = []
    if not products:
        notes.append("Add products to unlock catalogue, checkout and analytics recommendations.")
    if website and website.status != "published":
        notes.append("Publish your website so customer-facing apps can appear on the live storefront.")
    if not website:
        notes.append("Create a MinuteWay website to install storefront and checkout extensions.")
    if products and not any(p.track_inventory for p in products):
        notes.append("Enable inventory tracking to unlock low-stock and fulfilment apps.")
    if order_count == 0:
        notes.append("Order-focused apps are recommended but will show more value after your first order.")
    if seller.verification_status != "verified":
        notes.append("Complete business verification to unlock the full MinuteWay trust badge.")

    return {
        "seller_type": seller.seller_type,
        "business_category": business_category,
        "target_segments": sorted(set(target_segments)),
        "sales_channels": sorted(set(channels)),
        "goals": goals,
        "product_count": len(active),
        "order_count": order_count,
        "enquiry_count": enquiry_count,
        "top_categories": [slug for slug, _ in category_counts.most_common(5)],
        "top_category_names": [name for name, _ in category_names.most_common(5)],
        "sales_modes": sales_modes,
        "website_status": website.status if website else "",
        "website_published": bool(website and website.status == "published"),
        "has_website": bool(website),
        "inventory_tracked": any(p.track_inventory for p in products),
        "paid_orders": paid_orders,
        "cod_orders": cod_orders,
        "employees": seller.employees or 0,
        "year_established": seller.year_established,
        "verification_status": seller.verification_status,
        "notes": notes,
        "profile_id": stored.id if stored else "",
        "notes_text": stored.notes if stored else "",
    }


def compatibility(app: App, profile: dict) -> dict:
    spec = app.compatibility or {}
    reasons: list[str] = []
    warnings: list[str] = []
    compatible = True
    score = 55

    seller_types = spec.get("seller_types") or []
    if seller_types and profile["seller_type"] not in seller_types:
        compatible = False
        reasons.append(
            f"Built for {', '.join(seller_types)} sellers, not {profile['seller_type']}."
        )
    elif seller_types:
        score += 10
        reasons.append("Matches your seller type.")

    sales_modes = spec.get("sales_modes") or []
    if sales_modes and not set(sales_modes).intersection(profile["sales_modes"]):
        compatible = False
        reasons.append(f"Needs a {', '.join(sales_modes)} catalogue.")
    elif sales_modes:
        score += 8
        reasons.append(f"Fits your {', '.join(profile['sales_modes'])} selling model.")

    product_categories = spec.get("product_categories") or []
    if product_categories and profile["top_categories"]:
        if not set(product_categories).intersection(profile["top_categories"]):
            compatible = False
            reasons.append("Your product categories do not match this app's focus.")
        else:
            score += 12
            reasons.append("Matches your product categories.")
    elif product_categories:
        warnings.append("Add products to confirm category fit.")

    min_products = int(spec.get("min_products") or 0)
    if min_products and profile["product_count"] < min_products:
        compatible = False
        reasons.append(f"Needs at least {min_products} active products.")
    elif min_products:
        score += 6

    if spec.get("requires_website") and not profile["has_website"]:
        compatible = False
        reasons.append("Create a MinuteWay website first.")
    elif spec.get("requires_website"):
        score += 5

    if spec.get("requires_orders") and profile["order_count"] == 0:
        warnings.append("Works best after your first website order.")
    elif spec.get("requires_orders"):
        score += 6

    channels = spec.get("sales_channels") or []
    if channels and not set(channels).intersection(profile["sales_channels"]):
        warnings.append(f"Designed for {', '.join(channels)} channels.")
    elif channels:
        score += 4

    if app.category in profile.get("needed_categories", set()):
        score += 12
    if app.category in (app.compatibility or {}).get("priority_categories", []):
        score += 5

    if compatible and not reasons:
        reasons.append("Compatible with your current business setup.")
    return {
        "compatible": compatible,
        "reasons": reasons,
        "warnings": warnings,
        "score": max(0, min(100, score)),
    }


def _goal_bonus(app: App, profile: dict) -> int:
    bonus = 0
    for goal in profile.get("goals", []):
        if app.category in GOAL_CATEGORIES.get(goal, set()):
            bonus += 18
    for segment in profile.get("target_segments", []):
        if app.category in SEGMENT_CATEGORIES.get(segment, set()):
            bonus += 8
    return bonus


def _benefit(app: App, profile: dict) -> str:
    if app.benefits:
        return app.benefits[0]
    category = app.category
    if category == "customer-acquisition":
        return "Turns more storefront visits into buyer enquiries and orders."
    if category == "product-authenticity":
        return "Gives buyers a verifiable product identity they can scan and check."
    if category == "warranty-after-sales":
        return "Creates a warranty record customers can keep and support can verify."
    if category == "order-verification":
        return "Adds a verifiable handover step so delivery disputes are easier to resolve."
    if category == "shipping-logistics":
        return "Keeps buyers informed and reduces delivery support messages."
    if category == "payments":
        return "Collects payment evidence and reduces cash-handling risk."
    if category == "loyalty-referrals":
        return "Rewards repeat buyers and increases lifetime value."
    if category == "b2b-enquiries-quotations":
        return "Moves wholesale conversations into structured, trackable quotes."
    if category == "analytics-reporting":
        return "Shows which products, channels and apps actually drive sales."
    return "Adds a business-specific capability to your live storefront."


def recommend_apps(db: Session, seller: Seller, profile: dict | None = None, limit: int = 8) -> list[dict]:
    profile = profile or seller_profile(db, seller)
    installed_ids = {
        row.app_id
        for row in db.query(AppInstallation).filter(
            AppInstallation.seller_id == seller.id,
            AppInstallation.status != "uninstalled",
        )
    }
    apps = db.query(App).filter(App.status == "approved").order_by(App.name).all()
    needed = set()
    if profile["product_count"] == 0:
        needed.update({"catalogue-variants", "customer-acquisition"})
    if profile["website_published"]:
        needed.update({"product-authenticity", "order-verification", "shipping-logistics"})
    if profile["order_count"] > 0:
        needed.update({"analytics-reporting", "customer-crm"})
    if "b2b" in profile["target_segments"]:
        needed.update({"b2b-enquiries-quotations"})
    if "b2c" in profile["target_segments"]:
        needed.update({"loyalty-referrals", "cart-checkout"})
    if profile["cod_orders"]:
        needed.update({"order-verification", "payments"})
    if profile["enquiry_count"] > 3:
        needed.update({"b2b-enquiries-quotations", "customer-crm"})
    profile["needed_categories"] = needed

    rows = []
    for app in apps:
        if app.id in installed_ids:
            continue
        comp = compatibility(app, profile)
        if not comp["compatible"]:
            continue
        score = comp["score"] + _goal_bonus(app, profile)
        if app.category in needed:
            score += 15
        if app.is_builtin:
            score += 4
        if app.pricing_model == "free":
            score += 4
        reasons = list(comp["reasons"])
        if app.category in needed:
            reasons.insert(0, "Fills a gap detected in your current business setup.")
        if profile["goals"]:
            matched = [g for g in profile["goals"] if app.category in GOAL_CATEGORIES.get(g, set())]
            if matched:
                reasons.insert(0, f"Supports your goal: {', '.join(matched).replace('-', ' ')}.")
        if score < 35:
            continue
        rows.append(
            {
                "app": app,
                "score": min(100, score),
                "reasons": reasons[:4],
                "benefit": _benefit(app, profile),
                "suggested_config": app.default_config or {},
                "compatibility": comp,
            }
        )
    rows.sort(key=lambda row: (row["score"], row["app"].install_count), reverse=True)
    return rows[:limit]


def catalog(db: Session, seller: Seller) -> dict:
    profile = seller_profile(db, seller)
    recommendations = recommend_apps(db, seller, profile)
    recommended_ids = {row["app"].id: row for row in recommendations}
    installations = {
        row.app_id: row
        for row in db.query(AppInstallation).filter(
            AppInstallation.seller_id == seller.id,
            AppInstallation.status != "uninstalled",
        )
    }
    apps = db.query(App).filter(App.status == "approved").order_by(App.name).all()
    items = []
    for app in apps:
        comp = compatibility(app, profile)
        rec = recommended_ids.get(app.id)
        items.append(
            {
                "app": app,
                "installation": installations.get(app.id),
                "compatibility": comp,
                "recommended": bool(rec),
                "recommendation_reasons": rec["reasons"] if rec else [],
            }
        )
    counts = Counter(app.category for app in apps)
    categories = [
        {
            "slug": slug,
            "label": CATEGORY_META[slug][0],
            "description": CATEGORY_META[slug][1],
            "app_count": counts.get(slug, 0),
        }
        for slug in APP_CATEGORIES
    ]
    return {
        "categories": categories,
        "apps": items,
        "installations": list(installations.values()),
        "profile": profile,
        "recommendations": recommendations,
    }


def _event(
    db: Session,
    app: App,
    seller: Seller,
    installation: AppInstallation | None,
    event_type: str,
    message: str,
    payload: dict | None = None,
    status: str = "ok",
) -> AppEvent:
    row = AppEvent(
        app_id=app.id,
        seller_id=seller.id,
        installation_id=installation.id if installation else None,
        event_type=event_type,
        status=status,
        message=message,
        payload=payload or {},
    )
    db.add(row)
    if installation:
        installation.last_event_at = utcnow()
    return row


def install(
    db: Session,
    seller: Seller,
    app: App,
    scopes: list[str] | None,
    config: dict | None,
) -> AppInstallation:
    profile = seller_profile(db, seller)
    comp = compatibility(app, profile)
    if not comp["compatible"]:
        raise ValidationError("; ".join(comp["reasons"]) or "This app is not compatible with your business")
    requested = sorted(set(scopes if scopes is not None else (app.scopes or [])))
    if not set(requested).issubset(set(app.scopes or [])):
        raise ValidationError("Requested scopes exceed the app's approved scopes")
    merged_config = {**(app.default_config or {}), **(config or {})}
    existing = (
        db.query(AppInstallation)
        .filter(AppInstallation.app_id == app.id, AppInstallation.seller_id == seller.id)
        .first()
    )
    if existing:
        existing.status = "active"
        existing.enabled = True
        existing.scopes = requested
        existing.config = merged_config
        existing.installed_version = app.version
        existing.subscription_status = "trialing" if app.trial_days else "active"
        existing.trial_ends_at = utcnow() + timedelta(days=app.trial_days) if app.trial_days else None
        existing.uninstalled_at = None
        existing.last_error = ""
        existing.last_error_at = None
        installation = existing
    else:
        installation = AppInstallation(
            app_id=app.id,
            seller_id=seller.id,
            status="active",
            enabled=True,
            scopes=requested,
            config=merged_config,
            installed_version=app.version,
            subscription_status="trialing" if app.trial_days else "active",
            trial_ends_at=utcnow() + timedelta(days=app.trial_days) if app.trial_days else None,
        )
        db.add(installation)
        db.flush()
        app.install_count += 1
    _event(
        db, app, seller, installation, "installed",
        f"{app.name} installed",
        {"scopes": requested, "config": merged_config, "version": app.version},
    )
    return installation


def uninstall(db: Session, seller: Seller, app: App) -> None:
    installation = (
        db.query(AppInstallation)
        .filter(AppInstallation.app_id == app.id, AppInstallation.seller_id == seller.id)
        .first()
    )
    if installation and installation.status != "uninstalled":
        installation.status = "uninstalled"
        installation.enabled = False
        installation.uninstalled_at = utcnow()
        app.install_count = max(0, app.install_count - 1)
        _event(db, app, seller, installation, "uninstalled", f"{app.name} uninstalled")


def update_installation(
    db: Session,
    seller: Seller,
    app: App,
    *,
    enabled: bool | None = None,
    config: dict | None = None,
    scopes: list[str] | None = None,
    installed_version: str | None = None,
) -> AppInstallation:
    installation = (
        db.query(AppInstallation)
        .filter(AppInstallation.app_id == app.id, AppInstallation.seller_id == seller.id)
        .first()
    )
    if not installation or installation.status == "uninstalled":
        raise ValidationError("Install this app first")
    if scopes is not None:
        if not set(scopes).issubset(set(app.scopes or [])):
            raise ValidationError("Requested scopes exceed the app's approved scopes")
        installation.scopes = sorted(set(scopes))
        _event(db, app, seller, installation, "configured", "Permissions updated", {"scopes": installation.scopes})
    if config is not None:
        installation.config = {**(installation.config or {}), **config}
        _event(db, app, seller, installation, "configured", "Configuration updated", {"config": installation.config})
    if enabled is not None:
        installation.enabled = enabled
        _event(
            db, app, seller, installation,
            "enabled" if enabled else "disabled",
            f"{app.name} {'enabled' if enabled else 'disabled'}",
        )
    if installed_version is not None:
        if installed_version != app.version:
            raise ValidationError(f"Only version {app.version} is available")
        installation.installed_version = installed_version
        _event(db, app, seller, installation, "version_updated", f"Updated to {installed_version}")
    installation.updated_at = utcnow()
    return installation


def report_error(db: Session, seller: Seller, app: App, message: str, payload: dict | None = None) -> None:
    installation = (
        db.query(AppInstallation)
        .filter(AppInstallation.app_id == app.id, AppInstallation.seller_id == seller.id)
        .first()
    )
    if not installation:
        return
    installation.last_error = message[:2000]
    installation.last_error_at = utcnow()
    _event(db, app, seller, installation, "error", message, payload, status="error")


def dispatch_app_event(db: Session, seller_id: str, event: str, payload: dict) -> int:
    rows = (
        db.query(AppInstallation, App)
        .join(App, App.id == AppInstallation.app_id)
        .filter(
            AppInstallation.seller_id == seller_id,
            AppInstallation.status == "active",
            AppInstallation.enabled.is_(True),
        )
        .all()
    )
    count = 0
    for installation, app in rows:
        if not app.extension_slots:
            continue
        config = installation.config or {}
        url = (config.get("webhook_url") or "").strip()
        if not url:
            continue
        _event(
            db, app, db.get(Seller, seller_id), installation,
            "webhook_sent", f"Queued {event}", {"event": event, "url": url},
        )
        enqueue(
            "deliver_app_webhook",
            {
                "app_id": app.id,
                "seller_id": seller_id,
                "installation_id": installation.id,
                "event": event,
                "payload": payload,
                "url": url,
                "secret": config.get("webhook_secret") or "",
            },
        )
        count += 1
    return count


EXTENSION_KINDS = {
    "trust-badge": "trust_badge",
    "authenticity-qr": "product_trust",
    "warranty-registry": "warranty",
    "order-verification": "order_verification",
    "cod-fee": "cod_fee",
    "loyalty-points": "loyalty",
    "review-booster": "review_boost",
    "whatsapp-catalog": "whatsapp",
    "checkout-upsell": "upsell",
    "delivery-tracker": "shipment_tracker",
    "gst-invoice": "invoice",
    "sales-analytics": "analytics",
}


def website_extensions(db: Session, seller: Seller, slot: str | None = None) -> list[dict]:
    rows = (
        db.query(AppInstallation, App)
        .join(App, App.id == AppInstallation.app_id)
        .filter(
            AppInstallation.seller_id == seller.id,
            AppInstallation.status == "active",
            AppInstallation.enabled.is_(True),
        )
        .order_by(App.name)
        .all()
    )
    extensions = []
    for installation, app in rows:
        slots = app.extension_slots or []
        if slot and slot not in slots:
            continue
        config = {**(app.default_config or {}), **(installation.config or {})}
        for item in slots:
            if slot and item != slot:
                continue
            extensions.append(
                {
                    "app_slug": app.slug,
                    "app_name": app.name,
                    "category": app.category,
                    "slot": item,
                    "kind": EXTENSION_KINDS.get(app.slug, "widget"),
                    "title": config.get("title") or app.name,
                    "body": config.get("message") or app.tagline,
                    "config": config,
                }
            )
    return extensions


def checkout_fee_paise(db: Session, seller: Seller, payment_method: str) -> int:
    if payment_method != "cod":
        return 0
    total = 0
    for extension in website_extensions(db, seller, "checkout"):
        if extension["kind"] == "cod_fee":
            try:
                total += max(0, int(extension["config"].get("fee_paise") or 0))
            except (TypeError, ValueError):
                continue
    return total
