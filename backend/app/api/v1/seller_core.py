import math
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentSeller, CurrentUser
from app.core.errors import Conflict, NotFound, ValidationError
from app.core.utils import paginate, unique_slug, utcnow
from app.models import (
    Catalogue,
    CatalogueItem,
    Category,
    Enquiry,
    EnquiryItem,
    Notification,
    Product,
    ProductImage,
    ProductVariant,
    Seller,
    User,
)
from app.services.trust_engine import sync_product_identity
from app.schemas.models import (
    CatalogueCreateIn,
    CatalogueOut,
    CatalogueUpdateIn,
    MessageOut,
    NotificationOut,
    Page,
    ProductCreateIn,
    ProductOut,
    ProductUpdateIn,
    SellerCreateIn,
    SellerPrivateOut,
    SellerUpdateIn,
    VariantIn,
    VariantOut,
)
from app.services import audit
from app.services.serializers import catalogue_out, hydrate_product
from app.services.storage import save_image

router = APIRouter(prefix="/seller", tags=["seller"])


def _owned_product(db: Session, seller: Seller, product_id: str) -> Product:
    product = db.get(Product, product_id)
    if not product or product.seller_id != seller.id:
        raise NotFound("Product not found")
    return product


def _apply_catalogue_items(db: Session, seller: Seller, catalogue: Catalogue, product_ids: list[str]) -> None:
    valid = {
        p.id
        for p in db.query(Product).filter(Product.id.in_(product_ids), Product.seller_id == seller.id).all()
    }
    missing = set(product_ids) - valid
    if missing:
        raise ValidationError("Some products do not belong to this seller", {"product_ids": sorted(missing)})
    db.query(CatalogueItem).filter(CatalogueItem.catalogue_id == catalogue.id).delete()
    for index, product_id in enumerate(dict.fromkeys(product_ids)):
        db.add(CatalogueItem(catalogue_id=catalogue.id, product_id=product_id, sort_order=index))


@router.post("/profile", response_model=SellerPrivateOut, status_code=201)
def create_profile(payload: SellerCreateIn, user: CurrentUser, db: Session = Depends(get_db)):
    if db.query(Seller).filter(Seller.user_id == user.id).first():
        raise Conflict("You already have a seller profile")
    seller = Seller(
        user_id=user.id,
        slug=unique_slug(db, Seller, payload.business_name),
        business_name=payload.business_name.strip(),
        owner_name=user.name,
        seller_type=payload.seller_type,
        description=payload.description.strip(),
        city=payload.city.strip(),
        state=payload.state.strip(),
        pincode=payload.pincode.strip(),
        address=payload.address.strip(),
        phone=payload.phone.strip(),
        whatsapp_number=payload.whatsapp_number.strip(),
        website_url=payload.website_url.strip(),
        gstin=payload.gstin.strip().upper(),
        pan=payload.pan.strip().upper(),
        year_established=payload.year_established,
        employees=payload.employees,
        lat=payload.lat,
        lng=payload.lng,
        notification_email=user.email,
    )
    db.add(seller)
    if user.role == "customer":
        user.role = "seller"
    audit.record(db, user, "seller.profile_created", "seller", seller.id)
    db.commit()
    db.refresh(seller)
    return SellerPrivateOut.model_validate(seller)


@router.get("/profile", response_model=SellerPrivateOut)
def get_profile(seller: CurrentSeller):
    return SellerPrivateOut.model_validate(seller)


