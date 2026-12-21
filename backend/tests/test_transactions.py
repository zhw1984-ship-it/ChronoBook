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


def _create_character(client: TestClient) -> tuple[int, str]:
    name = f"角色{secrets.token_hex(2)}"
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
    return response.json()["id"], name


def _category_map(client: TestClient) -> dict[tuple[int, str], int]:
    mapping: dict[tuple[int, str], int] = {}
    for category_type in (1, 2):
        response = client.get("/api/v1/categories", params={"type": category_type})
        assert response.status_code == 200
        for item in response.json():
            mapping[(category_type, item["name"])] = item["id"]
    return mapping


def _create_transaction(client: TestClient, **overrides) -> dict:
    base = utc_now().replace(microsecond=0)
    data = {
        "type": 1,
        "amount_copper": 10000,
        "category_id": _category_map(client)[(1, "打团工资")],
        "occurred_at": (base - timedelta(minutes=1)).isoformat(),
        "note": None,
    }
    data.update(overrides)
    response = client.post("/api/v1/transactions", json=data)
    assert response.status_code == 201, response.text
    return response.json()


def test_create_and_validate_transaction(client: TestClient) -> None:
    _register(client)
    character_id, character_name = _create_character(client)
    categories = _category_map(client)
    income_id = categories[(1, "打团工资")]
    expense_id = categories[(2, "拍装备")]
    base = utc_now().replace(microsecond=0)

    response = client.post(
        "/api/v1/transactions",
        json={
            "type": 1,
            "amount_copper": 123456,
            "category_id": income_id,
            "character_id": character_id,
            "occurred_at": (base - timedelta(minutes=1)).isoformat(),
            "note": "  工资  ",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["type"] == 1
    assert body["amount_copper"] == 123456
    assert body["category_name"] == "打团工资"
    assert body["character_id"] == character_id
    assert body["character_name"] == character_name
    assert body["character_deleted"] is False
    assert body["note"] == "工资"
    assert body["source"] == 1
    assert body["hidden"] == 0
    transaction_id = body["id"]

    detail = client.get(f"/api/v1/transactions/{transaction_id}")
    assert detail.status_code == 200
    assert detail.json()["id"] == transaction_id

    wrong_type = client.post(
        "/api/v1/transactions",
        json={
            "type": 2,
            "amount_copper": 100,
            "category_id": income_id,
            "occurred_at": base.isoformat(),
        },
    )
    assert wrong_type.status_code == 400
    assert "不匹配" in wrong_type.json()["detail"]

    assert (
        client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 0,
                "category_id": income_id,
                "occurred_at": base.isoformat(),
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 99_999_999_999 + 1,
                "category_id": income_id,
                "occurred_at": base.isoformat(),
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 100,
                "category_id": income_id,
                "occurred_at": (base + timedelta(minutes=10)).isoformat(),
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 100,
                "category_id": income_id,
                "occurred_at": "2003-12-31T23:59:59",
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 100,
                "category_id": income_id,
                "character_id": 99999999,
                "occurred_at": base.isoformat(),
            },
        ).status_code
        == 400
    )

    with_zone = client.post(
        "/api/v1/transactions",
        json={
            "type": 1,
            "amount_copper": 100,
            "category_id": income_id,
            "occurred_at": "2026-01-01T08:00:00+08:00",
        },
    )
    assert with_zone.status_code == 201
    assert with_zone.json()["occurred_at"].startswith("2026-01-01T00:00:00")

    custom_id = client.post(
        "/api/v1/categories",
        json={"type": 2, "name": "限时分类"},
    ).json()["id"]
    client.patch(f"/api/v1/categories/{custom_id}", json={"enabled": 0})
    disabled_category = client.post(
        "/api/v1/transactions",
        json={
            "type": 2,
            "amount_copper": 100,
            "category_id": custom_id,
            "occurred_at": base.isoformat(),
        },
    )
    assert disabled_category.status_code == 400
    assert "已停用" in disabled_category.json()["detail"]

    with SessionLocal() as db:
        instance = db.scalars(
            select(RaidInstance).where(RaidInstance.enabled == 1).limit(1)
        ).first()
        assert instance is not None
        instance_id, instance_name = instance.id, instance.name

    with_instance = client.post(
        "/api/v1/transactions",
        json={
            "type": 2,
            "amount_copper": 500,
            "category_id": expense_id,
            "raid_instance_id": instance_id,
            "occurred_at": base.isoformat(),
        },
    )
    assert with_instance.status_code == 201
    assert with_instance.json()["raid_instance_name"] == instance_name

    invalid_instance = client.post(
        "/api/v1/transactions",
        json={
            "type": 2,
            "amount_copper": 500,
            "category_id": expense_id,
            "raid_instance_id": 99999999,
            "occurred_at": base.isoformat(),
        },
    )
    assert invalid_instance.status_code == 400


