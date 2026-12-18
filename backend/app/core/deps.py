import hashlib
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.errors import Forbidden, Unauthorized
from app.core.security import decode_access_token
from app.core.utils import utcnow
from app.models import ApiKey, Seller, User

DbSession = Annotated[Session, Depends(get_db)]


def _token_from_request(request: Request) -> str | None:
    header = request.headers.get("Authorization", "")
    if header.lower().startswith("bearer "):
        return header.split(" ", 1)[1].strip()
    return request.cookies.get(settings.cookie_name)


def get_current_user_optional(request: Request, db: DbSession) -> User | None:
    token = _token_from_request(request)
    if not token:
        return None
    payload = decode_access_token(token)
    user = db.get(User, payload.get("sub"))
    if not user or not user.is_active:
        return None
    return user


def get_current_user(request: Request, db: DbSession) -> User:
    user = get_current_user_optional(request, db)
    if not user:
        raise Unauthorized()
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalUser = Annotated[User | None, Depends(get_current_user_optional)]


def require_roles(*roles: str):
    def _checker(user: CurrentUser) -> User:
        if user.role not in roles:
            raise Forbidden("This action requires a different account type")
        return user

    return _checker


def get_current_seller(db: DbSession, user: CurrentUser) -> Seller:
    seller = db.query(Seller).filter(Seller.user_id == user.id).first()
    if not seller:
        raise Forbidden("Create a seller profile first")
    if seller.status == "suspended":
        raise Forbidden("This seller account is suspended")
    return seller


CurrentSeller = Annotated[Seller, Depends(get_current_seller)]


def get_api_key_seller(request: Request, db: DbSession) -> Seller:
    raw = request.headers.get("X-API-Key", "").strip()
    if not raw:
        header = request.headers.get("Authorization", "")
        if header.lower().startswith("bearer mw_live_"):
            raw = header.split(" ", 1)[1].strip()
    if not raw:
        raise Unauthorized("Provide an API key in X-API-Key")
    key = (
        db.query(ApiKey)
        .filter(ApiKey.key_hash == hashlib.sha256(raw.encode()).hexdigest(), ApiKey.revoked_at.is_(None))
        .first()
    )
    if not key:
        raise Unauthorized("Invalid or revoked API key")
    seller = db.get(Seller, key.seller_id)
    if not seller or seller.status == "suspended":
        raise Forbidden("Seller account is not active")
    key.last_used_at = utcnow()
    db.commit()
    return seller


ApiKeySeller = Annotated[Seller, Depends(get_api_key_seller)]


def get_current_admin(user: CurrentUser) -> User:
    if user.role != "admin":
        raise Forbidden("Admin access required")
    return user


CurrentAdmin = Annotated[User, Depends(get_current_admin)]


def get_developer(user: CurrentUser) -> User:
    if user.role not in ("developer", "admin"):
        raise Forbidden("Developer access required")
    return user


CurrentDeveloper = Annotated[User, Depends(get_developer)]
