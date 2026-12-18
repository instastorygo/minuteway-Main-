from tests.conftest import auth_headers, register


def test_register_login_and_me(client):
    user = register(client, email="asha@example.com", name="Asha")
    assert user["role"] == "customer"

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "asha@example.com", "password": "StrongPass123"},
    )
    assert login.status_code == 200, login.text
    assert "mw_access" in client.cookies
    assert "mw_csrf" in client.cookies

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "asha@example.com"


def test_duplicate_email_is_rejected(client):
    register(client, email="dupe@example.com")
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "dupe@example.com",
            "password": "StrongPass123",
            "name": "Duplicate",
            "role": "customer",
        },
    )
    assert response.status_code == 409


def test_change_password(client):
    user = register(client, email="pw@example.com")
    headers = auth_headers(user["id"])
    response = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "StrongPass123", "new_password": "NewStrongPass456"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": "pw@example.com", "password": "StrongPass123"},
    )
    assert bad.status_code == 401
    good = client.post(
        "/api/v1/auth/login",
        json={"email": "pw@example.com", "password": "NewStrongPass456"},
    )
    assert good.status_code == 200


def test_csrf_required_for_cookie_mutations(client):
    register(client, email="csrf@example.com")
    response = client.post("/api/v1/auth/logout")
    assert response.status_code == 403
    csrf = client.cookies.get("mw_csrf")
    response = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
    assert response.status_code == 200