def test_list_filter_search_pagination_and_totals(client: TestClient) -> None:
    _register(client)
    character_id, _ = _create_character(client)
    categories = _category_map(client)
    income_id = categories[(1, "打团工资")]
    potion_id = categories[(2, "药水合剂")]
    repair_id = categories[(2, "修理")]
    base = utc_now().replace(microsecond=0)
    old_time = base - timedelta(hours=3)
    mid_time = base - timedelta(hours=2)
    new_time = base - timedelta(hours=1)

    tx1 = _create_transaction(
        client,
        type=1,
        amount_copper=10000,
        category_id=income_id,
        character_id=character_id,
        occurred_at=old_time.isoformat(),
        note="工资到账",
    )
    tx2 = _create_transaction(
        client,
        type=2,
        amount_copper=200,
        category_id=potion_id,
        occurred_at=mid_time.isoformat(),
        note="买药水",
    )
    tx3 = _create_transaction(
        client,
        type=2,
        amount_copper=300,
        category_id=repair_id,
        character_id=character_id,
        occurred_at=new_time.isoformat(),
        note="装备修理",
    )

    listed = client.get("/api/v1/transactions")
    assert listed.status_code == 200
    body = listed.json()
    assert body["total"] == 3
    assert body["page"] == 1
    assert body["page_size"] == 20
    assert body["total_pages"] == 1
    assert [item["id"] for item in body["items"]] == [tx3["id"], tx2["id"], tx1["id"]]
    assert body["income_total_copper"] == 10000
    assert body["expense_total_copper"] == 500
    assert body["net_total_copper"] == 9500

    expenses = client.get("/api/v1/transactions", params={"type": 2}).json()
    assert expenses["total"] == 2
    assert expenses["income_total_copper"] == 0
    assert expenses["expense_total_copper"] == 500
    assert expenses["net_total_copper"] == -500

    by_categories = client.get(
        "/api/v1/transactions",
        params=[("category_ids", potion_id), ("category_ids", repair_id)],
    ).json()
    assert by_categories["total"] == 2

    by_character = client.get(
        "/api/v1/transactions",
        params=[("character_ids", character_id)],
    ).json()
    assert by_character["total"] == 2

    by_keyword = client.get(
        "/api/v1/transactions",
        params={"keyword": "药水"},
    ).json()
    assert by_keyword["total"] == 1
    assert by_keyword["items"][0]["id"] == tx2["id"]

    by_category_keyword = client.get(
        "/api/v1/transactions",
        params={"keyword": "打团工资"},
    ).json()
    assert by_category_keyword["total"] == 1
    assert by_category_keyword["items"][0]["id"] == tx1["id"]

    empty_result = client.get(
        "/api/v1/transactions",
        params={"keyword": "不存在关键字"},
    ).json()
    assert empty_result["total"] == 0
    assert empty_result["items"] == []
    assert empty_result["total_pages"] == 0
    assert empty_result["income_total_copper"] == 0
    assert empty_result["expense_total_copper"] == 0
    assert empty_result["net_total_copper"] == 0

    time_filtered = client.get(
        "/api/v1/transactions",
        params={
            "start_at": (old_time - timedelta(minutes=1)).isoformat(),
            "end_at": (mid_time + timedelta(minutes=1)).isoformat(),
        },
    ).json()
    assert time_filtered["total"] == 2
    assert {item["id"] for item in time_filtered["items"]} == {tx1["id"], tx2["id"]}

    assert (
        client.get(
            "/api/v1/transactions",
            params={
                "start_at": base.isoformat(),
                "end_at": old_time.isoformat(),
            },
        ).status_code
        == 400
    )
    assert (
        client.get(
            "/api/v1/transactions",
            params={
                "start_at": (base - timedelta(days=400)).isoformat(),
                "end_at": base.isoformat(),
            },
        ).status_code
        == 400
    )

    paginated = client.get(
        "/api/v1/transactions",
        params={"page": 1, "page_size": 2},
    ).json()
    assert paginated["total"] == 3
    assert paginated["total_pages"] == 2
    assert len(paginated["items"]) == 2
    assert paginated["items"][0]["id"] == tx3["id"]

    page_two = client.get(
        "/api/v1/transactions",
        params={"page": 2, "page_size": 2},
    ).json()
    assert len(page_two["items"]) == 1
    assert page_two["items"][0]["id"] == tx1["id"]

    clamped = client.get(
        "/api/v1/transactions",
        params={"page": 99, "page_size": 2},
    ).json()
    assert clamped["page"] == 2
    assert len(clamped["items"]) == 1

    by_source = client.get(
        "/api/v1/transactions",
        params=[("sources", 1)],
    ).json()
    assert by_source["total"] == 3
    assert client.get("/api/v1/transactions", params=[("sources", 5)]).status_code == 400
    assert client.get("/api/v1/transactions", params={"keyword": "字" * 51}).status_code == 400

    with SessionLocal() as db:
        row = db.get(LedgerTransaction, tx2["id"])
        assert row is not None
        row.hidden = 1
        db.commit()

    default_list = client.get("/api/v1/transactions").json()
    assert default_list["total"] == 2
    assert all(item["id"] != tx2["id"] for item in default_list["items"])
    assert default_list["expense_total_copper"] == 300

    with_hidden = client.get(
        "/api/v1/transactions",
        params={"include_hidden": "true"},
    ).json()
    assert with_hidden["total"] == 3
    assert any(item["id"] == tx2["id"] and item["hidden"] == 1 for item in with_hidden["items"])
    assert with_hidden["income_total_copper"] == 10000
    assert with_hidden["expense_total_copper"] == 300

    hide_manual = client.patch(f"/api/v1/transactions/{tx1['id']}/hidden", json={"hidden": 1})
    assert hide_manual.status_code == 400
    assert "团队结算" in hide_manual.json()["detail"]


