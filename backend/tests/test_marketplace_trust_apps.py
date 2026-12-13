from tests.conftest import auth_headers, create_product, make_admin, register
from tests.test_commerce import csrf_headers, order_payload
from tests.test_seller_website import create_website, make_seller


def seller_with_site(client, seller_type="artisan", slug="trust-shop", stock=None):
    seller_user, headers, product = make_seller(client, "Trust Shop", seller_type)
    if stock is not None:
        updated = client.patch(
            f"/api/v1/seller/inventory/{product['id']}",
            json={"track_inventory": True, "stock_quantity": stock},
            headers=headers,
        )
        assert updated.status_code == 200, updated.text
    website = create_website(
        client,
        headers,
        slug=slug,
        accept_orders=True,
        require_login=False,
        contact_phone="9000000300",
        contact_email="trust@example.com",
    )
    assert website.status_code == 201, website.text
    published = client.post("/api/v1/seller/website/publish", headers=headers)
    assert published.status_code == 200, published.text
    return seller_user, headers, product


def install_app(client, headers, slug, scopes, config=None):
    response = client.post(
        f"/api/v1/seller/apps/{slug}/install",
        json={"scopes": scopes, "config": config or {}},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_builtin_apps_trust_badge_and_public_product_identity(client):
    _, headers, product = seller_with_site(client, slug="trust-shop")

    catalog = client.get("/api/v1/apps")
    assert catalog.status_code == 200
    assert any(item["is_builtin"] and item["slug"] == "trust-badge" for item in catalog.json())

    install_app(client, headers, "trust-badge", ["profile:read", "trust:read", "orders:read"])

    public = client.get("/api/v1/public/sites/trust-shop").json()
    assert public["trust_badge"]["records"] >= 1
    assert any(ext["kind"] == "trust_badge" for ext in public["extensions"])
    trust_id = public["products"][0]["trust_id"]
    assert trust_id

    trust = client.get(f"/api/v1/public/trust/products/{trust_id}")
    assert trust.status_code == 200, trust.text
    assert trust.json()["product"]["id"] == product["id"]
    assert trust.json()["seller"]["business_name"] == "Trust Shop"
    assert "evidence" not in trust.json()["records"][0]

    qr = client.get(f"/api/v1/public/trust/products/{trust_id}/qr.svg")
    assert qr.status_code == 200
    assert qr.headers["content-type"].startswith("image/svg")


def test_verification_approval_and_seller_trust_page(client, db):
    seller, headers, _ = seller_with_site(client, slug="verified-shop")
    admin = make_admin(db)
    admin_headers = auth_headers(admin.id, "admin")

    submitted = client.post(
        "/api/v1/seller/verification",
        json={"business_type": "Proprietorship", "gstin": "36ABCDE1234F1Z5"},
        headers=headers,
    )
    assert submitted.status_code == 201, submitted.text
    request_id = submitted.json()["id"]
    decision = client.post(
        f"/api/v1/admin/verifications/{request_id}/decision",
        json={"action": "approve"},
        headers=admin_headers,
    )
    assert decision.status_code == 200, decision.text

    ledger = client.get("/api/v1/admin/trust", headers=admin_headers)
    assert ledger.status_code == 200, ledger.text
    assert any(row["event_type"] == "seller.verification" for row in ledger.json()["items"])

    public = client.get("/api/v1/trust/trust-shop")
    assert public.status_code == 200, public.text
    data = public.json()
    assert data["status"] == "active"
    assert data["verification_status"] == "verified"
    assert data["trust_ledger"]["verified"] is True


def test_checkout_apps_fee_verification_warranty_and_order_trust(client):
    _, headers, product = seller_with_site(
        client, seller_type="retail_shop", slug="app-shop", stock=10
    )
    install_app(client, headers, "order-verification", ["orders:read", "orders:write", "trust:write"])
    install_app(client, headers, "cod-fee", ["orders:write"], {"fee_paise": "2500", "label": "COD handling"})
    install_app(client, headers, "warranty-registry", ["orders:read", "trust:write", "profile:read"])
    client.post("/api/v1/auth/logout", headers=headers)

    placed = client.post(
        "/api/v1/public/sites/app-shop/orders",
        json=order_payload(product["id"], quantity=2),
        headers=csrf_headers(client),
    )
    assert placed.status_code == 201, placed.text
    order = placed.json()["order"]
    assert order["app_fee_paise"] == 2500
    assert order["total_paise"] == product["price_paise"] * 2 + 2500
    assert len(order["verification_code"]) == 6

    trust = client.get(f"/api/v1/public/orders/{order['public_token']}/trust")
    assert trust.status_code == 200, trust.text
    body = trust.json()
    assert body["warranty_enabled"] is True
    assert body["verification_status"] == "pending"
    assert len(body["records"]) >= 3
    assert all("evidence" not in row for row in body["records"])

    warranty = client.post(
        f"/api/v1/public/orders/{order['public_token']}/warranty",
        json={"order_item_id": order["items"][0]["id"], "serial_number": "SN-001"},
        headers=csrf_headers(client),
    )
    assert warranty.status_code == 201, warranty.text
    assert warranty.json()["status"] == "active"

    duplicate = client.post(
        f"/api/v1/public/orders/{order['public_token']}/warranty",
        json={"order_item_id": order["items"][0]["id"]},
        headers=csrf_headers(client),
    )
    assert duplicate.status_code == 422

    verified = client.post(
        f"/api/v1/seller/orders/{order['id']}/verify",
        json={"code": order["verification_code"]},
        headers=headers,
    )
    assert verified.status_code == 200, verified.text
    assert verified.json()["verification_status"] == "verified"

    refreshed = client.get(f"/api/v1/public/orders/{order['public_token']}/trust").json()
    assert refreshed["verification_status"] == "verified"
    assert any(row["event_type"] == "order.verified" for row in refreshed["records"])
    assert len(refreshed["warranties"]) == 1


def test_developer_app_metadata_and_install_contract(client, db):
    seller, seller_headers, _ = seller_with_site(
        client, seller_type="retail_shop", slug="contract-shop"
    )
    developer = register(client, email="metadata-dev@example.com", name="Metadata Dev")
    dev_headers = auth_headers(developer["id"], "customer")
    assert client.post("/api/v1/developer/enable", headers=dev_headers).status_code == 200
    dev_headers = auth_headers(developer["id"], "developer")

    created = client.post(
        "/api/v1/developer/apps",
        json={
            "name": "Retail Loyalty",
            "category": "Loyalty",
            "app_type": "storefront",
            "pricing_model": "monthly",
            "price_paise": 49900,
            "trial_days": 7,
            "version": "2.0.0",
            "scopes": ["profile:read", "customers:read"],
            "extension_slots": ["storefront_header", "account"],
            "compatibility": {
                "seller_types": ["retail_shop"],
                "sales_modes": ["retail"],
                "requires_website": True,
            },
            "benefits": ["Repeat buyers get a reason to return."],
        },
        headers=dev_headers,
    )
    assert created.status_code == 201, created.text
    app = created.json()
    assert app["category"] == "loyalty-referrals"
    assert app["pricing_model"] == "monthly"
    assert app["extension_slots"] == ["account", "storefront_header"]

    assert client.post(f"/api/v1/developer/apps/{app['id']}/submit", headers=dev_headers).status_code == 200
    admin = make_admin(db)
    approved = client.post(
        f"/api/v1/admin/apps/{app['id']}/review",
        json={"action": "approve"},
        headers=auth_headers(admin.id, "admin"),
    )
    assert approved.status_code == 200, approved.text

    installed = install_app(
        client, seller_headers, app["slug"], ["profile:read", "customers:read"]
    )
    assert installed["subscription_status"] == "trialing"
    assert installed["installed_version"] == "2.0.0"

    overreach = client.post(
        f"/api/v1/seller/apps/{app['slug']}/install",
        json={"scopes": ["orders:write"]},
        headers=seller_headers,
    )
    assert overreach.status_code == 422

    public = client.get("/api/v1/public/sites/contract-shop").json()
    assert any(ext["app_slug"] == app["slug"] for ext in public["extensions"])
