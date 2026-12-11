from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    def __init__(self, status_code: int, code: str, message: str, details: Any = None):
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        super().__init__(message)


class NotFound(AppError):
    def __init__(self, message: str = "Resource not found"):
        super().__init__(404, "not_found", message)


class Forbidden(AppError):
    def __init__(self, message: str = "You do not have access to this resource"):
        super().__init__(403, "forbidden", message)


class Unauthorized(AppError):
    def __init__(self, message: str = "Authentication required"):
        super().__init__(401, "unauthorized", message)


class Conflict(AppError):
    def __init__(self, message: str = "Resource already exists", details: Any = None):
        super().__init__(409, "conflict", message, details)


class ValidationError(AppError):
    def __init__(self, message: str = "Invalid request", details: Any = None):
        super().__init__(422, "validation_error", message, details)


class RateLimited(AppError):
    def __init__(self, message: str = "Too many requests. Please slow down."):
        super().__init__(429, "rate_limited", message)


async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
    body = {"error": {"code": exc.code, "message": exc.message}}
    if exc.details is not None:
        body["error"]["details"] = exc.details
    return JSONResponse(status_code=exc.status_code, content=body)
