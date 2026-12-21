import math
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select, text
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models import Category, GameCharacter, LedgerTransaction, RaidInstance, User
from app.schemas.transaction import (
    DailyLedgerGroup,
    DailyLedgerGroupList,
    RaidLedgerGroup,
    RaidLedgerGroupList,
    TransactionBatchCreate,
    TransactionBatchResponse,
    TransactionCreate,
    TransactionDeleteResponse,
    TransactionListResponse,
    TransactionResponse,
    TransactionUpdate,
)

MAX_RANGE_DAYS = 366
VALID_SOURCES = {1, 2, 3, 4}


def _normalize_datetime(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone(UTC).replace(tzinfo=None)
    return value


def _base_select():
    return (
        select(
            LedgerTransaction,
            Category.name.label("category_name"),
            GameCharacter.name.label("character_name"),
            GameCharacter.deleted_at.label("character_deleted_at"),
            RaidInstance.name.label("raid_instance_name"),
        )
        .join(Category, Category.id == LedgerTransaction.category_id)
        .outerjoin(GameCharacter, GameCharacter.id == LedgerTransaction.character_id)
        .outerjoin(RaidInstance, RaidInstance.id == LedgerTransaction.raid_instance_id)
    )


def _row_to_response(row) -> TransactionResponse:
    (
        transaction,
        category_name,
        character_name,
        character_deleted_at,
        raid_instance_name,
    ) = row
    return TransactionResponse(
        id=transaction.id,
        type=transaction.type,
        amount_copper=transaction.amount_copper,
        category_id=transaction.category_id,
        category_name=category_name,
        character_id=transaction.character_id,
        character_name=character_name,
        character_deleted=character_deleted_at is not None,
        raid_instance_id=transaction.raid_instance_id,
        raid_instance_name=raid_instance_name,
        raid_session_id=transaction.raid_session_id,
        occurred_at=transaction.occurred_at,
        note=transaction.note,
        item_name=transaction.item_name,
        source=transaction.source,
        hidden=transaction.hidden,
        created_at=transaction.created_at,
        updated_at=transaction.updated_at,
    )


def _fetch_response(db: Session, user_id: int, transaction_id: int) -> TransactionResponse:
    row = db.execute(
        _base_select().where(
            LedgerTransaction.id == transaction_id,
            LedgerTransaction.user_id == user_id,
            LedgerTransaction.deleted_at.is_(None),
        )
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="流水不存在",
        )
    return _row_to_response(row)


def _get_owned_transaction(
    db: Session,
    user: User,
    transaction_id: int,
    for_update: bool = False,
) -> LedgerTransaction:
    stmt = select(LedgerTransaction).where(
        LedgerTransaction.id == transaction_id,
        LedgerTransaction.user_id == user.id,
        LedgerTransaction.deleted_at.is_(None),
    )
    if for_update:
        stmt = stmt.with_for_update()
    transaction = db.execute(stmt).scalar_one_or_none()
    if transaction is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="流水不存在",
        )
    return transaction


def _validate_category(
    db: Session,
    user: User,
    category_id: int,
    transaction_type: int,
    require_enabled: bool = True,
) -> Category:
    category = db.execute(
        select(Category).where(
            Category.id == category_id,
            or_(Category.owner_user_id == 0, Category.owner_user_id == user.id),
        )
    ).scalar_one_or_none()
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="分类不存在或无权使用",
        )
    if category.type != transaction_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="分类与流水类型不匹配",
        )
    if require_enabled and category.enabled != 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="该分类已停用，请选择启用中的分类",
        )
    return category


def _validate_character(db: Session, user: User, character_id: int) -> None:
    exists = db.execute(
        select(GameCharacter.id)
        .where(
            GameCharacter.id == character_id,
            GameCharacter.user_id == user.id,
            GameCharacter.deleted_at.is_(None),
        )
        .limit(1)
    ).scalar_one_or_none()
    if exists is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="角色不存在或已删除",
        )


def _validate_raid_instance(db: Session, raid_instance_id: int) -> None:
    exists = db.execute(
        select(RaidInstance.id)
        .where(RaidInstance.id == raid_instance_id, RaidInstance.enabled == 1)
        .limit(1)
    ).scalar_one_or_none()
    if exists is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="副本不存在或已停用",
        )


