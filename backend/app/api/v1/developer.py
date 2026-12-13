import hashlib
import secrets

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentDeveloper, CurrentUser
from app.core.errors import Conflict, NotFound, ValidationError
from app.core.utils import unique_slug, utcnow
from app.models import App, AppInstallation, OAuthClient, User
from app.schemas.models import (
    AppCreateIn,
    AppOut,
    AppUpdateIn,
    MessageOut,
    OAuthClientCreateIn,
    OAuthClientOut,
)
from app.services import audit
from app.services.notifications import notify_admins

router = APIRouter(prefix="/developer", tags=["developer"])


@router.post("/enable")
def enable_developer(user: CurrentUser, db: Session = Depends(get_db)):
    if user.role in ("developer", "admin"):
        return {"message": "Developer access already enabled", "role": user.role}
    if user.role == "seller":
        user.role = "developer"
    else:
        user.role = "developer"
    audit.record(db, user, "developer.enabled", "user", user.id)
    db.commit()
    return {"message": "Developer access enabled", "role": user.role}


def _owned_app(db: Session, user: User, app_id: str) -> App:
    app = db.get(App, app_id)
    if not app:
        raise NotFound("App not found")
    if app.developer_user_id != user.id and user.role != "admin":
        raise NotFound("App not found")
    return app


@router.get("/apps", response_model=list[AppOut])
def my_apps(user: CurrentDeveloper, db: Session = Depends(get_db)):
    rows = (
        db.query(App)
        .filter(App.developer_user_id == user.id)
        .order_by(App.updated_at.desc())
        .all()
    )
    return [AppOut.model_validate(a) for a in rows]


@router.post("/apps", response_model=AppOut, status_code=201)
def create_app(payload: AppCreateIn, user: CurrentDeveloper, db: Session = Depends(get_db)):
    slug = unique_slug(db, App, payload.name)
    app = App(
        developer_user_id=user.id,
        slug=slug,
        name=payload.name.strip(),
        tagline=payload.tagline.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        website_url=payload.website_url.strip(),
        scopes=payload.scopes,
        status="draft",
        app_type=payload.app_type.strip(),
        pricing_model=payload.pricing_model,
        price_paise=payload.price_paise,
        trial_days=payload.trial_days,
        version=payload.version.strip() or "1.0.0",
        config_schema=payload.config_schema,
        default_config=payload.default_config,
        extension_slots=payload.extension_slots,
        compatibility=payload.compatibility,
        benefits=payload.benefits,
        permissions_explained=payload.permissions_explained,
        docs_url=payload.docs_url.strip(),
        support_email=payload.support_email.strip(),
    )
    db.add(app)
    audit.record(db, user, "app.created", "app", app.id, {"name": app.name})
    db.commit()
    db.refresh(app)
    return AppOut.model_validate(app)


@router.patch("/apps/{app_id}", response_model=AppOut)
def update_app(app_id: str, payload: AppUpdateIn, user: CurrentDeveloper, db: Session = Depends(get_db)):
    app = _owned_app(db, user, app_id)
    if app.status == "approved":
        raise ValidationError("Approved apps cannot be edited; contact support for a new review")
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(app, field, value)
    audit.record(db, user, "app.updated", "app", app.id, {"fields": sorted(data)})
    db.commit()
    return AppOut.model_validate(app)


@router.post("/apps/{app_id}/submit", response_model=AppOut)
def submit_app(app_id: str, user: CurrentDeveloper, db: Session = Depends(get_db)):
    app = _owned_app(db, user, app_id)
    if app.status not in ("draft", "rejected"):
        raise ValidationError("Only draft or rejected apps can be submitted")
    if not app.scopes:
        raise ValidationError("Choose at least one permission scope before submitting")
    app.status = "pending"
    app.rejection_reason = ""
    notify_admins(
        db,
        "app.submitted",
        "New app submitted for review",
        f"{app.name} by {user.name} is waiting for approval.",
        f"/admin/apps?app={app.id}",
    )
    audit.record(db, user, "app.submitted", "app", app.id)
    db.commit()
    return AppOut.model_validate(app)


@router.get("/apps/{app_id}/oauth-clients", response_model=list[OAuthClientOut])
def list_oauth_clients(app_id: str, user: CurrentDeveloper, db: Session = Depends(get_db)):
    _owned_app(db, user, app_id)
    rows = db.query(OAuthClient).filter(OAuthClient.app_id == app_id).all()
    return [
        OAuthClientOut(client_id=r.client_id, redirect_uris=r.redirect_uris or [], scopes=r.scopes or [])
        for r in rows
    ]


@router.post("/apps/{app_id}/oauth-clients", response_model=OAuthClientOut, status_code=201)
def create_oauth_client(
    app_id: str, payload: OAuthClientCreateIn, user: CurrentDeveloper, db: Session = Depends(get_db)
):
    app = _owned_app(db, user, app_id)
    if app.status != "approved":
        raise ValidationError("OAuth clients can be created after the app is approved")
    client_id = "mwc_" + secrets.token_hex(12)
    client_secret = "mws_" + secrets.token_urlsafe(32)
    db.add(
        OAuthClient(
            app_id=app.id,
            client_id=client_id,
            client_secret_hash=hashlib.sha256(client_secret.encode()).hexdigest(),
            redirect_uris=payload.redirect_uris,
            scopes=payload.scopes or app.scopes,
        )
    )
    audit.record(db, user, "oauth_client.created", "app", app.id, {"client_id": client_id})
    db.commit()
    return OAuthClientOut(
        client_id=client_id,
        client_secret=client_secret,
        redirect_uris=payload.redirect_uris,
        scopes=payload.scopes or app.scopes,
    )


@router.get("/apps/{app_id}/installations")
def app_installations(app_id: str, user: CurrentDeveloper, db: Session = Depends(get_db)):
    _owned_app(db, user, app_id)
    rows = db.query(AppInstallation).filter(AppInstallation.app_id == app_id).all()
    return {
        "count": len([r for r in rows if r.status == "active"]),
        "installations": [
            {"seller_id": r.seller_id, "status": r.status, "scopes": r.scopes, "installed_at": r.installed_at}
            for r in rows
        ],
    }
