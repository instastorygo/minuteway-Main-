import re
from datetime import datetime
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.constants import (
    APP_CATEGORIES,
    APP_CATEGORY_ALIASES,
    APP_PRICING_MODELS,
    APP_SCOPES,
    APP_SLOTS,
    ENQUIRY_TYPES,
    INTEGRATION_LEAD_STATUSES,
    INVENTORY_REASONS,
    ORDER_STATUSES,
    PAYMENT_METHODS,
    PAYMENT_STATUSES,
    PRODUCT_TYPES,
    SELLER_TYPES,
    SELLER_WEBSITE_MODES,
    STOCK_STATUSES,
    WEBSITE_RESERVED_SLUGS,
    WHATSAPP_MODES,
    canonical_seller_type,
)

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int


class MessageOut(BaseModel):
    message: str


def _normalize_app_category(value: str) -> str:
    key = value.strip().lower().replace(" ", "-").replace("_", "-")
    return APP_CATEGORY_ALIASES.get(key, key)


def _http_url(value: str) -> str:
    value = (value or "").strip()
    if value and not value.startswith(("http://", "https://")):
        raise ValueError("URL must start with http:// or https://")
    return value


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(default="", max_length=20)
    role: Literal["customer", "seller"] = "customer"
    business_name: str = Field(default="", max_length=160)
    seller_type: str = "retail_shop"
    city: str = Field(default="", max_length=80)

    @field_validator("seller_type")
    @classmethod
    def valid_seller_type(cls, value: str) -> str:
        value = canonical_seller_type(value)
        if value not in SELLER_TYPES:
            raise ValueError(f"seller_type must be one of {SELLER_TYPES}")
        return value


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(ORMModel):
    id: str
    email: EmailStr
    name: str
    phone: str
    role: str
    is_active: bool
    created_at: datetime


class AuthOut(BaseModel):
    user: UserOut
    csrf_token: str


class UpdateMeIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=20)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class SellerCreateIn(BaseModel):
    business_name: str = Field(min_length=2, max_length=160)
    seller_type: str = "retail_shop"
    description: str = Field(default="", max_length=5000)
    city: str = Field(min_length=1, max_length=80)
    state: str = Field(default="", max_length=80)
    pincode: str = Field(default="", max_length=10)
    address: str = Field(default="", max_length=300)
    phone: str = Field(default="", max_length=20)
    whatsapp_number: str = Field(default="", max_length=20)
    website_url: str = Field(default="", max_length=300)
    gstin: str = Field(default="", max_length=15)
    pan: str = Field(default="", max_length=10)
    year_established: int | None = Field(default=None, ge=1900, le=2100)
    employees: int | None = Field(default=None, ge=0, le=1_000_000)
    lat: float | None = None
    lng: float | None = None

    @field_validator("seller_type")
    @classmethod
    def valid_seller_type(cls, value: str) -> str:
        value = canonical_seller_type(value)
        if value not in SELLER_TYPES:
            raise ValueError(f"seller_type must be one of {SELLER_TYPES}")
        return value

    @field_validator("website_url")
    @classmethod
    def valid_website(cls, value: str) -> str:
        return _http_url(value)


class SellerUpdateIn(BaseModel):
    business_name: str | None = Field(default=None, min_length=2, max_length=160)
    seller_type: str | None = None
    description: str | None = Field(default=None, max_length=5000)
    city: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    pincode: str | None = Field(default=None, max_length=10)
    address: str | None = Field(default=None, max_length=300)
    phone: str | None = Field(default=None, max_length=20)
    whatsapp_number: str | None = Field(default=None, max_length=20)
    website_url: str | None = Field(default=None, max_length=300)
    gstin: str | None = Field(default=None, max_length=15)
    pan: str | None = Field(default=None, max_length=10)
    year_established: int | None = Field(default=None, ge=1900, le=2100)
    employees: int | None = Field(default=None, ge=0, le=1_000_000)
    lat: float | None = None
    lng: float | None = None
    notification_email: str | None = Field(default=None, max_length=255)
    notify_email: bool | None = None
    notify_whatsapp: bool | None = None

    @field_validator("seller_type")
    @classmethod
    def valid_seller_type(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = canonical_seller_type(value)
        if value not in SELLER_TYPES:
            raise ValueError(f"seller_type must be one of {SELLER_TYPES}")
        return value

    @field_validator("website_url")
    @classmethod
    def valid_website(cls, value: str | None) -> str | None:
        return _http_url(value or "") if value is not None else None


class SellerCard(ORMModel):
    id: str
    slug: str
    business_name: str
    owner_name: str
    seller_type: str
    city: str
    state: str
    logo_path: str
    verification_status: str
    response_rate: float
    total_enquiries: int
    year_established: int | None
    plan: str = "free"
    is_sponsored: bool = False
    sponsored_until: datetime | None = None
    created_at: datetime


class SellerOut(SellerCard):
    description: str
    pincode: str
    address: str
    phone: str
    whatsapp_number: str
    website_url: str
    banner_path: str
    gstin: str
    pan: str
    employees: int | None
    avg_response_minutes: float
    status: str
    lat: float | None
    lng: float | None


class SellerPrivateOut(SellerOut):
    notification_email: str
    notify_email: bool
    notify_whatsapp: bool


class WebsiteTheme(BaseModel):
    primary_color: str = Field(default="#143c6b", pattern=r"^#[0-9a-fA-F]{6}$")
    accent_color: str = Field(default="#f26522", pattern=r"^#[0-9a-fA-F]{6}$")
    background_color: str = Field(default="#f4f4f4", pattern=r"^#[0-9a-fA-F]{6}$")


class WebsiteHomepage(BaseModel):
    headline: str = Field(default="", max_length=160)
    subheadline: str = Field(default="", max_length=300)
    about: str = Field(default="", max_length=2000)
    show_products: bool = True
    cta_label: str = Field(default="Send an enquiry", max_length=40)


class WebsiteSeo(BaseModel):
    title: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=300)


class SellerWebsiteOut(ORMModel):
    id: str
    seller_id: str
    name: str
    slug: str
    description: str
    mode: str
    external_url: str
    checkout_url: str = ""
    checkout_label: str = "Buy on seller website"
    status: str
    accept_orders: bool = True
    require_login: bool = True
    show_reviews: bool = True
    logo_path: str
    banner_path: str
    contact_phone: str
    contact_email: str
    theme: dict
    seo: dict
    homepage: dict
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime


class SellerWebsiteCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(min_length=3, max_length=40)
    description: str = Field(default="", max_length=2000)
    mode: Literal["minuteway", "external"] = "minuteway"
    accept_orders: bool = True
    require_login: bool = True
    external_url: str = Field(default="", max_length=400)
    checkout_url: str = Field(default="", max_length=400)
    checkout_label: str = Field(default="Buy on seller website", max_length=60)
    show_reviews: bool = True
    contact_phone: str = Field(default="", max_length=20)
    contact_email: str = Field(default="", max_length=255)
    theme: WebsiteTheme = Field(default_factory=WebsiteTheme)
    seo: WebsiteSeo = Field(default_factory=WebsiteSeo)
    homepage: WebsiteHomepage = Field(default_factory=WebsiteHomepage)

    @field_validator("slug")
    @classmethod
    def valid_slug(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])", value):
            raise ValueError("Use 3-40 lowercase letters, numbers or hyphens")
        if value in WEBSITE_RESERVED_SLUGS:
            raise ValueError("This URL is reserved")
        return value

    @field_validator("external_url")
    @classmethod
    def valid_external_url(cls, value: str) -> str:
        return _http_url(value)

    @field_validator("checkout_url")
    @classmethod
    def valid_checkout_url(cls, value: str) -> str:
        return _http_url(value)

    @field_validator("contact_email")
    @classmethod
    def valid_contact_email(cls, value: str) -> str:
        value = value.strip().lower()
        if value and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid contact email")
        return value


class SellerWebsiteUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    slug: str | None = Field(default=None, min_length=3, max_length=40)
    description: str | None = Field(default=None, max_length=2000)
    mode: Literal["minuteway", "external"] | None = None
    accept_orders: bool | None = None
    require_login: bool | None = None
    external_url: str | None = Field(default=None, max_length=400)
    checkout_url: str | None = Field(default=None, max_length=400)
    checkout_label: str | None = Field(default=None, max_length=60)
    show_reviews: bool | None = None
    contact_phone: str | None = Field(default=None, max_length=20)
    contact_email: str | None = Field(default=None, max_length=255)
    theme: WebsiteTheme | None = None
    seo: WebsiteSeo | None = None
    homepage: WebsiteHomepage | None = None

    @field_validator("slug")
    @classmethod
    def valid_slug(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip().lower()
        if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])", value):
            raise ValueError("Use 3-40 lowercase letters, numbers or hyphens")
        if value in WEBSITE_RESERVED_SLUGS:
            raise ValueError("This URL is reserved")
        return value

    @field_validator("external_url")
    @classmethod
    def valid_external_url(cls, value: str | None) -> str | None:
        return _http_url(value or "") if value is not None else None

    @field_validator("checkout_url")
    @classmethod
    def valid_checkout_url(cls, value: str | None) -> str | None:
        return _http_url(value or "") if value is not None else None

    @field_validator("contact_email")
    @classmethod
    def valid_contact_email(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip().lower()
        if value and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid contact email")
        return value


class PublicWebsiteProduct(BaseModel):
    id: str
    name: str
    slug: str
    sku: str = ""
    description: str
    price_paise: int
    wholesale_price_paise: int | None
    moq: int
    unit: str
    product_type: str
    stock_status: str
    track_inventory: bool = False
    stock_quantity: int = 0
    image_path: str = ""
    category_name: str = ""
    trust_id: str = ""
    warranty_policy: str = ""


class SiteReviewOut(ORMModel):
    id: str
    customer_name: str
    rating: int
    title: str
    body: str
    is_verified: bool
    created_at: datetime


class SiteReviewSummary(BaseModel):
    count: int = 0
    average: float = 0
    five_star: int = 0
    verified: int = 0


class SiteReviewCreateIn(BaseModel):
    customer_name: str = Field(min_length=2, max_length=120)
    rating: int = Field(ge=1, le=5)
    title: str = Field(default="", max_length=160)
    body: str = Field(default="", max_length=2000)
    order_token: str = Field(default="", max_length=48)


class SiteSafetyCheck(BaseModel):
    key: str
    label: str
    status: str
    detail: str
    points: int


class SiteSafetyOut(BaseModel):
    score: int
    level: str
    checks: list[SiteSafetyCheck] = Field(default_factory=list)


class WebsiteExtensionOut(BaseModel):
    app_slug: str
    app_name: str
    category: str
    slot: str
    kind: str
    title: str = ""
    body: str = ""
    config: dict = Field(default_factory=dict)


class PublicWebsiteOut(BaseModel):
    website: SellerWebsiteOut
    seller: SellerOut
    products: list[PublicWebsiteProduct] = Field(default_factory=list)
    whatsapp_url: str = ""
    reviews: list[SiteReviewOut] = Field(default_factory=list)
    review_summary: SiteReviewSummary = Field(default_factory=SiteReviewSummary)
    safety: SiteSafetyOut = Field(default_factory=lambda: SiteSafetyOut(score=0, level="basic"))
    installed_apps: list[str] = Field(default_factory=list)
    extensions: list[WebsiteExtensionOut] = Field(default_factory=list)
    trust_badge: dict = Field(default_factory=dict)


class SellerSiteSafetyOut(BaseModel):
    safety: SiteSafetyOut
    review_summary: SiteReviewSummary
    reviews: list[SiteReviewOut] = Field(default_factory=list)


class PublicSiteReviewsOut(BaseModel):
    reviews: list[SiteReviewOut] = Field(default_factory=list)
    summary: SiteReviewSummary = Field(default_factory=SiteReviewSummary)


class SiteVisitIn(BaseModel):
    visitor_id: str = Field(min_length=6, max_length=48)
    event: Literal["view", "product_view", "checkout_start"] = "view"
    path: str = Field(default="", max_length=300)
    product_id: str | None = Field(default=None, max_length=36)
    referrer: str = Field(default="", max_length=400)


class SiteAnalyticsOrder(BaseModel):
    id: str
    number: str
    customer_name: str
    customer_email: str
    customer_phone: str
    status: str
    payment_status: str
    total_paise: int
    placed_at: datetime
    cancelled_at: datetime | None = None


class SiteAnalyticsProduct(BaseModel):
    product_id: str
    name: str
    views: int


class SiteAnalyticsDay(BaseModel):
    date: str
    visits: int
    orders: int


class SellerWebsiteAnalyticsOut(BaseModel):
    days: int
    visits: int = 0
    unique_visitors: int = 0
    product_views: int = 0
    checkout_starts: int = 0
    orders: int = 0
    cancelled: int = 0
    returned: int = 0
    revenue_paise: int = 0
    conversion_rate: float = 0
    recent_orders: list[SiteAnalyticsOrder] = Field(default_factory=list)
    recent_cancelled: list[SiteAnalyticsOrder] = Field(default_factory=list)
    top_products: list[SiteAnalyticsProduct] = Field(default_factory=list)
    daily: list[SiteAnalyticsDay] = Field(default_factory=list)


class CategoryOut(ORMModel):
    id: str
    name: str
    slug: str
    description: str
    icon: str
    parent_id: str | None
    sort_order: int
    is_active: bool = True


class CategoryCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=300)
    icon: str = Field(default="", max_length=20)
    parent_id: str | None = None
    sort_order: int = Field(default=0, ge=0, le=100000)


class CategoryUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=300)
    icon: str | None = Field(default=None, max_length=20)
    parent_id: str | None = None
    sort_order: int | None = Field(default=None, ge=0, le=100000)
    is_active: bool | None = None


class VariantIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    sku: str = Field(default="", max_length=60)
    price_paise: int = Field(ge=0)
    wholesale_price_paise: int | None = Field(default=None, ge=0)
    moq: int = Field(default=1, ge=1)
    stock_status: str = "in_stock"

    @field_validator("stock_status")
    @classmethod
    def valid_stock(cls, value: str) -> str:
        if value not in STOCK_STATUSES:
            raise ValueError(f"stock_status must be one of {STOCK_STATUSES}")
        return value


class VariantOut(ORMModel):
    id: str
    name: str
    sku: str
    price_paise: int
    wholesale_price_paise: int | None
    moq: int
    stock_status: str


class ProductImageOut(ORMModel):
    id: str
    path: str
    alt: str
    sort_order: int


class PriceBreakIn(BaseModel):
    min_qty: int = Field(ge=1)
    price_paise: int = Field(ge=0)


class PriceBreakOut(PriceBreakIn):
    pass


class ProductCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    category_id: str | None = None
    sku: str = Field(default="", max_length=60)
    description: str = Field(default="", max_length=10000)
    product_type: str = "retail"
    price_paise: int = Field(ge=0)
    wholesale_price_paise: int | None = Field(default=None, ge=0)
    moq: int = Field(default=1, ge=1)
    unit: str = Field(default="piece", max_length=30)
    stock_status: str = "in_stock"
    track_inventory: bool = False
    stock_quantity: int = Field(default=0, ge=0)
    city: str = Field(default="", max_length=80)
    gst_rate: float = Field(default=0, ge=0, le=100)
    hsn_code: str = Field(default="", max_length=20)
    lead_time_days: int = Field(default=0, ge=0, le=3650)
    payment_terms: str = Field(default="", max_length=200)
    sample_available: bool = False
    sample_price_paise: int | None = Field(default=None, ge=0)
    warranty_policy: str = Field(default="", max_length=300)
    return_policy: str = Field(default="", max_length=300)
    delivery_cities: str = Field(default="", max_length=300)
    packaging_details: str = Field(default="", max_length=300)
    price_breaks: list[PriceBreakIn] = Field(default_factory=list)
    status: Literal["draft", "active"] = "active"
    is_featured: bool = False
    variants: list[VariantIn] = Field(default_factory=list)

    @field_validator("product_type")
    @classmethod
    def valid_type(cls, value: str) -> str:
        if value not in PRODUCT_TYPES:
            raise ValueError(f"product_type must be one of {PRODUCT_TYPES}")
        return value

    @field_validator("stock_status")
    @classmethod
    def valid_stock(cls, value: str) -> str:
        if value not in STOCK_STATUSES:
            raise ValueError(f"stock_status must be one of {STOCK_STATUSES}")
        return value


class ProductUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=180)
    category_id: str | None = None
    sku: str | None = Field(default=None, max_length=60)
    description: str | None = Field(default=None, max_length=10000)
    product_type: str | None = None
    price_paise: int | None = Field(default=None, ge=0)
    wholesale_price_paise: int | None = Field(default=None, ge=0)
    moq: int | None = Field(default=None, ge=1)
    unit: str | None = Field(default=None, max_length=30)
    stock_status: str | None = None
    track_inventory: bool | None = None
    stock_quantity: int | None = Field(default=None, ge=0)
    city: str | None = Field(default=None, max_length=80)
    gst_rate: float | None = Field(default=None, ge=0, le=100)
    hsn_code: str | None = Field(default=None, max_length=20)
    lead_time_days: int | None = Field(default=None, ge=0, le=3650)
    payment_terms: str | None = Field(default=None, max_length=200)
    sample_available: bool | None = None
    sample_price_paise: int | None = Field(default=None, ge=0)
    warranty_policy: str | None = Field(default=None, max_length=300)
    return_policy: str | None = Field(default=None, max_length=300)
    delivery_cities: str | None = Field(default=None, max_length=300)
    packaging_details: str | None = Field(default=None, max_length=300)
    price_breaks: list[PriceBreakIn] | None = None
    status: Literal["draft", "active", "archived"] | None = None
    is_featured: bool | None = None

    @field_validator("product_type")
    @classmethod
    def valid_type(cls, value: str | None) -> str | None:
        if value is not None and value not in PRODUCT_TYPES:
            raise ValueError(f"product_type must be one of {PRODUCT_TYPES}")
        return value

    @field_validator("stock_status")
    @classmethod
    def valid_stock(cls, value: str | None) -> str | None:
        if value is not None and value not in STOCK_STATUSES:
            raise ValueError(f"stock_status must be one of {STOCK_STATUSES}")
        return value


class ProductOut(ORMModel):
    id: str
    seller_id: str
    category_id: str | None
    name: str
    slug: str
    sku: str
    description: str
    product_type: str
    price_paise: int
    wholesale_price_paise: int | None
    moq: int
    unit: str
    stock_status: str
    track_inventory: bool
    stock_quantity: int
    city: str
    gst_rate: float = 0
    hsn_code: str = ""
    lead_time_days: int = 0
    payment_terms: str = ""
    sample_available: bool = False
    sample_price_paise: int | None = None
    warranty_policy: str = ""
    return_policy: str = ""
    delivery_cities: str = ""
    packaging_details: str = ""
    price_breaks: list[PriceBreakOut] = Field(default_factory=list)
    status: str
    is_featured: bool
    is_sponsored: bool = False
    sponsored_until: datetime | None = None
    view_count: int
    created_at: datetime
    website_slug: str = ""
    website_name: str = ""
    trust_id: str = ""
    seller_whatsapp: str = ""
    checkout_mode: str = "enquiry"
    checkout_label: str = "Send enquiry"
    checkout_available: bool = False
    images: list[ProductImageOut] = Field(default_factory=list)
    variants: list[VariantOut] = Field(default_factory=list)
    seller: SellerCard | None = None
    category: CategoryOut | None = None


class CatalogueCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=5000)
    is_public: bool = True
    product_ids: list[str] = Field(default_factory=list)


class CatalogueUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=5000)
    is_public: bool | None = None
    product_ids: list[str] | None = None


class CatalogueOut(ORMModel):
    id: str
    seller_id: str
    name: str
    slug: str
    description: str
    cover_path: str
    is_public: bool
    created_at: datetime
    product_count: int = 0
    products: list[ProductOut] = Field(default_factory=list)
    seller: SellerCard | None = None


