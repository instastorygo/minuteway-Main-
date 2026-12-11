import hashlib
import secrets

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentSeller, CurrentUser
from app.core.errors import Conflict, NotFound, ValidationError
from app.core.utils import new_id, utcnow
from app.models import (
    ApiKey,
    App,
    AppInstallation,
    IntegrationConnection,
    IntegrationLead,
    Seller,
    VerificationRequest,
    WebhookDelivery,
    WebhookEndpoint,
    WhatsAppConnection,
)
from app.schemas.models import (
    ApiKeyCreateIn,
    ApiKeyOut,
    AppInstallIn,
    AppOut,
    IntegrationCreateIn,
    IntegrationOut,
    LeadOut,
    LeadStatusIn,
    MessageOut,
    VerificationOut,
    VerificationSubmitIn,
    WebhookCreateIn,
    WebhookOut,
    WhatsAppConnectionIn,
)
from app.services import audit
from app.services.notifications import notify_admins

router = APIRouter(prefix="/seller", tags=["seller-trust"])


@router.get("/verification")
def verification_status(seller: CurrentSeller, db: Session = Depends(get_db)):
    latest = (
        db.query(VerificationRequest)
        .filter(VerificationRequest.seller_id == seller.id)
        .order_by(VerificationRequest.submitted_at.desc())
        .first()
    )
    return {
        "seller_status": seller.verification_status,
        "request": VerificationOut.model_validate(latest) if latest else None,
    }


@router.post("/verification", response_model=VerificationOut, status_code=201)
def submit_verification(
    payload: VerificationSubmitIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    pending = (
        db.query(VerificationRequest)
        .filter(VerificationRequest.seller_id == seller.id, VerificationRequest.status == "pending")
        .first()
    )
    if pending:
        raise Conflict("A verification request is already pending")
    if not payload.gstin and not payload.pan and not payload.id_proof_path:
        raise ValidationError("Provide at least one identity document: GSTIN, PAN or an ID proof upload")
    row = VerificationRequest(
        seller_id=seller.id,
        business_type=payload.business_type.strip(),
        gstin=payload.gstin.strip().upper(),
        pan=payload.pan.strip().upper(),
        address_proof_path=payload.address_proof_path.strip(),
        id_proof_path=payload.id_proof_path.strip(),
        notes=payload.notes.strip(),
    )
    db.add(row)
    seller.verification_status = "pending"
    if payload.gstin:
        seller.gstin = row.gstin
    if payload.pan:
        seller.pan = row.pan
    notify_admins(
        db,
        "verification.submitted",
        "New seller verification request",
        f"{seller.business_name} submitted business documents.",
        f"/admin/verifications?request={row.id}",
    )
    audit.record(db, user, "verification.submitted", "verification", row.id)
    db.commit()
    db.refresh(row)
    return VerificationOut.model_validate(row)


@router.get("/integrations", response_model=list[IntegrationOut])
def list_integrations(seller: CurrentSeller, db: Session = Depends(get_db)):
    rows = (
        db.query(IntegrationConnection)
        .filter(IntegrationConnection.seller_id == seller.id)
        .order_by(IntegrationConnection.created_at.desc())
        .all()
    )
    return [IntegrationOut.model_validate(r) for r in rows]


@router.post("/integrations", response_model=IntegrationOut, status_code=201)
def create_integration(
    payload: IntegrationCreateIn, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)
):
    if payload.provider != "custom" and not payload.base_url:
        raise ValidationError("A website URL is required for this provider")
    row = IntegrationConnection(
        seller_id=seller.id,
        provider=payload.provider,
        name=payload.name.strip() or payload.provider.title(),
        base_url=payload.base_url.strip(),
        config=payload.config,
        status="pending",
    )
    db.add(row)
    audit.record(db, user, "integration.created", "integration", row.id, {"provider": row.provider})
    db.commit()
    db.refresh(row)
    return IntegrationOut.model_validate(row)


@router.delete("/integrations/{integration_id}")
def delete_integration(
    integration_id: str, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)
):
    row = db.get(IntegrationConnection, integration_id)
    if not row or row.seller_id != seller.id:
        raise NotFound("Integration not found")
    db.delete(row)
    audit.record(db, user, "integration.deleted", "integration", integration_id)
    db.commit()
    return MessageOut(message="Integration removed")


@router.get("/api-keys", response_model=list[ApiKeyOut])
def list_api_keys(seller: CurrentSeller, db: Session = Depends(get_db)):
    rows = (
        db.query(ApiKey)
        .filter(ApiKey.seller_id == seller.id)
        .order_by(ApiKey.created_at.desc())
        .all()
    )
    return [
        ApiKeyOut(
            id=r.id, name=r.name, prefix=r.prefix, created_at=r.created_at,
            last_used_at=r.last_used_at, revoked_at=r.revoked_at,
        )
        for r in rows
    ]


