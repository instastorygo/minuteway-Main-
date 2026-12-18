from app.models import Enquiry, Seller
from tests.conftest import auth_headers, create_product, register


def setup_market(client):
    seller_one = register(
        client, role="seller", business_name="Loom House", city="Hyderabad",
        seller_type="manufacturer", phone="9000000001",
    )
    seller_two = register(
        client, role="seller", business_name="Clay Studio", city="Jaipur",
        seller_type="artisan", phone="9000000002",
    )
    h1 = auth_headers(seller_one["id"], "seller")
    h2 = auth_headers(seller_two["id"], "seller")
    p1 = create_product(client, h1, name="Cotton Saree", price_paise=250000)
    p2 = create_product(client, h1, name="Cotton Dupatta", price_paise=80000)
    p3 = create_product(client, h2, name="Terracotta Vase", price_paise=120000)
    return (seller_one, h1, p1, p2), (seller_two, h2, p3)


def test_multi_seller_enquiry_split_and_idempotency(client):
    (_, h1, p1, p2), (_, h2, p3) = setup_market(client)
    customer = register(client, email="buyer@example.com", name="Buyer")
    ch = auth_headers(customer["id"], "customer")

    payload = {
        "items": [
            {"product_id": p1["id"], "quantity": 10},
            {"product_id": p2["id"], "quantity": 5},
            {"product_id": p3["id"], "quantity": 2},
        ],
        "message": "Please share wholesale rates and delivery time.",
        "contact_name": "Buyer",
        "contact_email": "buyer@example.com",
        "contact_phone": "9999999999",
        "company_name": "Buyer Traders",
        "delivery_city": "Hyderabad",
        "delivery_pincode": "500001",
        "idempotency_key": "checkout-0001",
    }
    response = client.post("/api/v1/enquiries", json=payload, headers=ch)
    assert response.status_code == 201, response.text
    body = response.json()
    assert len(body["enquiries"]) == 2
    numbers = {e["number"] for e in body["enquiries"]}
    assert len(numbers) == 2
    seller_ids = {e["seller_id"] for e in body["enquiries"]}
    assert len(seller_ids) == 2
    submission_ids = {e["submission_id"] for e in body["enquiries"]}
    assert len(submission_ids) == 1

    # The two items from the first seller are grouped into one enquiry.
    counts = sorted(len(e["items"]) for e in body["enquiries"])
    assert counts == [1, 2]

    replay = client.post("/api/v1/enquiries", json=payload, headers=ch)
    assert replay.status_code == 201
    assert {e["id"] for e in replay.json()["enquiries"]} == {e["id"] for e in body["enquiries"]}

    # Each seller sees only their own enquiry.
    inbox_one = client.get("/api/v1/seller/enquiries", headers=h1).json()
    inbox_two = client.get("/api/v1/seller/enquiries", headers=h2).json()
    assert inbox_one["total"] == 1
    assert inbox_two["total"] == 1
    assert inbox_one["items"][0]["id"] != inbox_two["items"][0]["id"]


def test_quote_message_and_whatsapp_flow(client):
    (_, h1, p1, _), _ = setup_market(client)
    customer = register(client, email="quote-buyer@example.com", name="Quote Buyer")
    ch = auth_headers(customer["id"], "customer")
    created = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": p1["id"], "quantity": 20}],
            "message": "Need 20 pieces.",
            "contact_name": "Quote Buyer",
            "contact_email": "quote-buyer@example.com",
            "contact_phone": "9888888888",
            "idempotency_key": "quote-0001",
        },
        headers=ch,
    ).json()["enquiries"][0]

    detail = client.get(f"/api/v1/seller/enquiries/{created['id']}", headers=h1)
    assert detail.status_code == 200
    assert detail.json()["status"] == "viewed"

    quote = client.post(
        f"/api/v1/seller/enquiries/{created['id']}/quote",
        json={"message": "Best price for 20 pieces", "tax_paise": 10000, "shipping_paise": 5000},
        headers=h1,
    )
    assert quote.status_code == 201, quote.text
    assert quote.json()["subtotal_paise"] == created["estimated_total_paise"]
    assert quote.json()["total_paise"] == quote.json()["subtotal_paise"] + 15000

    customer_view = client.get(f"/api/v1/enquiries/{created['id']}", headers=ch)
    assert customer_view.status_code == 200
    assert customer_view.json()["status"] == "quotation_sent"
    assert customer_view.json()["quotation"]["total_paise"] == quote.json()["total_paise"]

    message = client.post(
        f"/api/v1/enquiries/{created['id']}/messages",
        json={"body": "Can you deliver by Friday?"},
        headers=ch,
    )
    assert message.status_code == 201
    seller_reply = client.post(
        f"/api/v1/seller/enquiries/{created['id']}/messages",
        json={"body": "Yes, Friday delivery is possible."},
        headers=h1,
    )
    assert seller_reply.status_code == 201
    thread = client.get(f"/api/v1/enquiries/{created['id']}", headers=ch).json()["messages"]
    assert len(thread) == 2
    assert {m["sender_role"] for m in thread} == {"customer", "seller"}

    whatsapp = client.get(f"/api/v1/enquiries/{created['id']}/whatsapp", headers=ch)
    assert whatsapp.status_code == 200
    assert whatsapp.json()["url"].startswith("https://wa.me/919000000001")
    assert created["number"] in whatsapp.json()["url"] or "%20" in whatsapp.json()["url"]