def test_update_delete_concurrency_and_isolation(client: TestClient) -> None:
    _register(client)
    character_id, _ = _create_character(client)
    categories = _category_map(client)
    income_id = categories[(1, "打团工资")]
    expense_id = categories[(2, "拍装备")]
    created = _create_transaction(
        client,
        type=1,
        amount_copper=5000,
        category_id=income_id,
        character_id=character_id,
        note="初始",
    )
    transaction_id = created["id"]
    created_updated_at = created["updated_at"]

    type_only = client.patch(
        f"/api/v1/transactions/{transaction_id}",
        json={"type": 2},
    )
    assert type_only.status_code == 400
    assert "不匹配" in type_only.json()["detail"]

    updated = client.patch(
        f"/api/v1/transactions/{transaction_id}",
        json={
            "type": 2,
            "category_id": expense_id,
            "amount_copper": 7000,
            "character_id": None,
            "note": "  更新备注  ",
        },
    )
    assert updated.status_code == 200
    updated_body = updated.json()
    assert updated_body["type"] == 2
    assert updated_body["amount_copper"] == 7000
    assert updated_body["category_id"] == expense_id
    assert updated_body["category_name"] == "拍装备"
    assert updated_body["character_id"] is None
    assert updated_body["note"] == "更新备注"

    cleared_note = client.patch(
        f"/api/v1/transactions/{transaction_id}",
        json={"note": "   "},
    )
    assert cleared_note.status_code == 200
    assert cleared_note.json()["note"] is None

    assert client.patch(f"/api/v1/transactions/{transaction_id}", json={}).status_code == 422

    stale = client.patch(
        f"/api/v1/transactions/{transaction_id}",
        json={
            "amount_copper": 8000,
            "expected_updated_at": created_updated_at,
        },
    )
    if stale.status_code == 409:
        assert "已更新" in stale.json()["detail"]
    else:
        assert stale.status_code == 200

    stale_explicit = client.patch(
        f"/api/v1/transactions/{transaction_id}",
        json={
            "amount_copper": 8001,
            "expected_updated_at": "2004-01-01T00:00:00",
        },
    )
    assert stale_explicit.status_code == 409
    assert "已更新" in stale_explicit.json()["detail"]

    current = client.get(f"/api/v1/transactions/{transaction_id}").json()
    concurrent_ok = client.patch(
        f"/api/v1/transactions/{transaction_id}",
        json={
            "amount_copper": 8002,
            "expected_updated_at": current["updated_at"],
        },
    )
    assert concurrent_ok.status_code == 200
    assert concurrent_ok.json()["amount_copper"] == 8002

    with TestClient(app) as other_client:
        _register(other_client)
        assert other_client.get(f"/api/v1/transactions/{transaction_id}").status_code == 404
        assert (
            other_client.patch(
                f"/api/v1/transactions/{transaction_id}",
                json={"amount_copper": 100},
            ).status_code
            == 404
        )
        assert other_client.delete(f"/api/v1/transactions/{transaction_id}").status_code == 404

    deleted = client.delete(f"/api/v1/transactions/{transaction_id}")
    assert deleted.status_code == 200
    assert deleted.json()["message"] == "流水已删除"
    assert client.get(f"/api/v1/transactions/{transaction_id}").status_code == 404
    assert client.get("/api/v1/transactions").json()["total"] == 0
    assert client.delete(f"/api/v1/transactions/{transaction_id}").status_code == 404

    with SessionLocal() as db:
        row = db.get(LedgerTransaction, transaction_id)
        assert row is not None
        assert row.deleted_at is not None


