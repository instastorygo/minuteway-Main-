from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import CurrentSeller, CurrentUser
from app.core.errors import NotFound, ValidationError
from app.models import App, AppEvent, AppInstallation, SellerAppProfile
from app.schemas.models import (
    AppAdvisorIn,
    AppAdvisorOut,
    AppAdvisorProfileOut,
    AppCatalogItemOut,
    AppCatalogOut,
    AppCompatibilityOut,
    AppEventOut,
    AppInstallationOut,
    AppInstallationUpdateIn,
    AppInstallIn,
    AppOut,
    AppRecommendationOut,
    MessageOut,
)
from app.services import apps as app_service
from app.services import audit

router = APIRouter(prefix="/seller/apps", tags=["seller apps"])


def _app_out(app: App) -> AppOut:
    return AppOut.model_validate(app)


def _installation_out(row: AppInstallation) -> AppInstallationOut:
    return AppInstallationOut(
        id=row.id,
        app_id=row.app_id,
        status=row.status,
        enabled=row.enabled,
        scopes=row.scopes or [],
        config=row.config or {},
        installed_version=row.installed_version or "",
        subscription_status=row.subscription_status,
        trial_ends_at=row.trial_ends_at,
        last_error=row.last_error,
        last_error_at=row.last_error_at,
        installed_at=row.installed_at,
        updated_at=row.updated_at,
    )


def _profile_out(profile: dict) -> AppAdvisorProfileOut:
    return AppAdvisorProfileOut(
        seller_type=profile["seller_type"],
        business_category=profile["business_category"],
        target_segments=profile["target_segments"],
        sales_channels=profile["sales_channels"],
        goals=profile["goals"],
        product_count=profile["product_count"],
        order_count=profile["order_count"],
        enquiry_count=profile["enquiry_count"],
        top_categories=profile["top_categories"],
        sales_modes=profile["sales_modes"],
        website_status=profile["website_status"],
        notes=profile["notes"],
    )


def _compat_out(comp: dict) -> AppCompatibilityOut:
    return AppCompatibilityOut(**comp)


def _recommendation_out(row: dict) -> AppRecommendationOut:
    return AppRecommendationOut(
        app=_app_out(row["app"]),
        score=row["score"],
        reasons=row["reasons"],
        benefit=row["benefit"],
        suggested_config=row["suggested_config"],
        compatibility=_compat_out(row["compatibility"]),
    )


def _app_by_slug(db: Session, slug: str) -> App:
    app = db.query(App).filter(App.slug == slug, App.status == "approved").first()
    if not app:
        raise NotFound("App not found")
    return app


def _installation(db: Session, seller_id: str, app_id: str) -> AppInstallation | None:
    return (
        db.query(AppInstallation)
        .filter(AppInstallation.app_id == app_id, AppInstallation.seller_id == seller_id)
        .first()
    )


@router.get("", response_model=AppCatalogOut)
def catalog(seller: CurrentSeller, db: Session = Depends(get_db)):
    data = app_service.catalog(db, seller)
    profile = data["profile"]
    return AppCatalogOut(
        categories=data["categories"],
        apps=[
            AppCatalogItemOut(
                app=_app_out(item["app"]),
                installation=_installation_out(item["installation"]) if item["installation"] else None,
                compatibility=_compat_out(item["compatibility"]),
                recommended=item["recommended"],
                recommendation_reasons=item["recommendation_reasons"],
            )
            for item in data["apps"]
        ],
        installations=[_installation_out(row) for row in data["installations"]],
        profile=_profile_out(profile),
        recommendations=[_recommendation_out(row) for row in data["recommendations"]],
    )


@router.get("/recommendations", response_model=AppAdvisorOut)
def recommendations(seller: CurrentSeller, db: Session = Depends(get_db)):
    profile = app_service.seller_profile(db, seller)
    rows = app_service.recommend_apps(db, seller, profile)
    installed = (
        db.query(AppInstallation)
        .filter(
            AppInstallation.seller_id == seller.id,
            AppInstallation.status != "uninstalled",
        )
        .count()
    )
    return AppAdvisorOut(
        profile=_profile_out(profile),
        recommendations=[_recommendation_out(row) for row in rows],
        installed_count=installed,
        summary=(
            f"I found {len(rows)} apps that fit your {profile['seller_type']} business"
            + (f" in {profile['top_category_names'][0]}" if profile.get("top_category_names") else "")
            + ". Install only what closes a real gap; you can change this any time."
        ),
    )


