import secrets

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import utc_now
from app.main import app
from app.models import Category, LedgerTransaction

PASSWORD = "Passw0rd123"


def _unique_username() -> str:
    return f"test_{secrets.token_hex(4)}"


def _register(client: TestClient) -> tuple[str, int]:
    username = _unique_username()
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "agreed_terms": True,
        },
    )
    assert response.status_code == 201
    return username, response.json()["user"]["id"]


def test_system_categories_list_and_filter(client: TestClient) -> None:
    _register(client)

    response = client.get("/api/v1/categories")
    assert response.status_code == 200
    categories = response.json()
    assert len(categories) == 13
    assert all(item["is_system"] is True for item in categories)
    assert all(item["enabled"] == 1 for item in categories)

    income = client.get("/api/v1/categories", params={"type": 1}).json()
    expense = client.get("/api/v1/categories", params={"type": 2}).json()
    assert len(income) == 5
    assert len(expense) == 8
    assert all(item["type"] == 1 for item in income)
    assert all(item["type"] == 2 for item in expense)

    enabled_only = client.get(
        "/api/v1/categories",
        params={"type": 1, "include_disabled": "false"},
    ).json()
    assert len(enabled_only) == 5
    assert client.get("/api/v1/categories", params={"type": 3}).status_code == 422


def test_custom_category_lifecycle(client: TestClient) -> None:
    _register(client)

    created = client.post("/api/v1/categories", json={"type": 2, "name": " 时装修理 "})
    assert created.status_code == 201
    created_body = created.json()
    assert created_body["name"] == "时装修理"
    assert created_body["is_system"] is False
    assert created_body["enabled"] == 1
    assert created_body["transaction_count"] == 0
    custom_id = created_body["id"]

    assert (
        client.post("/api/v1/categories", json={"type": 2, "name": "时装修理"}).status_code == 409
    )
    assert (
        client.post("/api/v1/categories", json={"type": 1, "name": "时装修理"}).status_code == 201
    )
    assert client.post("/api/v1/categories", json={"type": 2, "name": ""}).status_code == 422
    assert (
        client.post(
            "/api/v1/categories",
            json={"type": 2, "name": "一二三四五六七八九十甲"},
        ).status_code
        == 422
    )
    assert (
        client.post("/api/v1/categories", json={"type": 3, "name": "错误类型"}).status_code == 422
    )

    all_categories = client.get("/api/v1/categories").json()
    system_indexes = [index for index, item in enumerate(all_categories) if item["is_system"]]
    custom_indexes = [index for index, item in enumerate(all_categories) if not item["is_system"]]
    assert max(system_indexes) < min(custom_indexes)

    disabled = client.patch(
        f"/api/v1/categories/{custom_id}",
        json={"name": "点卡", "enabled": 0},
    )
    assert disabled.status_code == 200
    assert disabled.json()["name"] == "点卡"
    assert disabled.json()["enabled"] == 0

    enabled_only = client.get(
        "/api/v1/categories",
        params={"type": 2, "include_disabled": "false"},
    ).json()
    assert all(item["id"] != custom_id for item in enabled_only)

    with_disabled = client.get("/api/v1/categories", params={"type": 2}).json()
    assert any(item["id"] == custom_id and item["enabled"] == 0 for item in with_disabled)

    second = client.post("/api/v1/categories", json={"type": 2, "name": "修理备件"})
    assert second.status_code == 201
    conflict = client.patch(f"/api/v1/categories/{custom_id}", json={"name": "修理备件"})
    assert conflict.status_code == 409

    enabled_again = client.patch(f"/api/v1/categories/{custom_id}", json={"enabled": 1})
    assert enabled_again.status_code == 200
    assert enabled_again.json()["enabled"] == 1
    assert client.patch(f"/api/v1/categories/{custom_id}", json={}).status_code == 422


def test_system_category_protection_and_isolation(client: TestClient) -> None:
    _register(client)
    system_expense = next(
        item
        for item in client.get("/api/v1/categories", params={"type": 2}).json()
        if item["is_system"]
    )
    system_id = system_expense["id"]

    assert client.patch(f"/api/v1/categories/{system_id}", json={"name": "改名"}).status_code == 403
    assert client.delete(f"/api/v1/categories/{system_id}").status_code == 403

    custom_id = client.post(
        "/api/v1/categories",
        json={"type": 2, "name": "隔离测试"},
    ).json()["id"]

    with TestClient(app) as other_client:
        _register(other_client)
        assert (
            other_client.patch(
                f"/api/v1/categories/{custom_id}",
                json={"name": "越权修改"},
            ).status_code
            == 404
        )
        assert other_client.delete(f"/api/v1/categories/{custom_id}").status_code == 404


def test_delete_referenced_category(client: TestClient) -> None:
    _, user_id = _register(client)
    category_id = client.post(
        "/api/v1/categories",
        json={"type": 2, "name": "引用测试"},
    ).json()["id"]

    with SessionLocal() as db:
        db.add(
            LedgerTransaction(
                user_id=user_id,
                category_id=category_id,
                type=2,
                amount_copper=100,
                occurred_at=utc_now(),
                source=1,
            )
        )
        db.commit()

    categories = client.get("/api/v1/categories", params={"type": 2}).json()
    matched = next(item for item in categories if item["id"] == category_id)
    assert matched["transaction_count"] == 1

    blocked = client.delete(f"/api/v1/categories/{category_id}")
    assert blocked.status_code == 409
    assert "引用" in blocked.json()["detail"]

    disabled = client.patch(f"/api/v1/categories/{category_id}", json={"enabled": 0})
    assert disabled.status_code == 200

    empty_id = client.post(
        "/api/v1/categories",
        json={"type": 2, "name": "空分类"},
    ).json()["id"]
    deleted = client.delete(f"/api/v1/categories/{empty_id}")
    assert deleted.status_code == 200
    assert deleted.json()["message"] == "分类已删除"
    remaining_ids = {
        item["id"] for item in client.get("/api/v1/categories", params={"type": 2}).json()
    }
    assert empty_id not in remaining_ids


def test_custom_category_limit_50(client: TestClient) -> None:
    _, user_id = _register(client)
    with SessionLocal() as db:
        for index in range(50):
            db.add(
                Category(
                    owner_user_id=user_id,
                    type=2,
                    name=f"自定义{index}",
                    sort_order=index + 1,
                    enabled=1,
                )
            )
        db.commit()

    response = client.post("/api/v1/categories", json={"type": 2, "name": "超限分类"})
    assert response.status_code == 400
    assert "50" in response.json()["detail"]

    with SessionLocal() as db:
        count = len(db.scalars(select(Category).where(Category.owner_user_id == user_id)).all())
        assert count == 50
