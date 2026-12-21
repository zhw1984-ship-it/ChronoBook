import secrets
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.mail import MailSendError
from app.core.security import utc_now
from app.models import User, UserSession
from app.services import auth_service

PASSWORD = "Passw0rd123"


def _unique_username() -> str:
    return f"test_{secrets.token_hex(4)}"


def _register(
    client: TestClient,
    username: str | None = None,
    email: str | None = None,
    password: str = PASSWORD,
) -> tuple[str, str, dict]:
    username = username or _unique_username()
    email = email or f"{username}@example.com"
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": email,
            "password": password,
            "confirm_password": password,
            "agreed_terms": True,
        },
    )
    return username, email, response.json()


def test_register_me_profile_logout_and_login(client: TestClient) -> None:
    username = _unique_username().upper()
    normalized_username = username.lower()
    email = f"{normalized_username}@example.com"

    register_response = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": email.upper(),
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "agreed_terms": True,
        },
    )
    assert register_response.status_code == 201
    body = register_response.json()
    assert body["user"]["username"] == normalized_username
    assert body["user"]["email"] == email
    assert "chronobook_session" in client.cookies
    assert "HttpOnly" in register_response.headers["set-cookie"]

    me_response = client.get("/api/v1/auth/me")
    assert me_response.status_code == 200
    assert me_response.json()["username"] == normalized_username

    update_response = client.patch(
        "/api/v1/auth/me",
        json={"nickname": "银月游侠", "email": f"new_{email}"},
    )
    assert update_response.status_code == 200
    assert update_response.json()["nickname"] == "银月游侠"
    assert update_response.json()["email"] == f"new_{email}"

    logout_response = client.post("/api/v1/auth/logout")
    assert logout_response.status_code == 204
    assert client.get("/api/v1/auth/me").status_code == 401

    login_response = client.post(
        "/api/v1/auth/login",
        json={"account": normalized_username, "password": PASSWORD},
    )
    assert login_response.status_code == 200
    assert login_response.json()["user"]["username"] == normalized_username
    assert client.get("/api/v1/auth/me").status_code == 200


def test_register_validation_and_duplicates(client: TestClient) -> None:
    invalid_username = _unique_username()
    invalid_payload = {
        "username": "ab",
        "email": "invalid-user@example.com",
        "password": PASSWORD,
        "confirm_password": PASSWORD,
        "agreed_terms": True,
    }
    assert client.post("/api/v1/auth/register", json=invalid_payload).status_code == 422

    weak_password = {
        "username": invalid_username,
        "email": "weak@example.com",
        "password": "12345678",
        "confirm_password": "12345678",
        "agreed_terms": True,
    }
    assert client.post("/api/v1/auth/register", json=weak_password).status_code == 422

    mismatch = {
        "username": invalid_username,
        "email": "mismatch@example.com",
        "password": PASSWORD,
        "confirm_password": "Passw0rd124",
        "agreed_terms": True,
    }
    assert client.post("/api/v1/auth/register", json=mismatch).status_code == 422

    not_agreed = {
        "username": invalid_username,
        "email": "not-agreed@example.com",
        "password": PASSWORD,
        "confirm_password": PASSWORD,
        "agreed_terms": False,
    }
    assert client.post("/api/v1/auth/register", json=not_agreed).status_code == 422

    same_as_username = {
        "username": "test1234",
        "email": "same@example.com",
        "password": "test1234",
        "confirm_password": "test1234",
        "agreed_terms": True,
    }
    assert client.post("/api/v1/auth/register", json=same_as_username).status_code == 422

    username, email, _ = _register(client)
    duplicate_username = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"other_{email}",
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "agreed_terms": True,
        },
    )
    assert duplicate_username.status_code == 409
    duplicate_email = client.post(
        "/api/v1/auth/register",
        json={
            "username": _unique_username(),
            "email": email,
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "agreed_terms": True,
        },
    )
    assert duplicate_email.status_code == 409


def test_login_lock_after_five_failures(client: TestClient) -> None:
    username, _, _ = _register(client)
    client.post("/api/v1/auth/logout")

    for _ in range(4):
        response = client.post(
            "/api/v1/auth/login",
            json={"account": username, "password": "WrongPass123"},
        )
        assert response.status_code == 401

    fifth_response = client.post(
        "/api/v1/auth/login",
        json={"account": username, "password": "WrongPass123"},
    )
    assert fifth_response.status_code == 423

    locked_response = client.post(
        "/api/v1/auth/login",
        json={"account": username, "password": PASSWORD},
    )
    assert locked_response.status_code == 423

    with SessionLocal() as db:
        user = db.execute(select(User).where(User.username == username)).scalar_one()
        assert user.locked_until is not None
        assert user.locked_until > utc_now()


def test_disabled_account_cannot_login(client: TestClient) -> None:
    username, _, _ = _register(client)
    client.post("/api/v1/auth/logout")

    with SessionLocal() as db:
        user = db.execute(select(User).where(User.username == username)).scalar_one()
        user.status = 0
        db.commit()

    response = client.post(
        "/api/v1/auth/login",
        json={"account": username, "password": PASSWORD},
    )
    assert response.status_code == 403
    assert "禁用" in response.json()["detail"]