@router.post("/advisor", response_model=AppAdvisorOut)
def update_advisor(
    payload: AppAdvisorIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    stored = db.query(SellerAppProfile).filter(SellerAppProfile.seller_id == seller.id).first()
    if not stored:
        stored = SellerAppProfile(seller_id=seller.id)
        db.add(stored)
        db.flush()
    stored.business_category = payload.business_category.strip()
    stored.target_segments = sorted(set(payload.target_segments))
    stored.sales_channels = sorted(set(payload.sales_channels))
    stored.goals = sorted(set(payload.goals))
    stored.notes = payload.notes.strip()
    audit.record(db, user, "app.advisor_profile_updated", "seller_app_profile", stored.id, {
        "goals": stored.goals,
        "channels": stored.sales_channels,
        "segments": stored.target_segments,
    })
    db.commit()
    profile = app_service.seller_profile(db, seller)
    rows = app_service.recommend_apps(db, seller, profile)
    installed = (
        db.query(AppInstallation)
        .filter(
            AppInstallation.seller_id == seller.id,
            AppInstallation.status != "uninstalled",
        )
        .count()
    )
    return AppAdvisorOut(
        profile=_profile_out(profile),
        recommendations=[_recommendation_out(row) for row in rows],
        installed_count=installed,
        summary="Your business profile is updated. Recommendations now reflect your goals and channels.",
    )


@router.get("/installed", response_model=list[AppInstallationOut])
def installed(seller: CurrentSeller, db: Session = Depends(get_db)):
    rows = (
        db.query(AppInstallation)
        .filter(AppInstallation.seller_id == seller.id, AppInstallation.status != "uninstalled")
        .order_by(AppInstallation.installed_at.desc())
        .all()
    )
    return [_installation_out(row) for row in rows]


@router.get("/events", response_model=list[AppEventOut])
def events(
    seller: CurrentSeller,
    db: Session = Depends(get_db),
    app_slug: str | None = Query(default=None, max_length=120),
    status: str | None = Query(default=None, max_length=20),
    limit: int = Query(default=50, ge=1, le=200),
):
    query = db.query(AppEvent).filter(AppEvent.seller_id == seller.id)
    if app_slug:
        app = db.query(App).filter(App.slug == app_slug).first()
        if not app:
            raise NotFound("App not found")
        query = query.filter(AppEvent.app_id == app.id)
    if status:
        query = query.filter(AppEvent.status == status)
    rows = query.order_by(AppEvent.created_at.desc()).limit(limit).all()
    return [AppEventOut.model_validate(row) for row in rows]


@router.get("/{slug}", response_model=AppCatalogItemOut)
def detail(slug: str, seller: CurrentSeller, db: Session = Depends(get_db)):
    app = _app_by_slug(db, slug)
    profile = app_service.seller_profile(db, seller)
    comp = app_service.compatibility(app, profile)
    installation = _installation(db, seller.id, app.id)
    recommendation = next(
        (row for row in app_service.recommend_apps(db, seller, profile, limit=50) if row["app"].id == app.id),
        None,
    )
    return AppCatalogItemOut(
        app=_app_out(app),
        installation=_installation_out(installation) if installation and installation.status != "uninstalled" else None,
        compatibility=_compat_out(comp),
        recommended=bool(recommendation),
        recommendation_reasons=recommendation["reasons"] if recommendation else [],
    )


@router.post("/{slug}/install", response_model=AppInstallationOut, status_code=201)
def install(
    slug: str,
    payload: AppInstallIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    app = _app_by_slug(db, slug)
    installation = app_service.install(db, seller, app, payload.scopes, payload.config)
    audit.record(db, user, "app.installed", "app", app.id, {
        "scopes": installation.scopes,
        "version": installation.installed_version,
    })
    db.commit()
    db.refresh(installation)
    return _installation_out(installation)


@router.delete("/{slug}/install", response_model=MessageOut)
def uninstall(
    slug: str,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    app = _app_by_slug(db, slug)
    app_service.uninstall(db, seller, app)
    audit.record(db, user, "app.uninstalled", "app", app.id)
    db.commit()
    return MessageOut(message=f"{app.name} uninstalled")


@router.patch("/{slug}/installation", response_model=AppInstallationOut)
def update_installation(
    slug: str,
    payload: AppInstallationUpdateIn,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    app = _app_by_slug(db, slug)
    installation = app_service.update_installation(
        db,
        seller,
        app,
        enabled=payload.enabled,
        config=payload.config,
        scopes=payload.scopes,
        installed_version=payload.installed_version,
    )
    audit.record(db, user, "app.installation_updated", "app", app.id, {
        "enabled": installation.enabled,
        "fields": sorted(payload.model_dump(exclude_unset=True)),
    })
    db.commit()
    db.refresh(installation)
    return _installation_out(installation)


@router.post("/{slug}/test-webhook", response_model=MessageOut, status_code=202)
def test_webhook(
    slug: str,
    seller: CurrentSeller,
    user: CurrentUser,
    db: Session = Depends(get_db),
):
    app = _app_by_slug(db, slug)
    installation = _installation(db, seller.id, app.id)
    if not installation or installation.status == "uninstalled":
        raise ValidationError("Install this app first")
    url = ((installation.config or {}).get("webhook_url") or "").strip()
    if not url:
        raise ValidationError("Add a webhook_url in the app configuration first")
    app_service.dispatch_app_event(db, seller.id, "app.test", {
        "app": app.slug,
        "seller_id": seller.id,
        "message": "MinuteWay test webhook",
    })
    audit.record(db, user, "app.webhook_test", "app", app.id, {"url": url})
    db.commit()
    return MessageOut(message="Test webhook queued")
