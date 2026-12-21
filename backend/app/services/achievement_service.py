from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models import Achievement, LedgerTransaction, User
from app.schemas.achievement import AchievementItem, AchievementSummary

METRIC_NAMES = {
    1: "累计收入",
    2: "累计支出",
}


def _user_totals(db: Session, user_id: int) -> tuple[int, int]:
    row = db.execute(
        select(
            func.coalesce(
                func.sum(
                    case(
                        (LedgerTransaction.type == 1, LedgerTransaction.amount_copper),
                        else_=0,
                    )
                ),
                0,
            ),
            func.coalesce(
                func.sum(
                    case(
                        (LedgerTransaction.type == 2, LedgerTransaction.amount_copper),
                        else_=0,
                    )
                ),
                0,
            ),
        ).where(
            LedgerTransaction.user_id == user_id,
            LedgerTransaction.deleted_at.is_(None),
            LedgerTransaction.hidden == 0,
        )
    ).one()
    return int(row[0] or 0), int(row[1] or 0)


def get_achievement_summary(db: Session, user: User) -> AchievementSummary:
    total_income, total_expense = _user_totals(db, user.id)
    achievements = (
        db.execute(
            select(Achievement)
            .where(Achievement.enabled == 1)
            .order_by(Achievement.metric.asc(), Achievement.threshold_copper.asc(), Achievement.id.asc())
        )
        .scalars()
        .all()
    )

    items: list[AchievementItem] = []
    income_title: str | None = None
    expense_title: str | None = None
    unlocked_count = 0

    for achievement in achievements:
        total = total_income if achievement.metric == 1 else total_expense
        threshold = int(achievement.threshold_copper)
        unlocked = total >= threshold
        if unlocked:
            unlocked_count += 1
            if achievement.metric == 1:
                income_title = achievement.title
            else:
                expense_title = achievement.title
        progress = 100.0 if threshold <= 0 else min(100.0, round(total / threshold * 100, 1))
        items.append(
            AchievementItem(
                id=achievement.id,
                code=achievement.code,
                title=achievement.title,
                description=achievement.description,
                metric=achievement.metric,
                metric_name=METRIC_NAMES.get(achievement.metric, "累计"),
                threshold_copper=threshold,
                sort_order=achievement.sort_order,
                unlocked=unlocked,
                progress_percent=progress,
                remaining_copper=max(0, threshold - total),
            )
        )

    return AchievementSummary(
        total_income_copper=total_income,
        total_expense_copper=total_expense,
        unlocked_count=unlocked_count,
        total_count=len(items),
        income_title=income_title,
        expense_title=expense_title,
        items=items,
    )