def test_change_password(client: TestClient) -> None:
    username, _, _ = _register(client)

    wrong_old = client.post(
        "/api/v1/auth/change-password",
        json={
            "old_password": "WrongOld123",
            "new_password": "NewPassw0rd456",
            "confirm_password": "NewPassw0rd456",
        },
    )
    assert wrong_old.status_code == 400

    same_password = client.post(
        "/api/v1/auth/change-password",
        json={
            "old_password": PASSWORD,
            "new_password": PASSWORD,
            "confirm_password": PASSWORD,
        },
    )
    assert same_password.status_code in (400, 422)

    changed = client.post(
        "/api/v1/auth/change-password",
        json={
            "old_password": PASSWORD,
            "new_password": "NewPassw0rd456",
            "confirm_password": "NewPassw0rd456",
        },
    )
    assert changed.status_code == 200
    assert client.post("/api/v1/auth/logout").status_code == 204

    old_login = client.post(
        "/api/v1/auth/login",
        json={"account": username, "password": PASSWORD},
    )
    assert old_login.status_code == 401
    new_login = client.post(
        "/api/v1/auth/login",
        json={"account": username, "password": "NewPassw0rd456"},
    )
    assert new_login.status_code == 200


def test_forgot_password_resets_and_sends_email(client: TestClient, monkeypatch) -> None:
    sent: list[tuple[str, str, str]] = []

    def fake_send(to_email: str, username: str, new_password: str) -> None:
        sent.append((to_email, username, new_password))

    monkeypatch.setattr(auth_service, "send_password_reset_email", fake_send)
    username, email, body = _register(client)
    user_id = body["user"]["id"]
    client.post("/api/v1/auth/logout")

    try:
        response = client.post(
            "/api/v1/auth/forgot-password",
            json={"account": email.upper()},
        )
        assert response.status_code == 200
        assert len(sent) == 1
        assert sent[0][0] == email
        new_password = sent[0][2]
        assert len(new_password) == 12
        assert any(char.isdigit() for char in new_password)
        assert any(char.isalpha() for char in new_password)

        old_login = client.post(
            "/api/v1/auth/login",
            json={"account": username, "password": PASSWORD},
        )
        assert old_login.status_code == 401
        new_login = client.post(
            "/api/v1/auth/login",
            json={"account": username, "password": new_password},
        )
        assert new_login.status_code == 200
        assert new_login.json()["user"]["must_change_password"] == 1

        too_frequent = client.post(
            "/api/v1/auth/forgot-password",
            json={"account": username},
        )
        assert too_frequent.status_code == 429
    finally:
        auth_service._forgot_password_last_sent.pop(user_id, None)


def test_forgot_password_unknown_account_and_mail_failure(
    client: TestClient,
    monkeypatch,
) -> None:
    missing = client.post(
        "/api/v1/auth/forgot-password",
        json={"account": "not_exists_user"},
    )
    assert missing.status_code == 404

    def fail_send(to_email: str, username: str, new_password: str) -> None:
        raise MailSendError("smtp unavailable")

    monkeypatch.setattr(auth_service, "send_password_reset_email", fail_send)
    username, email, body = _register(client)
    user_id = body["user"]["id"]
    client.post("/api/v1/auth/logout")
    try:
        failed = client.post(
            "/api/v1/auth/forgot-password",
            json={"account": email},
        )
        assert failed.status_code == 502
        login = client.post(
            "/api/v1/auth/login",
            json={"account": username, "password": PASSWORD},
        )
        assert login.status_code == 200
    finally:
        auth_service._forgot_password_last_sent.pop(user_id, None)


def test_protected_endpoint_requires_login(client: TestClient) -> None:
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401


def test_session_cookie_is_persistent_and_auto_renews(client: TestClient) -> None:
    username, _, _ = _register(client)

    login_response = client.post(
        "/api/v1/auth/login",
        json={"account": username, "password": PASSWORD},
    )
    assert login_response.status_code == 200
    set_cookie = login_response.headers["set-cookie"]
    assert "Max-Age=2592000" in set_cookie
    assert "HttpOnly" in set_cookie

    with SessionLocal() as db:
        user = db.execute(select(User).where(User.username == username)).scalar_one()
        session = db.execute(
            select(UserSession)
            .where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
            .order_by(UserSession.id.desc())
            .limit(1)
        ).scalar_one()
        session.expires_at = utc_now() + timedelta(days=1)
        db.commit()
        session_id = session.id

    me_response = client.get("/api/v1/auth/me")
    assert me_response.status_code == 200
    renew_cookie = me_response.headers.get("set-cookie", "")
    assert "Max-Age=2592000" in renew_cookie

    with SessionLocal() as db:
        refreshed = db.get(UserSession, session_id)
        assert refreshed is not None
        assert refreshed.expires_at > utc_now() + timedelta(days=29)


def test_bearer_token_authentication(client: TestClient) -> None:
    username, _email, body = _register(client)
    token = body["token"]
    assert token

    client.cookies.clear()
    headers = {"Authorization": f"Bearer {token}"}
    me_response = client.get("/api/v1/auth/me", headers=headers)
    assert me_response.status_code == 200
    assert me_response.json()["username"] == username

    logout_response = client.post("/api/v1/auth/logout", headers=headers)
    assert logout_response.status_code == 204
    after_logout = client.get("/api/v1/auth/me", headers=headers)
    assert after_logout.status_code == 401