@router.patch("/profile", response_model=SellerPrivateOut)
def update_profile(payload: SellerUpdateIn, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    data = payload.model_dump(exclude_unset=True)
    if "business_name" in data and data["business_name"]:
        seller.business_name = data["business_name"].strip()
    for field in (
        "seller_type", "description", "city", "state", "pincode", "address", "phone",
        "whatsapp_number", "website_url", "gstin", "pan", "year_established", "employees",
        "lat", "lng", "logo_path", "banner_path", "notification_email", "notify_email",
        "notify_whatsapp",
    ):
        if field in data:
            value = data[field]
            if isinstance(value, str):
                value = value.strip()
                if field in ("gstin", "pan"):
                    value = value.upper()
            setattr(seller, field, value)
    audit.record(db, user, "seller.profile_updated", "seller", seller.id, {"fields": sorted(data)})
    db.commit()
    db.refresh(seller)
    return SellerPrivateOut.model_validate(seller)


@router.get("/products", response_model=Page[ProductOut])
def list_products(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
):
    query = db.query(Product).filter(Product.seller_id == seller.id)
    if status:
        query = query.filter(Product.status == status)
    if q:
        query = query.filter(Product.name.ilike(f"%{q.strip()}%"))
    query = query.order_by(Product.updated_at.desc())
    rows, total = paginate(query, page, page_size)
    pages = max(1, math.ceil(total / page_size))
    return Page[ProductOut](
        items=[hydrate_product(db, p) for p in rows],
        total=total, page=page, page_size=page_size, pages=pages,
    )


@router.post("/products", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreateIn, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    if payload.category_id and not db.get(Category, payload.category_id):
        raise ValidationError("Category not found")
    product = Product(
        seller_id=seller.id,
        category_id=payload.category_id,
        name=payload.name.strip(),
        slug=unique_slug(db, Product, payload.name),
        sku=payload.sku.strip(),
        description=payload.description.strip(),
        product_type=payload.product_type,
        price_paise=payload.price_paise,
        wholesale_price_paise=payload.wholesale_price_paise,
        moq=payload.moq,
        unit=payload.unit.strip(),
        stock_status=payload.stock_status,
        track_inventory=payload.track_inventory,
        stock_quantity=payload.stock_quantity,
        city=payload.city.strip() or seller.city,
        gst_rate=payload.gst_rate,
        hsn_code=payload.hsn_code.strip().upper(),
        lead_time_days=payload.lead_time_days,
        payment_terms=payload.payment_terms.strip(),
        sample_available=payload.sample_available,
        sample_price_paise=payload.sample_price_paise,
        warranty_policy=payload.warranty_policy.strip(),
        return_policy=payload.return_policy.strip(),
        delivery_cities=payload.delivery_cities.strip(),
        packaging_details=payload.packaging_details.strip(),
        price_breaks=[item.model_dump() for item in payload.price_breaks],
        status=payload.status,
        is_featured=payload.is_featured,
    )
    db.add(product)
    db.flush()
    for variant in payload.variants:
        db.add(
            ProductVariant(
                product_id=product.id,
                name=variant.name.strip(),
                sku=variant.sku.strip(),
                price_paise=variant.price_paise,
                wholesale_price_paise=variant.wholesale_price_paise,
                moq=variant.moq,
                stock_status=variant.stock_status,
            )
        )
    sync_product_identity(db, product)
    audit.record(db, user, "product.created", "product", product.id, {"name": product.name})
    db.commit()
    return hydrate_product(db, product)


@router.get("/products/{product_id}", response_model=ProductOut)
def get_product(product_id: str, seller: CurrentSeller, db: Session = Depends(get_db)):
    return hydrate_product(db, _owned_product(db, seller, product_id))


@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: str,
    payload: ProductUpdateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    product = _owned_product(db, seller, product_id)
    data = payload.model_dump(exclude_unset=True)
    previous_name = product.name
    if "category_id" in data and data["category_id"] and not db.get(Category, data["category_id"]):
        raise ValidationError("Category not found")
    if data.get("status") == "active" and product.status == "under_review":
        raise ValidationError("This product is under moderation review and cannot be published yet")
    if data.get("hsn_code"):
        data["hsn_code"] = str(data["hsn_code"]).strip().upper()
    if "price_breaks" in data and data["price_breaks"] is not None:
        data["price_breaks"] = [
            {"min_qty": int(item["min_qty"]), "price_paise": int(item["price_paise"])}
            for item in data["price_breaks"]
        ]
    for field, value in data.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(product, field, value)
    if "name" in data and data["name"] and data["name"].strip() != previous_name:
        product.slug = unique_slug(db, Product, data["name"], exclude_id=product.id)
    sync_product_identity(db, product)
    audit.record(db, user, "product.updated", "product", product.id, {"fields": sorted(data)})
    db.commit()
    return hydrate_product(db, product)


@router.delete("/products/{product_id}")
def delete_product(product_id: str, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    product = _owned_product(db, seller, product_id)
    product.status = "archived"
    audit.record(db, user, "product.archived", "product", product.id)
    db.commit()
    return {"message": "Product archived"}


@router.post("/products/{product_id}/images", status_code=201)
def upload_product_image(
    product_id: str,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
    alt: str = Form(default=""),
):
    product = _owned_product(db, seller, product_id)
    path = save_image(file, "products")
    image = ProductImage(product_id=product.id, path=path, alt=alt.strip())
    db.add(image)
    audit.record(db, user, "product.image_added", "product", product.id, {"path": path})
    db.commit()
    db.refresh(image)
    return {"id": image.id, "path": image.path, "alt": image.alt}


@router.delete("/products/{product_id}/images/{image_id}")
def delete_product_image(
    product_id: str, image_id: str, seller: CurrentSeller, db: Session = Depends(get_db)
):
    _owned_product(db, seller, product_id)
    image = db.get(ProductImage, image_id)
    if not image or image.product_id != product_id:
        raise NotFound("Image not found")
    db.delete(image)
    db.commit()
    return {"message": "Image removed"}


@router.put("/products/{product_id}/variants", response_model=list[VariantOut])
def replace_variants(
    product_id: str,
    variants: list[VariantIn],
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    product = _owned_product(db, seller, product_id)
    db.query(ProductVariant).filter(ProductVariant.product_id == product.id).delete()
    created = []
    for variant in variants:
        row = ProductVariant(
            product_id=product.id,
            name=variant.name.strip(),
            sku=variant.sku.strip(),
            price_paise=variant.price_paise,
            wholesale_price_paise=variant.wholesale_price_paise,
            moq=variant.moq,
            stock_status=variant.stock_status,
        )
        db.add(row)
        created.append(row)
    audit.record(db, user, "product.variants_replaced", "product", product.id, {"count": len(created)})
    db.commit()
    return [VariantOut.model_validate(v) for v in created]


@router.get("/catalogues", response_model=list[CatalogueOut])
def list_catalogues(seller: CurrentSeller, db: Session = Depends(get_db)):
    rows = (
        db.query(Catalogue)
        .filter(Catalogue.seller_id == seller.id)
        .order_by(Catalogue.created_at.desc())
        .all()
    )
    return [catalogue_out(db, c, include_products=True, only_active=False) for c in rows]


@router.post("/catalogues", response_model=CatalogueOut, status_code=201)
def create_catalogue(
    payload: CatalogueCreateIn, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)
):
    catalogue = Catalogue(
        seller_id=seller.id,
        name=payload.name.strip(),
        slug=unique_slug(db, Catalogue, payload.name),
        description=payload.description.strip(),
        is_public=payload.is_public,
    )
    db.add(catalogue)
    db.flush()
    _apply_catalogue_items(db, seller, catalogue, payload.product_ids)
    audit.record(db, user, "catalogue.created", "catalogue", catalogue.id)
    db.commit()
    return catalogue_out(db, catalogue, include_products=True, only_active=False)


@router.patch("/catalogues/{catalogue_id}", response_model=CatalogueOut)
def update_catalogue(
    catalogue_id: str,
    payload: CatalogueUpdateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    catalogue = db.get(Catalogue, catalogue_id)
    if not catalogue or catalogue.seller_id != seller.id:
        raise NotFound("Catalogue not found")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"]:
        name = data["name"].strip()
        if name != catalogue.name:
            catalogue.name = name
            catalogue.slug = unique_slug(db, Catalogue, name, exclude_id=catalogue.id)
    if "description" in data:
        catalogue.description = data["description"].strip()
    if "is_public" in data:
        catalogue.is_public = data["is_public"]
    if data.get("product_ids") is not None:
        _apply_catalogue_items(db, seller, catalogue, data["product_ids"])
    audit.record(db, user, "catalogue.updated", "catalogue", catalogue.id)
    db.commit()
    return catalogue_out(db, catalogue, include_products=True, only_active=False)


@router.delete("/catalogues/{catalogue_id}")
def delete_catalogue(catalogue_id: str, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    catalogue = db.get(Catalogue, catalogue_id)
    if not catalogue or catalogue.seller_id != seller.id:
        raise NotFound("Catalogue not found")
    db.delete(catalogue)
    audit.record(db, user, "catalogue.deleted", "catalogue", catalogue_id)
    db.commit()
    return {"message": "Catalogue deleted"}


@router.get("/analytics")
def analytics(seller: CurrentSeller, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    thirty_days = now - timedelta(days=30)
    product_counts = dict(
        db.query(Product.status, func.count(Product.id))
        .filter(Product.seller_id == seller.id)
        .group_by(Product.status)
        .all()
    )
    enquiry_counts = dict(
        db.query(Enquiry.status, func.count(Enquiry.id))
        .join(User, User.id == Enquiry.customer_id)
        .filter(Enquiry.seller_id == seller.id, User.role == "customer")
        .group_by(Enquiry.status)
        .all()
    )
    recent = (
        db.query(Enquiry)
        .join(User, User.id == Enquiry.customer_id)
        .filter(Enquiry.seller_id == seller.id, User.role == "customer", Enquiry.created_at >= thirty_days)
        .count()
    )
    top_products = (
        db.query(EnquiryItem.product_name, func.count(EnquiryItem.id).label("count"))
        .join(Enquiry, Enquiry.id == EnquiryItem.enquiry_id)
        .join(User, User.id == Enquiry.customer_id)
        .filter(Enquiry.seller_id == seller.id, User.role == "customer")
        .group_by(EnquiryItem.product_name)
        .order_by(func.count(EnquiryItem.id).desc())
        .limit(5)
        .all()
    )
    return {
        "products": {
            "total": sum(product_counts.values()),
            "active": product_counts.get("active", 0),
            "draft": product_counts.get("draft", 0),
            "under_review": product_counts.get("under_review", 0),
        },
        "enquiries": {
            "total": sum(enquiry_counts.values()),
            "last_30_days": recent,
            "by_status": enquiry_counts,
        },
        "trust": {
            "verification_status": seller.verification_status,
            "response_rate": seller.response_rate,
            "avg_response_minutes": seller.avg_response_minutes,
        },
        "top_products": [{"name": name, "enquiries": count} for name, count in top_products],
    }


@router.get("/notifications", response_model=list[NotificationOut])
def notifications(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    unread_only: bool = False,
    limit: int = Query(default=30, ge=1, le=100),
):
    query = db.query(Notification).filter(Notification.user_id == seller.user_id)
    if unread_only:
        query = query.filter(Notification.read_at.is_(None))
    rows = query.order_by(Notification.created_at.desc()).limit(limit).all()
    return [NotificationOut.model_validate(n) for n in rows]


@router.get("/notifications/unread-count")
def unread_count(seller: CurrentSeller, db: Session = Depends(get_db)):
    count = (
        db.query(Notification)
        .filter(Notification.user_id == seller.user_id, Notification.read_at.is_(None))
        .count()
    )
    return {"count": count}


@router.post("/notifications/{notification_id}/read", response_model=MessageOut)
def mark_read(notification_id: str, seller: CurrentSeller, db: Session = Depends(get_db)):
    row = db.get(Notification, notification_id)
    if not row or row.user_id != seller.user_id:
        raise NotFound("Notification not found")
    if not row.read_at:
        row.read_at = utcnow()
        db.commit()
    return MessageOut(message="Marked read")


@router.post("/notifications/read-all", response_model=MessageOut)
def mark_all_read(seller: CurrentSeller, db: Session = Depends(get_db)):
    db.query(Notification).filter(
        Notification.user_id == seller.user_id, Notification.read_at.is_(None)
    ).update({"read_at": utcnow()})
    db.commit()
    return MessageOut(message="All notifications marked read")
