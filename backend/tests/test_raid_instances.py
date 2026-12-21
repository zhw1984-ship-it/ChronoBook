import secrets

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.core.database import SessionLocal
from app.main import app
from app.models import RaidInstance

PASSWORD = "Passw0rd123"


def _register(client: TestClient) -> tuple[str, int]:
    username = f"test_{secrets.token_hex(4)}"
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


def test_list_raid_instances(client: TestClient) -> None:
    _register(client)

    response = client.get("/api/v1/raid-instances")
    assert response.status_code == 200
    items = response.json()
    assert len(items) >= 21
    assert all(item["enabled"] == 1 for item in items)
    assert all(item["type"] == 1 for item in items)
    assert all(item["type_name"] == "团本" for item in items)
    assert items[0]["name"] == "熔火之心"
    assert [(item["sort_order"], item["id"]) for item in items] == sorted(
        (item["sort_order"], item["id"]) for item in items
    )

    classic = client.get(
        "/api/v1/raid-instances",
        params={"expansion": "经典旧世"},
    ).json()
    assert len(classic) == 6
    assert all(item["expansion"] == "经典旧世" for item in classic)

    by_type = client.get("/api/v1/raid-instances", params={"type": 2}).json()
    assert by_type == []
    assert client.get("/api/v1/raid-instances", params={"type": 4}).status_code == 422
    assert client.get("/api/v1/raid-instances", params={"type": 1}).status_code == 200


def test_disabled_raid_instance_is_hidden(client: TestClient) -> None:
    _register(client)
    test_name = f"test_instance_{secrets.token_hex(4)}"
    with SessionLocal() as db:
        instance = RaidInstance(
            name=test_name,
            type=2,
            expansion="测试版本",
            sort_order=9999,
            enabled=0,
        )
        db.add(instance)
        db.commit()
        instance_id = instance.id

    try:
        names = [item["name"] for item in client.get("/api/v1/raid-instances").json()]
        assert test_name not in names

        with SessionLocal() as db:
            row = db.execute(
                select(RaidInstance).where(RaidInstance.id == instance_id)
            ).scalar_one()
            row.enabled = 1
            db.commit()

        names_after = [
            item["name"] for item in client.get("/api/v1/raid-instances", params={"type": 2}).json()
        ]
        assert test_name in names_after
    finally:
        with SessionLocal() as db:
            db.execute(delete(RaidInstance).where(RaidInstance.id == instance_id))
            db.commit()


def test_raid_instances_requires_login() -> None:
    with TestClient(app) as anonymous_client:
        assert anonymous_client.get("/api/v1/raid-instances").status_code == 401
