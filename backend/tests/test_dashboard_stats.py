import secrets
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app.core.database import SessionLocal
from app.core.security import utc_now
from app.main import app
from app.models import LedgerTransaction, RaidInstance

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


def _create_character(client: TestClient, name: str) -> int:
    response = client.post(
        "/api/v1/characters",
        json={
            "name": name,
            "server": "时光服-测试",
            "faction": 2,
            "class_name": "法师",
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def _category_map(client: TestClient) -> dict[tuple[int, str], int]:
    mapping: dict[tuple[int, str], int] = {}
    for category_type in (1, 2):
        response = client.get("/api/v1/categories", params={"type": category_type})
        assert response.status_code == 200
        for item in response.json():
            mapping[(category_type, item["name"])] = item["id"]
    return mapping


def _create_tx(client: TestClient, **overrides) -> dict:
    data = {
        "type": 1,
        "amount_copper": 10000,
        "category_id": _category_map(client)[(1, "打团工资")],
        "occurred_at": utc_now().replace(microsecond=0).isoformat(),
    }
    data.update(overrides)
    response = client.post("/api/v1/transactions", json=data)
    assert response.status_code == 201, response.text
    return response.json()


def test_dashboard_overview(client: TestClient) -> None:
    _register(client)
    character_id = _create_character(client, "默认角色")
    categories = _category_map(client)
    now = utc_now().replace(microsecond=0)

    _create_tx(
        client,
        type=1,
        amount_copper=10000,
        category_id=categories[(1, "打团工资")],
        occurred_at=(now - timedelta(minutes=1)).isoformat(),
    )
    _create_tx(
        client,
        type=2,
        amount_copper=500,
        category_id=categories[(2, "药水合剂")],
        occurred_at=(now - timedelta(minutes=1)).isoformat(),
    )
    _create_tx(
        client,
        type=1,
        amount_copper=9999,
        category_id=categories[(1, "补贴")],
        occurred_at=(now - timedelta(days=20)).isoformat(),
    )
    hidden = _create_tx(
        client,
        type=1,
        amount_copper=7777,
        category_id=categories[(1, "卖材料")],
        occurred_at=(now - timedelta(minutes=2)).isoformat(),
    )
    with SessionLocal() as db:
        row = db.get(LedgerTransaction, hidden["id"])
        assert row is not None
        row.hidden = 1
        db.commit()

    response = client.get("/api/v1/dashboard/overview")
    assert response.status_code == 200
    body = response.json()
    assert body["week_income_copper"] == 10000
    assert body["week_expense_copper"] == 500
    assert body["week_net_copper"] == 9500
    assert body["total_income_copper"] == 19999
    assert body["total_expense_copper"] == 500
    assert body["total_net_copper"] == 19499
    assert body["default_character"]["id"] == character_id
    assert body["default_character"]["name"] == "默认角色"
    assert body["week_start"] <= body["week_end"]

    with TestClient(app) as other_client:
        _register(other_client)
        other = other_client.get("/api/v1/dashboard/overview").json()
        assert other["default_character"] is None
        assert other["week_income_copper"] == 0
        assert other["week_expense_copper"] == 0
        assert other["week_net_copper"] == 0
        assert other["total_income_copper"] == 0
        assert other["total_expense_copper"] == 0
        assert other["total_net_copper"] == 0


def test_personal_stats_metrics_filters_and_rankings(client: TestClient) -> None:
    _, owner_id = _register(client)
    char_a = _create_character(client, "角色甲")
    char_b = _create_character(client, "角色乙")
    categories = _category_map(client)

    now = utc_now().replace(microsecond=0)
    day1 = (now - timedelta(days=20)).replace(hour=12, minute=0, second=0, microsecond=0)
    day2 = day1 + timedelta(days=1)
    range_start = day1.replace(hour=0, minute=0, second=0, microsecond=0)
    range_end = day2.replace(hour=23, minute=59, second=59, microsecond=0)

    with SessionLocal() as db:
        instances = db.scalars(select(RaidInstance).where(RaidInstance.enabled == 1).limit(2)).all()
        assert len(instances) == 2
        instance_a, instance_b = instances[0], instances[1]

        team_result = db.execute(
            text(
                """
                INSERT INTO teams (name, server, faction, owner_user_id, invite_code)
                VALUES (:name, '时光服-测试', 2, :owner_id, :invite_code)
                """
            ),
            {
                "name": f"test_team_{secrets.token_hex(2)}",
                "owner_id": owner_id,
                "invite_code": secrets.token_hex(4).upper(),
            },
        )
        team_id = team_result.lastrowid
        assert team_id is not None
        session_result = db.execute(
            text(
                """
                INSERT INTO raid_sessions
                  (team_id, raid_instance_id, title, started_at, status, created_by)
                VALUES
                  (:team_id, :instance_id, '统计团次', :started_at, 2, :created_by)
                """
            ),
            {
                "team_id": team_id,
                "instance_id": instance_a.id,
                "started_at": day1,
                "created_by": owner_id,
            },
        )
        session_id = session_result.lastrowid
        assert session_id is not None
        db.commit()

    _create_tx(
        client,
        type=1,
        amount_copper=10000,
        category_id=categories[(1, "打团工资")],
        character_id=char_a,
        raid_session_id=session_id,
        occurred_at=day1.isoformat(),
    )
    _create_tx(
        client,
        type=1,
        amount_copper=2000,
        category_id=categories[(1, "补贴")],
        occurred_at=day1.isoformat(),
    )
    _create_tx(
        client,
        type=2,
        amount_copper=1500,
        category_id=categories[(2, "拍装备")],
        character_id=char_a,
        raid_instance_id=instance_a.id,
        occurred_at=day2.isoformat(),
    )
    _create_tx(
        client,
        type=2,
        amount_copper=500,
        category_id=categories[(2, "药水合剂")],
        character_id=char_b,
        raid_instance_id=instance_b.id,
        occurred_at=day2.isoformat(),
    )
    _create_tx(
        client,
        type=2,
        amount_copper=300,
        category_id=categories[(2, "修理")],
        character_id=char_b,
        occurred_at=day2.isoformat(),
    )
    hidden = _create_tx(
        client,
        type=2,
        amount_copper=9999,
        category_id=categories[(2, "修理")],
        character_id=char_a,
        occurred_at=day2.isoformat(),
    )
    with SessionLocal() as db:
        row = db.get(LedgerTransaction, hidden["id"])
        assert row is not None
        row.hidden = 1
        db.commit()
    _create_tx(
        client,
        type=1,
        amount_copper=7777,
        category_id=categories[(1, "打团工资")],
        occurred_at=(day2 + timedelta(days=2)).isoformat(),
    )

    params = {
        "start_at": range_start.isoformat(),
        "end_at": range_end.isoformat(),
    }
    response = client.get("/api/v1/stats/personal", params=params)
    assert response.status_code == 200
    body = response.json()
    assert body["granularity"] == "day"
    assert body["total_income_copper"] == 12000
    assert body["total_expense_copper"] == 2300
    assert body["net_income_copper"] == 9700
    assert body["transaction_count"] == 5
    assert body["raid_session_count"] == 1

    trend = body["trend"]
    assert len(trend) == 2
    assert trend[0]["bucket_start"] == day1.date().isoformat()
    assert trend[0]["income_copper"] == 12000
    assert trend[0]["expense_copper"] == 0
    assert trend[0]["net_copper"] == 12000
    assert trend[1]["bucket_start"] == day2.date().isoformat()
    assert trend[1]["income_copper"] == 0
    assert trend[1]["expense_copper"] == 2300
    assert trend[1]["net_copper"] == -2300

    share = body["expense_category_share"]
    assert [item["category_name"] for item in share] == ["拍装备", "药水合剂", "修理"]
    assert [item["amount_copper"] for item in share] == [1500, 500, 300]
    assert [item["percentage"] for item in share] == [65.22, 21.74, 13.04]

    ranking = body["character_ranking"]
    assert [item["character_name"] for item in ranking] == [
        "角色甲",
        "未指定角色",
        "角色乙",
    ]
    assert [item["net_copper"] for item in ranking] == [8500, 2000, -800]
    assert ranking[0]["character_id"] == char_a
    assert ranking[1]["character_id"] is None
    assert ranking[2]["character_id"] == char_b

    instance_ranking = body["raid_instance_ranking"]
    assert len(instance_ranking) == 2
    assert instance_ranking[0]["raid_instance_id"] == instance_a.id
    assert instance_ranking[0]["net_copper"] == 8500
    assert instance_ranking[1]["raid_instance_id"] == instance_b.id
    assert instance_ranking[1]["net_copper"] == -500

    breakdown = {item["category_name"]: item for item in body["category_breakdown"]}
    assert len(breakdown) == 5
    assert breakdown["打团工资"]["income_copper"] == 10000
    assert breakdown["打团工资"]["transaction_count"] == 1
    assert breakdown["修理"]["expense_copper"] == 300
    assert breakdown["修理"]["net_copper"] == -300

    filtered_by_character = client.get(
        "/api/v1/stats/personal",
        params=[*params.items(), ("character_ids", char_a)],
    ).json()
    assert filtered_by_character["total_income_copper"] == 10000
    assert filtered_by_character["total_expense_copper"] == 1500
    assert filtered_by_character["net_income_copper"] == 8500
    assert filtered_by_character["transaction_count"] == 2
    assert filtered_by_character["raid_session_count"] == 1
    assert len(filtered_by_character["character_ranking"]) == 1
    assert filtered_by_character["character_ranking"][0]["character_id"] == char_a

    filtered_by_category = client.get(
        "/api/v1/stats/personal",
        params=[*params.items(), ("category_ids", categories[(2, "修理")])],
    ).json()
    assert filtered_by_category["total_expense_copper"] == 300
    assert filtered_by_category["transaction_count"] == 1
    assert filtered_by_category["character_ranking"][0]["character_id"] == char_b

    filtered_by_instance = client.get(
        "/api/v1/stats/personal",
        params=[*params.items(), ("raid_instance_ids", instance_b.id)],
    ).json()
    assert filtered_by_instance["total_expense_copper"] == 500
    assert filtered_by_instance["transaction_count"] == 1
    assert len(filtered_by_instance["raid_instance_ranking"]) == 1

    assert (
        client.get(
            "/api/v1/stats/personal",
            params={"start_at": range_start.isoformat()},
        ).status_code
        == 400
    )
    assert (
        client.get(
            "/api/v1/stats/personal",
            params={
                "start_at": range_end.isoformat(),
                "end_at": range_start.isoformat(),
            },
        ).status_code
        == 400
    )
    assert (
        client.get(
            "/api/v1/stats/personal",
            params={
                "start_at": (range_start - timedelta(days=367)).isoformat(),
                "end_at": range_end.isoformat(),
            },
        ).status_code
        == 400
    )


def test_stats_default_month_and_weekly_granularity(client: TestClient) -> None:
    _register(client)
    categories = _category_map(client)
    now = utc_now().replace(microsecond=0)

    _create_tx(
        client,
        type=1,
        amount_copper=500,
        category_id=categories[(1, "补贴")],
        occurred_at=now.isoformat(),
    )
    default_stats = client.get("/api/v1/stats/personal").json()
    assert default_stats["transaction_count"] == 1
    assert default_stats["total_income_copper"] == 500
    assert default_stats["start_at"].endswith("-01T00:00:00")

    _create_tx(
        client,
        type=1,
        amount_copper=1000,
        category_id=categories[(1, "打团工资")],
        occurred_at=(now - timedelta(days=70)).isoformat(),
    )
    _create_tx(
        client,
        type=1,
        amount_copper=2000,
        category_id=categories[(1, "打团工资")],
        occurred_at=(now - timedelta(minutes=1)).isoformat(),
    )
    weekly = client.get(
        "/api/v1/stats/personal",
        params={
            "start_at": (now - timedelta(days=71)).isoformat(),
            "end_at": now.isoformat(),
        },
    ).json()
    assert weekly["granularity"] == "week"
    assert weekly["total_income_copper"] == 3500
    assert sum(item["net_copper"] for item in weekly["trend"]) == 3500
    assert len(weekly["trend"]) > 1


def test_stats_expense_share_merges_other(client: TestClient) -> None:
    _register(client)
    now = utc_now().replace(microsecond=0)
    expense_categories = [
        item
        for item in client.get("/api/v1/categories", params={"type": 2}).json()
        if item["is_system"]
    ]
    assert len(expense_categories) == 8

    for index, category in enumerate(expense_categories, start=1):
        _create_tx(
            client,
            type=2,
            amount_copper=index * 100,
            category_id=category["id"],
            occurred_at=(now - timedelta(seconds=1)).isoformat(),
        )

    stats = client.get(
        "/api/v1/stats/personal",
        params={
            "start_at": (now - timedelta(days=1)).isoformat(),
            "end_at": now.isoformat(),
        },
    ).json()
    assert stats["total_expense_copper"] == 3600
    share = stats["expense_category_share"]
    assert len(share) == 6
    assert [item["amount_copper"] for item in share[:5]] == [800, 700, 600, 500, 400]
    other = share[-1]
    assert other["category_name"] == "其他"
    assert other["category_id"] is None
    assert other["amount_copper"] == 600
    assert abs(sum(item["percentage"] for item in share) - 100.0) < 0.1