def test_enquiry_type_lifecycle_and_activity_history(client):
    (_, h1, p1, _), _ = setup_market(client)
    customer = register(client, email="lifecycle@example.com", name="Lifecycle Buyer")
    ch = auth_headers(customer["id"], "customer")
    created = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": p1["id"], "quantity": 25}],
            "enquiry_type": "bulk_purchase",
            "buyer_type": "business",
            "message": "Please quote bulk rates.",
            "requirements": "Delivery to two warehouses in Hyderabad.",
            "contact_name": "Lifecycle Buyer",
            "contact_email": "lifecycle@example.com",
            "company_name": "Buyer Traders",
            "gstin": "36ABCDE1234F1Z5",
            "idempotency_key": "lifecycle-0001",
        },
        headers=ch,
    ).json()["enquiries"][0]
    assert created["enquiry_type"] == "bulk_purchase"
    assert created["buyer_type"] == "business"
    assert created["requirements"].startswith("Delivery")
    assert created["status"] == "delivered_to_seller"
    assert {e["event_type"] for e in created["events"]} >= {"submitted", "delivered_to_seller"}

    viewed = client.get(f"/api/v1/seller/enquiries/{created['id']}", headers=h1)
    assert viewed.status_code == 200
    assert viewed.json()["status"] == "viewed"
    assert any(e["event_type"] == "viewed" for e in viewed.json()["events"])

    for status in ("contacted", "negotiation", "converted_externally"):
        response = client.post(
            f"/api/v1/seller/enquiries/{created['id']}/status",
            json={"status": status, "note": f"Moved to {status}"},
            headers=h1,
        )
        assert response.status_code == 200, response.text
        assert response.json()["status"] == status

    detail = client.get(f"/api/v1/enquiries/{created['id']}", headers=ch).json()
    assert detail["status"] == "converted_externally"
    assert detail["converted_at"] is not None
    assert any(e["to_status"] == "converted_externally" for e in detail["events"])


def test_whatsapp_connection_and_handoff(client):
    (_, h1, p1, _), _ = setup_market(client)
    customer = register(client, email="wa@example.com", name="WA Buyer")
    ch = auth_headers(customer["id"], "customer")
    created = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": p1["id"], "quantity": 1}],
            "contact_name": "WA Buyer",
            "contact_email": "wa@example.com",
            "idempotency_key": "wa-00001",
        },
        headers=ch,
    ).json()["enquiries"][0]

    saved = client.post(
        "/api/v1/seller/whatsapp-connection",
        json={"phone": "919111111111", "mode": "click_to_chat"},
        headers=h1,
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["status"] == "connected"

    handoff = client.get(f"/api/v1/enquiries/{created['id']}/whatsapp", headers=ch)
    assert handoff.status_code == 200
    assert "wa.me/919111111111" in handoff.json()["url"]

    disabled = client.delete("/api/v1/seller/whatsapp-connection", headers=h1)
    assert disabled.status_code == 200
    blocked = client.get(f"/api/v1/enquiries/{created['id']}/whatsapp", headers=ch)
    assert blocked.json()["url"] == ""


def test_customer_cannot_read_another_customers_enquiry(client):
    (_, h1, p1, _), _ = setup_market(client)
    customer = register(client, email="owner@example.com")
    other = register(client, email="other@example.com")
    ch = auth_headers(customer["id"])
    oh = auth_headers(other["id"])
    created = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": p1["id"], "quantity": 1}],
            "contact_name": "Owner",
            "contact_email": "owner@example.com",
            "idempotency_key": "privacy-0001",
        },
        headers=ch,
    ).json()["enquiries"][0]

    assert client.get(f"/api/v1/enquiries/{created['id']}", headers=oh).status_code == 403
    assert client.get("/api/v1/enquiries", headers=oh).json()["total"] == 0


def test_cancel_enquiry(client):
    (_, _, p1, _), _ = setup_market(client)
    customer = register(client, email="cancel@example.com")
    ch = auth_headers(customer["id"])
    created = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": p1["id"], "quantity": 1}],
            "contact_name": "Cancel",
            "contact_email": "cancel@example.com",
            "idempotency_key": "cancel-0001",
        },
        headers=ch,
    ).json()["enquiries"][0]
    cancelled = client.post(f"/api/v1/enquiries/{created['id']}/cancel", headers=ch)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"


