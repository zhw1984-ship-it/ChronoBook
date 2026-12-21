from datetime import timedelta

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models import GameCharacter, LedgerTransaction, User
from app.schemas.dashboard import DashboardOverviewResponse, DefaultCharacterInfo


def _sum(
    db: Session,
    user_id: int,
    start_at=None,
    end_exclusive=None,
) -> tuple[int, int]:
    income_expr = func.coalesce(
        func.sum(
            case(
                (LedgerTransaction.type == 1, LedgerTransaction.amount_copper),
                else_=0,
            )
        ),
        0,
    )
    expense_expr = func.coalesce(
        func.sum(
            case(
                (LedgerTransaction.type == 2, LedgerTransaction.amount_copper),
                else_=0,
            )
        ),
        0,
    )
    query = select(income_expr, expense_expr).where(
        LedgerTransaction.user_id == user_id,
        LedgerTransaction.deleted_at.is_(None),
        LedgerTransaction.hidden == 0,
    )
    if start_at is not None:
        query = query.where(LedgerTransaction.occurred_at >= start_at)
    if end_exclusive is not None:
        query = query.where(LedgerTransaction.occurred_at < end_exclusive)
    row = db.execute(query).one()
    return int(row[0] or 0), int(row[1] or 0)


def get_overview(db: Session, user: User) -> DashboardOverviewResponse:
    now = utc_now()
    days_since_thursday = (now.weekday() - 3) % 7
    week_start = (now - timedelta(days=days_since_thursday)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    week_end_exclusive = week_start + timedelta(days=7)
    income, expense = _sum(db, user.id, week_start, week_end_exclusive)
    total_income, total_expense = _sum(db, user.id)

    default_character = db.execute(
        select(GameCharacter)
        .where(
            GameCharacter.user_id == user.id,
            GameCharacter.deleted_at.is_(None),
            GameCharacter.is_default == 1,
        )
        .limit(1)
    ).scalar_one_or_none()

    return DashboardOverviewResponse(
        week_start=week_start,
        week_end=week_end_exclusive - timedelta(seconds=1),
        week_income_copper=income,
        week_expense_copper=expense,
        week_net_copper=income - expense,
        total_income_copper=total_income,
        total_expense_copper=total_expense,
        total_net_copper=total_income - total_expense,
        default_character=(
            DefaultCharacterInfo.model_validate(default_character)
            if default_character is not None
            else None
        ),
    )
