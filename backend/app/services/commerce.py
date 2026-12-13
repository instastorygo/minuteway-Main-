import html
import secrets
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.errors import Forbidden, NotFound, ValidationError
from app.core.utils import new_id
from app.models import (
    EnquiryHandoff,
    ExternalCheckoutReferral,
    InventoryMovement,
    Order,
    OrderEvent,
    OrderItem,
    Product,
    ProductImage,
    Seller,
    SellerWebsite,
    SiteVisit,
)
from app.schemas.models import OrderOut, PublicOrderOut
from app.services import apps as app_service
from app.services import webhooks
from app.services.trust_engine import ensure_product_identity, record_order_created


def order_number() -> str:
    stamp = datetime.now(timezone.utc).strftime("%y%m%d")
    return f"MW-{stamp}-{secrets.token_hex(3).upper()}"


def order_out(db: Session, order: Order, include_events: bool = True) -> OrderOut:
    data = OrderOut.model_validate(order)
    website = db.get(SellerWebsite, order.website_id) if order.website_id else None
    if not website:
        website = db.query(SellerWebsite).filter(SellerWebsite.seller_id == order.seller_id).first()
    seller = db.get(Seller, order.seller_id)
    data.website_slug = website.slug if website else ""
    data.website_name = website.name if website else ""
    data.seller_name = seller.business_name if seller else ""
    referral = (
        db.query(ExternalCheckoutReferral)
        .filter(ExternalCheckoutReferral.order_id == order.id)
        .first()
    )
    data.external_referral_code = referral.code if referral else ""
    data.items = list(
        db.query(OrderItem).filter(OrderItem.order_id == order.id).order_by(OrderItem.id).all()
    )
    if include_events:
        data.events = list(
            db.query(OrderEvent)
            .filter(OrderEvent.order_id == order.id)
            .order_by(OrderEvent.created_at)
            .all()
        )
    return data


def public_order_out(db: Session, order: Order) -> PublicOrderOut:
    seller = db.get(Seller, order.seller_id)
    website = db.get(SellerWebsite, order.website_id) if order.website_id else None
    if not website:
        website = (
            db.query(SellerWebsite).filter(SellerWebsite.seller_id == order.seller_id).first()
        )
    tracking_url = ""
    if website:
        tracking_url = f"/site/{website.slug}/order/{order.public_token}"
    data = order_out(db, order)
    data.internal_notes = ""
    return PublicOrderOut(
        order=data,
        seller=seller,
        website=website,
        tracking_url=tracking_url,
    )


def _inr(paise: int) -> str:
    return f"₹{paise / 100:,.2f}"


