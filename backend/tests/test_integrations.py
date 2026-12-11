from tests.conftest import auth_headers, register


def seller_with_key(client):
    user = register(
        client, role="seller", business_name="Website Seller", city="Pune",
        seller_type="online_seller", phone="9000000100",
    )
    headers = auth_headers(user["id"], "seller")
    integration = client.post(
        "/api/v1/seller/integrations",
        json={"provider": "website", "name": "Own store", "base_url": "https://shop.example.com"},
        headers=headers,
    )
    assert integration.status_code == 201, integration.text
    key = client.post("/api/v1/seller/api-keys", json={"name": "Website sync"}, headers=headers)
    assert key.status_code == 201, key.text
    return headers, integration.json(), key.json()["key"]


def test_api_key_product_sync_is_idempotent(client):
    headers, integration, key = seller_with_key(client)
    api_headers = {"X-API-Key": key}
    payload = {
        "integration_id": integration["id"],
        "products": [
            {
                "external_id": "shop-101",
                "name": "Cotton Kurta",
                "sku": "KURTA-101",
                "category_slug": "apparel-textiles",
                "price_paise": 99900,
                "wholesale_price_paise": 85000,
                "moq": 10,
                "product_type": "both",
                "stock_status": "in_stock",
                "image_urls": ["https://shop.example.com/kurta.jpg"],
            }
        ],
    }
    first = client.post("/api/v1/integrations/v1/products/sync", json=payload, headers=api_headers)
    assert first.status_code == 200, first.text
    assert first.json()["created"] == 1
    product_id = first.json()["results"][0]["product_id"]

    payload["products"][0]["price_paise"] = 89900
    second = client.post("/api/v1/integrations/v1/products/sync", json=payload, headers=api_headers)
    assert second.status_code == 200, second.text
    assert second.json()["updated"] == 1
    assert second.json()["results"][0]["product_id"] == product_id

    public = client.get(f"/api/v1/products/{product_id}")
    assert public.status_code == 200
    assert public.json()["price_paise"] == 89900
    assert public.json()["category"]["slug"] == "apparel-textiles"

    connections = client.get("/api/v1/seller/integrations", headers=headers).json()
    assert connections[0]["sync_status"] == "success"


def test_api_key_lead_ingestion_is_idempotent(client):
    headers, integration, key = seller_with_key(client)
    payload = {
        "integration_id": integration["id"],
        "external_id": "lead-9001",
        "name": "Asha",
        "email": "asha@example.com",
        "phone": "9999999999",
        "company": "Asha Retail",
        "product_external_id": "shop-101",
        "product_name": "Cotton Kurta",
        "message": "Need 50 pieces",
    }
    first = client.post("/api/v1/integrations/v1/leads", json=payload, headers={"X-API-Key": key})
    assert first.status_code == 201, first.text
    second = client.post("/api/v1/integrations/v1/leads", json=payload, headers={"X-API-Key": key})
    assert second.status_code == 201
    assert second.json()["id"] == first.json()["id"]

    leads = client.get("/api/v1/seller/integration-leads", headers=headers)
    assert leads.status_code == 200
    assert len(leads.json()) == 1
    updated = client.patch(
        f"/api/v1/seller/integration-leads/{first.json()['id']}",
        json={"status": "contacted"},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "contacted"


def test_api_key_requires_valid_key_and_scopes_seller_data(client):
    headers, _, key = seller_with_key(client)
    client.cookies.clear()
    denied = client.post("/api/v1/integrations/v1/products/sync", json={"products": []})
    assert denied.status_code == 401
    invalid = client.post(
        "/api/v1/integrations/v1/products/sync",
        json={"products": []},
        headers={"X-API-Key": "mw_live_invalid"},
    )
    assert invalid.status_code == 401
    me = client.get("/api/v1/integrations/v1/me", headers={"X-API-Key": key})
    assert me.status_code == 200
    assert me.json()["business_name"] == "Website Seller"
