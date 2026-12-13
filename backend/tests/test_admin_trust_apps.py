from tests.conftest import auth_headers, create_product, make_admin, register


def seller_account(client, name="Trusted Traders", city="Hyderabad"):
    user = register(
        client, role="seller", business_name=name, city=city,
        seller_type="wholesaler", phone="9111111111",
    )
    headers = auth_headers(user["id"], "seller")
    profile = client.get("/api/v1/seller/profile", headers=headers).json()
    return profile, headers


def test_verification_approval_changes_public_badge(client, db):
    seller, seller_headers = seller_account(client)
    admin = make_admin(db)
    admin_headers = auth_headers(admin.id, "admin")

    submitted = client.post(
        "/api/v1/seller/verification",
        json={"business_type": "Private Limited", "gstin": "36ABCDE1234F1Z5", "notes": "GST certificate attached"},
        headers=seller_headers,
    )
    assert submitted.status_code == 201, submitted.text
    assert submitted.json()["status"] == "pending"

    profile = client.get("/api/v1/seller/profile", headers=seller_headers).json()
    assert profile["verification_status"] == "pending"

    queue = client.get("/api/v1/admin/verifications", params={"status": "pending"}, headers=admin_headers)
    assert queue.status_code == 200
    assert queue.json()["total"] == 1
    request_id = queue.json()["items"][0]["id"]

    decision = client.post(
        f"/api/v1/admin/verifications/{request_id}/decision",
        json={"action": "approve"},
        headers=admin_headers,
    )
    assert decision.status_code == 200, decision.text
    assert decision.json()["status"] == "approved"

    profile = client.get("/api/v1/seller/profile", headers=seller_headers).json()
    assert profile["verification_status"] == "verified"

    public = client.get("/api/v1/sellers", params={"verified": "true"}).json()
    assert public["total"] == 1


def test_reports_auto_moderate_and_admin_can_restore(client, db):
    _, seller_headers = seller_account(client)
    product = create_product(client, seller_headers, name="Reported Item")
    admin = make_admin(db)
    admin_headers = auth_headers(admin.id, "admin")

    for index in range(3):
        reporter = register(client, email=f"reporter{index}@example.com")
        response = client.post(
            "/api/v1/reports",
            json={
                "target_type": "product",
                "target_id": product["id"],
                "reason": "Misleading listing",
                "details": "Price and material do not match the description.",
            },
            headers=auth_headers(reporter["id"]),
        )
        assert response.status_code == 201, response.text

    moderation = client.get(
        "/api/v1/admin/products", params={"status": "under_review"}, headers=admin_headers
    )
    assert moderation.status_code == 200
    assert moderation.json()["total"] == 1
    assert moderation.json()["items"][0]["open_reports"] == 3

    restored = client.post(
        f"/api/v1/admin/products/{product['id']}/moderate",
        json={"action": "approve", "reason": "Verified with seller"},
        headers=admin_headers,
    )
    assert restored.status_code == 200
    detail = client.get(f"/api/v1/products/{product['id']}")
    assert detail.status_code == 200


