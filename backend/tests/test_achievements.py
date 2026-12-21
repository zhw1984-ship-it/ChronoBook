import secrets
from datetime import timedelta

from fastapi.testclient import TestClient

from app.core.security import utc_now

PASSWORD = "Passw0rd123"


def _unique_username() -> str:
    return f"test_{secrets.token_hex(4)}"


def _register(client: TestClient) -> None:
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


def test_achievements_unlock_and_progress(client: TestClient) -> None:
    _register(client)

    initial = client.get("/api/v1/achievements/me")
    assert initial.status_code == 200
    data = initial.json()
    assert data["total_income_copper"] == 0
    assert data["total_expense_copper"] == 0
    assert data["unlocked_count"] == 0
    assert data["total_count"] >= 18
    assert data["income_title"] is None
    assert data["expense_title"] is None
    income_item = next(item for item in data["items"] if item["code"] == "income_breadwinner")
    assert income_item["title"] == "勉强能养家"
    assert income_item["threshold_copper"] == 50_000_000
    assert income_item["unlocked"] is False
    assert income_item["progress_percent"] == 0

    categories = _category_map(client)
    _create_transaction(
        client,
        type=1,
        amount_copper=1_200_000,
        category_id=categories[(1, "打团工资")],
    )

    after_income = client.get("/api/v1/achievements/me").json()
    assert after_income["total_income_copper"] == 1_200_000
    assert after_income["income_title"] == "刚来的"
    assert after_income["unlocked_count"] == 1
    breadwinner = next(item for item in after_income["items"] if item["code"] == "income_breadwinner")
    assert breadwinner["unlocked"] is False
    assert breadwinner["progress_percent"] == 2.4

    _create_transaction(
        client,
        type=2,
        amount_copper=50_000_000,
        category_id=categories[(2, "拍装备")],
    )

    after_expense = client.get("/api/v1/achievements/me").json()
    assert after_expense["total_expense_copper"] == 50_000_000
    assert after_expense["expense_title"] == "有点败家"
    expense_codes = {
        item["code"]: item for item in after_expense["items"] if item["metric"] == 2
    }
    assert expense_codes["expense_rookie"]["unlocked"] is True
    assert expense_codes["expense_spender"]["unlocked"] is True
    assert expense_codes["expense_squanderer"]["unlocked"] is True
    assert expense_codes["expense_bigspender"]["unlocked"] is False
    assert expense_codes["expense_bigspender"]["remaining_copper"] == 150_000_000
    assert after_expense["unlocked_count"] == 4

    hidden = _create_transaction(
        client,
        type=1,
        amount_copper=100_000_000,
        category_id=categories[(1, "打团工资")],
    )
    hide_response = client.patch(f"/api/v1/transactions/{hidden['id']}/hidden", json={"hidden": 1})
    assert hide_response.status_code == 200
    after_hidden = client.get("/api/v1/achievements/me").json()
    assert after_hidden["total_income_copper"] == 1_200_000
    assert after_hidden["income_title"] == "刚来的"
