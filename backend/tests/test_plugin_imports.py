import json
import secrets
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

PASSWORD = "Passw0rd123"


def _unique_username() -> str:
    return f"test_{secrets.token_hex(4)}"


def _register(client: TestClient) -> int:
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
    assert response.status_code == 201, response.text
    return response.json()["user"]["id"]


def _categories(client: TestClient) -> dict[tuple[int, str], int]:
    mapping: dict[tuple[int, str], int] = {}
    for category_type in (1, 2):
        response = client.get("/api/v1/categories", params={"type": category_type})
        assert response.status_code == 200
        for item in response.json():
            mapping[(category_type, item["name"])] = item["id"]
    return mapping


def _iso(minutes_ago: int = 30) -> str:
    value = datetime.now(UTC).replace(microsecond=0) - timedelta(minutes=minutes_ago)
    return value.isoformat().replace("+00:00", "Z")


def _personal_payload(records: list[dict], character: dict | None = None) -> dict:
    return {
        "schemaVersion": 1,
        "mode": "personal",
        "exportedAt": _iso(0),
        "character": character
        or {"name": "银月游侠", "server": "时光服", "faction": "部落", "class": "法师"},
        "records": records,
    }


def _record(**overrides) -> dict:
    data = {
        "externalId": f"cb-{secrets.token_hex(6)}",
        "type": "income",
        "category": "打团工资",
        "amountCopper": 120000,
        "occurredAt": _iso(30),
        "note": "测试记录",
    }
    data.update(overrides)
    return data


