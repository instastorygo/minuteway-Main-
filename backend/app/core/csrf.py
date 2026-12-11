import secrets

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.config import settings

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
EXEMPT_PATHS = {"/api/v1/auth/login", "/api/v1/auth/register"}


class CSRFMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if (
            request.method in SAFE_METHODS
            or request.url.path in EXEMPT_PATHS
            or not request.cookies.get(settings.cookie_name)
            or request.headers.get("Authorization")
            or request.headers.get("X-API-Key")
        ):
            return await call_next(request)
        header = request.headers.get("X-CSRF-Token", "")
        cookie = request.cookies.get(settings.csrf_cookie_name, "")
        if not header or not cookie or not secrets.compare_digest(header, cookie):
            return JSONResponse(
                status_code=403,
                content={"error": {"code": "csrf_failed", "message": "CSRF token missing or invalid"}},
            )
        return await call_next(request)
