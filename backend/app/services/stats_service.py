from datetime import UTC, date, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models import Category, GameCharacter, LedgerTransaction, RaidInstance, User
from app.schemas.stats import (
    CategoryBreakdownItem,
    CharacterRankingItem,
    ExpenseCategoryShareItem,
    ItemTradeStatItem,
    ItemTradeStats,
    PersonalStatsResponse,
    RaidInstanceRankingItem,
    TrendPoint,
)

MAX_RANGE_DAYS = 366
WEEKLY_THRESHOLD_DAYS = 62


def _normalize_datetime(value: datetime) -> datetime:
    if value.tzinfo is not None:
        return value.astimezone(UTC).replace(tzinfo=None)
    return value


def _resolve_range(
    start_at: datetime | None,
    end_at: datetime | None,
) -> tuple[datetime, datetime]:
    if start_at is None and end_at is None:
        now = utc_now()
        start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        next_month = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
        return start, next_month - timedelta(seconds=1)

    if start_at is None or end_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="自定义时间范围需同时提供开始与结束时间",
        )

    start = _normalize_datetime(start_at)
    end = _normalize_datetime(end_at)
    if start > end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="开始时间不能晚于结束时间",
        )
    if end - start > timedelta(days=MAX_RANGE_DAYS):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="时间范围跨度不能超过 1 年",
        )
    return start, end


def _to_date(value) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def _build_conditions(
    user: User,
    start_at: datetime,
    end_at: datetime,
    character_ids: list[int] | None,
    raid_instance_ids: list[int] | None,
    category_ids: list[int] | None,
) -> list:
    conditions = [
        LedgerTransaction.user_id == user.id,
        LedgerTransaction.deleted_at.is_(None),
        LedgerTransaction.hidden == 0,
        LedgerTransaction.occurred_at >= start_at,
        LedgerTransaction.occurred_at <= end_at,
    ]
    if character_ids:
        conditions.append(LedgerTransaction.character_id.in_(character_ids))
    if raid_instance_ids:
        conditions.append(LedgerTransaction.raid_instance_id.in_(raid_instance_ids))
    if category_ids:
        conditions.append(LedgerTransaction.category_id.in_(category_ids))
    return conditions


def _income_expr():
    return func.coalesce(
        func.sum(
            case(
                (LedgerTransaction.type == 1, LedgerTransaction.amount_copper),
                else_=0,
            )
        ),
        0,
    )


def _expense_expr():
    return func.coalesce(
        func.sum(
            case(
                (LedgerTransaction.type == 2, LedgerTransaction.amount_copper),
                else_=0,
            )
        ),
        0,
    )


def _build_trend(
    db: Session,
    conditions: list,
    start_at: datetime,
    end_at: datetime,
) -> tuple[str, list[TrendPoint]]:
    day_expr = func.date(LedgerTransaction.occurred_at)
    rows = db.execute(
        select(
            day_expr,
            LedgerTransaction.type,
            func.sum(LedgerTransaction.amount_copper),
        )
        .where(*conditions)
        .group_by(day_expr, LedgerTransaction.type)
    ).all()

    daily: dict[date, dict[str, int]] = {}
    for day_value, transaction_type, amount in rows:
        day = _to_date(day_value)
        entry = daily.setdefault(day, {"income": 0, "expense": 0})
        if transaction_type == 1:
            entry["income"] += int(amount or 0)
        else:
            entry["expense"] += int(amount or 0)

    start_date = start_at.date()
    end_date = end_at.date()
    inclusive_days = (end_date - start_date).days + 1

    if inclusive_days > WEEKLY_THRESHOLD_DAYS:
        weekly: dict[date, list[int]] = {}
        for day, values in daily.items():
            week_start_day = day - timedelta(days=day.weekday())
            entry = weekly.setdefault(week_start_day, [0, 0])
            entry[0] += values["income"]
            entry[1] += values["expense"]

        cursor = start_date - timedelta(days=start_date.weekday())
        last_week = end_date - timedelta(days=end_date.weekday())
        trend: list[TrendPoint] = []
        while cursor <= last_week:
            income, expense = weekly.get(cursor, [0, 0])
            trend.append(
                TrendPoint(
                    bucket_start=cursor,
                    income_copper=income,
                    expense_copper=expense,
                    net_copper=income - expense,
                )
            )
            cursor += timedelta(days=7)
        return "week", trend

    trend = []
    cursor = start_date
    while cursor <= end_date:
        values = daily.get(cursor, {"income": 0, "expense": 0})
        income = values["income"]
        expense = values["expense"]
        trend.append(
            TrendPoint(
                bucket_start=cursor,
                income_copper=income,
                expense_copper=expense,
                net_copper=income - expense,
            )
        )
        cursor += timedelta(days=1)
    return "day", trend


