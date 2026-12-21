import pytest
from fastapi.testclient import TestClient
from sqlalchemy import bindparam, delete, select, text

from app.core.database import SessionLocal
from app.main import app
from app.models import Category, GameCharacter, LedgerTransaction, User, UserSession


@pytest.fixture()
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def cleanup_test_users():
    yield
    with SessionLocal() as db:
        users = db.scalars(select(User).where(User.username.like("test_%"))).all()
        user_ids = [user.id for user in users]
        if not user_ids:
            return

        team_ids = [
            row[0]
            for row in db.execute(
                text("SELECT id FROM teams WHERE owner_user_id IN :user_ids").bindparams(
                    bindparam("user_ids", expanding=True)
                ),
                {"user_ids": user_ids},
            ).all()
        ]
        session_ids: list[int] = []
        if team_ids:
            session_ids = [
                row[0]
                for row in db.execute(
                    text("SELECT id FROM raid_sessions WHERE team_id IN :team_ids").bindparams(
                        bindparam("team_ids", expanding=True)
                    ),
                    {"team_ids": team_ids},
                ).all()
            ]

        db.execute(delete(LedgerTransaction).where(LedgerTransaction.user_id.in_(user_ids)))
        if session_ids:
            db.execute(
                text(
                    "DELETE FROM session_participants WHERE session_id IN :session_ids"
                ).bindparams(bindparam("session_ids", expanding=True)),
                {"session_ids": session_ids},
            )
            db.execute(
                text("DELETE FROM raid_sessions WHERE id IN :session_ids").bindparams(
                    bindparam("session_ids", expanding=True)
                ),
                {"session_ids": session_ids},
            )
        if team_ids:
            db.execute(
                text("DELETE FROM team_members WHERE team_id IN :team_ids").bindparams(
                    bindparam("team_ids", expanding=True)
                ),
                {"team_ids": team_ids},
            )
            db.execute(
                text("DELETE FROM teams WHERE id IN :team_ids").bindparams(
                    bindparam("team_ids", expanding=True)
                ),
                {"team_ids": team_ids},
            )
        db.execute(delete(GameCharacter).where(GameCharacter.user_id.in_(user_ids)))
        db.execute(delete(Category).where(Category.owner_user_id.in_(user_ids)))
        db.execute(delete(UserSession).where(UserSession.user_id.in_(user_ids)))
        db.execute(
            text(
                """
                DELETE FROM admin_audit_logs
                WHERE operator_user_id IN :operator_ids
                   OR (target_type = 'user' AND target_id IN :target_ids)
                """
            ).bindparams(
                bindparam("operator_ids", expanding=True),
                bindparam("target_ids", expanding=True),
            ),
            {"operator_ids": user_ids, "target_ids": user_ids},
        )
        db.execute(delete(User).where(User.id.in_(user_ids)))
        db.commit()