def test_raid_session_linkage(client: TestClient) -> None:
    _, owner_id = _register(client)
    categories = _category_map(client)
    income_id = categories[(1, "打团工资")]
    base = utc_now().replace(microsecond=0)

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
                  (:team_id, :instance_id, '测试团次', :started_at, 2, :created_by)
                """
            ),
            {
                "team_id": team_id,
                "instance_id": instance_a.id,
                "started_at": base,
                "created_by": owner_id,
            },
        )
        session_id = session_result.lastrowid
        assert session_id is not None

        cancelled_result = db.execute(
            text(
                """
                INSERT INTO raid_sessions
                  (team_id, raid_instance_id, title, started_at, status, cancel_reason, created_by)
                VALUES
                  (:team_id, :instance_id, '已取消团次', :started_at, 4, '测试取消', :created_by)
                """
            ),
            {
                "team_id": team_id,
                "instance_id": instance_a.id,
                "started_at": base,
                "created_by": owner_id,
            },
        )
        cancelled_id = cancelled_result.lastrowid
        assert cancelled_id is not None
        db.commit()

    linked = client.post(
        "/api/v1/transactions",
        json={
            "type": 1,
            "amount_copper": 1000,
            "category_id": income_id,
            "raid_session_id": session_id,
            "occurred_at": base.isoformat(),
        },
    )
    assert linked.status_code == 201
    linked_body = linked.json()
    assert linked_body["raid_session_id"] == session_id
    assert linked_body["raid_instance_id"] == instance_a.id
    assert linked_body["raid_instance_name"] == instance_a.name

    mismatch = client.post(
        "/api/v1/transactions",
        json={
            "type": 1,
            "amount_copper": 1000,
            "category_id": income_id,
            "raid_session_id": session_id,
            "raid_instance_id": instance_b.id,
            "occurred_at": base.isoformat(),
        },
    )
    assert mismatch.status_code == 400
    assert "不一致" in mismatch.json()["detail"]

    cancelled = client.post(
        "/api/v1/transactions",
        json={
            "type": 1,
            "amount_copper": 1000,
            "category_id": income_id,
            "raid_session_id": cancelled_id,
            "occurred_at": base.isoformat(),
        },
    )
    assert cancelled.status_code == 400
    assert "状态" in cancelled.json()["detail"]

    cannot_change_instance = client.patch(
        f"/api/v1/transactions/{linked_body['id']}",
        json={"raid_instance_id": instance_b.id},
    )
    assert cannot_change_instance.status_code == 400
    assert "不可单独修改" in cannot_change_instance.json()["detail"]

    with TestClient(app) as other_client:
        _, other_id = _register(other_client)
        denied = other_client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 1000,
                "category_id": income_id,
                "raid_session_id": session_id,
                "occurred_at": base.isoformat(),
            },
        )
        assert denied.status_code == 400
        assert "无权" in denied.json()["detail"]

        with SessionLocal() as db:
            db.execute(
                text(
                    "INSERT INTO team_members (team_id, user_id, role) "
                    "VALUES (:team_id, :user_id, 3)"
                ),
                {"team_id": team_id, "user_id": other_id},
            )
            db.commit()

        allowed = other_client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 1000,
                "category_id": income_id,
                "raid_session_id": session_id,
                "occurred_at": base.isoformat(),
            },
        )
        assert allowed.status_code == 201
        assert allowed.json()["raid_instance_id"] == instance_a.id


def test_batch_create_transactions_for_characters(client: TestClient) -> None:
    _register(client)
    char_a, _ = _create_character(client)
    char_b, _ = _create_character(client)
    categories = _category_map(client)
    income_id = categories[(1, "打团工资")]
    expense_id = categories[(2, "拍装备")]
    base = utc_now().replace(microsecond=0)

    custom = client.post("/api/v1/categories", json={"type": 2, "name": "批量维修"}).json()

    response = client.post(
        "/api/v1/transactions/batch",
        json={
            "items": [
                {
                    "type": 1,
                    "amount_copper": 10000,
                    "category_id": income_id,
                    "character_id": char_a,
                    "occurred_at": (base - timedelta(minutes=1)).isoformat(),
                    "note": "  分金  ",
                },
                {
                    "type": 2,
                    "amount_copper": 250,
                    "category_id": custom["id"],
                    "character_id": char_b,
                    "occurred_at": (base - timedelta(minutes=1)).isoformat(),
                },
                {
                    "type": 2,
                    "amount_copper": 50,
                    "category_id": expense_id,
                    "character_id": None,
                    "occurred_at": (base - timedelta(minutes=1)).isoformat(),
                },
            ]
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["count"] == 3
    assert len(body["items"]) == 3
    assert [item["type"] for item in body["items"]] == [1, 2, 2]
    assert body["items"][0]["note"] == "分金"
    assert body["items"][1]["category_name"] == "批量维修"

    listed = client.get("/api/v1/transactions").json()
    assert listed["total"] == 3
    assert listed["income_total_copper"] == 10000
    assert listed["expense_total_copper"] == 300
    assert listed["net_total_copper"] == 9700

    invalid = client.post(
        "/api/v1/transactions/batch",
        json={
            "items": [
                {
                    "type": 1,
                    "amount_copper": 100,
                    "category_id": income_id,
                    "character_id": char_a,
                    "occurred_at": base.isoformat(),
                },
                {
                    "type": 1,
                    "amount_copper": 200,
                    "category_id": expense_id,
                    "character_id": char_b,
                    "occurred_at": base.isoformat(),
                },
            ]
        },
    )
    assert invalid.status_code == 400
    assert client.get("/api/v1/transactions").json()["total"] == 3

    assert client.post("/api/v1/transactions/batch", json={"items": []}).status_code == 422


def test_raid_ledger_groups_by_date_and_instance(client: TestClient) -> None:
    _register(client)
    categories = _category_map(client)
    income_id = categories[(1, "打团工资")]
    expense_id = categories[(2, "拍装备")]
    base = utc_now().replace(microsecond=0)
    earlier = base - timedelta(days=10)
    later = earlier + timedelta(hours=6)
    next_day = later + timedelta(hours=18)

    with SessionLocal() as db:
        instance = db.scalars(
            select(RaidInstance).where(RaidInstance.enabled == 1).limit(1)
        ).first()
        assert instance is not None
        instance_id = instance.id
        instance_name = instance.name

    _create_transaction(
        client,
        type=1,
        amount_copper=10000,
        category_id=income_id,
        raid_instance_id=instance_id,
        occurred_at=earlier.isoformat(),
    )
    _create_transaction(
        client,
        type=2,
        amount_copper=300,
        category_id=expense_id,
        raid_instance_id=instance_id,
        occurred_at=later.isoformat(),
    )
    _create_transaction(
        client,
        type=2,
        amount_copper=50,
        category_id=expense_id,
        occurred_at=later.isoformat(),
    )
    _create_transaction(
        client,
        type=1,
        amount_copper=500,
        category_id=income_id,
        raid_instance_id=instance_id,
        occurred_at=next_day.isoformat(),
    )

    response = client.get(
        "/api/v1/transactions/raid-groups",
        params={"tz_offset_minutes": 480},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["income_total_copper"] == 10500
    assert body["expense_total_copper"] == 300
    matched = body["items"][0]
    assert matched["raid_instance_id"] == instance_id
    assert matched["raid_instance_name"] == instance_name
    assert matched["character_id"] is None
    assert matched["income_total_copper"] == 10500
    assert matched["expense_total_copper"] == 300
    assert matched["transaction_count"] == 3
    assert matched["date"] == (next_day + timedelta(hours=8)).strftime("%Y-%m-%d")

    daily_response = client.get(
        "/api/v1/transactions/daily-groups",
        params={"tz_offset_minutes": 480},
    )
    assert daily_response.status_code == 200
    daily_body = daily_response.json()
    assert daily_body["total"] == 1
    assert daily_body["income_total_copper"] == 0
    assert daily_body["expense_total_copper"] == 50
    daily_item = daily_body["items"][0]
    assert daily_item["date"] == (later + timedelta(hours=8)).strftime("%Y-%m-%d")
    assert daily_item["transaction_count"] == 1

    character_id, character_name = _create_character(client)
    _create_transaction(
        client,
        type=1,
        amount_copper=700,
        category_id=income_id,
        character_id=character_id,
        raid_instance_id=instance_id,
        occurred_at=next_day.isoformat(),
    )
    with_character = client.get(
        "/api/v1/transactions/raid-groups",
        params={"tz_offset_minutes": 480},
    )
    assert with_character.status_code == 200
    groups_after = with_character.json()
    assert groups_after["total"] == 2
    char_group = next(
        item
        for item in groups_after["items"]
        if item["character_id"] == character_id
    )
    assert char_group["character_name"] == character_name
    assert char_group["income_total_copper"] == 700

    day_start = later.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = day_start + timedelta(days=1) - timedelta(seconds=1)
    filtered = client.get(
        "/api/v1/transactions/raid-groups",
        params={
            "start_at": day_start.isoformat(),
            "end_at": day_end.isoformat(),
            "tz_offset_minutes": 480,
        },
    )
    assert filtered.status_code == 200
    filtered_body = filtered.json()
    assert filtered_body["total"] == 1
    assert filtered_body["items"][0]["income_total_copper"] == 10000
    assert filtered_body["items"][0]["expense_total_copper"] == 300

    assert (
        client.get(
            "/api/v1/transactions/raid-groups",
            params={
                "start_at": base.isoformat(),
                "end_at": (base - timedelta(hours=1)).isoformat(),
            },
        ).status_code
        == 400
    )
