import hashlib
import hmac
import json
from urllib.parse import parse_qs, urlparse

from tests.conftest import auth_headers, create_product, make_admin, register


def csrf_headers(client):
    return {"X-CSRF-Token": client.cookies.get("mw_csrf", "")}


def make_seller_with_external_checkout(client, *, checkout_url="https://supplier.example.com/checkout"):
    user = register(
        client,
        role="seller",
        business_name="Supplier Works",
        city="Vijayawada",
        seller_type="manufacturer",
        phone="9000000999",
    )
    headers = auth_headers(user["id"], "seller")
    product = create_product(
        client,
        headers,
        name="Cotton Shirt",
        price_paise=45000,
        moq=5,
    )
    website = client.post(
        "/api/v1/seller/website",
        json={
            "name": "Supplier Works",
            "slug": "supplier-works",
            "description": "Wholesale shirts.",
            "mode": "external",
            "external_url": "https://supplier.example.com",
            "checkout_url": checkout_url,
            "checkout_label": "Buy from Supplier",
            "contact_phone": "9000000999",
            "contact_email": "orders@supplier.example.com",
        },
        headers=headers,
    )
    assert website.status_code == 201, website.text
    published = client.post("/api/v1/seller/website/publish", headers=headers)
    assert published.status_code == 200, published.text
    return user, headers, product, website.json()


def make_api_key(client, headers):
    response = client.post("/api/v1/seller/api-keys", json={"name": "External orders"}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["key"]


def signed_event(client, api_key, payload):
    body = json.dumps(payload, separators=(",", ":")).encode()
    signature = hmac.new(api_key.encode(), body, hashlib.sha256).hexdigest()
    return client.post(
        "/api/v1/external-orders/events",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-API-Key": api_key,
            "X-MinuteWay-Signature": signature,
        },
    )