@router.post("/api-keys", response_model=ApiKeyOut, status_code=201)
def create_api_key(payload: ApiKeyCreateIn, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    raw = "mw_live_" + secrets.token_urlsafe(32)
    row = ApiKey(
        seller_id=seller.id,
        name=payload.name.strip(),
        prefix=raw[:12],
        key_hash=hashlib.sha256(raw.encode()).hexdigest(),
    )
    db.add(row)
    audit.record(db, user, "api_key.created", "api_key", row.id, {"name": row.name})
    db.commit()
    db.refresh(row)
    return ApiKeyOut(
        id=row.id, name=row.name, prefix=row.prefix, key=raw,
        created_at=row.created_at, last_used_at=None, revoked_at=None,
    )


@router.delete("/api-keys/{key_id}")
def revoke_api_key(key_id: str, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    row = db.get(ApiKey, key_id)
    if not row or row.seller_id != seller.id:
        raise NotFound("API key not found")
    if not row.revoked_at:
        row.revoked_at = utcnow()
        audit.record(db, user, "api_key.revoked", "api_key", row.id)
        db.commit()
    return MessageOut(message="API key revoked")


@router.get("/webhooks", response_model=list[WebhookOut])
def list_webhooks(seller: CurrentSeller, db: Session = Depends(get_db)):
    rows = (
        db.query(WebhookEndpoint)
        .filter(WebhookEndpoint.seller_id == seller.id)
        .order_by(WebhookEndpoint.created_at.desc())
        .all()
    )
    return [
        WebhookOut(
            id=r.id, url=r.url, events=r.events or [], is_active=r.is_active, created_at=r.created_at
        )
        for r in rows
    ]


@router.post("/webhooks", response_model=WebhookOut, status_code=201)
def create_webhook(payload: WebhookCreateIn, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    from app.core.constants import WEBHOOK_EVENTS

    unknown = [e for e in payload.events if e not in WEBHOOK_EVENTS]
    if unknown:
        raise ValidationError(f"Unknown webhook events: {unknown}")
    secret = payload.secret.strip() or "whsec_" + secrets.token_hex(24)
    row = WebhookEndpoint(
        seller_id=seller.id,
        url=payload.url.strip(),
        secret=secret,
        events=sorted(set(payload.events)),
    )
    db.add(row)
    audit.record(db, user, "webhook.created", "webhook", row.id, {"events": row.events})
    db.commit()
    db.refresh(row)
    return WebhookOut(
        id=row.id, url=row.url, events=row.events, is_active=row.is_active,
        secret=secret, created_at=row.created_at,
    )


@router.delete("/webhooks/{webhook_id}")
def delete_webhook(webhook_id: str, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    row = db.get(WebhookEndpoint, webhook_id)
    if not row or row.seller_id != seller.id:
        raise NotFound("Webhook not found")
    row.is_active = False
    audit.record(db, user, "webhook.disabled", "webhook", row.id)
    db.commit()
    return MessageOut(message="Webhook disabled")


@router.get("/webhooks/{webhook_id}/deliveries")
def webhook_deliveries(
    webhook_id: str,
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    limit: int = Query(default=20, ge=1, le=100),
):
    row = db.get(WebhookEndpoint, webhook_id)
    if not row or row.seller_id != seller.id:
        raise NotFound("Webhook not found")
    deliveries = (
        db.query(WebhookDelivery)
        .filter(WebhookDelivery.endpoint_id == webhook_id)
        .order_by(WebhookDelivery.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": d.id,
            "event": d.event,
            "status": d.status,
            "attempts": d.attempts,
            "response_code": d.response_code,
            "last_error": d.last_error,
            "created_at": d.created_at,
            "delivered_at": d.delivered_at,
        }
        for d in deliveries
    ]


@router.get("/whatsapp-connection")
def whatsapp_connection(seller: CurrentSeller, db: Session = Depends(get_db)):
    row = db.query(WhatsAppConnection).filter(WhatsAppConnection.seller_id == seller.id).first()
    if row:
        return {
            "id": row.id,
            "phone": row.phone,
            "mode": row.mode,
            "status": row.status,
            "provider_waba_id": row.provider_waba_id,
            "connected_at": row.connected_at,
            "last_verified_at": row.last_verified_at,
            "note": "Click-to-chat opens WhatsApp; it does not confirm message delivery."
            if row.mode == "click_to_chat"
            else "Cloud API messaging requires approved WhatsApp Business credentials.",
        }
    return {
        "id": "",
        "phone": seller.whatsapp_number,
        "mode": "click_to_chat",
        "status": "connected" if seller.whatsapp_number else "disabled",
        "provider_waba_id": "",
        "connected_at": None,
        "last_verified_at": None,
        "note": "Add or update your authorised WhatsApp number to enable buyer handoff.",
    }


@router.post("/whatsapp-connection")
def save_whatsapp_connection(
    payload: WhatsAppConnectionIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    row = db.query(WhatsAppConnection).filter(WhatsAppConnection.seller_id == seller.id).first()
    status = "pending_credentials" if payload.mode == "cloud_api" else "connected"
    if not row:
        row = WhatsAppConnection(seller_id=seller.id)
        db.add(row)
    row.phone = payload.phone.strip()
    row.mode = payload.mode
    row.status = status
    row.provider_waba_id = payload.provider_waba_id.strip()
    row.connected_at = utcnow() if status == "connected" else None
    row.last_verified_at = utcnow()
    seller.whatsapp_number = row.phone
    audit.record(db, user, "whatsapp.connection_saved", "seller", seller.id, {"mode": row.mode, "status": row.status})
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "phone": row.phone,
        "mode": row.mode,
        "status": row.status,
        "provider_waba_id": row.provider_waba_id,
        "connected_at": row.connected_at,
        "last_verified_at": row.last_verified_at,
        "note": "Click-to-chat is active." if row.mode == "click_to_chat" else "Add WhatsApp Cloud API credentials before API messaging can send.",
    }


@router.delete("/whatsapp-connection")
def disconnect_whatsapp(seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    row = db.query(WhatsAppConnection).filter(WhatsAppConnection.seller_id == seller.id).first()
    if row:
        row.status = "disabled"
        row.connected_at = None
    seller.whatsapp_number = ""
    audit.record(db, user, "whatsapp.connection_disabled", "seller", seller.id)
    db.commit()
    return MessageOut(message="WhatsApp connection disabled")


@router.get("/integration-leads", response_model=list[LeadOut])
def integration_leads(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    status: str | None = Query(default=None, max_length=20),
    limit: int = Query(default=50, ge=1, le=200),
):
    query = db.query(IntegrationLead).filter(IntegrationLead.seller_id == seller.id)
    if status:
        query = query.filter(IntegrationLead.status == status)
    rows = query.order_by(IntegrationLead.created_at.desc()).limit(limit).all()
    return [LeadOut.model_validate(row) for row in rows]


@router.patch("/integration-leads/{lead_id}", response_model=LeadOut)
def update_integration_lead(
    lead_id: str,
    payload: LeadStatusIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    lead = db.get(IntegrationLead, lead_id)
    if not lead or lead.seller_id != seller.id:
        raise NotFound("Lead not found")
    lead.status = payload.status
    audit.record(db, user, "integration.lead_status", "integration_lead", lead.id, {"status": lead.status})
    db.commit()
    db.refresh(lead)
    return LeadOut.model_validate(lead)


@router.get("/apps")
def installed_apps(seller: CurrentSeller, db: Session = Depends(get_db)):
    approved = db.query(App).filter(App.status == "approved").order_by(App.name).all()
    installations = {
        i.app_id: i
        for i in db.query(AppInstallation).filter(AppInstallation.seller_id == seller.id).all()
    }
    return {
        "apps": [AppOut.model_validate(a) for a in approved],
        "installations": [
            {
                "app_id": i.app_id,
                "status": i.status,
                "scopes": i.scopes,
                "installed_at": i.installed_at,
            }
            for i in installations.values()
            if i.status == "active"
        ],
    }


@router.post("/apps/{slug}/install", response_model=MessageOut, status_code=201)
def install_app(
    slug: str, payload: AppInstallIn, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)
):
    app = db.query(App).filter(App.slug == slug, App.status == "approved").first()
    if not app:
        raise NotFound("App not found")
    requested = set(payload.scopes or app.scopes or [])
    if not requested.issubset(set(app.scopes or [])):
        raise ValidationError("Requested scopes exceed the app's approved scopes")
    installation = (
        db.query(AppInstallation)
        .filter(AppInstallation.app_id == app.id, AppInstallation.seller_id == seller.id)
        .first()
    )
    if installation:
        installation.status = "active"
        installation.scopes = sorted(requested)
        installation.uninstalled_at = None
    else:
        db.add(
            AppInstallation(
                app_id=app.id,
                seller_id=seller.id,
                status="active",
                scopes=sorted(requested),
            )
        )
        app.install_count += 1
    audit.record(db, user, "app.installed", "app", app.id, {"scopes": sorted(requested)})
    db.commit()
    return MessageOut(message=f"{app.name} installed")


@router.delete("/apps/{slug}/install", response_model=MessageOut)
def uninstall_app(slug: str, seller: CurrentSeller, user: CurrentUser, db: Session = Depends(get_db)):
    app = db.query(App).filter(App.slug == slug).first()
    if not app:
        raise NotFound("App not found")
    installation = (
        db.query(AppInstallation)
        .filter(AppInstallation.app_id == app.id, AppInstallation.seller_id == seller.id)
        .first()
    )
    if installation and installation.status == "active":
        installation.status = "uninstalled"
        installation.uninstalled_at = utcnow()
        app.install_count = max(0, app.install_count - 1)
        audit.record(db, user, "app.uninstalled", "app", app.id)
        db.commit()
    return MessageOut(message=f"{app.name} uninstalled")