def _build_expense_share(
    db: Session,
    conditions: list,
) -> list[ExpenseCategoryShareItem]:
    rows = db.execute(
        select(
            LedgerTransaction.category_id,
            Category.name,
            func.sum(LedgerTransaction.amount_copper),
        )
        .join(Category, Category.id == LedgerTransaction.category_id)
        .where(*conditions, LedgerTransaction.type == 2)
        .group_by(LedgerTransaction.category_id, Category.name)
    ).all()
    raw = [(int(category_id), str(name), int(amount or 0)) for category_id, name, amount in rows]
    raw.sort(key=lambda item: (-item[2], item[1], item[0]))
    expense_total = sum(item[2] for item in raw)

    entries: list[tuple[int | None, str, int]]
    if len(raw) > 6:
        entries = list(raw[:5])
        entries.append((None, "其他", sum(item[2] for item in raw[5:])))
    else:
        entries = list(raw)

    return [
        ExpenseCategoryShareItem(
            category_id=category_id,
            category_name=name,
            amount_copper=amount,
            percentage=round(amount / expense_total * 100, 2) if expense_total else 0.0,
        )
        for category_id, name, amount in entries
    ]


def _build_category_breakdown(
    db: Session,
    conditions: list,
) -> list[CategoryBreakdownItem]:
    rows = db.execute(
        select(
            LedgerTransaction.category_id,
            Category.name,
            LedgerTransaction.type,
            func.sum(LedgerTransaction.amount_copper),
            func.count(LedgerTransaction.id),
        )
        .join(Category, Category.id == LedgerTransaction.category_id)
        .where(*conditions)
        .group_by(
            LedgerTransaction.category_id,
            Category.name,
            LedgerTransaction.type,
        )
    ).all()
    merged: dict[tuple[int, str, int], list[int]] = {}
    for category_id, name, transaction_type, amount, count in rows:
        key = (int(category_id), str(name), int(transaction_type))
        entry = merged.setdefault(key, [0, 0, 0])
        if transaction_type == 1:
            entry[0] += int(amount or 0)
        else:
            entry[1] += int(amount or 0)
        entry[2] += int(count or 0)

    items = [
        CategoryBreakdownItem(
            category_id=category_id,
            category_name=name,
            type=transaction_type,
            income_copper=income,
            expense_copper=expense,
            net_copper=income - expense,
            transaction_count=count,
        )
        for (category_id, name, transaction_type), (income, expense, count) in merged.items()
    ]
    items.sort(
        key=lambda item: (
            -(item.income_copper + item.expense_copper),
            item.category_name,
            item.category_id,
        )
    )
    return items


def _build_character_ranking(
    db: Session,
    conditions: list,
) -> list[CharacterRankingItem]:
    rows = db.execute(
        select(
            LedgerTransaction.character_id,
            GameCharacter.name,
            GameCharacter.deleted_at,
            _income_expr(),
            _expense_expr(),
            func.count(LedgerTransaction.id),
        )
        .outerjoin(GameCharacter, GameCharacter.id == LedgerTransaction.character_id)
        .where(*conditions)
        .group_by(
            LedgerTransaction.character_id,
            GameCharacter.name,
            GameCharacter.deleted_at,
        )
    ).all()
    items: list[CharacterRankingItem] = []
    for character_id, name, deleted_at, income, expense, count in rows:
        income_value = int(income or 0)
        expense_value = int(expense or 0)
        if character_id is None:
            character_name = "未指定角色"
            character_deleted = False
        else:
            character_name = str(name) if name is not None else "未知角色"
            character_deleted = deleted_at is not None
        items.append(
            CharacterRankingItem(
                character_id=int(character_id) if character_id is not None else None,
                character_name=character_name,
                character_deleted=character_deleted,
                income_copper=income_value,
                expense_copper=expense_value,
                net_copper=income_value - expense_value,
                transaction_count=int(count or 0),
            )
        )
    items.sort(key=lambda item: (-item.net_copper, item.character_name))
    return items