def test_product_exposes_external_checkout_and_creates_referral(client):
    _, _, product, website = make_seller_with_external_checkout(client)

    detail = client.get(f"/api/v1/products/{product['id']}")
    assert detail.status_code == 200, detail.text
    body = detail.json()
    assert body["checkout_mode"] == "external"
    assert body["checkout_label"] == "Buy from Supplier"
    assert body["checkout_available"] is True

    customer = register(client, role="customer")
    response = client.post(
        f"/api/v1/public/products/{product['id']}/external-checkout",
        json={
            "quantity": 2,
            "return_url": "https://minuteway.example.com/external-orders",
        },
        headers=auth_headers(customer["id"], "customer"),
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["checkout_mode"] == "external"
    assert data["redirect_url"].startswith("https://supplier.example.com/checkout?")
    assert "mw_ref=MW-REF-" in data["redirect_url"]
    assert "mw_product=" in data["redirect_url"]
    assert "mw_qty=5" in data["redirect_url"]
    return_url = parse_qs(urlparse(data["redirect_url"]).query)["mw_return"][0]
    assert return_url.endswith(f"/{data['referral_code']}")
    assert data["tracking_url"].endswith(data["referral_code"])

    tracking = client.get(f"/api/v1/public/external-orders/{data['referral_code']}")
    assert tracking.status_code == 200, tracking.text
    track_body = tracking.json()
    assert track_body["status"] == "redirected"
    assert track_body["payment_status"] == "pending"
    assert track_body["checkout_mode"] == "external"
    assert track_body["product_name"] == "Cotton Shirt"
    assert track_body["total_paise"] == 45000 * 5
    assert track_body["events"] == []


def test_supplier_event_updates_referral_and_buyer_order_idempotently(client, db):
    seller, headers, product, _ = make_seller_with_external_checkout(client)
    api_key = make_api_key(client, headers)
    customer = register(client, role="customer")
    customer_headers = auth_headers(customer["id"], "customer")

    referral = client.post(
        f"/api/v1/public/products/{product['id']}/external-checkout",
        json={"quantity": 5},
        headers=customer_headers,
    )
    assert referral.status_code == 200, referral.text
    referral_code = referral.json()["referral_code"]

    payload = {
        "referral_id": referral_code,
        "supplier_order_id": "SUP-ORD-501",
        "event": "order_confirmed",
        "currency": "INR",
        "occurred_at": "2026-12-10T12:00:00+05:30",
        "amount_paise": 225000,
        "customer_name": "Buyer One",
        "customer_email": "buyer@example.com",
        "customer_phone": "9876500000",
    }
    first = signed_event(client, api_key, payload)
    assert first.status_code == 200, first.text
    first_body = first.json()
    assert first_body["duplicate"] is False
    assert first_body["referral_status"] == "confirmed"
    assert first_body["order_status"] == "confirmed"
    assert first_body["order_number"].startswith("MW-")
    assert first_body["payment_status"] == "pending"

    duplicate = signed_event(client, api_key, payload)
    assert duplicate.status_code == 200, duplicate.text
    assert duplicate.json()["duplicate"] is True
    assert duplicate.json()["order_id"] == first_body["order_id"]

    shipped_payload = {
        **payload,
        "event": "order_shipped",
        "event_id": "demo-event-2",
        "occurred_at": "2026-12-11T09:00:00+05:30",
        "courier": "Delhivery",
        "tracking_number": "DLV-7788",
        "tracking_url": "https://delhivery.example.com/track/DLV-7788",
    }
    shipped = signed_event(client, api_key, shipped_payload)
    assert shipped.status_code == 200, shipped.text
    assert shipped.json()["order_id"] == first_body["order_id"]
    assert shipped.json()["order_status"] == "shipped"
    assert shipped.json()["payment_status"] == "paid"

    tracking = client.get(f"/api/v1/public/external-orders/{referral_code}")
    assert tracking.status_code == 200, tracking.text
    track_body = tracking.json()
    assert track_body["status"] == "shipped"
    assert track_body["supplier_order_id"] == "SUP-ORD-501"
    assert track_body["order_number"] == first_body["order_number"]
    assert track_body["payment_status"] == "paid"
    assert len(track_body["events"]) == 2
    assert track_body["events"][0]["event_type"] == "order_confirmed"
    assert track_body["events"][1]["event_type"] == "order_shipped"

    orders = client.get("/api/v1/account/orders", headers=customer_headers)
    assert orders.status_code == 200, orders.text
    items = orders.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == first_body["order_id"]
    assert items[0]["source"] == "external"
    assert items[0]["payment_method"] == "external"
    assert items[0]["total_paise"] == 225000
    assert items[0]["seller_name"] == "Supplier Works"
    assert items[0]["external_referral_code"] == referral_code
    assert items[0]["status"] == "shipped"
    assert items[0]["payment_status"] == "paid"
    assert items[0]["tracking_number"] == "DLV-7788"

    admin = make_admin(db)
    stats = client.get("/api/v1/admin/stats", headers=auth_headers(admin.id, "admin"))
    assert stats.status_code == 200, stats.text
    stats_body = stats.json()
    assert stats_body["external_referrals"] == 1
    assert stats_body["external_referrals_last_7_days"] == 1
    assert stats_body["external_confirmed"] == 1
    assert stats_body["external_gmv_paise"] == 225000
    assert stats_body["external_failed"] == 0

    sellers = client.get("/api/v1/admin/sellers?page_size=50", headers=auth_headers(admin.id, "admin"))
    assert sellers.status_code == 200, sellers.text
    row = next(item for item in sellers.json()["items"] if item["slug"] == "supplier-works")
    assert row["website_slug"] == "supplier-works"
    assert row["website_status"] == "published"
    assert row["website_mode"] == "external"


def test_supplier_event_rejects_bad_signature_and_other_supplier(client):
    _, headers, product, _ = make_seller_with_external_checkout(client)
    api_key = make_api_key(client, headers)
    referral = client.post(
        f"/api/v1/public/products/{product['id']}/external-checkout",
        json={"quantity": 5},
        headers=csrf_headers(client),
    )
    assert referral.status_code == 200, referral.text
    referral_code = referral.json()["referral_code"]

    payload = {
        "referral_id": referral_code,
        "supplier_order_id": "SUP-ORD-502",
        "event": "order_confirmed",
        "currency": "INR",
        "occurred_at": "2026-12-10T12:00:00+05:30",
    }
    body = json.dumps(payload, separators=(",", ":")).encode()
    bad = client.post(
        "/api/v1/external-orders/events",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-API-Key": api_key,
            "X-MinuteWay-Signature": "not-a-real-signature",
        },
    )
    assert bad.status_code == 401

    other = register(client, role="seller", business_name="Other Supplier", city="Pune")
    other_headers = auth_headers(other["id"], "seller")
    other_key = make_api_key(client, other_headers)
    wrong_seller = signed_event(client, other_key, payload)
    assert wrong_seller.status_code == 404


def test_seller_without_website_is_enquiry_only(client):
    user = register(client, role="seller", business_name="No Website Shop", city="Pune")
    headers = auth_headers(user["id"], "seller")
    product = create_product(client, headers, name="Plain Tote", price_paise=15000)

    detail = client.get(f"/api/v1/products/{product['id']}")
    assert detail.status_code == 200, detail.text
    assert detail.json()["checkout_mode"] == "enquiry"
    assert detail.json()["checkout_available"] is False

    response = client.post(
        f"/api/v1/public/products/{product['id']}/external-checkout",
        json={"quantity": 1},
        headers=csrf_headers(client),
    )
    assert response.status_code == 422, response.text
    assert "Send an enquiry" in response.text
