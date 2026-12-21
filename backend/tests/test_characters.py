import secrets

from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app.core.database import SessionLocal
from app.core.security import utc_now
from app.main import app
from app.models import GameCharacter, LedgerTransaction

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


def _payload(**overrides) -> dict:
    data = {
        "name": "银月游侠",
        "server": "时光服-甲虫之王",
        "faction": 2,
        "class_name": "法师",
        "spec": "奥术",
        "note": "主号",
    }
    data.update(overrides)
    return data


def test_character_crud_and_default_flow(client: TestClient) -> None:
    _register(client)

    first = client.post("/api/v1/characters", json=_payload())
    assert first.status_code == 201
    first_body = first.json()
    assert first_body["is_default"] == 1
    assert first_body["transaction_count"] == 0
    assert first_body["class_name"] == "法师"
    first_id = first_body["id"]

    second_payload = _payload(
        name="铁壁守卫",
        faction=1,
        class_name="战士",
        spec=None,
        note=None,
    )
    second = client.post("/api/v1/characters", json=second_payload)
    assert second.status_code == 201
    second_body = second.json()
    assert second_body["is_default"] == 0
    second_id = second_body["id"]

    duplicate = client.post("/api/v1/characters", json=_payload())
    assert duplicate.status_code == 409
    assert "同名角色" in duplicate.json()["detail"]

    other_server = client.post(
        "/api/v1/characters",
        json=_payload(server="时光服-另一服务器"),
    )
    assert other_server.status_code == 201

    invalid_class = client.post(
        "/api/v1/characters",
        json=_payload(name="错误职业", class_name="不存在的职业"),
    )
    assert invalid_class.status_code == 400
    assert "职业" in invalid_class.json()["detail"]

    assert client.post("/api/v1/characters", json=_payload(name="a")).status_code == 422
    assert client.post("/api/v1/characters", json=_payload(faction=3)).status_code == 422

    set_default = client.post(f"/api/v1/characters/{second_id}/default")
    assert set_default.status_code == 200
    assert set_default.json()["is_default"] == 1

    listed = client.get("/api/v1/characters")
    assert listed.status_code == 200
    characters = listed.json()
    assert len(characters) == 3
    assert characters[0]["id"] == second_id
    first_after = next(item for item in characters if item["id"] == first_id)
    assert first_after["is_default"] == 0

    updated = client.patch(
        f"/api/v1/characters/{first_id}",
        json={
            "name": "新名字",
            "spec": "",
            "note": "第一行\n第二行",
            "faction": 1,
            "class_name": "圣骑士",
        },
    )
    assert updated.status_code == 200
    updated_body = updated.json()
    assert updated_body["name"] == "新名字"
    assert updated_body["spec"] is None
    assert updated_body["note"] == "第一行 第二行"
    assert updated_body["faction"] == 1
    assert updated_body["class_name"] == "圣骑士"

    assert client.patch(f"/api/v1/characters/{first_id}", json={}).status_code == 422

    conflict_name = client.patch(
        f"/api/v1/characters/{first_id}",
        json={"name": "铁壁守卫", "server": "时光服-甲虫之王"},
    )
    assert conflict_name.status_code == 409

    deleted = client.delete(f"/api/v1/characters/{first_id}")
    assert deleted.status_code == 200
    assert deleted.json()["message"] == "角色已删除"
    listed_after = client.get("/api/v1/characters").json()
    assert all(item["id"] != first_id for item in listed_after)


def test_delete_default_promotes_another_and_allows_recreate(client: TestClient) -> None:
    _register(client)
    first_id = client.post("/api/v1/characters", json=_payload()).json()["id"]
    second_id = client.post(
        "/api/v1/characters",
        json=_payload(name="第二角色", server="时光服-甲虫之王"),
    ).json()["id"]

    deleted_first = client.delete(f"/api/v1/characters/{first_id}")
    assert deleted_first.status_code == 200
    assert deleted_first.json()["new_default_character_id"] == second_id

    characters = client.get("/api/v1/characters").json()
    assert len(characters) == 1
    assert characters[0]["id"] == second_id
    assert characters[0]["is_default"] == 1

    deleted_second = client.delete(f"/api/v1/characters/{second_id}")
    assert deleted_second.status_code == 200
    assert deleted_second.json()["new_default_character_id"] is None
    assert client.get("/api/v1/characters").json() == []

    recreated = client.post("/api/v1/characters", json=_payload())
    assert recreated.status_code == 201
    assert recreated.json()["is_default"] == 1


def test_character_isolation_and_transaction_count(client: TestClient) -> None:
    _, user_id = _register(client)
    created = client.post("/api/v1/characters", json=_payload())
    assert created.status_code == 201
    character_id = created.json()["id"]

    with TestClient(app) as other_client:
        _register(other_client)
        assert (
            other_client.patch(
                f"/api/v1/characters/{character_id}",
                json={"name": "越权修改"},
            ).status_code
            == 404
        )
        assert other_client.delete(f"/api/v1/characters/{character_id}").status_code == 404

    with SessionLocal() as db:
        category_id = db.execute(
            text("SELECT id FROM categories WHERE owner_user_id = 0 AND type = 1 LIMIT 1")
        ).scalar_one()
        db.add(
            LedgerTransaction(
                user_id=user_id,
                character_id=character_id,
                type=1,
                category_id=category_id,
                amount_copper=100,
                occurred_at=utc_now(),
                source=1,
            )
        )
        db.commit()

    characters = client.get("/api/v1/characters").json()
    assert len(characters) == 1
    assert characters[0]["transaction_count"] == 1

    deleted = client.delete(f"/api/v1/characters/{character_id}")
    assert deleted.status_code == 200
    assert deleted.json()["transaction_count"] == 1


def test_character_limit_30(client: TestClient) -> None:
    _, user_id = _register(client)
    with SessionLocal() as db:
        for index in range(30):
            db.add(
                GameCharacter(
                    user_id=user_id,
                    name=f"角色{index}",
                    server="时光服-测试",
                    faction=1,
                    class_name="法师",
                    is_default=1 if index == 0 else 0,
                )
            )
        db.commit()

    response = client.post("/api/v1/characters", json=_payload(server="时光服-测试"))
    assert response.status_code == 400
    assert "30" in response.json()["detail"]

    with SessionLocal() as db:
        count = len(db.scalars(select(GameCharacter).where(GameCharacter.user_id == user_id)).all())
        assert count == 30