def _resolve_raid_session(db: Session, user: User, session_id: int) -> int:
    row = (
        db.execute(
            text(
                """
                SELECT rs.raid_instance_id, rs.status, rs.deleted_at, rs.team_id,
                       t.status AS team_status, t.deleted_at AS team_deleted_at,
                       t.owner_user_id
                FROM raid_sessions rs
                JOIN teams t ON t.id = rs.team_id
                WHERE rs.id = :session_id
                """
            ),
            {"session_id": session_id},
        )
        .mappings()
        .first()
    )
    if (
        row is None
        or row["deleted_at"] is not None
        or row["team_deleted_at"] is not None
        or row["team_status"] != 1
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="关联团次不存在或已删除",
        )
    if row["status"] not in (1, 2, 3):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="该团次当前状态不可选择",
        )

    if row["owner_user_id"] != user.id:
        is_member = db.execute(
            text(
                "SELECT 1 FROM team_members WHERE team_id = :team_id AND user_id = :user_id LIMIT 1"
            ),
            {"team_id": row["team_id"], "user_id": user.id},
        ).first()
        is_participant = db.execute(
            text(
                "SELECT 1 FROM session_participants "
                "WHERE session_id = :session_id AND member_user_id = :user_id LIMIT 1"
            ),
            {"session_id": session_id, "user_id": user.id},
        ).first()
        if is_member is None and is_participant is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="无权关联该团次",
            )

    return int(row["raid_instance_id"])


def _get_session_raid_instance(db: Session, session_id: int) -> int | None:
    row = db.execute(
        text("SELECT raid_instance_id FROM raid_sessions WHERE id = :session_id"),
        {"session_id": session_id},
    ).first()
    return int(row[0]) if row is not None else None


def _build_conditions(
    user: User,
    start_at: datetime | None,
    end_at: datetime | None,
    transaction_type: int | None,
    category_ids: list[int] | None,
    character_ids: list[int] | None,
    raid_instance_ids: list[int] | None,
    raid_instance_none: bool,
    sources: list[int] | None,
    keyword: str | None,
) -> list:
    conditions = [
        LedgerTransaction.user_id == user.id,
        LedgerTransaction.deleted_at.is_(None),
    ]

    start_at = _normalize_datetime(start_at)
    end_at = _normalize_datetime(end_at)
    if start_at is not None and end_at is not None:
        if start_at > end_at:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="开始时间不能晚于结束时间",
            )
        if end_at - start_at > timedelta(days=MAX_RANGE_DAYS):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="时间范围跨度不能超过 1 年",
            )
    if start_at is not None:
        conditions.append(LedgerTransaction.occurred_at >= start_at)
    if end_at is not None:
        conditions.append(LedgerTransaction.occurred_at <= end_at)
    if transaction_type is not None:
        conditions.append(LedgerTransaction.type == transaction_type)
    if category_ids:
        conditions.append(LedgerTransaction.category_id.in_(category_ids))
    if character_ids:
        conditions.append(LedgerTransaction.character_id.in_(character_ids))
    if raid_instance_ids:
        conditions.append(LedgerTransaction.raid_instance_id.in_(raid_instance_ids))
    if raid_instance_none:
        conditions.append(LedgerTransaction.raid_instance_id.is_(None))
    if sources:
        if any(source not in VALID_SOURCES for source in sources):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="来源筛选条件无效",
            )
        conditions.append(LedgerTransaction.source.in_(sources))
    if keyword is not None:
        keyword = keyword.strip()
        if len(keyword) > 50:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="关键词长度不能超过 50 个字符",
            )
        if keyword:
            conditions.append(
                or_(
                    LedgerTransaction.note.contains(keyword, autoescape=True),
                    Category.name.contains(keyword, autoescape=True),
                )
            )
    return conditions


def _sum_totals(db: Session, conditions: list) -> tuple[int, int]:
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
    row = db.execute(
        select(income_expr, expense_expr)
        .select_from(LedgerTransaction)
        .join(Category, Category.id == LedgerTransaction.category_id)
        .where(*conditions)
    ).one()
    return int(row[0] or 0), int(row[1] or 0)


