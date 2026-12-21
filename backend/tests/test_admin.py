import secrets
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import delete, select, text

from app.core.database import SessionLocal
from app.core.security import utc_now
from app.main import app
from app.models import AdminAuditLog, Category, LedgerTransaction, User

PASSWORD = "Passw0rd123"


def _register(client: TestClient, username: str | None = None) -> dict:
    name = username or f"test_{secrets.token_hex(4)}"
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": name,
            "email": f"{name}@example.com",
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "agreed_terms": True,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["user"]


def _promote_to_admin(user_id: int) -> None:
    with SessionLocal() as db:
        user = db.get(User, user_id)
        assert user is not None
        user.role = 1
        db.commit()


def test_admin_guard_and_permission_matrix(client: TestClient) -> None:
    with TestClient(app) as anonymous:
        assert anonymous.get("/api/v1/admin/users").status_code == 401
        assert anonymous.get("/api/v1/admin/permissions").status_code == 401

    user = _register(client)
    forbidden = client.get("/api/v1/admin/users")
    assert forbidden.status_code == 403
    assert forbidden.json()["detail"] == "需要管理员权限"
    assert client.get("/api/v1/admin/permissions").status_code == 403

    _promote_to_admin(user["id"])
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["role"] == 1

    matrix = client.get("/api/v1/admin/permissions")
    assert matrix.status_code == 200
    body = matrix.json()
    permission_codes = {item["code"] for item in body["permissions"]}
    assert "personal.ledger" in permission_codes
    assert "admin.users.role" in permission_codes
    assert "team.settlement.publish" in permission_codes
    system_roles = {item["role"]: item for item in body["system_roles"]}
    assert system_roles[0]["role_name"] == "普通用户"
    assert "admin.users.view" not in system_roles[0]["permissions"]
    assert system_roles[1]["role_name"] == "系统管理员"
    assert "admin.users.view" in system_roles[1]["permissions"]
    assert "personal.ledger" in system_roles[1]["permissions"]
    team_roles = {item["role"]: item for item in body["team_roles"]}
    assert team_roles[1]["role_name"] == "团长"
    assert "team.manage" in team_roles[1]["permissions"]
    assert team_roles[2]["permissions"] == ["team.sessions", "team.bills.view"]
    assert team_roles[3]["permissions"] == ["team.bills.view"]


