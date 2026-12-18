from sqlalchemy.orm import Session

from app.models import (
    Catalogue,
    CatalogueItem,
    Category,
    Enquiry,
    EnquiryEvent,
    EnquiryItem,
    EnquiryMessage,
    Product,
    ProductImage,
    ProductVariant,
    Quotation,
    QuotationItem,
    Seller,
    SellerWebsite,
    User,
)
from app.services.external_orders import checkout_target
from app.services.trust_engine import product_trust_id
from app.schemas.models import (
    CatalogueOut,
    CategoryOut,
    EnquiryDetailOut,
    EnquiryEventOut,
    EnquiryItemOut,
    EnquiryOut,
    EnquiryMessageOut,
    ProductImageOut,
    ProductOut,
    QuotationItemOut,
    VariantOut,
    QuotationOut,
    SellerCard,
    SellerWebsiteOut,
)


def seller_card(seller: Seller | None) -> SellerCard | None:
    return SellerCard.model_validate(seller) if seller else None


def product_out(product: Product, seller: Seller | None = None, detail: bool = True) -> ProductOut:
    images = (
        ProductImageOut.model_validate(i)
        for i in sorted(product.__dict__.get("_images", []), key=lambda x: x.sort_order)
    )
    variants = product.__dict__.get("_variants", [])
    data = ProductOut.model_validate(product)
    data.images = list(images)
    data.variants = [v for v in variants]
    data.seller = seller_card(seller or product.__dict__.get("_seller"))
    if not detail:
        data.description = data.description[:300]
    return data


def hydrate_product(db: Session, product: Product) -> ProductOut:
    images = db.query(ProductImage).filter(ProductImage.product_id == product.id).order_by(ProductImage.sort_order).all()
    variants = db.query(ProductVariant).filter(ProductVariant.product_id == product.id).all()
    seller = db.get(Seller, product.seller_id)
    website = (
        db.query(SellerWebsite)
        .filter(SellerWebsite.seller_id == product.seller_id, SellerWebsite.status == "published")
        .first()
    )
    data = ProductOut.model_validate(product)
    data.images = [ProductImageOut.model_validate(i) for i in images]
    data.variants = [VariantOut.model_validate(v) for v in variants]
    data.seller = seller_card(seller)
    data.website_slug = website.slug if website else ""
    data.trust_id = product_trust_id(db, product)
    data.website_name = website.name if website else ""
    data.seller_whatsapp = seller.whatsapp_number if seller else ""
    checkout_mode, checkout_label, _url = checkout_target(seller, website, product)
    data.checkout_mode = checkout_mode
    data.checkout_label = checkout_label
    data.checkout_available = checkout_mode != "enquiry"
    data.category = CategoryOut.model_validate(db.get(Category, product.category_id)) if product.category_id and db.get(Category, product.category_id) else None
    return data


def catalogue_out(
    db: Session, catalogue: Catalogue, include_products: bool = False, only_active: bool = True
) -> CatalogueOut:
    count_query = db.query(CatalogueItem).filter(CatalogueItem.catalogue_id == catalogue.id)
    if only_active:
        count_query = count_query.join(Product, Product.id == CatalogueItem.product_id).filter(
            Product.status == "active"
        )
    data = CatalogueOut.model_validate(catalogue)
    data.product_count = count_query.count()
    data.seller = seller_card(db.get(Seller, catalogue.seller_id))
    if include_products:
        query = (
            db.query(Product)
            .join(CatalogueItem, CatalogueItem.product_id == Product.id)
            .filter(CatalogueItem.catalogue_id == catalogue.id)
        )
        if only_active:
            query = query.filter(Product.status == "active")
        products = query.order_by(CatalogueItem.sort_order).all()
        data.products = [hydrate_product(db, p) for p in products]
    return data


def enquiry_out(db: Session, enquiry: Enquiry, detail: bool = False) -> EnquiryOut:
    items = db.query(EnquiryItem).filter(EnquiryItem.enquiry_id == enquiry.id).all()
    seller = db.get(Seller, enquiry.seller_id)
    customer = db.get(User, enquiry.customer_id)
    data = EnquiryOut.model_validate(enquiry)
    data.item_count = len(items)
    data.seller = seller_card(seller)
    data.customer_name = customer.name if customer else ""
    if detail:
        detail_data = EnquiryDetailOut.model_validate(data.model_dump())
        detail_data.items = [EnquiryItemOut.model_validate(i) for i in items]
        seller_website = (
            db.query(SellerWebsite)
            .filter(SellerWebsite.seller_id == enquiry.seller_id, SellerWebsite.status == "published")
            .first()
        )
        detail_data.seller_website = (
            SellerWebsiteOut.model_validate(seller_website) if seller_website else None
        )
        quotation = (
            db.query(Quotation)
            .filter(Quotation.enquiry_id == enquiry.id)
            .order_by(Quotation.created_at.desc())
            .first()
        )
        if quotation:
            q_items = db.query(QuotationItem).filter(QuotationItem.quotation_id == quotation.id).all()
            q = QuotationOut.model_validate(quotation)
            q.items = [QuotationItemOut.model_validate(i) for i in q_items]
            detail_data.quotation = q
        messages = (
            db.query(EnquiryMessage)
            .filter(EnquiryMessage.enquiry_id == enquiry.id)
            .order_by(EnquiryMessage.created_at)
            .all()
        )
        detail_data.messages = [EnquiryMessageOut.model_validate(m) for m in messages]
        events = (
            db.query(EnquiryEvent)
            .filter(EnquiryEvent.enquiry_id == enquiry.id)
            .order_by(EnquiryEvent.created_at)
            .all()
        )
        detail_data.events = [EnquiryEventOut.model_validate(e) for e in events]
        return detail_data
    return data