def list_transactions(
    db: Session,
    user: User,
    *,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    transaction_type: int | None = None,
    category_ids: list[int] | None = None,
    character_ids: list[int] | None = None,
    raid_instance_ids: list[int] | None = None,
    raid_instance_none: bool = False,
    sources: list[int] | None = None,
    keyword: str | None = None,
    include_hidden: bool = False,
    page: int = 1,
    page_size: int = 20,
) -> TransactionListResponse:
    base_conditions = _build_conditions(
        user,
        start_at,
        end_at,
        transaction_type,
        category_ids,
        character_ids,
        raid_instance_ids,
        raid_instance_none,
        sources,
        keyword,
    )
    item_conditions = list(base_conditions)
    if not include_hidden:
        item_conditions.append(LedgerTransaction.hidden == 0)
    sum_conditions = [*base_conditions, LedgerTransaction.hidden == 0]

    total = int(
        db.execute(
            select(func.count())
            .select_from(LedgerTransaction)
            .join(Category, Category.id == LedgerTransaction.category_id)
            .where(*item_conditions)
        ).scalar_one()
    )
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    if total_pages > 0 and page > total_pages:
        page = total_pages
    elif total_pages == 0:
        page = 1

    income_total, expense_total = _sum_totals(db, sum_conditions)

    rows = []
    if total > 0:
        rows = db.execute(
            _base_select()
            .where(*item_conditions)
            .order_by(
                LedgerTransaction.occurred_at.desc(),
                LedgerTransaction.created_at.desc(),
                LedgerTransaction.id.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()

    return TransactionListResponse(
        items=[_row_to_response(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        income_total_copper=income_total,
        expense_total_copper=expense_total,
        net_total_copper=income_total - expense_total,
    )


def list_raid_groups(
    db: Session,
    user: User,
    *,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    tz_offset_minutes: int = 480,
) -> RaidLedgerGroupList:
    start = _normalize_datetime(start_at)
    end = _normalize_datetime(end_at)
    if start is not None and end is not None:
        if start > end:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="开始时间不能晚于结束时间",
            )
        if end - start > timedelta(days=MAX_RANGE_DAYS):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"时间范围跨度不能超过 {MAX_RANGE_DAYS} 天",
            )

    conditions = [
        LedgerTransaction.user_id == user.id,
        LedgerTransaction.deleted_at.is_(None),
        LedgerTransaction.hidden == 0,
        LedgerTransaction.raid_instance_id.is_not(None),
    ]
    if start is not None:
        conditions.append(LedgerTransaction.occurred_at >= start)
    if end is not None:
        conditions.append(LedgerTransaction.occurred_at <= end)

    rows = db.execute(
        select(
            LedgerTransaction.raid_instance_id,
            LedgerTransaction.character_id,
            GameCharacter.name,
            LedgerTransaction.type,
            LedgerTransaction.amount_copper,
            LedgerTransaction.occurred_at,
            RaidInstance.name,
            RaidInstance.image_url,
        )
        .outerjoin(RaidInstance, RaidInstance.id == LedgerTransaction.raid_instance_id)
        .outerjoin(GameCharacter, GameCharacter.id == LedgerTransaction.character_id)
        .where(*conditions)
    ).all()

    offset = timedelta(minutes=tz_offset_minutes)
    buckets: dict[tuple[int, int | None], RaidLedgerGroup] = {}
    for (
        instance_id,
        character_id,
        character_name,
        tx_type,
        amount,
        occurred_at,
        name,
        image_url,
    ) in rows:
        local_date = (occurred_at + offset).strftime("%Y-%m-%d")
        key = (instance_id, character_id)
        group = buckets.get(key)
        if group is None:
            group = RaidLedgerGroup(
                raid_instance_id=instance_id,
                raid_instance_name=name if instance_id is not None else "日常收支",
                raid_instance_image_url=image_url if instance_id is not None else None,
                character_id=character_id,
                character_name=character_name,
                date=local_date,
                started_at=occurred_at,
                ended_at=occurred_at,
                income_total_copper=0,
                expense_total_copper=0,
                transaction_count=0,
            )
            buckets[key] = group
        if occurred_at < group.started_at:
            group.started_at = occurred_at
        if occurred_at > group.ended_at:
            group.ended_at = occurred_at
            group.date = local_date
        if tx_type == 1:
            group.income_total_copper += amount
        else:
            group.expense_total_copper += amount
        group.transaction_count += 1

    items = sorted(
        buckets.values(),
        key=lambda item: (
            item.ended_at,
            item.raid_instance_id or 0,
            item.character_id or 0,
        ),
        reverse=True,
    )
    return RaidLedgerGroupList(
        items=items,
        total=len(items),
        income_total_copper=sum(item.income_total_copper for item in items),
        expense_total_copper=sum(item.expense_total_copper for item in items),
    )


def list_daily_groups(
    db: Session,
    user: User,
    *,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    tz_offset_minutes: int = 480,
) -> DailyLedgerGroupList:
    start = _normalize_datetime(start_at)
    end = _normalize_datetime(end_at)
    if start is not None and end is not None:
        if start > end:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="开始时间不能晚于结束时间",
            )
        if end - start > timedelta(days=MAX_RANGE_DAYS):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"时间范围跨度不能超过 {MAX_RANGE_DAYS} 天",
            )

    conditions = [
        LedgerTransaction.user_id == user.id,
        LedgerTransaction.deleted_at.is_(None),
        LedgerTransaction.hidden == 0,
        LedgerTransaction.raid_instance_id.is_(None),
    ]
    if start is not None:
        conditions.append(LedgerTransaction.occurred_at >= start)
    if end is not None:
        conditions.append(LedgerTransaction.occurred_at <= end)

    rows = db.execute(
        select(
            LedgerTransaction.type,
            LedgerTransaction.amount_copper,
            LedgerTransaction.occurred_at,
        ).where(*conditions)
    ).all()

    offset = timedelta(minutes=tz_offset_minutes)
    buckets: dict[str, DailyLedgerGroup] = {}
    for tx_type, amount, occurred_at in rows:
        date_key = (occurred_at + offset).strftime("%Y-%m-%d")
        group = buckets.get(date_key)
        if group is None:
            group = DailyLedgerGroup(
                date=date_key,
                income_total_copper=0,
                expense_total_copper=0,
                transaction_count=0,
            )
            buckets[date_key] = group
        if tx_type == 1:
            group.income_total_copper += amount
        else:
            group.expense_total_copper += amount
        group.transaction_count += 1

    items = sorted(buckets.values(), key=lambda item: item.date, reverse=True)
    return DailyLedgerGroupList(
        items=items,
        total=len(items),
        income_total_copper=sum(item.income_total_copper for item in items),
        expense_total_copper=sum(item.expense_total_copper for item in items),
    )


