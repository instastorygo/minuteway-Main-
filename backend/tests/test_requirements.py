from tests.conftest import auth_headers, register


def create_requirement(client, headers, **overrides):
    payload = {
        "title": "500 cotton sarees for Diwali stock",
        "description": "Need handloom cotton sarees in assorted colours for retail stock.",
        "quantity": 500,
        "unit": "piece",
        "budget_min_paise": 150000,
        "budget_max_paise": 250000,
        "delivery_city": "Hyderabad",
        "delivery_pincode": "500001",
        "expires_days": 14,
        **overrides,
    }
    response = client.post("/api/v1/requirements", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_requirement_quote_accept_flow(client):
    buyer = register(client, email="rfq-buyer@example.com", name="RFQ Buyer")
    seller = register(
        client,
        email="rfq-seller@example.com",
        role="seller",
        name="RFQ Seller",
        business_name="RFQ Textiles",
        seller_type="wholesale_supplier",
        city="Hyderabad",
    )
    buyer_headers = auth_headers(buyer["id"])
    seller_headers = auth_headers(seller["id"], "seller")

    requirement = create_requirement(client, buyer_headers)
    assert requirement["status"] == "open"
    assert requirement["quote_count"] == 0

    inbox = client.get("/api/v1/seller/requirements", headers=seller_headers)
    assert inbox.status_code == 200, inbox.text
    assert inbox.json()["total"] == 1
    assert inbox.json()["items"][0]["my_quote"] is None
    assert inbox.json()["items"][0]["contact_email"] == ""

    quote = client.post(
        f"/api/v1/seller/requirements/{requirement['id']}/quote",
        json={
            "message": "We can supply in 10 days.",
            "unit_price_paise": 200000,
            "tax_paise": 10000,
            "shipping_paise": 5000,
            "delivery_days": 10,
            "valid_days": 7,
        },
        headers=seller_headers,
    )
    assert quote.status_code == 201, quote.text
    quote_data = quote.json()
    assert quote_data["subtotal_paise"] == 100000000
    assert quote_data["total_paise"] == 100015000
    assert quote_data["seller"]["business_name"] == "RFQ Textiles"

    buyer_view = client.get(f"/api/v1/requirements/{requirement['id']}", headers=buyer_headers)
    assert buyer_view.status_code == 200, buyer_view.text
    buyer_data = buyer_view.json()
    assert buyer_data["status"] == "quoted"
    assert buyer_data["quote_count"] == 1
    assert len(buyer_data["quotes"]) == 1
    assert buyer_data["quotes"][0]["total_paise"] == quote_data["total_paise"]

    accepted = client.post(
        f"/api/v1/requirements/{requirement['id']}/quotes/{quote_data['id']}/accept",
        headers=buyer_headers,
    )
    assert accepted.status_code == 200, accepted.text
    accepted_data = accepted.json()
    assert accepted_data["status"] == "awarded"
    assert accepted_data["quotes"][0]["status"] == "accepted"

    seller_view = client.get(
        f"/api/v1/seller/requirements/{requirement['id']}", headers=seller_headers
    )
    assert seller_view.status_code == 200, seller_view.text
    assert seller_view.json()["my_quote"]["status"] == "accepted"
    assert seller_view.json()["contact_email"] == "rfq-buyer@example.com"

    blocked = client.post(
        f"/api/v1/seller/requirements/{requirement['id']}/quote",
        json={"unit_price_paise": 190000},
        headers=seller_headers,
    )
    assert blocked.status_code == 422, blocked.text


def test_requirement_privacy_and_close(client):
    owner = register(client, email="rfq-owner@example.com")
    other_buyer = register(client, email="rfq-other@example.com")
    seller = register(
        client,
        email="rfq-seller-2@example.com",
        role="seller",
        name="Second Seller",
        business_name="Second Textiles",
        seller_type="wholesale_supplier",
        city="Hyderabad",
    )
    owner_headers = auth_headers(owner["id"])
    other_headers = auth_headers(other_buyer["id"])
    seller_headers = auth_headers(seller["id"], "seller")

    requirement = create_requirement(client, owner_headers, title="Cotton fabric rolls")

    hidden = client.get(f"/api/v1/requirements/{requirement['id']}", headers=other_headers)
    assert hidden.status_code == 404

    quote = client.post(
        f"/api/v1/seller/requirements/{requirement['id']}/quote",
        json={"unit_price_paise": 100000},
        headers=seller_headers,
    )
    assert quote.status_code == 201, quote.text

    closed = client.post(f"/api/v1/requirements/{requirement['id']}/close", headers=owner_headers)
    assert closed.status_code == 200, closed.text
    assert closed.json()["status"] == "closed"
    assert closed.json()["quotes"][0]["status"] == "rejected"
