USER_ROLES = ("customer", "seller", "developer", "admin")

# Canonical seller types. Legacy values are normalised on write and migrated in the DB.
SELLER_TYPES = (
    "retail_shop",
    "wholesale_supplier",
    "manufacturer",
    "distributor",
    "artisan",
    "service_provider",
    "brand",
    "online_seller",
)
LEGACY_SELLER_TYPE_MAP = {
    "retailer": "retail_shop",
    "wholesaler": "wholesale_supplier",
    "service": "service_provider",
}

REQUIREMENT_STATUSES = ("open", "quoted", "awarded", "closed", "cancelled")
REQUIREMENT_QUOTE_STATUSES = ("sent", "accepted", "rejected", "withdrawn")

SELLER_STATUSES = ("pending", "active", "suspended")
VERIFICATION_STATUSES = ("unverified", "pending", "verified", "rejected")
PRODUCT_TYPES = ("retail", "wholesale", "both")
PRODUCT_STATUSES = ("draft", "active", "under_review", "archived")
STOCK_STATUSES = ("in_stock", "out_of_stock", "made_to_order")

ENQUIRY_TYPES = (
    "product",
    "bulk_purchase",
    "wholesale",
    "manufacturer",
    "distributor",
    "custom_requirement",
    "price_quotation",
)
ENQUIRY_STATUSES = (
    "draft",
    "submitted",
    "delivered_to_seller",
    "viewed",
    "contacted",
    "quotation_sent",
    "negotiation",
    "converted_externally",
    "closed",
    "cancelled",
    "spam",
)
SELLER_ENQUIRY_TRANSITIONS = (
    "viewed",
    "contacted",
    "quotation_sent",
    "negotiation",
    "converted_externally",
    "closed",
    "spam",
)
QUOTATION_STATUSES = ("sent", "accepted", "declined", "expired")
REPORT_TARGETS = ("product", "seller")
REPORT_STATUSES = ("open", "resolved", "dismissed")
VERIFICATION_REQUEST_STATUSES = ("pending", "approved", "rejected")
APP_STATUSES = ("draft", "pending", "approved", "rejected", "suspended")
APP_SCOPES = (
    "catalogue:read",
    "catalogue:write",
    "enquiries:read",
    "enquiries:write",
    "orders:read",
    "orders:write",
    "customers:read",
    "customers:write",
    "reviews:read",
    "reviews:write",
    "profile:read",
    "profile:write",
    "webhooks:manage",
    "trust:read",
    "trust:write",
)
APP_CATEGORIES = (
    "customer-acquisition",
    "marketing-communication",
    "catalogue-variants",
    "cart-checkout",
    "payments",
    "shipping-logistics",
    "customer-crm",
    "loyalty-referrals",
    "b2b-enquiries-quotations",
    "product-authenticity",
    "order-verification",
    "warranty-after-sales",
    "analytics-reporting",
)
APP_CATEGORY_ALIASES = {
    "logistics": "shipping-logistics",
    "shipping": "shipping-logistics",
    "marketing": "marketing-communication",
    "sales": "customer-acquisition",
    "acquisition": "customer-acquisition",
    "analytics": "analytics-reporting",
    "reporting": "analytics-reporting",
    "crm": "customer-crm",
    "loyalty": "loyalty-referrals",
    "referrals": "loyalty-referrals",
    "catalogue": "catalogue-variants",
    "catalog": "catalogue-variants",
    "trust": "product-authenticity",
    "authenticity": "product-authenticity",
    "warranty": "warranty-after-sales",
    "payments": "payments",
}
APP_SLOTS = ("storefront_header", "product_page", "checkout", "account", "order", "admin")
APP_PRICING_MODELS = ("free", "one_time", "monthly", "usage", "commission")
APP_INSTALLATION_STATUSES = ("active", "disabled", "uninstalled")
APP_SUBSCRIPTION_STATUSES = ("trialing", "active", "past_due", "cancelled")
APP_EVENT_TYPES = (
    "installed", "uninstalled", "enabled", "disabled", "configured",
    "version_updated", "webhook_sent", "webhook_failed", "error",
)
TRUST_SUBJECT_TYPES = (
    "seller", "customer", "order", "product", "payment",
    "fulfilment", "shipment", "warranty",
)
TRUST_STATUSES = ("pending", "verified", "failed", "revoked")
WEBHOOK_EVENTS = (
    "enquiry.created",
    "quotation.sent",
    "enquiry.status_changed",
    "product.synced",
    "lead.created",
    "order.created",
    "order.status_changed",
    "order.paid",
    "order.shipped",
    "order.delivered",
    "trust.record.created",
)
INTEGRATION_PROVIDERS = ("website", "woocommerce", "custom")
INTEGRATION_LEAD_STATUSES = ("new", "contacted", "qualified", "closed", "spam")
WHATSAPP_MODES = ("click_to_chat", "cloud_api")
WHATSAPP_STATUSES = ("connected", "pending_credentials", "disabled")


def canonical_seller_type(value: str) -> str:
    value = (value or "").strip()
    return LEGACY_SELLER_TYPE_MAP.get(value, value)

SELLER_WEBSITE_STATUSES = ("draft", "published", "unpublished")
SELLER_WEBSITE_MODES = ("minuteway", "external")
WEBSITE_RESERVED_SLUGS = frozenset(
    {"admin", "api", "site", "store", "login", "checkout", "settings", "seller", "account", "discover"}
)

ORDER_STATUSES = ("pending", "confirmed", "packed", "shipped", "delivered", "cancelled", "returned")
ORDER_ACTIVE_STATUSES = ("pending", "confirmed", "packed", "shipped")
PAYMENT_STATUSES = ("pending", "paid", "cod_pending", "refunded", "failed")
PAYMENT_METHODS = ("cod", "online")
INVENTORY_REASONS = ("restock", "adjustment", "sale", "return", "damage", "correction")
HANDOFF_TTL_HOURS = 72
