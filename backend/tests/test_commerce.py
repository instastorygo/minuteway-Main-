from tests.conftest import auth_headers, create_product, register
from tests.test_seller_website import create_website, make_seller


def setup_shop(client, slug="shop-orders", stock=10):
    seller_user, headers, product = make_seller(client, "Order Shop")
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
        contact_email="orders@example.com",
    )
    assert website.status_code == 201, website.text
    published = client.post("/api/v1/seller/website/publish", headers=headers)
    assert published.status_code == 200, published.text
    client.post("/api/v1/auth/logout", headers=headers)
    return seller_user, headers, product


def csrf_headers(client):
    return {"X-CSRF-Token": client.cookies.get("mw_csrf", "")}


def order_payload(product_id, quantity=2, handoff_token=None):
    payload = {
        "items": [{"product_id": product_id, "quantity": quantity}],
        "customer_name": "Asha Buyer",
        "customer_email": "asha@example.com",
        "customer_phone": "9999999999",
        "shipping_address": "12 Market Road",
        "shipping_city": "Hyderabad",
        "shipping_state": "Telangana",
        "shipping_pincode": "500001",
        "payment_method": "cod",
    }
    if handoff_token:
        payload["handoff_token"] = handoff_token
    return payload


def test_inventory_tracks_stock_and_movements(client):
    _, headers, product = setup_shop(client, stock=8)

    rows = client.get("/api/v1/seller/inventory", headers=headers)
    assert rows.status_code == 200
    row = rows.json()["items"][0]
    assert row["track_inventory"] is True
    assert row["stock_quantity"] == 8

    adjusted = client.post(
        f"/api/v1/seller/inventory/{product['id']}/adjust",
        json={"delta": 5, "reason": "restock", "note": "New batch"},
        headers=headers,
    )
    assert adjusted.status_code == 200
    assert adjusted.json()["stock_quantity"] == 13

    movements = client.get(f"/api/v1/seller/inventory/{product['id']}/movements", headers=headers)
    assert movements.status_code == 200
    assert any(m["reason"] == "restock" and m["delta"] == 5 for m in movements.json())


def test_website_order_deducts_stock_and_tracks_publicly(client):
    _, seller_headers, product = setup_shop(client, stock=10)

    placed = client.post(
        "/api/v1/public/sites/shop-orders/orders",
        json=order_payload(product["id"], quantity=3),
        headers=csrf_headers(client),
    )
    assert placed.status_code == 201, placed.text
    body = placed.json()
    order = body["order"]
    assert order["total_paise"] == product["price_paise"] * 3
    assert order["status"] == "pending"
    assert order["payment_status"] == "cod_pending"
    assert len(order["items"]) == 1
    assert body["tracking_url"].startswith("/site/shop-orders/order/")

    inventory = client.get("/api/v1/seller/inventory", headers=seller_headers).json()["items"][0]
    assert inventory["stock_quantity"] == 7

    noted = client.patch(
        f"/api/v1/seller/orders/{order['id']}",
        json={"internal_notes": "Call before dispatch"},
        headers=seller_headers,
    )
    assert noted.status_code == 200
    assert noted.json()["internal_notes"] == "Call before dispatch"

    tracked = client.get(f"/api/v1/public/orders/{order['public_token']}")
    assert tracked.status_code == 200
    assert tracked.json()["order"]["number"] == order["number"]
    assert tracked.json()["order"]["internal_notes"] == ""

    shipped = client.patch(
        f"/api/v1/seller/orders/{order['id']}",
        json={"status": "shipped", "courier": "Delhivery", "tracking_number": "DL12345"},
        headers=seller_headers,
    )
    assert shipped.status_code == 200, shipped.text
    assert shipped.json()["status"] == "shipped"
    assert shipped.json()["tracking_number"] == "DL12345"
    assert shipped.json()["events"][-1]["event_type"] == "order.shipped"

    cancelled = client.patch(
        f"/api/v1/seller/orders/{order['id']}",
        json={"status": "cancelled"},
        headers=seller_headers,
    )
    assert cancelled.status_code == 200
    inventory = client.get("/api/v1/seller/inventory", headers=seller_headers).json()["items"][0]
    assert inventory["stock_quantity"] == 10

    overstock = client.post(
        "/api/v1/public/sites/shop-orders/orders",
        json=order_payload(product["id"], quantity=99),
        headers=csrf_headers(client),
    )
    assert overstock.status_code == 422


