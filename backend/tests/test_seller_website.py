from tests.conftest import auth_headers, create_product, register


def make_seller(client, business_name="Weave Craft", slug_seller_type="artisan"):
    user = register(
        client,
        role="seller",
        business_name=business_name,
        city="Jaipur",
        seller_type=slug_seller_type,
        phone="9000000300",
    )
    headers = auth_headers(user["id"], "seller")
    product = create_product(client, headers, name="Handloom Throw", price_paise=180000)
    return user, headers, product


def create_website(client, headers, slug="weave-craft", mode="minuteway", **overrides):
    payload = {
        "name": "Weave Craft Studio",
        "slug": slug,
        "description": "Handmade textiles from Jaipur.",
        "mode": mode,
        "contact_phone": "9000000300",
        "contact_email": "studio@example.com",
        "homepage": {
            "headline": "Handmade textiles for modern homes",
            "subheadline": "Small-batch fabrics from Jaipur.",
            "about": "A family-run weaving studio.",
            "show_products": True,
            "cta_label": "Ask for a quote",
        },
        **overrides,
    }
    return client.post("/api/v1/seller/website", json=payload, headers=headers)


def test_create_publish_and_public_minuteway_website(client):
    _, headers, product = make_seller(client)

    empty = client.get("/api/v1/seller/website", headers=headers)
    assert empty.status_code == 200
    assert empty.json() is None

    created = create_website(client, headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["status"] == "draft"
    assert body["accept_orders"] is True
    assert body["require_login"] is True
    assert body["homepage"]["headline"] == "Handmade textiles for modern homes"

    hidden = client.get("/api/v1/public/sites/weave-craft")
    assert hidden.status_code == 404

    published = client.post("/api/v1/seller/website/publish", headers=headers)
    assert published.status_code == 200, published.text
    assert published.json()["status"] == "published"

    public = client.get("/api/v1/public/sites/weave-craft")
    assert public.status_code == 200, public.text
    data = public.json()
    assert data["website"]["name"] == "Weave Craft Studio"
    assert data["seller"]["business_name"] == "Weave Craft"
    assert [p["id"] for p in data["products"]] == [product["id"]]
    assert data["products"][0]["image_path"] == ""
    assert data["whatsapp_url"].startswith("https://wa.me/")

    profile = client.get("/api/v1/sellers/weave-craft")
    assert profile.status_code == 200
    assert profile.json()["website"]["slug"] == "weave-craft"

    unpublished = client.post("/api/v1/seller/website/unpublish", headers=headers)
    assert unpublished.status_code == 200
    assert client.get("/api/v1/public/sites/weave-craft").status_code == 404


def test_external_website_and_slug_uniqueness(client):
    _, headers, _ = make_seller(client, "Weave Craft")
    _, other_headers, _ = make_seller(client, "Other Shop", "retail_shop")

    external = create_website(
        client,
        headers,
        slug="weave-external",
        mode="external",
        external_url="https://weave.example.com",
    )
    assert external.status_code == 201, external.text

    assert client.post("/api/v1/seller/website/publish", headers=headers).status_code == 200
    public = client.get("/api/v1/public/sites/weave-external")
    assert public.status_code == 200
    assert public.json()["website"]["mode"] == "external"
    assert public.json()["website"]["external_url"] == "https://weave.example.com"

    taken = client.get("/api/v1/seller/website/slug-available?slug=weave-external", headers=other_headers)
    assert taken.status_code == 200
    assert taken.json()["available"] is False

    own = client.get("/api/v1/seller/website/slug-available?slug=weave-external", headers=headers)
    assert own.status_code == 200
    assert own.json()["available"] is True

    conflict = create_website(client, other_headers, slug="weave-external")
    assert conflict.status_code == 409
    assert client.get("/api/v1/seller/website", headers=other_headers).json() is None


def test_publish_requires_active_product_and_contact(client):
    user = register(
        client,
        role="seller",
        business_name="Empty Shop",
        city="Pune",
        seller_type="retail_shop",
        phone="",
    )
    headers = auth_headers(user["id"], "seller")
    created = create_website(client, headers, slug="empty-shop", contact_phone="", contact_email="")
    assert created.status_code == 201, created.text
    result = client.post("/api/v1/seller/website/publish", headers=headers)
    assert result.status_code == 422
    assert "active product" in result.text.lower()


def test_enquiry_detail_exposes_published_seller_website(client):
    _, seller_headers, product = make_seller(client, "Weave Craft")
    created = create_website(client, seller_headers)
    assert created.status_code == 201
    assert client.post("/api/v1/seller/website/publish", headers=seller_headers).status_code == 200

    customer = register(client, email="website-buyer@example.com", name="Website Buyer")
    customer_headers = auth_headers(customer["id"], "customer")
    enquiry = client.post(
        "/api/v1/enquiries",
        json={
            "items": [{"product_id": product["id"], "quantity": 3}],
            "contact_name": "Website Buyer",
            "contact_email": "website-buyer@example.com",
            "contact_phone": "9999999999",
            "idempotency_key": "website-enquiry-1",
        },
        headers=customer_headers,
    )
    assert enquiry.status_code == 201, enquiry.text
    enquiry_id = enquiry.json()["enquiries"][0]["id"]

    detail = client.get(f"/api/v1/enquiries/{enquiry_id}", headers=customer_headers)
    assert detail.status_code == 200
    assert detail.json()["seller_website"]["slug"] == "weave-craft"


def test_public_site_reviews_checkout_and_safety(client):
    _, headers, _ = make_seller(client, "Review Shop")
    created = create_website(
        client,
        headers,
        slug="review-shop",
        accept_orders=True,
        checkout_url="https://review-shop.example.com/checkout",
        checkout_label="Buy from Review Shop",
        show_reviews=True,
    )
    assert created.status_code == 201, created.text
    assert created.json()["checkout_url"] == "https://review-shop.example.com/checkout"
    assert client.post("/api/v1/seller/website/publish", headers=headers).status_code == 200

    public = client.get("/api/v1/public/sites/review-shop")
    assert public.status_code == 200, public.text
    data = public.json()
    assert data["website"]["checkout_label"] == "Buy from Review Shop"
    assert data["reviews"] == []
    assert data["review_summary"]["count"] == 0
    assert 0 <= data["safety"]["score"] <= 100
    assert any(check["key"] == "checkout" and check["status"] == "pass" for check in data["safety"]["checks"])

    client.cookies.clear()
    review = client.post(
        "/api/v1/public/sites/review-shop/reviews",
        json={
            "customer_name": "Asha Buyer",
            "rating": 5,
            "title": "Fast dispatch",
            "body": "The seller packed the order well and shared tracking quickly.",
        },
    )
    assert review.status_code == 201, review.text
    assert review.json()["is_verified"] is False

    reviews = client.get("/api/v1/public/sites/review-shop/reviews")
    assert reviews.status_code == 200
    assert reviews.json()["summary"]["count"] == 1
    assert reviews.json()["summary"]["average"] == 5

    refreshed = client.get("/api/v1/public/sites/review-shop").json()
    assert refreshed["review_summary"]["count"] == 1
    assert refreshed["reviews"][0]["customer_name"] == "Asha Buyer"

    bad_order = client.post(
        "/api/v1/public/sites/review-shop/reviews",
        json={
            "customer_name": "Asha Buyer",
            "rating": 4,
            "order_token": "not-a-real-order",
        },
    )
    assert bad_order.status_code == 422
