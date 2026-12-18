from tests.conftest import auth_headers, create_product, register


def seller_with_product(client, name="Weave Craft", city="Hyderabad", seller_type="manufacturer"):
    user = register(
        client,
        role="seller",
        business_name=name,
        city=city,
        seller_type=seller_type,
        name="Seller Owner",
        phone="9876500001",
    )
    headers = auth_headers(user["id"], "seller")
    product = create_product(client, headers, name=f"{name} Product")
    return user, headers, product


def test_seller_product_and_catalogue_flow(client):
    user, headers, product = seller_with_product(client)

    profile = client.get("/api/v1/seller/profile", headers=headers)
    assert profile.status_code == 200
    assert profile.json()["business_name"] == "Weave Craft"

    listing = client.get("/api/v1/seller/products", headers=headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1

    categories = client.get("/api/v1/categories").json()
    category_id = categories[0]["id"]
    updated = client.patch(
        f"/api/v1/seller/products/{product['id']}",
        json={"category_id": category_id, "price_paise": 300000},
        headers=headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["price_paise"] == 300000

    catalogue = client.post(
        "/api/v1/seller/catalogues",
        json={"name": "Festive Collection", "product_ids": [product["id"]]},
        headers=headers,
    )
    assert catalogue.status_code == 201, catalogue.text
    catalogue_id = catalogue.json()["id"]
    assert catalogue.json()["product_count"] == 1
    assert len(catalogue.json()["products"]) == 1

    seller_catalogues = client.get("/api/v1/seller/catalogues", headers=headers)
    assert seller_catalogues.status_code == 200
    assert len(seller_catalogues.json()[0]["products"]) == 1

    public_catalogue = client.get(f"/api/v1/catalogues/{catalogue_id}")
    assert public_catalogue.status_code == 200
    assert len(public_catalogue.json()["products"]) == 1
    assert public_catalogue.json()["seller"]["business_name"] == "Weave Craft"

    edited = client.patch(
        f"/api/v1/seller/catalogues/{catalogue_id}",
        json={"name": "Festive Collection", "description": "Updated description"},
        headers=headers,
    )
    assert edited.status_code == 200
    assert edited.json()["slug"] == catalogue.json()["slug"]

    draft = create_product(client, headers, name="Draft Stole")
    client.patch(f"/api/v1/seller/products/{draft['id']}", json={"status": "draft"}, headers=headers)
    updated_catalogue = client.patch(
        f"/api/v1/seller/catalogues/{catalogue_id}",
        json={"product_ids": [product["id"], draft["id"]]},
        headers=headers,
    )
    assert updated_catalogue.status_code == 200
    assert updated_catalogue.json()["product_count"] == 2
    public_catalogue = client.get(f"/api/v1/catalogues/{catalogue_id}")
    assert public_catalogue.json()["product_count"] == 1
    assert len(public_catalogue.json()["products"]) == 1

    analytics = client.get("/api/v1/seller/analytics", headers=headers)
    assert analytics.status_code == 200
    assert analytics.json()["products"]["active"] == 1


def test_seller_tenant_isolation(client):
    _, seller_one, product = seller_with_product(client, name="Seller One")
    _, seller_two, _ = seller_with_product(client, name="Seller Two")

    response = client.get(f"/api/v1/seller/products/{product['id']}", headers=seller_two)
    assert response.status_code == 404
    response = client.patch(
        f"/api/v1/seller/products/{product['id']}", json={"name": "Hijacked"}, headers=seller_two
    )
    assert response.status_code == 404
    response = client.delete(f"/api/v1/seller/products/{product['id']}", headers=seller_two)
    assert response.status_code == 404


def test_public_search_and_filters(client):
    _, verified_headers, product = seller_with_product(
        client, name="Verified Weaves", city="Hyderabad", seller_type="manufacturer"
    )
    db_user = register(
        client, role="seller", business_name="Retail Corner", city="Pune", seller_type="retailer"
    )
    retail_headers = auth_headers(db_user["id"], "seller")
    create_product(client, retail_headers, name="Cotton Kurta", price_paise=99900, product_type="retail")

    # Verified badge through admin verification is covered elsewhere; here we check filters.
    response = client.get("/api/v1/products", params={"q": "Weaves"})
    assert response.status_code == 200, response.text
    assert response.json()["total"] == 1

    response = client.get("/api/v1/products", params={"city": "Pune"})
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["name"] == "Cotton Kurta"

    response = client.get("/api/v1/products", params={"max_price_paise": 150000})
    assert response.status_code == 200
    assert response.json()["total"] == 1

    response = client.get("/api/v1/products", params={"product_type": "wholesale"})
    assert response.status_code == 200
    assert response.json()["total"] == 1

    response = client.get("/api/v1/sellers", params={"q": "Weaves"})
    assert response.status_code == 200
    assert response.json()["total"] == 1

    response = client.get(f"/api/v1/sellers/{product['seller']['slug'] if product.get('seller') else ''}")
    # Product serializer includes seller card; fetch seller through sellers list instead.
    sellers = client.get("/api/v1/sellers", params={"q": "Weaves"}).json()["items"]
    slug = sellers[0]["slug"]
    detail = client.get(f"/api/v1/sellers/{slug}")
    assert detail.status_code == 200
    assert detail.json()["seller"]["business_name"] == "Verified Weaves"

    products = client.get(f"/api/v1/sellers/{slug}/products")
    assert products.status_code == 200
    assert products.json()["total"] == 1


def test_nearby_featured_and_stats(client):
    user, headers, product = seller_with_product(client, name="Nearby Handloom")
    update = client.patch(
        "/api/v1/seller/profile",
        json={"lat": 17.385, "lng": 78.4867, "verification_status": "verified"},
        headers=headers,
    )
    assert update.status_code == 200, update.text

    nearby = client.get("/api/v1/discovery/nearby", params={"lat": 17.39, "lng": 78.49, "radius_km": 5})
    assert nearby.status_code == 200, nearby.text
    assert len(nearby.json()["items"]) == 1
    assert nearby.json()["items"][0]["distance_km"] < 5

    featured = client.get("/api/v1/discovery/featured")
    assert featured.status_code == 200
    assert len(featured.json()["products"]) == 1
    assert featured.json()["categories"]

    stats = client.get("/api/v1/discovery/stats")
    assert stats.status_code == 200
    assert stats.json()["sellers"] == 1
    assert stats.json()["products"] == 1