def test_enquiry_handoff_prefills_checkout_and_links_order(client):
    seller_user, seller_headers, product = setup_shop(client, stock=12)
    customer = register(client, email="handoff-buyer@example.com", name="Handoff Buyer")
    customer_headers = auth_headers(customer["id"], "customer")

    enquiry = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": product["id"], "quantity": 2}],
            "contact_name": "Handoff Buyer",
            "contact_email": "handoff-buyer@example.com",
            "contact_phone": "9888888888",
            "idempotency_key": "handoff-order-1",
        },
        headers=customer_headers,
    )
    assert enquiry.status_code == 201, enquiry.text
    enquiry_id = enquiry.json()["enquiries"][0]["id"]

    handoff = client.post(f"/api/v1/enquiries/{enquiry_id}/handoff", headers=customer_headers)
    assert handoff.status_code == 200, handoff.text
    link = handoff.json()
    assert link["url"].startswith("/site/shop-orders/checkout?handoff=")

    checkout = client.get(f"/api/v1/public/sites/shop-orders/checkout?handoff={link['token']}")
    assert checkout.status_code == 200, checkout.text
    assert checkout.json()["items"][0]["quantity"] == 2

    placed = client.post(
        "/api/v1/public/sites/shop-orders/orders",
        json=order_payload(product["id"], quantity=2, handoff_token=link["token"]),
        headers=customer_headers,
    )
    assert placed.status_code == 201, placed.text
    order = placed.json()["order"]
    assert order["source"] == "handoff"
    assert order["enquiry_id"] == enquiry_id
    assert order["customer_user_id"] == customer["id"]

    reused = client.post(
        "/api/v1/public/sites/shop-orders/orders",
        json=order_payload(product["id"], quantity=1, handoff_token=link["token"]),
        headers=customer_headers,
    )
    assert reused.status_code == 422

    orders = client.get("/api/v1/public/sites/shop-orders/orders", headers=customer_headers)
    assert orders.status_code == 200
    assert orders.json()["total"] == 1

    history = client.get("/api/v1/account/orders", headers=customer_headers)
    assert history.status_code == 200
    assert history.json()["total"] == 1
    assert history.json()["items"][0]["internal_notes"] == ""


def test_package_photos_and_invoice_are_visible_to_customer(client):
    _, seller_headers, product = setup_shop(client, slug="shop-photos", stock=6)

    placed = client.post(
        "/api/v1/public/sites/shop-photos/orders",
        json=order_payload(product["id"], quantity=1),
        headers=csrf_headers(client),
    )
    assert placed.status_code == 201, placed.text
    order = placed.json()["order"]

    uploaded = client.post(
        f"/api/v1/seller/orders/{order['id']}/package-photos",
        files={"file": ("packed.png", b"package-photo", "image/png")},
        headers=seller_headers,
    )
    assert uploaded.status_code == 200, uploaded.text
    assert len(uploaded.json()["package_photos"]) == 1
    assert uploaded.json()["package_photos"][0].startswith("/uploads/orders/")

    tracked = client.get(f"/api/v1/public/orders/{order['public_token']}")
    assert tracked.status_code == 200
    assert tracked.json()["order"]["package_photos"] == uploaded.json()["package_photos"]

    public_invoice = client.get(f"/api/v1/public/orders/{order['public_token']}/invoice")
    assert public_invoice.status_code == 200
    assert "text/html" in public_invoice.headers["content-type"]
    assert order["number"] in public_invoice.text
    assert product["name"] in public_invoice.text

    seller_invoice = client.get(f"/api/v1/seller/orders/{order['id']}/invoice", headers=seller_headers)
    assert seller_invoice.status_code == 200
    assert order["number"] in seller_invoice.text

    removed = client.delete(
        f"/api/v1/seller/orders/{order['id']}/package-photos/0",
        headers=seller_headers,
    )
    assert removed.status_code == 200
    assert removed.json()["package_photos"] == []


def test_checkout_requires_seller_to_enable_orders(client):
    _, _, product = setup_shop(client, stock=5)
    # Disable orders after setup.
    seller_user = register(client, role="seller", business_name="No Orders", city="Pune")
    headers = auth_headers(seller_user["id"], "seller")
    other_product = create_product(client, headers, name="Other Item", price_paise=10000)
    website = create_website(client, headers, slug="no-orders", accept_orders=False)
    assert website.status_code == 201
    assert client.post("/api/v1/seller/website/publish", headers=headers).status_code == 200
    client.post("/api/v1/auth/logout", headers=headers)

    response = client.post(
        "/api/v1/public/sites/no-orders/orders",
        json=order_payload(other_product["id"], quantity=1),
        headers=csrf_headers(client),
    )
    assert response.status_code == 422
    assert "not accepting orders" in response.text.lower()


