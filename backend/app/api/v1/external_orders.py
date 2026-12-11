import hashlib
import hmac

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import ApiKeySeller, OptionalUser
from app.core.errors import NotFound, Unauthorized
from app.models import Order, Product, Seller, SellerWebsite
from app.schemas.models import (
    ExternalCheckoutIn,
    ExternalCheckoutOut,
    ExternalOrderEventIn,
    ExternalOrderEventOut,
)
from app.services.external_orders import create_referral, record_event, tracking_payload

router = APIRouter(tags=["external checkout"])


def _published_website(db: Session, seller_id: str) -> SellerWebsite | None:
    return (
        db.query(SellerWebsite)
        .filter(SellerWebsite.seller_id == seller_id, SellerWebsite.status == "published")
        .first()
    )


def _active_product(db: Session, product_id: str) -> Product:
    product = db.get(Product, product_id)
    if not product or product.status != "active":
        raise NotFound("Product not found")
    return product


def _active_seller(db: Session, seller_id: str) -> Seller:
    seller = db.get(Seller, seller_id)
    if not seller or seller.status != "active":
        raise NotFound("Seller not found")
    return seller


def _referral_out(referral, seller: Seller) -> ExternalCheckoutOut:
    return ExternalCheckoutOut(
        referral_id=referral.code,
        referral_code=referral.code,
        redirect_url=referral.destination_url,
        tracking_url=f"/external-orders/{referral.code}",
        checkout_mode=referral.checkout_mode,
        checkout_label=referral.checkout_label,
        product_name=referral.product_name,
        seller_name=seller.business_name,
        expires_at=referral.expires_at,
    )


@router.post("/public/products/{product_id}/external-checkout", response_model=ExternalCheckoutOut)
def product_external_checkout(
    product_id: str,
    payload: ExternalCheckoutIn,
    user: OptionalUser,
    db: Session = Depends(get_db),
):
    product = _active_product(db, product_id)
    seller = _active_seller(db, product.seller_id)
    website = _published_website(db, seller.id)
    referral = create_referral(
        db,
        seller=seller,
        website=website,
        product=product,
        user=user,
        quantity=payload.quantity,
        variant_id=payload.variant_id,
        return_url=payload.return_url,
    )
    return _referral_out(referral, seller)


@router.post("/public/sites/{slug}/external-checkout", response_model=ExternalCheckoutOut)
def site_external_checkout(
    slug: str,
    payload: ExternalCheckoutIn,
    user: OptionalUser,
    db: Session = Depends(get_db),
):
    website = (
        db.query(SellerWebsite)
        .filter(SellerWebsite.slug == slug, SellerWebsite.status == "published")
        .first()
    )
    if not website:
        raise NotFound("Website not found")
    seller = _active_seller(db, website.seller_id)
    product = None
    if payload.product_id:
        product = _active_product(db, payload.product_id)
        if product.seller_id != seller.id:
            raise NotFound("Product not found")
    referral = create_referral(
        db,
        seller=seller,
        website=website,
        product=product,
        user=user,
        quantity=payload.quantity,
        variant_id=payload.variant_id,
        return_url=payload.return_url,
    )
    return _referral_out(referral, seller)


@router.get("/public/external-orders/{code}")
def external_order_tracking(code: str, db: Session = Depends(get_db)):
    from app.models import ExternalCheckoutReferral

    referral = db.query(ExternalCheckoutReferral).filter(ExternalCheckoutReferral.code == code).first()
    if not referral:
        raise NotFound("Referral not found")
    return tracking_payload(db, referral)


def _raw_api_key(request: Request) -> str:
    raw = request.headers.get("X-API-Key", "").strip()
    if not raw:
        header = request.headers.get("Authorization", "")
        if header.lower().startswith("bearer mw_live_"):
            raw = header.split(" ", 1)[1].strip()
    return raw


@router.post("/external-orders/events", response_model=ExternalOrderEventOut)
async def external_order_event(
    payload: ExternalOrderEventIn,
    request: Request,
    seller: ApiKeySeller,
    db: Session = Depends(get_db),
):
    raw_body = await request.body()
    signature = request.headers.get("X-MinuteWay-Signature", "").strip()
    signature_verified = False
    if signature:
        raw_key = _raw_api_key(request)
        if not raw_key:
            raise Unauthorized("API key required to verify the webhook signature")
        expected = hmac.new(raw_key.encode(), raw_body, hashlib.sha256).hexdigest()
        provided = signature.removeprefix("sha256=").strip()
        if not hmac.compare_digest(expected, provided):
            raise Unauthorized("Invalid webhook signature")
        signature_verified = True
    elif settings.require_external_order_signature:
        raise Unauthorized("X-MinuteWay-Signature is required")

    referral, event, duplicate = record_event(
        db, seller=seller, payload=payload, signature_verified=signature_verified
    )
    order = db.get(Order, referral.order_id) if referral.order_id else None
    return ExternalOrderEventOut(
        duplicate=duplicate,
        referral_id=referral.code,
        referral_status=referral.status,
        supplier_order_id=payload.supplier_order_id,
        order_id=order.id if order else None,
        order_number=order.number if order else None,
        order_status=order.status if order else referral.status,
        payment_status=order.payment_status if order else referral.payment_status,
    )
