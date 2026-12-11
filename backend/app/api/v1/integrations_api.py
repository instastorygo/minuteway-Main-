from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import ApiKeySeller
from app.core.errors import NotFound, ValidationError
from app.core.utils import unique_slug, utcnow
from app.models import (
    Category,
    IntegrationConnection,
    IntegrationLead,
    IntegrationProductMap,
    Product,
    ProductImage,
    Seller,
)
from app.schemas.models import LeadIn, LeadOut, ProductSyncIn
from app.services import audit, webhooks
from app.services.notifications import notify

router = APIRouter(prefix="/integrations/v1", tags=["website-integrations"])


def _integration(db: Session, seller: Seller, integration_id: str | None) -> IntegrationConnection | None:
    if integration_id:
        row = db.get(IntegrationConnection, integration_id)
        if not row or row.seller_id != seller.id:
            raise NotFound("Integration not found")
        return row
    return (
        db.query(IntegrationConnection)
        .filter(IntegrationConnection.seller_id == seller.id)
        .order_by(IntegrationConnection.created_at)
        .first()
    )


@router.get("/me")
def integration_identity(seller: ApiKeySeller):
    return {
        "seller_id": seller.id,
        "business_name": seller.business_name,
        "slug": seller.slug,
        "note": "Use this API key only for your own catalogue and lead ingestion.",
    }


@router.post("/products/sync")
def sync_products(
    payload: ProductSyncIn,
    seller: ApiKeySeller,
    db: Session = Depends(get_db),
):
    connection = _integration(db, seller, payload.integration_id)
    created = 0
    updated = 0
    skipped = 0
    results = []

    for item in payload.products:
        mapping = (
            db.query(IntegrationProductMap)
            .filter(
                IntegrationProductMap.seller_id == seller.id,
                IntegrationProductMap.external_id == item.external_id,
            )
            .first()
        )
        product = db.get(Product, mapping.product_id) if mapping else None
        if not product and item.sku:
            product = (
                db.query(Product)
                .filter(Product.seller_id == seller.id, Product.sku == item.sku)
                .first()
            )
        category = None
        if item.category_slug:
            category = db.query(Category).filter(Category.slug == item.category_slug).first()
            if not category:
                skipped += 1
                results.append({"external_id": item.external_id, "status": "skipped", "reason": "Unknown category_slug"})
                continue

        if not product:
            product = Product(
                seller_id=seller.id,
                category_id=category.id if category else None,
                name=item.name.strip(),
                slug=unique_slug(db, Product, item.name),
                sku=item.sku.strip(),
                description=item.description.strip(),
                product_type=item.product_type,
                price_paise=item.price_paise,
                wholesale_price_paise=item.wholesale_price_paise,
                moq=item.moq,
                unit=item.unit.strip() or "piece",
                stock_status=item.stock_status,
                city=seller.city,
                status="active",
            )
            db.add(product)
            db.flush()
            created += 1
        else:
            previous_name = product.name
            product.name = item.name.strip()
            if product.name != previous_name:
                product.slug = unique_slug(db, Product, product.name, exclude_id=product.id)
            product.category_id = category.id if category else product.category_id
            product.sku = item.sku.strip() or product.sku
            product.description = item.description.strip()
            product.product_type = item.product_type
            product.price_paise = item.price_paise
            product.wholesale_price_paise = item.wholesale_price_paise
            product.moq = item.moq
            product.unit = item.unit.strip() or product.unit
            product.stock_status = item.stock_status
            product.status = "active"
            updated += 1

        for url in dict.fromkeys(item.image_urls):
            exists = db.query(ProductImage).filter(
                ProductImage.product_id == product.id, ProductImage.path == url
            ).first()
            if not exists:
                db.add(ProductImage(product_id=product.id, path=url, alt=product.name))

        if not mapping:
            mapping = IntegrationProductMap(
                integration_id=connection.id if connection else None,
                seller_id=seller.id,
                product_id=product.id,
                external_id=item.external_id,
                external_sku=item.sku,
            )
            db.add(mapping)
        else:
            mapping.product_id = product.id
            mapping.integration_id = connection.id if connection else mapping.integration_id
            mapping.external_sku = item.sku
            mapping.last_synced_at = utcnow()
        results.append({"external_id": item.external_id, "product_id": product.id, "status": "ok"})

    if connection:
        connection.sync_status = "success"
        connection.last_synced_at = utcnow()
        connection.last_error = ""
        connection.status = "connected"
    audit.record(
        db, None, "integration.products_synced", "seller", seller.id,
        {"created": created, "updated": updated, "skipped": skipped},
    )
    webhooks.dispatch_event(
        db,
        seller.id,
        "product.synced",
        {"created": created, "updated": updated, "skipped": skipped},
    )
    db.commit()
    return {"created": created, "updated": updated, "skipped": skipped, "results": results}


@router.post("/leads", response_model=LeadOut, status_code=201)
def ingest_lead(
    payload: LeadIn,
    seller: ApiKeySeller,
    db: Session = Depends(get_db),
):
    if not payload.email and not payload.phone:
        raise ValidationError("A lead needs at least an email or phone number")
    existing = (
        db.query(IntegrationLead)
        .filter(
            IntegrationLead.seller_id == seller.id,
            IntegrationLead.external_id == payload.external_id,
        )
        .first()
    )
    if existing:
        return LeadOut.model_validate(existing)

    connection = _integration(db, seller, payload.integration_id)
    lead = IntegrationLead(
        integration_id=connection.id if connection else None,
        seller_id=seller.id,
        external_id=payload.external_id,
        name=payload.name.strip(),
        email=str(payload.email).lower() if payload.email else "",
        phone=payload.phone.strip(),
        company=payload.company.strip(),
        message=payload.message.strip(),
        product_name=payload.product_name.strip(),
        product_external_id=payload.product_external_id.strip(),
    )
    db.add(lead)
    db.flush()
    notify(
        db,
        seller.user_id,
        "lead.created",
        "New website lead",
        f"{lead.name or lead.email or lead.phone} sent a lead from your connected website.",
        "/seller/integrations",
    )
    webhooks.dispatch_event(
        db,
        seller.id,
        "lead.created",
        {
            "lead_id": lead.id,
            "external_id": lead.external_id,
            "name": lead.name,
            "email": lead.email,
            "phone": lead.phone,
            "product_name": lead.product_name,
        },
    )
    audit.record(db, None, "integration.lead_created", "integration_lead", lead.id, {"external_id": lead.external_id})
    db.commit()
    db.refresh(lead)
    return LeadOut.model_validate(lead)
