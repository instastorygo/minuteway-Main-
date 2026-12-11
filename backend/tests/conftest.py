import os
import uuid

os.environ["DATABASE_URL"] = "sqlite:///./test_minuteway.db"
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["ENVIRONMENT"] = "test"
os.environ["SECRET_KEY"] = "test-secret-key"

import pytest
from fastapi.testclient import TestClient

from app.core.db import Base, SessionLocal, engine
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models import User


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def auth_headers(user_id: str, role: str = "customer") -> dict:
    return {"Authorization": f"Bearer {create_access_token(user_id, role)}"}


def register(client, email: str | None = None, role: str = "customer", **overrides):
    email = email or f"user-{uuid.uuid4().hex[:8]}@example.com"
    payload = {
        "email": email,
        "password": "StrongPass123",
        "name": overrides.pop("name", "Test User"),
        "phone": overrides.pop("phone", "9876543210"),
        "role": role,
        "business_name": overrides.pop("business_name", ""),
        "seller_type": overrides.pop("seller_type", "retailer"),
        "city": overrides.pop("city", "Hyderabad"),
        **overrides,
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    return response.json()["user"]


def make_admin(db) -> User:
    user = User(
        email=f"admin-{uuid.uuid4().hex[:8]}@example.com",
        password_hash=hash_password("StrongPass123"),
        name="Platform Admin",
        role="admin",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def create_product(client, headers, name="Handloom Cotton Saree", price_paise=250000, **overrides):
    payload = {
        "name": name,
        "price_paise": price_paise,
        "description": "A test catalogue item",
        "product_type": overrides.pop("product_type", "both"),
        "moq": overrides.pop("moq", 1),
        "wholesale_price_paise": overrides.pop("wholesale_price_paise", 200000),
        "city": overrides.pop("city", "Hyderabad"),
        "stock_status": "in_stock",
        "status": "active",
        **overrides,
    }
    response = client.post("/api/v1/seller/products", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()