class BasketItemIn(BaseModel):
    product_id: str
    variant_id: str | None = None
    quantity: int = Field(ge=1, le=1_000_000)


class EnquiryCreateIn(BaseModel):
    items: list[BasketItemIn] = Field(min_length=1, max_length=50)
    enquiry_type: str = "product"
    buyer_type: Literal["individual", "business"] = "individual"
    message: str = Field(default="", max_length=4000)
    requirements: str = Field(default="", max_length=4000)
    contact_name: str = Field(min_length=2, max_length=120)
    contact_email: EmailStr
    contact_phone: str = Field(default="", max_length=20)
    company_name: str = Field(default="", max_length=160)
    gstin: str = Field(default="", max_length=15)
    delivery_city: str = Field(default="", max_length=80)
    delivery_pincode: str = Field(default="", max_length=10)
    target_price_paise: int | None = Field(default=None, ge=0)
    needed_by: datetime | None = None
    sample_required: bool = False
    gst_invoice_required: bool = False
    payment_terms_preference: str = Field(default="", max_length=120)
    delivery_preference: str = Field(default="", max_length=120)
    idempotency_key: str = Field(min_length=8, max_length=80)

    @field_validator("enquiry_type")
    @classmethod
    def valid_enquiry_type(cls, value: str) -> str:
        if value not in ENQUIRY_TYPES:
            raise ValueError(f"enquiry_type must be one of {ENQUIRY_TYPES}")
        return value


class EnquiryItemOut(ORMModel):
    id: str
    product_id: str | None
    product_name: str
    sku: str
    variant: str
    quantity: int
    unit: str
    unit_price_paise: int
    moq: int
    line_total_paise: int


class QuotationItemOut(ORMModel):
    id: str
    enquiry_item_id: str | None
    description: str
    quantity: int
    unit_price_paise: int
    line_total_paise: int


class QuotationOut(ORMModel):
    id: str
    enquiry_id: str
    message: str
    subtotal_paise: int
    tax_paise: int
    shipping_paise: int
    total_paise: int
    valid_until: datetime | None
    status: str
    created_at: datetime
    items: list[QuotationItemOut] = Field(default_factory=list)


class RequirementCreateIn(BaseModel):
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=10, max_length=5000)
    category_id: str | None = None
    quantity: int = Field(default=1, ge=1, le=1_000_000)
    unit: str = Field(default="piece", max_length=30)
    budget_min_paise: int | None = Field(default=None, ge=0)
    budget_max_paise: int | None = Field(default=None, ge=0)
    delivery_city: str = Field(default="", max_length=80)
    delivery_pincode: str = Field(default="", max_length=10)
    needed_by: datetime | None = None
    expires_days: int = Field(default=30, ge=1, le=120)
    contact_name: str = Field(default="", max_length=120)
    contact_email: EmailStr | None = None
    contact_phone: str = Field(default="", max_length=20)
    company_name: str = Field(default="", max_length=160)
    gstin: str = Field(default="", max_length=15)


class RequirementQuoteCreateIn(BaseModel):
    message: str = Field(default="", max_length=4000)
    quantity: int | None = Field(default=None, ge=1, le=1_000_000)
    unit_price_paise: int = Field(ge=0)
    tax_paise: int = Field(default=0, ge=0)
    shipping_paise: int = Field(default=0, ge=0)
    delivery_days: int = Field(default=0, ge=0, le=3650)
    valid_days: int = Field(default=15, ge=1, le=120)


class RequirementQuoteOut(ORMModel):
    id: str
    requirement_id: str
    seller_id: str
    message: str
    quantity: int
    unit_price_paise: int
    subtotal_paise: int
    tax_paise: int
    shipping_paise: int
    total_paise: int
    delivery_days: int
    valid_until: datetime | None
    status: str
    created_at: datetime
    seller: SellerCard | None = None


class RequirementOut(ORMModel):
    id: str
    number: str
    customer_id: str
    category_id: str | None
    title: str
    description: str
    quantity: int
    unit: str
    budget_min_paise: int | None
    budget_max_paise: int | None
    delivery_city: str
    delivery_pincode: str
    needed_by: datetime | None
    contact_name: str
    contact_email: str
    contact_phone: str
    company_name: str
    gstin: str
    status: str
    quote_count: int
    expires_at: datetime | None
    created_at: datetime
    category: CategoryOut | None = None
    customer_name: str = ""
    my_quote: RequirementQuoteOut | None = None


class RequirementDetailOut(RequirementOut):
    quotes: list[RequirementQuoteOut] = Field(default_factory=list)


class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=4000)


class EnquiryMessageOut(ORMModel):
    id: str
    sender_user_id: str
    sender_role: str
    body: str
    created_at: datetime


class EnquiryEventOut(ORMModel):
    id: str
    actor_user_id: str | None
    actor_role: str
    event_type: str
    from_status: str
    to_status: str
    note: str
    meta: dict
    created_at: datetime


class EnquiryOut(ORMModel):
    id: str
    number: str
    customer_id: str
    seller_id: str
    status: str
    enquiry_type: str
    buyer_type: str
    message: str
    requirements: str
    contact_name: str
    contact_email: str
    contact_phone: str
    company_name: str
    gstin: str
    delivery_city: str
    delivery_pincode: str
    target_price_paise: int | None = None
    needed_by: datetime | None = None
    sample_required: bool = False
    gst_invoice_required: bool = False
    payment_terms_preference: str = ""
    delivery_preference: str = ""
    estimated_total_paise: int
    source: str
    submission_id: str
    created_at: datetime
    viewed_at: datetime | None
    delivered_at: datetime | None
    contacted_at: datetime | None
    responded_at: datetime | None
    quoted_at: datetime | None
    converted_at: datetime | None
    closed_at: datetime | None
    item_count: int = 0
    seller: SellerCard | None = None
    customer_name: str = ""


class EnquiryDetailOut(EnquiryOut):
    seller_website: SellerWebsiteOut | None = None
    items: list[EnquiryItemOut] = Field(default_factory=list)
    quotation: QuotationOut | None = None
    messages: list[EnquiryMessageOut] = Field(default_factory=list)
    events: list[EnquiryEventOut] = Field(default_factory=list)
    whatsapp_url: str = ""


class EnquiryCreateOut(BaseModel):
    enquiries: list[EnquiryDetailOut]
    skipped_sellers: list[dict] = Field(default_factory=list)


class EnquiryStatusIn(BaseModel):
    status: Literal[
        "viewed",
        "contacted",
        "quotation_sent",
        "negotiation",
        "converted_externally",
        "closed",
        "spam",
    ]
    note: str = Field(default="", max_length=1000)


class QuoteItemIn(BaseModel):
    enquiry_item_id: str | None = None
    description: str = Field(default="", max_length=240)
    quantity: int = Field(ge=1)
    unit_price_paise: int = Field(ge=0)


