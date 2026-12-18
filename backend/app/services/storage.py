import secrets
from pathlib import Path

from fastapi import UploadFile

from app.core.config import settings
from app.core.errors import ValidationError

ALLOWED = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def _s3_enabled() -> bool:
    return bool(settings.s3_bucket and settings.s3_access_key and settings.s3_secret_key)


def save_image(upload: UploadFile, folder: str = "products") -> str:
    content_type = (upload.content_type or "").lower()
    if content_type not in ALLOWED:
        raise ValidationError("Only JPEG, PNG or WebP images are allowed")
    data = upload.file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise ValidationError(f"Image must be smaller than {settings.max_upload_bytes // (1024 * 1024)} MB")
    if not data:
        raise ValidationError("Empty file")
    name = f"{folder}/{secrets.token_hex(16)}{ALLOWED[content_type]}"

    if _s3_enabled():
        import boto3

        client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint or None,
            region_name=settings.s3_region,
            aws_access_key_id=settings.s3_access_key,
            aws_secret_access_key=settings.s3_secret_key,
        )
        client.put_object(
            Bucket=settings.s3_bucket,
            Key=name,
            Body=data,
            ContentType=content_type,
            CacheControl="public, max-age=31536000",
        )
        if settings.s3_endpoint:
            return f"{settings.s3_endpoint.rstrip('/')}/{settings.s3_bucket}/{name}"
        return f"https://{settings.s3_bucket}.s3.{settings.s3_region}.amazonaws.com/{name}"

    target = Path(settings.upload_dir) / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return f"/uploads/{name}"