def test_website_login_required_visits_and_seller_order_sync(client):
    _, seller_headers, product = setup_shop(client, slug="shop-login", stock=6)
    website = client.get("/api/v1/seller/website", headers=seller_headers).json()
    updated = client.patch(
        "/api/v1/seller/website",
        json={"require_login": True},
        headers=seller_headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["require_login"] is True

    client.post("/api/v1/auth/logout", headers=seller_headers)
    guest = client.post(
        "/api/v1/public/sites/shop-login/orders",
        json=order_payload(product["id"], quantity=1),
    )
    assert guest.status_code == 403
    assert "sign in" in guest.text.lower()

    for event in ("view", "view", "product_view", "checkout_start"):
        tracked = client.post(
            "/api/v1/public/sites/shop-login/visits",
            json={
                "visitor_id": "visitor-test-1",
                "event": event,
                "product_id": product["id"] if event == "product_view" else None,
                "path": "/site/shop-login",
            },
            headers=csrf_headers(client),
        )
        assert tracked.status_code == 202, tracked.text

    customer = register(client, role="customer")
    customer_headers = auth_headers(customer["id"], "customer")
    placed = client.post(
        "/api/v1/public/sites/shop-login/orders",
        json=order_payload(product["id"], quantity=1),
        headers=customer_headers,
    )
    assert placed.status_code == 201, placed.text
    order = placed.json()["order"]
    assert order["website_id"] == website["id"]
    assert order["customer_user_id"] == customer["id"]
    assert order["source"] == "website"

    analytics = client.get("/api/v1/seller/website/analytics?days=30", headers=seller_headers)
    assert analytics.status_code == 200, analytics.text
    data = analytics.json()
    assert data["visits"] == 2
    assert data["unique_visitors"] == 1
    assert data["product_views"] == 1
    assert data["checkout_starts"] == 1
    assert data["orders"] == 1
    assert data["recent_orders"][0]["customer_email"] == "asha@example.com"
    assert data["top_products"][0]["product_id"] == product["id"]

    cancelled = client.patch(
        f"/api/v1/seller/orders/{order['id']}",
        json={"status": "cancelled"},
        headers=seller_headers,
    )
    assert cancelled.status_code == 200, cancelled.text

    analytics = client.get("/api/v1/seller/website/analytics?days=30", headers=seller_headers)
    assert analytics.status_code == 200
    assert analytics.json()["cancelled"] == 1
    assert analytics.json()["recent_cancelled"][0]["customer_phone"] == "9999999999"

    website_orders = client.get(
        "/api/v1/seller/orders?source=website&website_id=" + website["id"],
        headers=seller_headers,
    )
    assert website_orders.status_code == 200, website_orders.text
    assert website_orders.json()["total"] == 1

    export = client.get(
        "/api/v1/seller/website/orders/export?status=cancelled",
        headers=seller_headers,
    )
    assert export.status_code == 200, export.text
    assert export.headers["content-type"].startswith("text/csv")
    assert "MW-" in export.text
    assert "asha@example.com" in export.text


def test_seller_account_cannot_place_or_view_website_orders(client):
    seller_user, seller_headers, product = setup_shop(client, slug="shop-seller-block", stock=5)
    placed = client.post(
        "/api/v1/public/sites/shop-seller-block/orders",
        json=order_payload(product["id"], quantity=1),
        headers={**seller_headers, **csrf_headers(client)},
    )
    assert placed.status_code == 403
    assert "customer" in placed.text.lower()

    site_orders = client.get("/api/v1/public/sites/shop-seller-block/orders", headers=seller_headers)
    assert site_orders.status_code == 403
    account_orders = client.get("/api/v1/account/orders", headers=seller_headers)
    assert account_orders.status_code == 403


def test_guest_order_appears_after_customer_registers(client):
    _, seller_headers, product = setup_shop(client, slug="shop-guest-history", stock=5)
    placed = client.post(
        "/api/v1/public/sites/shop-guest-history/orders",
        json=order_payload(product["id"], quantity=1),
        headers=csrf_headers(client),
    )
    assert placed.status_code == 201, placed.text

    customer = register(client, email="asha@example.com")
    customer_headers = auth_headers(customer["id"])

    site_orders = client.get(
        "/api/v1/public/sites/shop-guest-history/orders",
        headers=customer_headers,
    )
    assert site_orders.status_code == 200, site_orders.text
    assert site_orders.json()["total"] == 1

    history = client.get("/api/v1/account/orders", headers=customer_headers)
    assert history.status_code == 200, history.text
    assert history.json()["total"] == 1
