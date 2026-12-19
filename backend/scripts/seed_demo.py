"""Idempotent demo data for local development. Run: python -m scripts.seed_demo"""
from __future__ import annotations

import hashlib
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.core.db import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models import App, AppInstallation, Catalogue, CatalogueItem, Category, OAuthClient, Order, OrderEvent, OrderItem, Product, ProductImage, ProductVariant, Seller, SellerWebsite, SiteReview, SiteVisit, User
from app.services.seed import seed_reference_data


UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./uploads")) / "products"

PALETTES = [
    ("#0d9488", "#115e59", "Saree"), ("#b45309", "#78350f", "Dupatta"),
    ("#1d4ed8", "#1e3a8a", "Stole"), ("#9a3412", "#7c2d12", "Vase"),
    ("#475569", "#1e293b", "Dinner Set"), ("#a16207", "#713f12", "Kraft Box"),
    ("#166534", "#14532d", "Paper Bag"), ("#7c3aed", "#4c1d95", "Kurta"),
]
APP_ENV = os.getenv("APP_ENV", "development").strip().lower()

if APP_ENV in {"production", "prod"}:
    raise RuntimeError("Demo seeding is disabled in production.")

if os.getenv("ALLOW_DEMO_SEED", "").strip().lower() != "true":
    raise RuntimeError(
        "Demo seeding is disabled. Set ALLOW_DEMO_SEED=true "
        "for local development only."
    )

PASSWORD = os.getenv("DEMO_PASSWORD", "").strip()

if len(PASSWORD) < 16:
    raise RuntimeError(
        "Set DEMO_PASSWORD to a secure password of at least 16 characters."
    )

def svg_placeholder(name: str, label: str, index: int) -> str:
    start, end, short = PALETTES[index % len(PALETTES)]
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = UPLOAD_DIR / f"{name}.svg"
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">'
        f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{start}"/><stop offset="1" stop-color="{end}"/>'
        f'</linearGradient></defs><rect width="800" height="600" fill="url(#g)"/>'
        f'<circle cx="640" cy="110" r="170" fill="rgba(255,255,255,0.08)"/>'
        f'<circle cx="120" cy="520" r="220" fill="rgba(255,255,255,0.06)"/>'
        f'<text x="60" y="300" font-family="Inter,Segoe UI,sans-serif" font-size="54" font-weight="800" fill="white">{short}</text>'
        f'<text x="60" y="350" font-family="Inter,Segoe UI,sans-serif" font-size="24" fill="rgba(255,255,255,0.8)">{label}</text>'
        f'<text x="60" y="540" font-family="Inter,Segoe UI,sans-serif" font-size="18" fill="rgba(255,255,255,0.55)">MINUTEWAY DEMO</text></svg>',
        encoding="utf-8",
    )
    return f"/uploads/products/{name}.svg"


def get_or_create_user(db, email: str, name: str, role: str, phone: str = "") -> User:
    user = db.query(User).filter(User.email == email).first()
    if user:
        return user
    user = User(email=email, password_hash=hash_password(PASSWORD), name=name, phone=phone, role=role, is_active=True)
    db.add(user)
    db.flush()
    return user


def get_or_create_seller(db, user: User, **values) -> Seller:
    seller = db.query(Seller).filter(Seller.user_id == user.id).first()
    if seller:
        return seller
    seller = Seller(user_id=user.id, **values)
    db.add(seller)
    db.flush()
    return seller


def get_or_create_product(db, seller: Seller, category: Category | None, **values) -> Product:
    product = db.query(Product).filter(Product.seller_id == seller.id, Product.name == values["name"]).first()
    if product:
        for key, value in values.items():
            setattr(product, key, value)
        db.flush()
        return product
    product = Product(seller_id=seller.id, category_id=category.id if category else None, slug=values.pop("slug"), **values)
    db.add(product)
    db.flush()
    return product


def add_image(db, product: Product, index: int) -> None:
    if db.query(ProductImage).filter(ProductImage.product_id == product.id).count() > 0:
        return
    db.add(ProductImage(product_id=product.id, path=svg_placeholder(product.slug, product.name, index), alt=product.name, sort_order=0))