def test_developer_app_review_and_seller_install(client, db):
    seller, seller_headers = seller_account(client)
    developer = register(client, email="dev@example.com", name="App Developer")
    dev_headers = auth_headers(developer["id"], "customer")

    enabled = client.post("/api/v1/developer/enable", headers=dev_headers)
    assert enabled.status_code == 200
    dev_headers = auth_headers(developer["id"], "developer")

    created = client.post(
        "/api/v1/developer/apps",
        json={
            "name": "Route Planner",
            "tagline": "Plan delivery routes for enquiries",
            "description": "A real integration foundation example.",
            "category": "Logistics",
            "website_url": "https://example.com/route-planner",
            "scopes": ["catalogue:read", "enquiries:read"],
        },
        headers=dev_headers,
    )
    assert created.status_code == 201, created.text
    app = created.json()
    assert app["status"] == "draft"

    edited = client.patch(
        f"/api/v1/developer/apps/{app['id']}",
        json={"tagline": "Updated tagline", "scopes": ["catalogue:read"]},
        headers=dev_headers,
    )
    assert edited.status_code == 200
    assert edited.json()["tagline"] == "Updated tagline"

    submitted = client.post(f"/api/v1/developer/apps/{app['id']}/submit", headers=dev_headers)
    assert submitted.status_code == 200
    assert submitted.json()["status"] == "pending"

    admin = make_admin(db)
    admin_headers = auth_headers(admin.id, "admin")
    approved = client.post(
        f"/api/v1/admin/apps/{app['id']}/review",
        json={"action": "approve"},
        headers=admin_headers,
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"

    public = client.get("/api/v1/apps")
    assert public.status_code == 200
    assert any(item["slug"] == app["slug"] for item in public.json())
    assert any(item["is_builtin"] for item in public.json())

    install = client.post(
        f"/api/v1/seller/apps/{app['slug']}/install",
        json={"scopes": ["catalogue:read"]},
        headers=seller_headers,
    )
    assert install.status_code == 201, install.text

    installed = client.get("/api/v1/seller/apps", headers=seller_headers)
    assert installed.status_code == 200
    assert len(installed.json()["installations"]) == 1

    overreach = client.post(
        f"/api/v1/seller/apps/{app['slug']}/install",
        json={"scopes": ["enquiries:write"]},
        headers=seller_headers,
    )
    assert overreach.status_code == 422

    audit = client.get("/api/v1/admin/audit-logs", headers=admin_headers)
    assert audit.status_code == 200
    assert audit.json()["total"] > 0


def test_admin_stats_and_seller_suspension(client, db):
    seller, seller_headers = seller_account(client)
    create_product(client, seller_headers)
    admin = make_admin(db)
    admin_headers = auth_headers(admin.id, "admin")

    stats = client.get("/api/v1/admin/stats", headers=admin_headers)
    assert stats.status_code == 200
    assert stats.json()["sellers"] == 1
    assert stats.json()["products"] == 1
    assert stats.json()["pending_apps"] == 0
    assert stats.json()["under_review_products"] == 0

    suspended = client.post(
        f"/api/v1/admin/sellers/{seller['id']}/status",
        json={"status": "suspended", "reason": "Policy review"},
        headers=admin_headers,
    )
    assert suspended.status_code == 200

    public = client.get("/api/v1/sellers")
    assert public.json()["total"] == 0
    forbidden = client.get("/api/v1/seller/profile", headers=seller_headers)
    assert forbidden.status_code == 403


def test_admin_category_management_and_discovery_filters(client, db):
    admin = make_admin(db)
    admin_headers = auth_headers(admin.id, "admin")
    created = client.post(
        "/api/v1/admin/categories",
        json={"name": "Solar Equipment", "description": "Solar panels and inverters", "icon": "factory", "sort_order": 3},
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    category = created.json()
    assert category["slug"] == "solar-equipment"

    public = client.get("/api/v1/categories").json()
    assert any(item["slug"] == "solar-equipment" for item in public)

    seller_user = register(
        client, role="seller", business_name="Solar Depot", city="Pune",
        seller_type="distributor", phone="9222222222",
    )
    seller_headers = auth_headers(seller_user["id"], "seller")
    product = create_product(client, seller_headers, name="Solar Inverter", category_id=category["id"])

    by_category = client.get("/api/v1/sellers", params={"category": "solar-equipment"})
    assert by_category.status_code == 200
    assert by_category.json()["total"] == 1
    assert by_category.json()["items"][0]["business_name"] == "Solar Depot"

    by_type = client.get("/api/v1/sellers", params={"seller_type": "distributor"})
    assert by_type.status_code == 200
    assert by_type.json()["total"] == 1

    legacy_alias = client.get("/api/v1/sellers", params={"seller_type": "retailer"})
    assert legacy_alias.status_code == 200

    deactivated = client.patch(
        f"/api/v1/admin/categories/{category['id']}",
        json={"is_active": False},
        headers=admin_headers,
    )
    assert deactivated.status_code == 200
    assert deactivated.json()["is_active"] is False
    public = client.get("/api/v1/categories").json()
    assert not any(item["slug"] == "solar-equipment" for item in public)

    detail = client.get(f"/api/v1/products/{product['id']}")
    assert detail.status_code == 200
    assert detail.json()["category"]["id"] == category["id"]


def test_seller_cannot_open_another_sellers_enquiry(client):
    first, first_headers = seller_account(client, name="First Seller")
    second, second_headers = seller_account(client, name="Second Seller")
    product = create_product(client, first_headers, name="Private Item")
    buyer = register(client, email="enquiry-buyer@example.com")
    buyer_headers = auth_headers(buyer["id"])
    enquiry = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "contact_name": "Private Buyer",
            "contact_email": "enquiry-buyer@example.com",
            "idempotency_key": "private-0001",
        },
        headers=buyer_headers,
    ).json()["enquiries"][0]
    assert client.get(f"/api/v1/seller/enquiries/{enquiry['id']}", headers=second_headers).status_code == 404