def get_transaction(db: Session, user: User, transaction_id: int) -> TransactionResponse:
    return _fetch_response(db, user.id, transaction_id)


def _validate_transaction_payload(
    db: Session,
    user: User,
    payload: TransactionCreate,
) -> tuple[int | None, int | None]:
    _validate_category(db, user, payload.category_id, payload.type)
    if payload.character_id is not None:
        _validate_character(db, user, payload.character_id)

    raid_session_id = payload.raid_session_id
    raid_instance_id = payload.raid_instance_id
    if raid_session_id is not None:
        session_instance_id = _resolve_raid_session(db, user, raid_session_id)
        if raid_instance_id is not None and raid_instance_id != session_instance_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="关联团次的副本与所选副本不一致",
            )
        raid_instance_id = session_instance_id
    elif raid_instance_id is not None:
        _validate_raid_instance(db, raid_instance_id)
    return raid_instance_id, raid_session_id


def _build_transaction(
    user: User,
    payload: TransactionCreate,
    raid_instance_id: int | None,
) -> LedgerTransaction:
    return LedgerTransaction(
        user_id=user.id,
        character_id=payload.character_id,
        type=payload.type,
        category_id=payload.category_id,
        amount_copper=payload.amount_copper,
        raid_instance_id=raid_instance_id,
        raid_session_id=payload.raid_session_id,
        occurred_at=payload.occurred_at,
        note=payload.note,
        item_name=payload.item_name,
        source=1,
    )


