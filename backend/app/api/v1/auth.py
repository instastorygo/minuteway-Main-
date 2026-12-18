from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.errors import Conflict, Unauthorized, ValidationError
from app.core.security import (
    create_access_token,
    hash_password,
    new_csrf_token,
    verify_password,
)
from app.core.utils import new_id, slugify, unique_slug
from app.models import Seller, User
from app.schemas.models import (
    AuthOut,
    ChangePasswordIn,
    LoginIn,
    RegisterIn,
    UpdateMeIn,
    UserOut,
)
from app.services import audit
from app.core.deps import CurrentUser

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_auth(response: Response, user: User) -> str:
    token = create_access_token(user.id, user.role)
    csrf = new_csrf_token()
    response.set_cookie(
        settings.cookie_name,
        token,
        max_age=settings.access_token_minutes * 60,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )
    response.set_cookie(
        settings.csrf_cookie_name,
        csrf,
        max_age=settings.access_token_minutes * 60,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )
    return csrf


@router.post("/register", response_model=AuthOut, status_code=201)
def register(payload: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    from app.core.rate_limit import limit_auth

    limit_auth(request)
    email = payload.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise Conflict("An account with this email already exists")

    user = User(
        id=new_id(),
        email=email,
        password_hash=hash_password(payload.password),
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        role=payload.role,
    )
    db.add(user)
    db.flush()

    if payload.role == "seller":
        if not payload.business_name.strip():
            raise ValidationError("Business name is required for a seller account")
        seller = Seller(
            user_id=user.id,
            slug=unique_slug(db, Seller, payload.business_name or payload.name),
            business_name=payload.business_name.strip(),
            owner_name=payload.name.strip(),
            seller_type=payload.seller_type,
            city=payload.city.strip(),
            phone=payload.phone.strip(),
            whatsapp_number=payload.phone.strip(),
            notification_email=email,
        )
        db.add(seller)

    audit.record(db, user, "auth.register", "user", user.id, {"role": user.role})
    db.commit()
    db.refresh(user)
    csrf = _set_auth(response, user)
    return AuthOut(user=UserOut.model_validate(user), csrf_token=csrf)


@router.post("/login", response_model=AuthOut)
def login(payload: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    from app.core.rate_limit import limit_auth
    from app.core.utils import utcnow

    limit_auth(request)
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(user.password_hash, payload.password):
        raise Unauthorized("Invalid email or password")
    if not user.is_active:
        raise Unauthorized("This account is disabled")
    user.last_login_at = utcnow()
    db.commit()
    csrf = _set_auth(response, user)
    return AuthOut(user=UserOut.model_validate(user), csrf_token=csrf)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(settings.cookie_name, path="/")
    response.delete_cookie(settings.csrf_cookie_name, path="/")
    return {"message": "Signed out"}


@router.get("/me")
def me(user: CurrentUser, db: Session = Depends(get_db)):
    seller = db.query(Seller).filter(Seller.user_id == user.id).first()
    from app.schemas.models import SellerCard

    return {
        "user": UserOut.model_validate(user),
        "seller": SellerCard.model_validate(seller) if seller else None,
        "csrf_token": None,
    }


@router.patch("/me", response_model=UserOut)
def update_me(payload: UpdateMeIn, user: CurrentUser, db: Session = Depends(get_db)):
    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.phone is not None:
        user.phone = payload.phone.strip()
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/change-password")
def change_password(payload: ChangePasswordIn, user: CurrentUser, db: Session = Depends(get_db)):
    if not verify_password(user.password_hash, payload.current_password):
        raise Unauthorized("Current password is incorrect")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    audit.record(db, user, "auth.password_changed", "user", user.id)
    db.commit()
    return {"message": "Password updated"}