def test_admin_user_list_detail_and_filters(client: TestClient) -> None:
    admin = _register(client)
    _promote_to_admin(admin["id"])

    with TestClient(app) as user_a_client:
        user_a = _register(user_a_client)
        character = user_a_client.post(
            "/api/v1/characters",
            json={
                "name": "管理测试角色",
                "server": "时光服",
                "faction": 2,
                "class_name": "法师",
            },
        )
        assert character.status_code == 201
        category_id = next(
            item["id"]
            for item in user_a_client.get("/api/v1/categories", params={"type": 1}).json()
            if item["name"] == "打团工资"
        )
        tx = user_a_client.post(
            "/api/v1/transactions",
            json={
                "type": 1,
                "amount_copper": 5000,
                "category_id": category_id,
                "character_id": character.json()["id"],
                "occurred_at": utc_now().replace(microsecond=0).isoformat(),
                "note": "敏感备注不应暴露",
            },
        )
        assert tx.status_code == 201

    with TestClient(app) as user_b_client:
        user_b = _register(user_b_client)
        with SessionLocal() as db:
            row = db.get(User, user_b["id"])
            assert row is not None
            row.status = 0
            db.commit()

    with SessionLocal() as db:
        team_result = db.execute(
            text(
                """
                INSERT INTO teams (name, server, faction, owner_user_id, invite_code)
                VALUES (:name, '时光服', 2, :owner_id, :invite_code)
                """
            ),
            {
                "name": f"test_team_{secrets.token_hex(2)}",
                "owner_id": user_a["id"],
                "invite_code": secrets.token_hex(4).upper(),
            },
        )
        team_id = team_result.lastrowid
        assert team_id is not None
        db.execute(
            text(
                "INSERT INTO team_members (team_id, user_id, role) VALUES (:team_id, :user_id, 1)"
            ),
            {"team_id": team_id, "user_id": user_a["id"]},
        )
        db.commit()

    listed = client.get("/api/v1/admin/users")
    assert listed.status_code == 200
    body = listed.json()
    assert body["summary"]["total_users"] >= 3
    assert body["summary"]["active_users"] >= 2
    assert body["summary"]["disabled_users"] >= 1
    assert body["summary"]["admin_users"] >= 1
    items_by_id = {item["id"]: item for item in body["items"]}
    assert user_a["id"] in items_by_id
    item_a = items_by_id[user_a["id"]]
    assert item_a["role"] == 0
    assert item_a["role_name"] == "普通用户"
    assert item_a["status"] == 1
    assert item_a["character_count"] == 1
    assert item_a["transaction_count"] == 1
    assert item_a["created_team_count"] == 1
    assert "password_hash" not in item_a
    assert "note" not in str(item_a)
    assert items_by_id[user_b["id"]]["status"] == 0
    assert items_by_id[user_b["id"]]["status_name"] == "禁用"

    by_keyword = client.get("/api/v1/admin/users", params={"keyword": user_a["username"]}).json()
    assert by_keyword["total"] == 1
    assert by_keyword["items"][0]["id"] == user_a["id"]
    assert client.get("/api/v1/admin/users", params={"keyword": "x" * 51}).status_code == 400

    by_status = client.get("/api/v1/admin/users", params={"status": 0}).json()
    assert {item["id"] for item in by_status["items"]} == {user_b["id"]}
    by_role = client.get("/api/v1/admin/users", params={"role": 1}).json()
    assert by_role["total"] >= 1
    assert all(item["role"] == 1 for item in by_role["items"])
    assert client.get("/api/v1/admin/users", params={"status": 2}).status_code == 422

    paged = client.get("/api/v1/admin/users", params={"page": 1, "page_size": 1}).json()
    assert len(paged["items"]) == 1
    assert paged["total"] >= 3
    assert paged["total_pages"] >= 3
    clamped = client.get("/api/v1/admin/users", params={"page": 999, "page_size": 1}).json()
    assert clamped["page"] == clamped["total_pages"]

    now = utc_now().replace(microsecond=0)
    assert (
        client.get(
            "/api/v1/admin/users",
            params={
                "start_at": now.isoformat(),
                "end_at": (now - timedelta(days=1)).isoformat(),
            },
        ).status_code
        == 400
    )
    future = client.get(
        "/api/v1/admin/users",
        params={"start_at": (now + timedelta(days=30)).isoformat()},
    ).json()
    assert future["total"] == 0

    detail = client.get(f"/api/v1/admin/users/{user_a['id']}")
    assert detail.status_code == 200
    detail_body = detail.json()
    assert detail_body["permission_config"]["role"] == 0
    assert detail_body["permission_config"]["role_name"] == "普通用户"
    assert "personal.ledger" in detail_body["permissions"]
    assert "admin.users.view" not in detail_body["permissions"]
    assert len(detail_body["team_memberships"]) == 1
    membership = detail_body["team_memberships"][0]
    assert membership["team_role"] == 1
    assert membership["team_role_name"] == "团长"
    assert "team.manage" in membership["permissions"]

    admin_detail = client.get(f"/api/v1/admin/users/{admin['id']}").json()
    assert admin_detail["permission_config"]["role"] == 1
    assert "admin.users.role" in admin_detail["permissions"]
    assert client.get("/api/v1/admin/users/99999999").status_code == 404