def invoice_html(db: Session, order: Order) -> str:
    seller = db.get(Seller, order.seller_id)
    website = db.get(SellerWebsite, order.website_id) if order.website_id else None
    if not website:
        website = (
            db.query(SellerWebsite).filter(SellerWebsite.seller_id == order.seller_id).first()
        )
    items = (
        db.query(OrderItem)
        .filter(OrderItem.order_id == order.id)
        .order_by(OrderItem.id)
        .all()
    )
    rows = "".join(
        f"<tr><td>{html.escape(item.product_name)}</td><td>{html.escape(item.sku or '—')}</td>"
        f"<td>{item.quantity} {html.escape(item.unit)}</td><td>{_inr(item.unit_price_paise)}</td>"
        f"<td>{_inr(item.line_total_paise)}</td></tr>"
        for item in items
    )
    seller_name = html.escape(seller.business_name if seller else "Seller")
    seller_address = html.escape(
        ", ".join(part for part in [seller.address, seller.city, seller.state, seller.pincode] if part)
        if seller
        else ""
    )
    seller_contact = html.escape(
        " · ".join(part for part in [seller.phone, seller.notification_email] if part) if seller else ""
    )
    website_line = (
        f"<p class=\"muted\">Website: {html.escape(website.name)} · /site/{html.escape(website.slug)}</p>"
        if website
        else ""
    )
    courier = ""
    if order.courier or order.tracking_number:
        courier = (
            "<div class=\"box\"><strong>Courier</strong><br>"
            f"{html.escape(order.courier or 'Courier')}"
            + (f" · {html.escape(order.tracking_number)}" if order.tracking_number else "")
            + (f"<br><a href=\"{html.escape(order.tracking_url)}\">Track parcel</a>" if order.tracking_url else "")
            + "</div>"
        )
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Invoice {html.escape(order.number)}</title>
<style>
body{{font:14px/1.5 Arial,Helvetica,sans-serif;color:#212121;background:#f4f4f4;margin:0;padding:28px}}
.invoice{{max-width:820px;margin:auto;background:white;border:1px solid #e0e0e0;border-radius:6px;padding:30px}}
h1{{margin:0;color:#143c6b;font-size:24px}}h2{{font-size:16px;color:#143c6b;margin:24px 0 8px}}
.muted{{color:#777}}.row{{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}}
table{{width:100%;border-collapse:collapse;margin-top:10px}}th,td{{text-align:left;border-bottom:1px solid #e0e0e0;padding:9px 6px;font-size:13px}}
th{{background:#f7f7f7;color:#777}}td:last-child,th:last-child{{text-align:right}}
.box{{background:#f7f7f7;border:1px solid #e0e0e0;border-radius:9px;padding:12px;margin-top:12px;font-size:13px}}
.total{{font-size:18px;font-weight:800;color:#143c6b}}.print{{margin-top:22px}}
@media print{{body{{background:white;padding:0}}.invoice{{border:0}}.print{{display:none}}}}
</style></head><body><div class="invoice">
<div class="row"><div><h1>{seller_name}</h1><p class="muted">{seller_address}<br>{seller_contact}</p>{website_line}</div>
<div style="text-align:right"><div class="muted">Invoice</div><h1>{html.escape(order.number)}</h1><div class="muted">{order.placed_at.strftime('%d %b %Y')}</div></div></div>
<h2>Bill to</h2><div>{html.escape(order.customer_name)}<br><span class="muted">{html.escape(order.customer_phone)} · {html.escape(order.customer_email)}<br>{html.escape(order.shipping_address)}<br>{html.escape(order.shipping_city)} {html.escape(order.shipping_state)} {html.escape(order.shipping_pincode)}</span></div>
<table><thead><tr><th>Product</th><th>SKU</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>{rows}</tbody></table>
<div class="box"><div class="row"><span>Subtotal</span><strong>{_inr(order.subtotal_paise)}</strong></div>
<div class="row"><span>Shipping</span><strong>{_inr(order.shipping_paise) if order.shipping_paise else 'Seller will confirm'}</strong></div>
<div class="row total"><span>Total</span><span>{_inr(order.total_paise)}</span></div>
<div class="row muted"><span>Payment</span><span>{'Cash on delivery' if order.payment_method == 'cod' else 'Online'} · {html.escape(order.payment_status.replace('_', ' ').title())}</span></div></div>
{courier}
<p class="muted" style="margin-top:20px">This invoice is issued by the seller. MinuteWay provides the storefront and order-tracking tools. Questions? Contact {seller_name}{(' on ' + html.escape(seller.phone)) if seller and seller.phone else ''}.</p>
<button class="print" onclick="window.print()">Print / save as PDF</button>
</div></body></html>"""


def _product_image(db: Session, product_id: str) -> str:
    image = (
        db.query(ProductImage)
        .filter(ProductImage.product_id == product_id)
        .order_by(ProductImage.sort_order)
        .first()
    )
    return image.path if image else ""


def checkout_from_handoff(db: Session, website: SellerWebsite, token: str):
    handoff = db.query(EnquiryHandoff).filter(EnquiryHandoff.token == token).first()
    if not handoff or handoff.seller_id != website.seller_id:
        raise NotFound("This order link is not valid")
    now = datetime.now(timezone.utc)
    if handoff.used_at or handoff.expires_at.replace(tzinfo=timezone.utc) < now:
        raise ValidationError("This order link has expired. Send a fresh enquiry or contact the seller.")
    from app.models import Enquiry, EnquiryItem

    enquiry = db.get(Enquiry, handoff.enquiry_id)
    if not enquiry:
        raise NotFound("This order link is not valid")
    items = []
    for row in db.query(EnquiryItem).filter(EnquiryItem.enquiry_id == enquiry.id).all():
        if not row.product_id:
            continue
        product = db.get(Product, row.product_id)
        if not product or product.status != "active" or product.seller_id != website.seller_id:
            continue
        items.append(
            {
                "product_id": product.id,
                "name": product.name,
                "sku": product.sku,
                "quantity": row.quantity,
                "unit_price_paise": product.price_paise,
                "image_path": _product_image(db, product.id),
            }
        )
    return handoff, enquiry, items


def place_order(db: Session, website: SellerWebsite, payload, user_id: str | None):
    if not website.accept_orders:
        raise ValidationError("This seller is not accepting orders on the website yet")
    if website.require_login and not user_id:
        raise Forbidden("Sign in to place this order")
    seller = db.get(Seller, website.seller_id)
    if not seller or seller.status != "active":
        raise NotFound("Seller not found")

    quantities: dict[str, int] = {}
    for row in payload.items:
        quantities[row.product_id] = quantities.get(row.product_id, 0) + row.quantity

    products = {
        p.id: p
        for p in db.query(Product)
        .filter(Product.id.in_(quantities), Product.seller_id == seller.id, Product.status == "active")
        .with_for_update()
        .all()
    }
    missing = set(quantities) - set(products)
    if missing:
        raise ValidationError("Some products are no longer available", {"product_ids": sorted(missing)})

    for product_id, quantity in quantities.items():
        product = products[product_id]
        if product.track_inventory and quantity > product.stock_quantity:
            raise ValidationError(
                f"Only {product.stock_quantity} {product.unit}(s) of {product.name} are in stock",
                {"product_id": product.id, "available": product.stock_quantity},
            )

    handoff = None
    if payload.handoff_token:
        handoff = db.query(EnquiryHandoff).filter(EnquiryHandoff.token == payload.handoff_token).first()
        if not handoff or handoff.seller_id != seller.id:
            raise NotFound("This order link is not valid")
        now = datetime.now(timezone.utc)
        if handoff.used_at or handoff.expires_at.replace(tzinfo=timezone.utc) < now:
            raise ValidationError("This order link has expired")

    subtotal = 0
    for product_id, quantity in quantities.items():
        subtotal += products[product_id].price_paise * quantity

    checkout_extensions = app_service.website_extensions(db, seller, "checkout")
    order_extensions = app_service.website_extensions(db, seller, "order")
    app_fee = app_service.checkout_fee_paise(db, seller, payload.payment_method)
    needs_verification = any(ext["kind"] == "order_verification" for ext in [*checkout_extensions, *order_extensions])
    verification_code = f"{secrets.randbelow(900000) + 100000}" if needs_verification else ""

    order = Order(
        number=order_number(),
        public_token=secrets.token_urlsafe(24),
        seller_id=seller.id,
        website_id=website.id,
        customer_user_id=user_id,
        enquiry_id=handoff.enquiry_id if handoff else None,
        status="pending",
        payment_status="cod_pending" if payload.payment_method == "cod" else "pending",
        payment_method=payload.payment_method,
        customer_name=payload.customer_name.strip(),
        customer_email=payload.customer_email.strip().lower(),
        customer_phone=payload.customer_phone.strip(),
        shipping_address=payload.shipping_address.strip(),
        shipping_city=payload.shipping_city.strip(),
        shipping_state=payload.shipping_state.strip(),
        shipping_pincode=payload.shipping_pincode.strip(),
        subtotal_paise=subtotal,
        shipping_paise=0,
        app_fee_paise=app_fee,
        total_paise=subtotal + app_fee,
        app_extensions={
            "applied": [{"app": ext["app_slug"], "kind": ext["kind"]} for ext in [*checkout_extensions, *order_extensions]],
            "cod_fee_paise": app_fee,
            "customer_input": payload.extension_data or {},
        },
        verification_code=verification_code,
        verification_status="pending" if verification_code else "not_required",
        notes=payload.notes.strip(),
        source="handoff" if handoff else "website",
    )
    db.add(order)
    db.flush()

    for product_id, quantity in quantities.items():
        product = products[product_id]
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=product.id,
                product_name=product.name,
                sku=product.sku,
                unit=product.unit,
                quantity=quantity,
                unit_price_paise=product.price_paise,
                line_total_paise=product.price_paise * quantity,
            )
        )
        ensure_product_identity(db, product)
        if product.track_inventory:
            product.stock_quantity -= quantity
            if product.stock_quantity <= 0:
                product.stock_status = "out_of_stock"
            db.add(
                InventoryMovement(
                    seller_id=seller.id,
                    product_id=product.id,
                    order_id=order.id,
                    delta=-quantity,
                    reason="sale",
                    note=f"Order {order.number}",
                )
            )

    db.add(
        OrderEvent(
            order_id=order.id,
            event_type="order.placed",
            actor_role="customer",
            note=f"Order placed on {website.name}",
            meta={
                "payment_method": payload.payment_method,
                "source": order.source,
                "app_fee_paise": app_fee,
                "verification_required": bool(verification_code),
            },
        )
    )
    record_order_created(db, order, user_id)
    if verification_code:
        db.add(
            OrderEvent(
                order_id=order.id,
                event_type="order.verification_requested",
                actor_role="system",
                note="An app added a handover verification code to this order.",
                meta={"verification_status": "pending"},
            )
        )
    if payload.visitor_id:
        db.add(
            SiteVisit(
                website_id=website.id,
                seller_id=seller.id,
                user_id=user_id,
                visitor_id=payload.visitor_id,
                event="order_placed",
                path=f"/site/{website.slug}/checkout",
            )
        )
    if handoff:
        handoff.used_at = datetime.now(timezone.utc)
        db.add(
            OrderEvent(
                order_id=order.id,
                event_type="handoff.used",
                actor_role="system",
                note="Items came from a MinuteWay enquiry",
                meta={"handoff_id": handoff.id, "enquiry_id": handoff.enquiry_id},
            )
        )
    event_payload = {
        "order_id": order.id,
        "number": order.number,
        "public_token": order.public_token,
        "status": order.status,
        "payment_status": order.payment_status,
        "total_paise": order.total_paise,
        "app_fee_paise": order.app_fee_paise,
        "website_id": website.id,
        "customer_email": order.customer_email,
    }
    webhooks.dispatch_event(db, seller.id, "order.created", event_payload)
    app_service.dispatch_app_event(db, seller.id, "order.created", event_payload)
    db.commit()
    db.refresh(order)
    return order