def get_or_create_website(db, seller: Seller, **values) -> SellerWebsite:
    website = db.query(SellerWebsite).filter(SellerWebsite.seller_id == seller.id).first()
    if website:
        for key, value in values.items():
            setattr(website, key, value)
        db.flush()
        return website
    website = SellerWebsite(seller_id=seller.id, logo_path=seller.logo_path, banner_path=seller.banner_path, **values)
    db.add(website)
    db.flush()
    return website


def add_variant(db, product: Product, name: str, price: int, wholesale: int | None, moq: int) -> None:
    exists = db.query(ProductVariant).filter(ProductVariant.product_id == product.id, ProductVariant.name == name).first()
    if exists:
        return
    db.add(ProductVariant(product_id=product.id, name=name, sku=f"{product.sku}-{name[:3].upper()}", price_paise=price, wholesale_price_paise=wholesale, moq=moq, stock_status="in_stock"))


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_reference_data(db)
        categories = {c.slug: c for c in db.query(Category).all()}

        get_or_create_user(db, "admin@minuteway.dev", "Platform Admin", "admin", "9000000000")
        buyer = get_or_create_user(db, "buyer@minuteway.dev", "Demo Buyer", "customer", "9000000001")
        developer = get_or_create_user(db, "dev@minuteway.dev", "Demo Developer", "developer", "9000000009")

        weave_user = get_or_create_user(db, "weave@minuteway.dev", "Weave Craft Owner", "seller", "9000000002")
        weave = get_or_create_seller(db, weave_user, slug="weave-craft", business_name="Weave Craft", owner_name="Weave Craft Owner", seller_type="manufacturer", description="Handloom sarees, dupattas and stoles woven by a family-run unit in Hyderabad.", city="Hyderabad", state="Telangana", pincode="500001", address="12, Handloom Nagar", phone="9000000002", whatsapp_number="919000000002", website_url="https://example.com/weave-craft", gstin="36ABCDE1234F1Z5", pan="ABCDE1234F", year_established=1998, employees=24, verification_status="verified", status="active", notification_email="weave@minuteway.dev", lat=17.3850, lng=78.4867)
        clay_user = get_or_create_user(db, "clay@minuteway.dev", "Clay & Co Owner", "seller", "9000000003")
        clay = get_or_create_seller(db, clay_user, slug="clay-and-co", business_name="Clay & Co", owner_name="Clay & Co Owner", seller_type="artisan", description="Small-batch terracotta and ceramic tableware from Jaipur.", city="Jaipur", state="Rajasthan", pincode="302001", address="44, Potter Lane", phone="9000000003", whatsapp_number="919000000003", website_url="https://example.com/clay-and-co", pan="FGHIJ5678K", year_established=2016, employees=8, verification_status="verified", status="active", notification_email="clay@minuteway.dev", lat=26.9124, lng=75.7873)
        pack_user = get_or_create_user(db, "pack@minuteway.dev", "FreshPack Owner", "seller", "9000000004")
        pack = get_or_create_seller(db, pack_user, slug="freshpack", business_name="FreshPack Supplies", owner_name="FreshPack Owner", seller_type="wholesale_supplier", description="Food-grade kraft boxes, paper bags and labels for small brands.", city="Pune", state="Maharashtra", pincode="411001", address="7, Industrial Estate", phone="9000000004", whatsapp_number="919000000004", website_url="https://example.com/freshpack", gstin="27KLMNO9012P1Z3", year_established=2012, employees=16, verification_status="pending", status="active", notification_email="pack@minuteway.dev", lat=18.5204, lng=73.8567)
        retail_user = get_or_create_user(db, "retail@minuteway.dev", "Urban Retail Owner", "seller", "9000000005")
        retail = get_or_create_seller(db, retail_user, slug="urban-retail", business_name="Urban Retail", owner_name="Urban Retail Owner", seller_type="retail_shop", description="Everyday apparel and accessories for urban buyers.", city="Bengaluru", state="Karnataka", pincode="560001", address="88, Market Road", phone="9000000005", whatsapp_number="919000000005", year_established=2021, employees=5, verification_status="unverified", status="active", notification_email="retail@minuteway.dev", lat=12.9716, lng=77.5946)

        products = [
            (weave, "apparel-textiles", dict(name="Handloom Cotton Saree", slug="handloom-cotton-saree", sku="WC-SAREE-01", description="Soft handloom cotton saree with a traditional border. Available in three colourways. Wholesale pricing applies at 10 pieces.", product_type="both", price_paise=250000, wholesale_price_paise=210000, moq=10, unit="piece", stock_status="in_stock", city="Hyderabad", gst_rate=5, hsn_code="5208", lead_time_days=7, payment_terms="50% advance, balance before dispatch", sample_available=True, sample_price_paise=25000, warranty_policy="6-month manufacturing warranty", return_policy="7-day replacement on damage", delivery_cities="All India", packaging_details="Individual poly bag, 10 per carton", price_breaks=[{"min_qty": 50, "price_paise": 200000}, {"min_qty": 200, "price_paise": 190000}], status="active", is_featured=True)),
            (weave, "apparel-textiles", dict(name="Cotton Dupatta", slug="cotton-dupatta", sku="WC-DUP-02", description="Lightweight cotton dupatta with hand-finished edges.", product_type="both", price_paise=80000, wholesale_price_paise=65000, moq=20, unit="piece", stock_status="in_stock", city="Hyderabad", gst_rate=5, hsn_code="6214", lead_time_days=5, payment_terms="50% advance, balance before dispatch", sample_available=True, sample_price_paise=10000, warranty_policy="6-month manufacturing warranty", return_policy="7-day replacement on damage", delivery_cities="All India", packaging_details="Individual poly bag, 20 per carton", price_breaks=[{"min_qty": 100, "price_paise": 60000}], status="active", is_featured=False)),
            (weave, "handicrafts-artisan", dict(name="Linen Stole", slug="linen-stole", sku="WC-STOLE-03", description="Breathable linen stole, naturally dyed in small batches.", product_type="retail", price_paise=120000, wholesale_price_paise=None, moq=1, unit="piece", stock_status="in_stock", city="Hyderabad", gst_rate=5, hsn_code="6214", lead_time_days=4, payment_terms="100% advance", sample_available=True, sample_price_paise=15000, warranty_policy="6-month manufacturing warranty", return_policy="7-day replacement on damage", delivery_cities="All India", packaging_details="Gift box", price_breaks=[], status="active", is_featured=True)),
            (clay, "home-kitchen", dict(name="Terracotta Vase", slug="terracotta-vase", sku="CC-VASE-01", description="Hand-thrown terracotta vase with a matte finish. Each piece is slightly unique.", product_type="retail", price_paise=120000, wholesale_price_paise=None, moq=1, unit="piece", stock_status="in_stock", city="Jaipur", gst_rate=12, hsn_code="6913", lead_time_days=10, payment_terms="50% advance, balance on dispatch", sample_available=True, sample_price_paise=30000, warranty_policy="Breakage replacement", return_policy="7-day replacement on damage", delivery_cities="All India", packaging_details="Bubble wrap and double carton", price_breaks=[{"min_qty": 10, "price_paise": 110000}], status="active", is_featured=True)),
            (clay, "home-kitchen", dict(name="Ceramic Dinner Set", slug="ceramic-dinner-set", sku="CC-DIN-02", description="Six-piece glazed ceramic dinner set. Food-safe and dishwasher-safe.", product_type="both", price_paise=350000, wholesale_price_paise=295000, moq=4, unit="set", stock_status="in_stock", city="Jaipur", gst_rate=12, hsn_code="6912", lead_time_days=12, payment_terms="40% advance, balance before dispatch", sample_available=False, sample_price_paise=None, warranty_policy="Transit breakage replacement", return_policy="7-day replacement on damage", delivery_cities="All India", packaging_details="6-piece foam-lined carton", price_breaks=[{"min_qty": 20, "price_paise": 285000}], status="active", is_featured=False)),
            (pack, "packaging-printing", dict(name="Kraft Food Boxes", slug="kraft-food-boxes", sku="FP-BOX-01", description="Grease-resistant kraft boxes for bakery and cloud kitchens. Custom printing available at higher MOQ.", product_type="wholesale", price_paise=4500, wholesale_price_paise=3800, moq=100, unit="piece", stock_status="in_stock", city="Pune", gst_rate=18, hsn_code="4819", lead_time_days=7, payment_terms="50% advance, balance before dispatch", sample_available=True, sample_price_paise=50000, warranty_policy="Manufacturing defect replacement", return_policy="Replace damaged cartons", delivery_cities="All India", packaging_details="Shrink-wrapped bundles of 100", price_breaks=[{"min_qty": 1000, "price_paise": 3600}, {"min_qty": 5000, "price_paise": 3400}], status="active", is_featured=True)),
            (pack, "packaging-printing", dict(name="Paper Carry Bags", slug="paper-carry-bags", sku="FP-BAG-02", description="Recyclable paper carry bags with twisted handles.", product_type="wholesale", price_paise=1200, wholesale_price_paise=950, moq=500, unit="piece", stock_status="in_stock", city="Pune", gst_rate=18, hsn_code="4819", lead_time_days=5, payment_terms="50% advance, balance before dispatch", sample_available=True, sample_price_paise=20000, warranty_policy="Manufacturing defect replacement", return_policy="Replace damaged bundles", delivery_cities="All India", packaging_details="Carton of 500", price_breaks=[{"min_qty": 5000, "price_paise": 900}], status="active", is_featured=False)),
            (retail, "apparel-textiles", dict(name="Cotton Kurta", slug="cotton-kurta", sku="UR-KURTA-01", description="Everyday straight-cut cotton kurta.", product_type="retail", price_paise=99900, wholesale_price_paise=None, moq=1, unit="piece", stock_status="in_stock", city="Bengaluru", gst_rate=5, hsn_code="6205", lead_time_days=3, payment_terms="100% advance", sample_available=False, sample_price_paise=None, warranty_policy="", return_policy="7-day return if unused", delivery_cities="Karnataka, Tamil Nadu", packaging_details="Individual poly bag", price_breaks=[], status="active", is_featured=False)),
        ]
        created = []
        for index, (seller, category_slug, values) in enumerate(products):
            product = get_or_create_product(db, seller, categories.get(category_slug), **values)
            add_image(db, product, index)
            created.append(product)

        add_variant(db, created[0], "Indigo", 250000, 210000, 10)
        add_variant(db, created[0], "Rust", 260000, 220000, 10)
        add_variant(db, created[0], "Ivory", 250000, 210000, 10)
        add_variant(db, created[3], "Small", 90000, None, 1)
        add_variant(db, created[3], "Large", 150000, None, 1)
        add_variant(db, created[5], "500 ml", 4500, 3800, 100)
        add_variant(db, created[5], "750 ml", 5500, 4600, 100)

        catalogue = db.query(Catalogue).filter(Catalogue.seller_id == weave.id, Catalogue.name == "Festive Weaves").first()
        if not catalogue:
            catalogue = Catalogue(seller_id=weave.id, name="Festive Weaves", slug="festive-weaves", description="Handloom pieces for festive retail and gifting.", is_public=True)
            db.add(catalogue)
            db.flush()
            for index, product in enumerate(created[:3]):
                db.add(CatalogueItem(catalogue_id=catalogue.id, product_id=product.id, sort_order=index))

        weave_site = get_or_create_website(
            db,
            weave,
            name="Weave Craft Studio",
            slug="weave-craft-studio",
            description="Handloom sarees, dupattas and stoles woven by a family-run unit in Hyderabad.",
            mode="minuteway",
            status="published",
            accept_orders=True,
            require_login=True,
            checkout_url="",
            checkout_label="Buy on Weave Craft Studio",
            show_reviews=True,
            contact_phone=weave.phone,
            contact_email="weave@minuteway.dev",
            theme={"primary_color": "#143c6b", "accent_color": "#f26522", "background_color": "#f4f4f4"},
            seo={"title": "Weave Craft Studio · Handloom textiles", "description": "Browse handloom sarees and stoles from Weave Craft on MinuteWay."},
            homepage={
                "headline": "Handloom textiles, woven slowly",
                "subheadline": "Sarees, dupattas and stoles from a family-run unit in Hyderabad.",
                "about": "We have been weaving small batches since 1998. Every piece is finished by hand, and wholesale buyers can ask for custom colourways.",
                "show_products": True,
                "cta_label": "Ask for wholesale rates",
            },
            published_at=__import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        )
        get_or_create_website(
            db,
            clay,
            name="Clay & Co",
            slug="clay-and-co",
            description="Small-batch terracotta and ceramic tableware from Jaipur.",
            mode="minuteway",
            status="published",
            accept_orders=True,
            checkout_url="",
            contact_phone=clay.phone,
            contact_email="clay@minuteway.dev",
            theme={"primary_color": "#9a3412", "accent_color": "#f59e0b", "background_color": "#fffbf5"},
            seo={"title": "Clay & Co · Handmade tableware", "description": "Hand-thrown terracotta and ceramic tableware from Jaipur."},
            homepage={
                "headline": "Everyday ceramics with a handmade finish",
                "subheadline": "Small-batch terracotta and ceramic tableware from Jaipur.",
                "about": "Clay & Co is a studio of eight potters making durable, food-safe tableware in small batches.",
                "show_products": True,
                "cta_label": "Enquire about a set",
            },
            published_at=__import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        )

        app = db.query(App).filter(App.slug == "route-planner").first()
        if not app:
            app = App(developer_user_id=developer.id, slug="route-planner", name="Route Planner", tagline="Plan delivery routes for confirmed enquiries", description="A reference integration that reads catalogues and enquiry locations to suggest delivery routes. It never receives payment data.", category="Logistics", website_url="https://example.com/route-planner", status="approved", scopes=["catalogue:read", "enquiries:read", "profile:read"], install_count=0)
            db.add(app)
            db.flush()
            db.add(OAuthClient(app_id=app.id, client_id="mwc_demo_route_planner", client_secret_hash=hashlib.sha256(b"demo-secret").hexdigest(), redirect_uris=["https://example.com/oauth/callback"], scopes=app.scopes))

        extra_apps = [
            ("review-booster", "Review Booster", "Collect verified buyer reviews after every order", "Review Booster sends a review request after fulfilment, verifies the order token and publishes approved reviews on the seller website.", "Marketing", ["orders:read", "reviews:write", "profile:read"]),
            ("whatsapp-catalog", "WhatsApp Catalogue Sync", "Sync products and checkout links to WhatsApp", "Keeps a WhatsApp catalogue in sync with the seller website so buyers can browse and open the same checkout link from chat.", "Sales", ["catalogue:read", "profile:read"]),
            ("gst-invoice", "GST Invoice Desk", "Generate GST invoices for website orders", "Creates GST-ready invoices from website orders with HSN codes, tax rates and seller details.", "Finance", ["orders:read", "profile:read"]),
            ("delivery-tracker", "Delivery Tracker", "Share tracking updates with buyers", "Adds tracking milestones to website orders and sends buyers a status page link.", "Logistics", ["orders:read", "orders:write"]),
            ("loyalty-points", "Loyalty Points", "Reward repeat buyers on your website", "Gives buyers points for completed orders and lets them redeem points on the next purchase.", "Marketing", ["orders:read", "customers:read"]),
        ]
        for slug, name, tagline, description, category, scopes in extra_apps:
            existing = db.query(App).filter(App.slug == slug).first()
            if not existing:
                db.add(
                    App(
                        developer_user_id=developer.id,
                        slug=slug,
                        name=name,
                        tagline=tagline,
                        description=description,
                        category=category,
                        website_url=f"https://example.com/{slug}",
                        status="approved",
                        scopes=scopes,
                        install_count=0,
                    )
                )
        db.flush()

        for slug in ("route-planner", "review-booster", "whatsapp-catalog"):
            install_app = db.query(App).filter(App.slug == slug).first()
            if not install_app:
                continue
            installation = (
                db.query(AppInstallation)
                .filter(AppInstallation.app_id == install_app.id, AppInstallation.seller_id == weave.id)
                .first()
            )
            if not installation:
                db.add(
                    AppInstallation(
                        app_id=install_app.id,
                        seller_id=weave.id,
                        status="active",
                        scopes=install_app.scopes,
                    )
                )
                install_app.install_count += 1

        demo_reviews = [
            ("Priya Menon", 5, "Beautiful weaving", "Ordered 25 sarees for a festive collection. Colours matched the samples and dispatch was on time.", True, 12),
            ("Rahul Shah", 5, "Reliable wholesale partner", "The team confirmed GST invoice and payment terms quickly. Packaging was neat and the stock was exactly as described.", True, 24),
            ("Anita Rao", 4, "Good quality, slight delay", "Fabric quality is excellent. Delivery took two days longer than promised, but the seller kept me updated.", True, 40),
            ("Kiran Kumar", 5, "Sample helped a lot", "Received a sample before the bulk order. The checkout link on their website made payment simple.", False, 55),
        ]
        for name, rating, title, body, verified, days_ago in demo_reviews:
            exists = (
                db.query(SiteReview)
                .filter(SiteReview.website_id == weave_site.id, SiteReview.customer_name == name)
                .first()
            )
            if not exists:
                db.add(
                    SiteReview(
                        website_id=weave_site.id,
                        seller_id=weave.id,
                        customer_name=name,
                        rating=rating,
                        title=title,
                        body=body,
                        is_verified=verified,
                        status="published",
                        created_at=datetime.now(timezone.utc) - timedelta(days=days_ago),
                    )
                )

        demo_orders = [
            ("MW-DEMO-001", "delivered", "paid", created[0], 1, 4, 3),
            ("MW-DEMO-002", "confirmed", "cod_pending", created[1], 2, 2, None),
            ("MW-DEMO-003", "cancelled", "refunded", created[2], 1, 1, None),
        ]
        for number, status, payment_status, product, quantity, days_ago, delivered_days_ago in demo_orders:
            exists = db.query(Order).filter(Order.number == number).first()
            if exists:
                continue
            placed_at = datetime.now(timezone.utc) - timedelta(days=days_ago)
            total = product.price_paise * quantity
            order = Order(
                number=number,
                public_token=f"demo-{number.lower()}",
                seller_id=weave.id,
                website_id=weave_site.id,
                customer_user_id=buyer.id,
                status=status,
                payment_status=payment_status,
                payment_method="cod" if payment_status == "cod_pending" else "online",
                customer_name=buyer.name,
                customer_email=buyer.email,
                customer_phone=buyer.phone,
                shipping_address="18 Lake View Road",
                shipping_city="Hyderabad",
                shipping_state="Telangana",
                shipping_pincode="500081",
                subtotal_paise=total,
                total_paise=total,
                source="website",
                placed_at=placed_at,
                cancelled_at=placed_at + timedelta(days=1) if status == "cancelled" else None,
                delivered_at=placed_at + timedelta(days=delivered_days_ago) if delivered_days_ago else None,
            )
            db.add(order)
            db.flush()
            db.add(
                OrderItem(
                    order_id=order.id,
                    product_id=product.id,
                    product_name=product.name,
                    sku=product.sku,
                    unit=product.unit,
                    quantity=quantity,
                    unit_price_paise=product.price_paise,
                    line_total_paise=total,
                )
            )
            db.add(
                OrderEvent(
                    order_id=order.id,
                    event_type="order.placed",
                    actor_role="customer",
                    note=f"Order placed on {weave_site.name}",
                    created_at=placed_at,
                )
            )
            if status == "cancelled":
                db.add(
                    OrderEvent(
                        order_id=order.id,
                        event_type="order.cancelled",
                        actor_role="customer",
                        note="Customer cancelled before dispatch",
                        created_at=placed_at + timedelta(days=1),
                    )
                )

        if db.query(SiteVisit).filter(SiteVisit.website_id == weave_site.id).count() == 0:
            now = datetime.now(timezone.utc)
            for index in range(24):
                db.add(
                    SiteVisit(
                        website_id=weave_site.id,
                        seller_id=weave.id,
                        user_id=buyer.id if index % 4 == 0 else None,
                        visitor_id=f"demo-visitor-{index % 8}",
                        event="view",
                        path="/site/weave-craft-studio",
                        created_at=now - timedelta(days=index % 10, hours=index),
                    )
                )
            for index in range(6):
                product = created[index % 3]
                db.add(
                    SiteVisit(
                        website_id=weave_site.id,
                        seller_id=weave.id,
                        user_id=buyer.id if index % 2 == 0 else None,
                        visitor_id=f"demo-visitor-{index % 5}",
                        event="product_view",
                        path=f"/site/weave-craft-studio?product={product.slug}",
                        product_id=product.id,
                        created_at=now - timedelta(days=index % 6, hours=index + 2),
                    )
                )
            for index in range(3):
                db.add(
                    SiteVisit(
                        website_id=weave_site.id,
                        seller_id=weave.id,
                        user_id=buyer.id,
                        visitor_id=f"demo-visitor-{index}",
                        event="checkout_start",
                        path="/site/weave-craft-studio/checkout",
                        created_at=now - timedelta(days=index, hours=index + 4),
                    )
                )

        db.commit()
        print("Demo data ready.")
        print("Demo accounts created or verified. Use locally configured credentials.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