def test_admin_role_status_reset_and_audit(client: TestClient) -> None:
    admin = _register(client)
    _promote_to_admin(admin["id"])

    other_client = TestClient(app)
    try:
        target = _register(other_client)
        target_id = target["id"]

        same_role = client.patch(
            f"/api/v1/admin/users/{target_id}/role",
            json={"role": 0},
        )
        assert same_role.status_code == 400
        assert "已经是该角色" in same_role.json()["detail"]
        assert (
            client.patch(
                f"/api/v1/admin/users/{target_id}/role",
                json={"role": 2},
            ).status_code
            == 422
        )

        promoted = client.patch(
            f"/api/v1/admin/users/{target_id}/role",
            json={"role": 1},
        )
        assert promoted.status_code == 200
        assert promoted.json()["role"] == 1
        assert "admin.users.view" in promoted.json()["permissions"]

        demoted = client.patch(
            f"/api/v1/admin/users/{target_id}/role",
            json={"role": 0},
        )
        assert demoted.status_code == 200
        assert demoted.json()["role"] == 0

        with SessionLocal() as db:
            other_admins = db.scalars(
                select(User).where(
                    User.role == 1,
                    User.status == 1,
                    User.id.notin_([admin["id"], target_id]),
                )
            ).all()
            other_admin_ids = [item.id for item in other_admins]
            for item in other_admins:
                item.role = 0
            db.commit()
        try:
            last_admin = client.patch(
                f"/api/v1/admin/users/{admin['id']}/role",
                json={"role": 0},
            )
            assert last_admin.status_code == 400
            assert "至少保留一名管理员" in last_admin.json()["detail"]
        finally:
            with SessionLocal() as db:
                for other_id in other_admin_ids:
                    other_user = db.get(User, other_id)
                    if other_user is not None:
                        other_user.role = 1
                db.commit()

        self_disable = client.patch(
            f"/api/v1/admin/users/{admin['id']}/status",
            json={"status": 0, "reason": "测试"},
        )
        assert self_disable.status_code == 400
        assert "不能禁用当前登录" in self_disable.json()["detail"]

        no_reason = client.patch(
            f"/api/v1/admin/users/{target_id}/status",
            json={"status": 0},
        )
        assert no_reason.status_code == 400
        assert "必须填写原因" in no_reason.json()["detail"]
        assert (
            client.patch(
                f"/api/v1/admin/users/{target_id}/status",
                json={"status": 0, "reason": "x" * 201},
            ).status_code
            == 422
        )

        disabled = client.patch(
            f"/api/v1/admin/users/{target_id}/status",
            json={"status": 0, "reason": "违反团队规则"},
        )
        assert disabled.status_code == 200
        assert disabled.json()["status"] == 0
        assert other_client.get("/api/v1/auth/me").status_code == 401
        relogin = other_client.post(
            "/api/v1/auth/login",
            json={"account": target["username"], "password": PASSWORD},
        )
        assert relogin.status_code == 403
        assert "禁用" in relogin.json()["detail"]
        assert (
            client.patch(
                f"/api/v1/admin/users/{target_id}/status",
                json={"status": 0, "reason": "重复禁用"},
            ).status_code
            == 400
        )

        enabled = client.patch(
            f"/api/v1/admin/users/{target_id}/status",
            json={"status": 1},
        )
        assert enabled.status_code == 200
        assert enabled.json()["status"] == 1
        login_again = other_client.post(
            "/api/v1/auth/login",
            json={"account": target["username"], "password": PASSWORD},
        )
        assert login_again.status_code == 200

        self_reset = client.post(f"/api/v1/admin/users/{admin['id']}/reset-password")
        assert self_reset.status_code == 400
        reset = client.post(f"/api/v1/admin/users/{target_id}/reset-password")
        assert reset.status_code == 200
        reset_body = reset.json()
        temp_password = reset_body["temporary_password"]
        assert len(temp_password) == 12
        assert any(char.isupper() for char in temp_password)
        assert any(char.islower() for char in temp_password)
        assert any(char.isdigit() for char in temp_password)
        assert reset_body["must_change_password"] == 1
        assert other_client.get("/api/v1/auth/me").status_code == 401
        old_login = other_client.post(
            "/api/v1/auth/login",
            json={"account": target["username"], "password": PASSWORD},
        )
        assert old_login.status_code == 401
        temp_login = other_client.post(
            "/api/v1/auth/login",
            json={"account": target["username"], "password": temp_password},
        )
        assert temp_login.status_code == 200
        assert temp_login.json()["user"]["must_change_password"] == 1

        with SessionLocal() as db:
            logs = db.scalars(
                select(AdminAuditLog).where(AdminAuditLog.target_id == target_id)
            ).all()
            actions = [log.action for log in logs]
            assert "admin.user.role_change" in actions
            assert "admin.user.disable" in actions
            assert "admin.user.enable" in actions
            assert "admin.user.reset_password" in actions
            assert all(log.operator_user_id == admin["id"] for log in logs)
            for log in logs:
                assert log.detail_json is None or temp_password not in str(log.detail_json)
            disable_log = next(log for log in logs if log.action == "admin.user.disable")
            assert disable_log.detail_json["reason"] == "违反团队规则"
    finally:
        other_client.close()