def _build_raid_instance_ranking(
    db: Session,
    conditions: list,
) -> list[RaidInstanceRankingItem]:
    rows = db.execute(
        select(
            LedgerTransaction.raid_instance_id,
            RaidInstance.name,
            _income_expr(),
            _expense_expr(),
            func.count(LedgerTransaction.id),
        )
        .join(RaidInstance, RaidInstance.id == LedgerTransaction.raid_instance_id)
        .where(*conditions, LedgerTransaction.raid_instance_id.is_not(None))
        .group_by(LedgerTransaction.raid_instance_id, RaidInstance.name)
    ).all()
    items: list[RaidInstanceRankingItem] = []
    for raid_instance_id, name, income, expense, count in rows:
        income_value = int(income or 0)
        expense_value = int(expense or 0)
        items.append(
            RaidInstanceRankingItem(
                raid_instance_id=int(raid_instance_id),
                raid_instance_name=str(name),
                income_copper=income_value,
                expense_copper=expense_value,
                net_copper=income_value - expense_value,
                transaction_count=int(count or 0),
            )
        )
    items.sort(key=lambda item: (-item.net_copper, item.raid_instance_name))
    return items


def _build_item_trade_stats(db: Session, conditions: list) -> ItemTradeStats:
    rows = db.execute(
        select(
            LedgerTransaction.item_name,
            LedgerTransaction.type,
            func.count(LedgerTransaction.id),
            func.coalesce(func.sum(LedgerTransaction.amount_copper), 0),
        )
        .where(
            *conditions,
            LedgerTransaction.item_name.is_not(None),
            LedgerTransaction.item_name != "",
        )
        .group_by(LedgerTransaction.item_name, LedgerTransaction.type)
    ).all()

    purchased: list[ItemTradeStatItem] = []
    sold: list[ItemTradeStatItem] = []
    purchased_total = 0
    purchased_count = 0
    sold_total = 0
    sold_count = 0

    for item_name, tx_type, count, total in rows:
        amount = int(total or 0)
        tx_count = int(count or 0)
        if tx_count <= 0:
            continue
        stat = ItemTradeStatItem(
            item_name=str(item_name),
            transaction_count=tx_count,
            total_copper=amount,
            avg_copper=amount // tx_count,
        )
        if int(tx_type) == 2:
            purchased.append(stat)
            purchased_total += amount
            purchased_count += tx_count
        elif int(tx_type) == 1:
            sold.append(stat)
            sold_total += amount
            sold_count += tx_count

    purchased.sort(key=lambda item: (-item.total_copper, item.item_name))
    sold.sort(key=lambda item: (-item.total_copper, item.item_name))

    return ItemTradeStats(
        purchased_total_copper=purchased_total,
        purchased_count=purchased_count,
        purchased_unique_count=len(purchased),
        sold_total_copper=sold_total,
        sold_count=sold_count,
        sold_unique_count=len(sold),
        net_copper=sold_total - purchased_total,
        purchased_items=purchased[:15],
        sold_items=sold[:15],
    )


def get_personal_stats(
    db: Session,
    user: User,
    *,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    character_ids: list[int] | None = None,
    raid_instance_ids: list[int] | None = None,
    category_ids: list[int] | None = None,
) -> PersonalStatsResponse:
    range_start, range_end = _resolve_range(start_at, end_at)
    conditions = _build_conditions(
        user,
        range_start,
        range_end,
        character_ids,
        raid_instance_ids,
        category_ids,
    )

    metrics_row = db.execute(
        select(
            _income_expr(),
            _expense_expr(),
            func.count(LedgerTransaction.id),
            func.count(func.distinct(LedgerTransaction.raid_session_id)),
        ).where(*conditions)
    ).one()
    income_total = int(metrics_row[0] or 0)
    expense_total = int(metrics_row[1] or 0)
    transaction_count = int(metrics_row[2] or 0)
    raid_session_count = int(metrics_row[3] or 0)

    granularity, trend = _build_trend(db, conditions, range_start, range_end)

    return PersonalStatsResponse(
        start_at=range_start,
        end_at=range_end,
        granularity=granularity,
        total_income_copper=income_total,
        total_expense_copper=expense_total,
        net_income_copper=income_total - expense_total,
        transaction_count=transaction_count,
        raid_session_count=raid_session_count,
        trend=trend,
        expense_category_share=_build_expense_share(db, conditions),
        category_breakdown=_build_category_breakdown(db, conditions),
        character_ranking=_build_character_ranking(db, conditions),
        raid_instance_ranking=_build_raid_instance_ranking(db, conditions),
        item_trade_stats=_build_item_trade_stats(db, conditions),
    )