def create_transaction(
    db: Session,
    user: User,
    payload: TransactionCreate,
) -> TransactionResponse:
    raid_instance_id, _ = _validate_transaction_payload(db, user, payload)
    transaction = _build_transaction(user, payload, raid_instance_id)
    db.add(transaction)
    db.commit()
    return _fetch_response(db, user.id, transaction.id)


def create_transactions_batch(
    db: Session,
    user: User,
    payload: TransactionBatchCreate,
) -> TransactionBatchResponse:
    transactions: list[LedgerTransaction] = []
    for item in payload.items:
        raid_instance_id, _ = _validate_transaction_payload(db, user, item)
        transactions.append(_build_transaction(user, item, raid_instance_id))

    for transaction in transactions:
        db.add(transaction)
    db.commit()
    items = [_fetch_response(db, user.id, transaction.id) for transaction in transactions]
    return TransactionBatchResponse(items=items, count=len(items))


def update_transaction(
    db: Session,
    user: User,
    transaction_id: int,
    payload: TransactionUpdate,
) -> TransactionResponse:
    transaction = _get_owned_transaction(db, user, transaction_id, for_update=True)
    if transaction.source == 4:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="团队结算流水仅可隐藏，不可编辑",
        )

    if (
        payload.expected_updated_at is not None
        and transaction.updated_at != payload.expected_updated_at
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该流水已更新，请刷新后重试",
        )

    fields = payload.model_fields_set - {"expected_updated_at"}

    new_type = payload.type if payload.type is not None else transaction.type
    if "type" in fields or "category_id" in fields:
        new_category_id = (
            payload.category_id if payload.category_id is not None else transaction.category_id
        )
        _validate_category(db, user, new_category_id, new_type, require_enabled=True)
        transaction.type = new_type
        transaction.category_id = new_category_id

    if "amount_copper" in fields and payload.amount_copper is not None:
        transaction.amount_copper = payload.amount_copper
    if "occurred_at" in fields and payload.occurred_at is not None:
        transaction.occurred_at = payload.occurred_at
    if "note" in fields:
        transaction.note = payload.note
    if "item_name" in fields:
        transaction.item_name = payload.item_name
    if "character_id" in fields:
        if payload.character_id is not None:
            _validate_character(db, user, payload.character_id)
        transaction.character_id = payload.character_id

    if "raid_session_id" in fields:
        if payload.raid_session_id is not None:
            session_instance_id = _resolve_raid_session(db, user, payload.raid_session_id)
            if (
                "raid_instance_id" in fields
                and payload.raid_instance_id is not None
                and payload.raid_instance_id != session_instance_id
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="关联团次的副本与所选副本不一致",
                )
            transaction.raid_session_id = payload.raid_session_id
            transaction.raid_instance_id = session_instance_id
        else:
            transaction.raid_session_id = None
            if "raid_instance_id" in fields:
                if payload.raid_instance_id is not None:
                    _validate_raid_instance(db, payload.raid_instance_id)
                transaction.raid_instance_id = payload.raid_instance_id
    elif "raid_instance_id" in fields:
        if transaction.raid_session_id is not None:
            session_instance_id = _get_session_raid_instance(db, transaction.raid_session_id)
            if payload.raid_instance_id != session_instance_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="关联团次时不可单独修改副本",
                )
        else:
            if payload.raid_instance_id is not None:
                _validate_raid_instance(db, payload.raid_instance_id)
            transaction.raid_instance_id = payload.raid_instance_id

    db.commit()
    return _fetch_response(db, user.id, transaction.id)


def set_transaction_hidden(
    db: Session,
    user: User,
    transaction_id: int,
    hidden: int,
) -> TransactionResponse:
    transaction = _get_owned_transaction(db, user, transaction_id, for_update=True)
    if transaction.source != 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="仅团队结算流水支持隐藏",
        )
    transaction.hidden = hidden
    db.commit()
    return _fetch_response(db, user.id, transaction.id)


def delete_transaction(
    db: Session,
    user: User,
    transaction_id: int,
) -> TransactionDeleteResponse:
    transaction = _get_owned_transaction(db, user, transaction_id, for_update=True)
    if transaction.source == 4:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="团队结算流水不可删除，仅可隐藏",
        )
    transaction.deleted_at = utc_now()
    db.commit()
    return TransactionDeleteResponse(message="流水已删除")