def test_admin_reset_password_with_custom_password(client: TestClient) -> None:
    admin = _register(client)
    _promote_to_admin(admin["id"])
    with TestClient(app) as target_client:
        target = _register(target_client)
        target_id = target["id"]
        target_username = target["username"]

        weak = client.post(
            f"/api/v1/admin/users/{target_id}/reset-password",
            json={"new_password": "12345678"},
        )
        assert weak.status_code == 422

        custom = client.post(
            f"/api/v1/admin/users/{target_id}/reset-password",
            json={"new_password": "CustomPass123"},
        )
        assert custom.status_code == 200
        assert custom.json()["temporary_password"] == "CustomPass123"
        assert custom.json()["must_change_password"] == 1
        assert target_client.get("/api/v1/auth/me").status_code == 401
        old_login = target_client.post(
            "/api/v1/auth/login",
            json={"account": target_username, "password": PASSWORD},
        )
        assert old_login.status_code == 401
        new_login = target_client.post(
            "/api/v1/auth/login",
            json={"account": target_username, "password": "CustomPass123"},
        )
        assert new_login.status_code == 200


def test_admin_system_category_maintenance(client: TestClient) -> None:
    admin = _register(client)
    _promote_to_admin(admin["id"])

    with TestClient(app) as user_client:
        user = _register(user_client)
        assert user_client.get("/api/v1/admin/categories").status_code == 403
        assert (
            user_client.post(
                "/api/v1/admin/categories",
                json={"type": 2, "name": "越权系统分类"},
            ).status_code
            == 403
        )

        name = f"系统测试{secrets.token_hex(1)}"
        created = client.post("/api/v1/admin/categories", json={"type": 2, "name": name})
        assert created.status_code == 201, created.text
        created_body = created.json()
        assert created_body["is_system"] is True
        assert created_body["enabled"] == 1
        assert created_body["sort_order"] < 99
        category_id = created_body["id"]

        listed = client.get("/api/v1/admin/categories", params={"type": 2})
        assert listed.status_code == 200
        assert any(item["id"] == category_id for item in listed.json())

        visible = user_client.get("/api/v1/categories", params={"type": 2}).json()
        assert any(item["id"] == category_id and item["is_system"] for item in visible)

        assert (
            user_client.patch(
                f"/api/v1/categories/{category_id}",
                json={"name": "普通用户改名"},
            ).status_code
            == 403
        )
        assert user_client.delete(f"/api/v1/categories/{category_id}").status_code == 403

        renamed = f"{name}改"
        updated = client.patch(
            f"/api/v1/admin/categories/{category_id}",
            json={"name": renamed, "enabled": 0},
        )
        assert updated.status_code == 200, updated.text
        assert updated.json()["name"] == renamed
        assert updated.json()["enabled"] == 0

        enabled_only = user_client.get(
            "/api/v1/categories",
            params={"type": 2, "include_disabled": "false"},
        ).json()
        assert all(item["id"] != category_id for item in enabled_only)

        duplicate = client.post("/api/v1/admin/categories", json={"type": 2, "name": renamed})
        assert duplicate.status_code == 409

        deleted = client.delete(f"/api/v1/admin/categories/{category_id}")
        assert deleted.status_code == 200
        assert deleted.json()["message"] == "分类已删除"

        # 被任意用户流水引用的系统分类不能删除，只能停用
        second = client.post(
            "/api/v1/admin/categories",
            json={"type": 2, "name": f"引用系统{secrets.token_hex(1)}"},
        )
        assert second.status_code == 201
        second_id = second.json()["id"]
        try:
            with SessionLocal() as db:
                db.add(
                    LedgerTransaction(
                        user_id=user["id"],
                        category_id=second_id,
                        type=2,
                        amount_copper=100,
                        occurred_at=utc_now(),
                        source=1,
                    )
                )
                db.commit()

            blocked = client.delete(f"/api/v1/admin/categories/{second_id}")
            assert blocked.status_code == 409
            assert "引用" in blocked.json()["detail"]

            disabled = client.patch(
                f"/api/v1/admin/categories/{second_id}",
                json={"enabled": 0},
            )
            assert disabled.status_code == 200
        finally:
            with SessionLocal() as db:
                db.execute(
                    delete(LedgerTransaction).where(
                        LedgerTransaction.category_id == second_id
                    )
                )
                db.execute(delete(Category).where(Category.id == second_id))
                db.commit()