def test_preview_and_commit_personal_payload(client: TestClient) -> None:
    _register(client)
    categories = _categories(client)
    now = datetime.now(UTC).replace(microsecond=0)
    first_external = f"cb-{secrets.token_hex(6)}"
    second_external = f"cb-{secrets.token_hex(6)}"
    payload = _personal_payload(
        [
            {
                "externalId": first_external,
                "type": "income",
                "category": "打团工资",
                "amountCopper": 47800000,
                "occurredAt": (now - timedelta(minutes=20)).isoformat(),
                "raidInstance": "熔火之心",
                "note": "12月17日全通分金",
            },
            {
                "externalId": second_external,
                "type": "expense",
                "category": "不存在的分类",
                "amountCopper": 35000,
                "occurredAt": (now - timedelta(minutes=10)).isoformat(),
                "note": "商人购买或修理",
            },
        ]
    )

    preview = client.post(
        "/api/v1/plugin-imports/preview",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["total_count"] == 2
    assert body["valid_count"] == 2
    assert body["duplicate_count"] == 0
    assert body["error_count"] == 0
    assert body["income_total_copper"] == 47800000
    assert body["expense_total_copper"] == 35000

    char_preview = body["characters"][0]
    assert char_preview["match_type"] == "to_create"
    assert char_preview["class_name"] == "法师"
    assert char_preview["faction"] == 2

    records = body["records"]
    assert records[0]["mapped_category_name"] == "打团工资"
    assert records[0]["mapped_raid_instance_name"] == "熔火之心"
    assert records[0]["status"] == "valid"
    assert records[1]["category_fallback"] is True
    assert records[1]["mapped_category_name"] == "其他支出"
    assert records[1]["status"] == "valid"

    commit = client.post(
        "/api/v1/plugin-imports/commit",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert commit.status_code == 200, commit.text
    result = commit.json()
    assert result["imported_count"] == 2
    assert result["duplicate_count"] == 0
    assert result["error_count"] == 0
    assert result["created_character_count"] == 1
    assert result["created_characters"] == ["银月游侠（时光服）"]
    assert result["income_total_copper"] == 47800000

    characters = client.get("/api/v1/characters").json()
    assert len(characters) == 1
    assert characters[0]["name"] == "银月游侠"
    assert characters[0]["server"] == "时光服"
    assert characters[0]["class_name"] == "法师"
    assert characters[0]["faction"] == 2
    assert characters[0]["is_default"] == 1

    transactions = client.get("/api/v1/transactions", params={"page_size": 100}).json()
    assert transactions["total"] == 2
    imported = transactions["items"][0]
    assert imported["source"] == 2
    assert imported["character_name"] == "银月游侠"
    assert imported["category_id"] in (
        categories[(2, "其他支出")],
        categories[(1, "打团工资")],
    )

    preview_again = client.post(
        "/api/v1/plugin-imports/preview",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert preview_again.status_code == 200
    again_body = preview_again.json()
    assert again_body["valid_count"] == 0
    assert again_body["duplicate_count"] == 2
    assert again_body["characters"][0]["match_type"] == "matched"

    commit_again = client.post(
        "/api/v1/plugin-imports/commit",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert commit_again.status_code == 200
    assert commit_again.json()["imported_count"] == 0
    assert commit_again.json()["duplicate_count"] == 2


def test_bundle_multi_character_and_name_fallback(client: TestClient) -> None:
    _register(client)
    existing = client.post(
        "/api/v1/characters",
        json={
            "name": "铁壁守卫",
            "server": "时光服-甲虫之王",
            "faction": 1,
            "class_name": "战士",
        },
    )
    assert existing.status_code == 201, existing.text

    payload = {
        "schemaVersion": 1,
        "mode": "personal",
        "exportedAt": _iso(0),
        "source": "ChronoBookAddon",
        "addonVersion": "1.0.0",
        "characters": [
            {
                "character": {
                    "name": "铁壁守卫",
                    "server": "时光服",
                    "faction": "联盟",
                    "class": "战士",
                    "level": 60,
                },
                "records": [_record(type="expense", category="修理费", amountCopper=8000)],
            },
            {
                "character": {
                    "name": "银月游侠",
                    "server": "时光服",
                    "faction": "部落",
                    "class": "MAGE",
                    "level": 60,
                },
                "records": [
                    _record(type="income", category="卖材料", amountCopper=15000),
                    _record(type="income", category="打团工资", amountCopper=200000),
                ],
            },
        ],
    }

    preview = client.post(
        "/api/v1/plugin-imports/preview",
        json={
            "payload": json.dumps(payload, ensure_ascii=False),
            "create_missing_characters": True,
        },
    )
    assert preview.status_code == 200, preview.text
    body = preview.json()
    matches = {item["name"]: item["match_type"] for item in body["characters"]}
    assert matches["铁壁守卫"] == "matched_by_name"
    assert matches["银月游侠"] == "to_create"

    commit = client.post(
        "/api/v1/plugin-imports/commit",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert commit.status_code == 200, commit.text
    result = commit.json()
    assert result["imported_count"] == 3
    assert result["created_character_count"] == 1
    assert result["created_characters"] == ["银月游侠（时光服）"]

    characters = client.get("/api/v1/characters").json()
    assert len(characters) == 2
    assert characters[1]["is_default"] == 0

    transactions = client.get("/api/v1/transactions", params={"page_size": 100}).json()
    assert transactions["total"] == 3
    names = {item["character_name"] for item in transactions["items"]}
    assert names == {"铁壁守卫", "银月游侠"}


def test_preview_record_errors_and_no_auto_create(client: TestClient) -> None:
    _register(client)
    future = (datetime.now(UTC) + timedelta(hours=2)).replace(microsecond=0).isoformat()
    payload = _personal_payload(
        [
            _record(type="income", category="打团工资", amountCopper=10000),
            _record(amountCopper=-1),
            _record(occurredAt=future),
            "not-a-record",
        ],
        character={"name": "陌生角色", "server": "时光服", "faction": "部落", "class": "法师"},
    )

    preview = client.post(
        "/api/v1/plugin-imports/preview",
        json={"payload": payload, "create_missing_characters": False},
    )
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["characters"][0]["match_type"] == "cannot_create"
    assert body["valid_count"] == 0
    assert body["error_count"] == 4
    assert all(record["status"] == "error" for record in body["records"])
    assert "角色无法匹配" in body["records"][0]["message"]

    commit = client.post(
        "/api/v1/plugin-imports/commit",
        json={"payload": payload, "create_missing_characters": False},
    )
    assert commit.status_code == 200
    result = commit.json()
    assert result["imported_count"] == 0
    assert result["created_character_count"] == 0
    assert result["error_count"] == 4
    assert len(result["errors"]) == 4
    assert client.get("/api/v1/characters").json() == []


def test_preview_partial_record_errors(client: TestClient) -> None:
    _register(client)
    future = (datetime.now(UTC) + timedelta(hours=2)).replace(microsecond=0).isoformat()
    payload = _personal_payload(
        [
            _record(),
            _record(amountCopper=0),
            _record(occurredAt=future),
            _record(occurredAt="not-a-time"),
            _record(externalId="x" * 65),
            _record(type="unknown"),
        ]
    )
    preview = client.post(
        "/api/v1/plugin-imports/preview",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["valid_count"] == 1
    assert body["error_count"] == 5
    messages = [record["message"] for record in body["records"] if record["status"] == "error"]
    assert any("金额" in message for message in messages)
    assert any("发生时间" in message for message in messages)
    assert any("externalId" in message for message in messages)
    assert any("类型" in message for message in messages)

    commit = client.post(
        "/api/v1/plugin-imports/commit",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert commit.status_code == 200
    result = commit.json()
    assert result["imported_count"] == 1
    assert result["error_count"] == 5


def test_fingerprint_dedupe_without_external_id(client: TestClient) -> None:
    _register(client)
    record = {
        "type": "expense",
        "category": "药水合剂",
        "amountCopper": 12345,
        "occurredAt": _iso(15),
        "note": "无外部标识",
    }
    payload = _personal_payload([record])
    first = client.post(
        "/api/v1/plugin-imports/commit",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert first.status_code == 200, first.text
    assert first.json()["imported_count"] == 1

    second = client.post(
        "/api/v1/plugin-imports/preview",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert second.status_code == 200
    assert second.json()["duplicate_count"] == 1
    assert second.json()["valid_count"] == 0

    duplicate_inside = _personal_payload([record, dict(record)])
    inside_preview = client.post(
        "/api/v1/plugin-imports/preview",
        json={"payload": duplicate_inside, "create_missing_characters": True},
    )
    assert inside_preview.status_code == 200
    assert inside_preview.json()["duplicate_count"] == 2


def test_plugin_import_file_level_errors(client: TestClient) -> None:
    _register(client)
    assert (
        client.post(
            "/api/v1/plugin-imports/preview",
            json={"payload": "not json"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/v1/plugin-imports/preview",
            json={"payload": []},
        ).status_code
        == 422
    )
    wrong_version = _personal_payload([])
    wrong_version["schemaVersion"] = 2
    assert (
        client.post(
            "/api/v1/plugin-imports/preview",
            json={"payload": wrong_version},
        ).status_code
        == 400
    )
    wrong_mode = _personal_payload([])
    wrong_mode["mode"] = "team"
    assert (
        client.post(
            "/api/v1/plugin-imports/preview",
            json={"payload": wrong_mode},
        ).status_code
        == 400
    )
    missing_character = {"schemaVersion": 1, "mode": "personal", "records": []}
    assert (
        client.post(
            "/api/v1/plugin-imports/preview",
            json={"payload": missing_character},
        ).status_code
        == 400
    )
    client.post("/api/v1/auth/logout")
    assert (
        client.post(
            "/api/v1/plugin-imports/preview",
            json={"payload": _personal_payload([])},
        ).status_code
        == 401
    )


def test_name_match_with_multiple_same_name_characters(client: TestClient) -> None:
    _register(client)
    first = client.post(
        "/api/v1/characters",
        json={
            "name": "银月游侠",
            "server": "时光服",
            "faction": 2,
            "class_name": "法师",
        },
    )
    assert first.status_code == 201, first.text
    second = client.post(
        "/api/v1/characters",
        json={
            "name": "银月游侠",
            "server": "时光服-甲虫之王",
            "faction": 2,
            "class_name": "法师",
        },
    )
    assert second.status_code == 201, second.text
    first_id = first.json()["id"]

    payload = _personal_payload(
        [_record(type="income", category="打团工资", amountCopper=88888)],
        character={
            "name": "银月游侠",
            "server": "时光服-其他服务器",
            "faction": "部落",
            "class": "法师",
        },
    )
    preview = client.post(
        "/api/v1/plugin-imports/preview",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["characters"][0]["match_type"] == "matched_by_name"
    assert body["characters"][0]["matched_character_id"] == first_id
    assert "最早创建" in body["characters"][0]["message"]

    commit = client.post(
        "/api/v1/plugin-imports/commit",
        json={"payload": payload, "create_missing_characters": True},
    )
    assert commit.status_code == 200, commit.text
    assert commit.json()["created_character_count"] == 0
    assert commit.json()["imported_count"] == 1
    assert len(client.get("/api/v1/characters").json()) == 2


def test_bearer_token_login_then_commit(client: TestClient) -> None:
    username = _unique_username()
    register = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "agreed_terms": True,
        },
    )
    assert register.status_code == 201, register.text
    existing = client.post(
        "/api/v1/characters",
        json={
            "name": "铁壁守卫",
            "server": "时光服-甲虫之王",
            "faction": 1,
            "class_name": "战士",
        },
    )
    assert existing.status_code == 201, existing.text
    client.post("/api/v1/auth/logout")

    login = client.post(
        "/api/v1/auth/login",
        json={"account": username, "password": PASSWORD},
    )
    assert login.status_code == 200, login.text
    token = login.json()["token"]
    assert token
    client.cookies.clear()

    headers = {"Authorization": f"Bearer {token}"}
    payload = _personal_payload(
        [_record(type="expense", category="修理费", amountCopper=12000)],
        character={"name": "铁壁守卫", "server": "时光服", "faction": "联盟", "class": "战士"},
    )
    commit = client.post(
        "/api/v1/plugin-imports/commit",
        headers=headers,
        json={"payload": payload, "create_missing_characters": True},
    )
    assert commit.status_code == 200, commit.text
    result = commit.json()
    assert result["imported_count"] == 1
    assert result["created_character_count"] == 0

    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["username"] == username

    logout = client.post("/api/v1/auth/logout", headers=headers)
    assert logout.status_code == 204
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