def test_b2b_product_terms_and_structured_enquiry(client):
    (_, h1, p1, _), _ = setup_market(client)
    updated = client.patch(
        f"/api/v1/seller/products/{p1['id']}",
        json={
            "gst_rate": 5,
            "hsn_code": "5208",
            "lead_time_days": 7,
            "payment_terms": "50% advance, balance before dispatch",
            "sample_available": True,
            "sample_price_paise": 25000,
            "warranty_policy": "6-month manufacturing warranty",
            "return_policy": "7-day replacement on damage",
            "delivery_cities": "All India",
            "packaging_details": "Individual poly bag, 50 per carton",
            "price_breaks": [
                {"min_qty": 500, "price_paise": 220000},
                {"min_qty": 1000, "price_paise": 200000},
            ],
        },
        headers=h1,
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["gst_rate"] == 5
    assert body["hsn_code"] == "5208"
    assert body["lead_time_days"] == 7
    assert body["sample_available"] is True
    assert body["price_breaks"] == [
        {"min_qty": 500, "price_paise": 220000},
        {"min_qty": 1000, "price_paise": 200000},
    ]

    customer = register(client, email="structured-buyer@example.com", name="Structured Buyer")
    ch = auth_headers(customer["id"], "customer")
    response = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": p1["id"], "quantity": 600}],
            "contact_name": "Structured Buyer",
            "contact_email": "structured-buyer@example.com",
            "contact_phone": "9777777777",
            "buyer_type": "business",
            "target_price_paise": 210000,
            "needed_by": "2027-01-15T00:00:00Z",
            "sample_required": True,
            "gst_invoice_required": True,
            "payment_terms_preference": "Part advance, part on delivery",
            "delivery_preference": "Standard delivery",
            "delivery_city": "Pune",
            "delivery_pincode": "411001",
            "idempotency_key": "structured-0001",
        },
        headers=ch,
    )
    assert response.status_code == 201, response.text
    enquiry = response.json()["enquiries"][0]
    assert enquiry["target_price_paise"] == 210000
    assert enquiry["needed_by"].startswith("2027-01-15")
    assert enquiry["sample_required"] is True
    assert enquiry["gst_invoice_required"] is True
    assert enquiry["payment_terms_preference"] == "Part advance, part on delivery"
    assert enquiry["delivery_preference"] == "Standard delivery"


def test_seller_account_cannot_use_buyer_enquiry_apis(client):
    (_, seller_headers, product, _), _ = setup_market(client)
    payload = {
        "items": [{"product_id": product["id"], "quantity": 5}],
        "contact_name": "Seller Buyer",
        "contact_email": "seller-buyer@example.com",
        "idempotency_key": "seller-buyer-0001",
    }
    blocked = client.post("/api/v1/enquiries", json=payload, headers=seller_headers)
    assert blocked.status_code == 403
    assert "customer account" in blocked.text

    listing = client.get("/api/v1/enquiries", headers=seller_headers)
    assert listing.status_code == 403

    customer = register(client, email="real-buyer@example.com", name="Real Buyer")
    customer_headers = auth_headers(customer["id"], "customer")
    created = client.post(
        "/api/v1/enquiries",
        json={**payload, "contact_email": "real-buyer@example.com", "idempotency_key": "real-buyer-0001"},
        headers=customer_headers,
    )
    assert created.status_code == 201, created.text
    enquiry_id = created.json()["enquiries"][0]["id"]
    assert client.get(f"/api/v1/enquiries/{enquiry_id}", headers=seller_headers).status_code == 403


def test_seller_inbox_hides_enquiries_created_by_seller_accounts(client, db):
    seller = register(client, role="seller", business_name="Inbox Guard", city="Pune")
    headers = auth_headers(seller["id"], "seller")
    create_product(client, headers, name="Guarded Product")
    profile = db.query(Seller).filter(Seller.user_id == seller["id"]).one()
    bad = Enquiry(
        number="MW-BAD-SELLER-1",
        customer_id=seller["id"],
        seller_id=profile.id,
        idempotency_key="bad-seller-enquiry-1",
        contact_name="Seller Buyer",
    )
    db.add(bad)
    db.commit()
    db.refresh(bad)

    inbox = client.get("/api/v1/seller/enquiries", headers=headers)
    assert inbox.status_code == 200
    assert all(item["number"] != "MW-BAD-SELLER-1" for item in inbox.json()["items"])
    assert client.get(f"/api/v1/seller/enquiries/{bad.id}", headers=headers).status_code == 404