class QuoteCreateIn(BaseModel):
    message: str = Field(default="", max_length=4000)
    tax_paise: int = Field(default=0, ge=0)
    shipping_paise: int = Field(default=0, ge=0)
    valid_days: int = Field(default=7, ge=1, le=90)
    items: list[QuoteItemIn] = Field(default_factory=list)


class NotificationOut(ORMModel):
    id: str
    type: str
    title: str
    body: str
    link: str
    read_at: datetime | None
    created_at: datetime


class ReportIn(BaseModel):
    target_type: Literal["product", "seller"]
    target_id: str
    reason: str = Field(min_length=3, max_length=60)
    details: str = Field(default="", max_length=2000)


class ReportOut(ORMModel):
    id: str
    reporter_user_id: str | None
    target_type: str
    target_id: str
    reason: str
    details: str
    status: str
    resolution_note: str
    created_at: datetime
    resolved_at: datetime | None


class ReportResolveIn(BaseModel):
    action: Literal["resolve", "dismiss"]
    note: str = Field(default="", max_length=2000)


class VerificationSubmitIn(BaseModel):
    business_type: str = Field(default="", max_length=40)
    gstin: str = Field(default="", max_length=15)
    pan: str = Field(default="", max_length=10)
    address_proof_path: str = Field(default="", max_length=400)
    id_proof_path: str = Field(default="", max_length=400)
    notes: str = Field(default="", max_length=2000)


class VerificationOut(ORMModel):
    id: str
    seller_id: str
    status: str
    business_type: str
    gstin: str
    pan: str
    address_proof_path: str
    id_proof_path: str
    notes: str
    rejection_reason: str
    submitted_at: datetime
    reviewed_at: datetime | None


class VerificationDecisionIn(BaseModel):
    action: Literal["approve", "reject"]
    reason: str = Field(default="", max_length=2000)


class SellerStatusIn(BaseModel):
    status: Literal["pending", "active", "suspended"]
    reason: str = Field(default="", max_length=2000)


class ProductModerateIn(BaseModel):
    action: Literal["approve", "reject"]
    reason: str = Field(default="", max_length=2000)


class AdminStatsOut(BaseModel):
    users: int
    sellers: int
    verified_sellers: int
    products: int
    active_products: int
    checkout_products: int
    enquiries: int
    enquiries_last_7_days: int
    website_orders: int
    website_orders_last_7_days: int
    website_gmv_paise: int
    external_referrals: int
    external_referrals_last_7_days: int
    external_confirmed: int
    external_gmv_paise: int
    external_failed: int
    open_reports: int
    pending_verifications: int
    under_review_products: int
    apps: int
    pending_apps: int


class SellerPlanIn(BaseModel):
    plan: Literal["free", "premium", "enterprise"] = "free"
    is_sponsored: bool = False
    sponsored_until: datetime | None = None


class ProductSponsorIn(BaseModel):
    is_sponsored: bool
    sponsored_until: datetime | None = None


class WhatsAppConnectionIn(BaseModel):
    phone: str = Field(min_length=6, max_length=20)
    mode: Literal["click_to_chat", "cloud_api"] = "click_to_chat"
    provider_waba_id: str = Field(default="", max_length=80)

    @field_validator("mode")
    @classmethod
    def valid_mode(cls, value: str) -> str:
        if value not in WHATSAPP_MODES:
            raise ValueError(f"mode must be one of {WHATSAPP_MODES}")
        return value


class WhatsAppConnectionOut(ORMModel):
    id: str
    phone: str
    mode: str
    status: str
    provider_waba_id: str
    connected_at: datetime | None
    last_verified_at: datetime | None
    created_at: datetime
    updated_at: datetime


class SyncedProductIn(BaseModel):
    external_id: str = Field(min_length=1, max_length=160)
    name: str = Field(min_length=2, max_length=180)
    description: str = Field(default="", max_length=10000)
    sku: str = Field(default="", max_length=60)
    category_slug: str | None = Field(default=None, max_length=100)
    product_type: str = "retail"
    price_paise: int = Field(ge=0)
    wholesale_price_paise: int | None = Field(default=None, ge=0)
    moq: int = Field(default=1, ge=1)
    unit: str = Field(default="piece", max_length=30)
    stock_status: str = "in_stock"
    image_urls: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("product_type")
    @classmethod
    def valid_product_type(cls, value: str) -> str:
        if value not in PRODUCT_TYPES:
            raise ValueError(f"product_type must be one of {PRODUCT_TYPES}")
        return value

    @field_validator("stock_status")
    @classmethod
    def valid_stock_status(cls, value: str) -> str:
        if value not in STOCK_STATUSES:
            raise ValueError(f"stock_status must be one of {STOCK_STATUSES}")
        return value

    @field_validator("image_urls")
    @classmethod
    def valid_image_urls(cls, value: list[str]) -> list[str]:
        for url in value:
            if not url.startswith(("http://", "https://")):
                raise ValueError("image_urls must be http(s) URLs")
        return value


class ProductSyncIn(BaseModel):
    integration_id: str | None = None
    products: list[SyncedProductIn] = Field(min_length=1, max_length=100)


class LeadIn(BaseModel):
    integration_id: str | None = None
    external_id: str = Field(min_length=1, max_length=160)
    name: str = Field(default="", max_length=120)
    email: EmailStr | None = None
    phone: str = Field(default="", max_length=20)
    company: str = Field(default="", max_length=160)
    message: str = Field(default="", max_length=4000)
    product_name: str = Field(default="", max_length=180)
    product_external_id: str = Field(default="", max_length=160)


class LeadOut(ORMModel):
    id: str
    integration_id: str | None
    seller_id: str
    external_id: str
    name: str
    email: str
    phone: str
    company: str
    message: str
    product_name: str
    product_external_id: str
    status: str
    created_at: datetime
    updated_at: datetime


class LeadStatusIn(BaseModel):
    status: Literal["new", "contacted", "qualified", "closed", "spam"]

    @field_validator("status")
    @classmethod
    def valid_status(cls, value: str) -> str:
        if value not in INTEGRATION_LEAD_STATUSES:
            raise ValueError(f"status must be one of {INTEGRATION_LEAD_STATUSES}")
        return value


class AppCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    tagline: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=10000)
    category: str = Field(default="", max_length=60)
    website_url: str = Field(default="", max_length=300)
    scopes: list[str] = Field(default_factory=list)
    app_type: str = Field(default="integration", max_length=30)
    pricing_model: Literal["free", "one_time", "monthly", "usage", "commission"] = "free"
    price_paise: int = Field(default=0, ge=0)
    trial_days: int = Field(default=0, ge=0, le=365)
    version: str = Field(default="1.0.0", max_length=20)
    config_schema: dict = Field(default_factory=dict)
    default_config: dict = Field(default_factory=dict)
    extension_slots: list[str] = Field(default_factory=list)
    compatibility: dict = Field(default_factory=dict)
    benefits: list[str] = Field(default_factory=list)
    permissions_explained: dict = Field(default_factory=dict)
    docs_url: str = Field(default="", max_length=300)
    support_email: str = Field(default="", max_length=255)

    @field_validator("scopes")
    @classmethod
    def valid_scopes(cls, value: list[str]) -> list[str]:
        bad = [s for s in value if s not in APP_SCOPES]
        if bad:
            raise ValueError(f"Unknown scopes: {bad}")
        return sorted(set(value))

    @field_validator("category")
    @classmethod
    def valid_category(cls, value: str) -> str:
        value = _normalize_app_category(value) if value else value
        if value and value not in APP_CATEGORIES:
            raise ValueError(f"category must be one of {APP_CATEGORIES}")
        return value

    @field_validator("extension_slots")
    @classmethod
    def valid_slots(cls, value: list[str]) -> list[str]:
        bad = [s for s in value if s not in APP_SLOTS]
        if bad:
            raise ValueError(f"Unknown extension slots: {bad}")
        return sorted(set(value))

    @field_validator("website_url", "docs_url")
    @classmethod
    def valid_website(cls, value: str) -> str:
        return _http_url(value)


class AppUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    tagline: str | None = Field(default=None, max_length=160)
    description: str | None = Field(default=None, max_length=10000)
    category: str | None = Field(default=None, max_length=60)
    website_url: str | None = Field(default=None, max_length=300)
    scopes: list[str] | None = None
    app_type: str | None = Field(default=None, max_length=30)
    pricing_model: Literal["free", "one_time", "monthly", "usage", "commission"] | None = None
    price_paise: int | None = Field(default=None, ge=0)
    trial_days: int | None = Field(default=None, ge=0, le=365)
    version: str | None = Field(default=None, max_length=20)
    config_schema: dict | None = None
    default_config: dict | None = None
    extension_slots: list[str] | None = None
    compatibility: dict | None = None
    benefits: list[str] | None = None
    permissions_explained: dict | None = None
    docs_url: str | None = Field(default=None, max_length=300)
    support_email: str | None = Field(default=None, max_length=255)

    @field_validator("scopes")
    @classmethod
    def valid_scopes(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        bad = [s for s in value if s not in APP_SCOPES]
        if bad:
            raise ValueError(f"Unknown scopes: {bad}")
        return sorted(set(value))

    @field_validator("category")
    @classmethod
    def valid_category(cls, value: str | None) -> str | None:
        value = _normalize_app_category(value) if value else value
        if value and value not in APP_CATEGORIES:
            raise ValueError(f"category must be one of {APP_CATEGORIES}")
        return value

    @field_validator("extension_slots")
    @classmethod
    def valid_slots(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        bad = [s for s in value if s not in APP_SLOTS]
        if bad:
            raise ValueError(f"Unknown extension slots: {bad}")
        return sorted(set(value))

    @field_validator("website_url", "docs_url")
    @classmethod
    def valid_website(cls, value: str | None) -> str | None:
        return _http_url(value) if value else value


class AppOut(ORMModel):
    id: str
    developer_user_id: str
    slug: str
    name: str
    tagline: str
    description: str
    category: str
    icon_path: str
    website_url: str
    status: str
    scopes: list[str]
    install_count: int
    app_type: str = "integration"
    pricing_model: str = "free"
    price_paise: int = 0
    currency: str = "INR"
    trial_days: int = 0
    version: str = "1.0.0"
    config_schema: dict = Field(default_factory=dict)
    default_config: dict = Field(default_factory=dict)
    extension_slots: list[str] = Field(default_factory=list)
    compatibility: dict = Field(default_factory=dict)
    benefits: list[str] = Field(default_factory=list)
    permissions_explained: dict = Field(default_factory=dict)
    docs_url: str = ""
    support_email: str = ""
    is_builtin: bool = False
    created_at: datetime


class AppReviewIn(BaseModel):
    action: Literal["approve", "reject", "suspend"]
    reason: str = Field(default="", max_length=2000)


class AppInstallIn(BaseModel):
    scopes: list[str] = Field(default_factory=list)
    config: dict = Field(default_factory=dict)


class AppInstallationUpdateIn(BaseModel):
    enabled: bool | None = None
    config: dict | None = None
    scopes: list[str] | None = None
    installed_version: str | None = Field(default=None, max_length=20)

    @field_validator("scopes")
    @classmethod
    def valid_scopes(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        bad = [s for s in value if s not in APP_SCOPES]
        if bad:
            raise ValueError(f"Unknown scopes: {bad}")
        return sorted(set(value))


class AppInstallationOut(BaseModel):
    id: str
    app_id: str
    status: str
    enabled: bool
    scopes: list[str]
    config: dict
    installed_version: str
    subscription_status: str
    trial_ends_at: datetime | None = None
    last_error: str = ""
    last_error_at: datetime | None = None
    installed_at: datetime
    updated_at: datetime


class AppEventOut(ORMModel):
    id: str
    app_id: str
    seller_id: str
    installation_id: str | None = None
    event_type: str
    status: str
    message: str
    payload: dict
    created_at: datetime


class AppCompatibilityOut(BaseModel):
    compatible: bool
    reasons: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    score: int = 0


class AppCatalogItemOut(BaseModel):
    app: AppOut
    installation: AppInstallationOut | None = None
    compatibility: AppCompatibilityOut
    recommended: bool = False
    recommendation_reasons: list[str] = Field(default_factory=list)


class AppRecommendationOut(BaseModel):
    app: AppOut
    score: int
    reasons: list[str] = Field(default_factory=list)
    benefit: str = ""
    suggested_config: dict = Field(default_factory=dict)
    compatibility: AppCompatibilityOut


class AppAdvisorProfileOut(BaseModel):
    seller_type: str
    business_category: str
    target_segments: list[str] = Field(default_factory=list)
    sales_channels: list[str] = Field(default_factory=list)
    goals: list[str] = Field(default_factory=list)
    product_count: int = 0
    order_count: int = 0
    enquiry_count: int = 0
    top_categories: list[str] = Field(default_factory=list)
    sales_modes: list[str] = Field(default_factory=list)
    website_status: str = ""
    notes: list[str] = Field(default_factory=list)


class AppAdvisorIn(BaseModel):
    business_category: str = Field(default="", max_length=120)
    target_segments: list[str] = Field(default_factory=list)
    sales_channels: list[str] = Field(default_factory=list)
    goals: list[str] = Field(default_factory=list)
    notes: str = Field(default="", max_length=2000)


class AppAdvisorOut(BaseModel):
    profile: AppAdvisorProfileOut
    recommendations: list[AppRecommendationOut] = Field(default_factory=list)
    installed_count: int = 0
    summary: str = ""


class AppCategoryOut(BaseModel):
    slug: str
    label: str
    description: str
    app_count: int = 0


class AppCatalogOut(BaseModel):
    categories: list[AppCategoryOut] = Field(default_factory=list)
    apps: list[AppCatalogItemOut] = Field(default_factory=list)
    installations: list[AppInstallationOut] = Field(default_factory=list)
    profile: AppAdvisorProfileOut
    recommendations: list[AppRecommendationOut] = Field(default_factory=list)


class TrustRecordOut(ORMModel):
    id: str
    public_id: str
    seller_id: str
    subject_type: str
    subject_id: str
    event_type: str
    status: str
    title: str
    summary: str
    evidence: dict
    payload_hash: str
    verified_at: datetime | None = None
    created_at: datetime


class PublicTrustRecordOut(ORMModel):
    id: str
    public_id: str
    subject_type: str
    subject_id: str
    event_type: str
    status: str
    title: str
    summary: str
    verified_at: datetime | None = None
    created_at: datetime


class TrustSubjectOut(BaseModel):
    subject_type: str
    subject_id: str
    public_id: str
    status: str
    title: str
    summary: str
    seller: dict = Field(default_factory=dict)
    records: list[PublicTrustRecordOut] = Field(default_factory=list)
    qr_url: str = ""
    verification_url: str = ""


class WarrantyRegisterIn(BaseModel):
    order_item_id: str = Field(default="", max_length=36)
    product_id: str = Field(default="", max_length=36)
    serial_number: str = Field(default="", max_length=120)
    notes: str = Field(default="", max_length=1000)


class WarrantyOut(ORMModel):
    id: str
    public_id: str
    seller_id: str
    order_id: str
    order_item_id: str | None = None
    product_id: str | None = None
    customer_user_id: str | None = None
    serial_number: str
    status: str
    purchased_at: datetime
    expires_at: datetime | None = None
    notes: str
    created_at: datetime


class OAuthClientCreateIn(BaseModel):
    redirect_uris: list[str] = Field(min_length=1, max_length=10)
    scopes: list[str] = Field(default_factory=list)

    @field_validator("redirect_uris")
    @classmethod
    def valid_uris(cls, value: list[str]) -> list[str]:
        for uri in value:
            if not uri.startswith(("http://", "https://")):
                raise ValueError("redirect_uris must be http(s) URLs")
        return value

    @field_validator("scopes")
    @classmethod
    def valid_scopes(cls, value: list[str]) -> list[str]:
        bad = [s for s in value if s not in APP_SCOPES]
        if bad:
            raise ValueError(f"Unknown scopes: {bad}")
        return sorted(set(value))


class OAuthClientOut(BaseModel):
    client_id: str
    client_secret: str | None = None
    redirect_uris: list[str]
    scopes: list[str]


class ApiKeyCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class ApiKeyOut(BaseModel):
    id: str
    name: str
    prefix: str
    key: str | None = None
    created_at: datetime
    last_used_at: datetime | None
    revoked_at: datetime | None


class WebhookCreateIn(BaseModel):
    url: str = Field(min_length=10, max_length=400)
    events: list[str] = Field(min_length=1)
    secret: str = Field(default="", max_length=80)

    @field_validator("url")
    @classmethod
    def valid_url(cls, value: str) -> str:
        return _http_url(value)


class WebhookOut(BaseModel):
    id: str
    url: str
    events: list[str]
    is_active: bool
    secret: str | None = None
    created_at: datetime


class IntegrationCreateIn(BaseModel):
    provider: Literal["website", "woocommerce", "custom"]
    name: str = Field(default="", max_length=120)
    base_url: str = Field(default="", max_length=400)
    config: dict = Field(default_factory=dict)

    @field_validator("base_url")
    @classmethod
    def valid_base(cls, value: str) -> str:
        return _http_url(value)


class IntegrationOut(ORMModel):
    id: str
    provider: str
    name: str
    base_url: str
    status: str
    sync_status: str
    last_synced_at: datetime | None
    last_error: str
    config: dict
    created_at: datetime


class OrderItemOut(ORMModel):
    id: str
    product_id: str | None
    product_name: str
    sku: str
    unit: str
    quantity: int
    unit_price_paise: int
    line_total_paise: int


class OrderEventOut(ORMModel):
    id: str
    event_type: str
    actor_role: str
    note: str
    meta: dict
    created_at: datetime


class OrderOut(ORMModel):
    id: str
    number: str
    public_token: str
    seller_id: str
    website_id: str | None = None
    customer_user_id: str | None
    enquiry_id: str | None
    status: str
    payment_status: str
    payment_method: str
    customer_name: str
    customer_email: str
    customer_phone: str
    shipping_address: str
    shipping_city: str
    shipping_state: str
    shipping_pincode: str
    subtotal_paise: int
    shipping_paise: int
    app_fee_paise: int = 0
    total_paise: int
    app_extensions: dict = Field(default_factory=dict)
    verification_code: str = ""
    verification_status: str = "not_required"
    courier: str
    tracking_number: str
    tracking_url: str
    package_photos: list[str] = Field(default_factory=list)
    notes: str
    internal_notes: str
    source: str
    website_slug: str = ""
    website_name: str = ""
    seller_name: str = ""
    external_referral_code: str = ""
    placed_at: datetime
    confirmed_at: datetime | None
    shipped_at: datetime | None
    delivered_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemOut] = Field(default_factory=list)
    events: list[OrderEventOut] = Field(default_factory=list)


class OrderUpdateIn(BaseModel):
    status: Literal["pending", "confirmed", "packed", "shipped", "delivered", "cancelled", "returned"] | None = None
    payment_status: Literal["pending", "paid", "cod_pending", "refunded", "failed"] | None = None
    courier: str | None = Field(default=None, max_length=80)
    tracking_number: str | None = Field(default=None, max_length=80)
    tracking_url: str | None = Field(default=None, max_length=400)
    internal_notes: str | None = Field(default=None, max_length=2000)

    @field_validator("tracking_url")
    @classmethod
    def valid_tracking_url(cls, value: str | None) -> str | None:
        if value and not re.match(r"^https?://", value.strip(), re.IGNORECASE):
            raise ValueError("Tracking URL must start with http:// or https://")
        return value.strip() if value else value


class OrderVerifyIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)


class InventoryRowOut(BaseModel):
    product_id: str
    name: str
    sku: str
    unit: str
    status: str
    stock_status: str
    track_inventory: bool
    stock_quantity: int
    low_stock: bool
    updated_at: datetime


class InventoryUpdateIn(BaseModel):
    track_inventory: bool | None = None
    stock_quantity: int | None = Field(default=None, ge=0, le=10_000_000)
    stock_status: str | None = None

    @field_validator("stock_status")
    @classmethod
    def valid_stock_status(cls, value: str | None) -> str | None:
        if value is not None and value not in STOCK_STATUSES:
            raise ValueError(f"stock_status must be one of {STOCK_STATUSES}")
        return value


class InventoryAdjustIn(BaseModel):
    delta: int = Field(ge=-1_000_000, le=1_000_000)
    reason: str = "adjustment"
    note: str = Field(default="", max_length=300)

    @field_validator("reason")
    @classmethod
    def valid_reason(cls, value: str) -> str:
        if value not in INVENTORY_REASONS:
            raise ValueError(f"reason must be one of {INVENTORY_REASONS}")
        return value


class InventoryMovementOut(ORMModel):
    id: str
    product_id: str
    order_id: str | None
    delta: int
    reason: str
    note: str
    created_at: datetime


class CheckoutItemIn(BaseModel):
    product_id: str
    quantity: int = Field(default=1, ge=1, le=100_000)


class PublicOrderCreateIn(BaseModel):
    items: list[CheckoutItemIn] = Field(min_length=1, max_length=100)
    customer_name: str = Field(min_length=2, max_length=120)
    customer_email: str = Field(min_length=3, max_length=255)
    customer_phone: str = Field(min_length=4, max_length=20)
    shipping_address: str = Field(min_length=3, max_length=1000)
    shipping_city: str = Field(min_length=1, max_length=80)
    shipping_state: str = Field(default="", max_length=80)
    shipping_pincode: str = Field(min_length=4, max_length=10)
    payment_method: Literal["cod", "online"] = "cod"
    notes: str = Field(default="", max_length=2000)
    handoff_token: str | None = Field(default=None, max_length=48)
    visitor_id: str = Field(default="", max_length=48)
    extension_data: dict = Field(default_factory=dict)

    @field_validator("customer_email")
    @classmethod
    def valid_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email")
        return value


class HandoffOut(BaseModel):
    token: str
    url: str
    expires_at: datetime


class HandoffItemOut(BaseModel):
    product_id: str
    name: str
    sku: str
    quantity: int
    unit_price_paise: int
    image_path: str = ""


class PublicCheckoutOut(BaseModel):
    website: SellerWebsiteOut
    seller: SellerOut
    items: list[HandoffItemOut] = Field(default_factory=list)
    handoff_token: str | None = None
    accept_orders: bool = False


class PublicOrderOut(BaseModel):
    order: OrderOut
    seller: SellerOut
    website: SellerWebsiteOut | None = None
    tracking_url: str = ""
class ExternalCheckoutIn(BaseModel):
    quantity: int = Field(default=1, ge=1, le=100_000)
    variant_id: str | None = Field(default=None, max_length=36)
    product_id: str | None = Field(default=None, max_length=36)
    return_url: str | None = Field(default=None, max_length=500)

    @field_validator("return_url")
    @classmethod
    def valid_return_url(cls, value: str | None) -> str | None:
        if value and not re.match(r"^https?://", value.strip(), re.IGNORECASE):
            raise ValueError("Return URL must start with http:// or https://")
        return value.strip() if value else value


class ExternalCheckoutOut(BaseModel):
    referral_id: str
    referral_code: str
    redirect_url: str
    tracking_url: str
    checkout_mode: Literal["external", "minuteway"]
    checkout_label: str
    product_name: str = ""
    seller_name: str = ""
    expires_at: datetime
    notice: str = "Checkout and payment happen on the supplier's website. MinuteWay only tracks the referral."


class ExternalOrderEventIn(BaseModel):
    referral_id: str = Field(min_length=4, max_length=40)
    supplier_order_id: str = Field(min_length=1, max_length=120)
    event: str = Field(min_length=3, max_length=40)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    occurred_at: datetime | None = None
    amount_paise: int | None = Field(default=None, ge=0, le=10_000_000_000)
    status: str | None = Field(default=None, max_length=30)
    payment_status: str | None = Field(default=None, max_length=20)
    courier: str | None = Field(default=None, max_length=80)
    tracking_number: str | None = Field(default=None, max_length=80)
    tracking_url: str | None = Field(default=None, max_length=400)
    customer_name: str | None = Field(default=None, max_length=120)
    customer_email: str | None = Field(default=None, max_length=255)
    customer_phone: str | None = Field(default=None, max_length=20)
    event_id: str | None = Field(default=None, max_length=120)
    metadata: dict = Field(default_factory=dict)

    @field_validator("event")
    @classmethod
    def valid_event(cls, value: str) -> str:
        allowed = {
            "order_confirmed", "order_paid", "payment_received", "order_shipped",
            "order_delivered", "order_cancelled", "order_failed", "order_updated",
        }
        if value not in allowed:
            raise ValueError(f"event must be one of {sorted(allowed)}")
        return value

    @field_validator("status")
    @classmethod
    def valid_status(cls, value: str | None) -> str | None:
        if value is not None and value not in ORDER_STATUSES:
            raise ValueError(f"status must be one of {ORDER_STATUSES}")
        return value

    @field_validator("payment_status")
    @classmethod
    def valid_payment_status(cls, value: str | None) -> str | None:
        if value is not None and value not in PAYMENT_STATUSES:
            raise ValueError(f"payment_status must be one of {PAYMENT_STATUSES}")
        return value

    @field_validator("tracking_url")
    @classmethod
    def valid_tracking_url(cls, value: str | None) -> str | None:
        if value and not re.match(r"^https?://", value.strip(), re.IGNORECASE):
            raise ValueError("Tracking URL must start with http:// or https://")
        return value.strip() if value else value


class ExternalOrderEventOut(BaseModel):
    accepted: bool = True
    duplicate: bool = False
    referral_id: str
    referral_status: str
    supplier_order_id: str
    order_id: str | None = None
    order_number: str | None = None
    order_status: str
    payment_status: str


class ExternalOrderTrackingEventOut(BaseModel):
    event_type: str
    order_status: str = ""
    payment_status: str = ""
    occurred_at: datetime
    created_at: datetime


class ExternalOrderTrackingOut(BaseModel):
    referral_id: str
    status: str
    checkout_mode: str
    checkout_label: str
    seller_name: str = ""
    product_id: str | None = None
    product_name: str = ""
    quantity: int = 1
    variant_name: str = ""
    total_paise: int = 0
    currency: str = "INR"
    supplier_order_id: str = ""
    order_number: str = ""
    order_status: str = ""
    payment_status: str = "pending"
    created_at: datetime
    last_event_at: datetime | None = None
    events: list[ExternalOrderTrackingEventOut] = Field(default_factory=list)
    notice: str = "MinuteWay does not collect payment for this order. Status is reported by the supplier."


