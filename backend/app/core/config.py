from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "MinuteWay"
    environment: str = "development"
    debug: bool = True
    api_prefix: str = "/api/v1"

    secret_key: str = "dev-only-change-me-in-production-please"
    access_token_minutes: int = 60 * 24 * 7
    cookie_name: str = "mw_access"
    csrf_cookie_name: str = "mw_csrf"
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    database_url: str = "sqlite:///./minuteway.db"
    redis_url: str = ""

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    upload_dir: str = "./uploads"
    max_upload_bytes: int = 5 * 1024 * 1024
    public_base_url: str = "http://localhost:8000"

    s3_bucket: str = ""
    s3_endpoint: str = ""
    s3_region: str = "ap-south-1"
    s3_access_key: str = ""
    s3_secret_key: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "no-reply@minuteway.local"

    rate_limit_enabled: bool = True
    rate_limit_auth_per_minute: int = 10
    rate_limit_enquiry_per_hour: int = 20
    require_external_order_signature: bool = False
    seed_on_startup: bool = False

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
