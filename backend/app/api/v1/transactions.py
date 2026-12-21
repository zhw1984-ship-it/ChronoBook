from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.transaction import (
    DailyLedgerGroupList,
    RaidLedgerGroupList,
    TransactionBatchCreate,
    TransactionBatchResponse,
    TransactionCreate,
    TransactionDeleteResponse,
    TransactionHiddenUpdate,
    TransactionListResponse,
    TransactionResponse,
    TransactionUpdate,
)
from app.services import transaction_service

router = APIRouter(prefix="/transactions", tags=["流水"])


@router.get("", response_model=TransactionListResponse, summary="流水列表与筛选")
def list_transactions(
    current_user: CurrentUser,
    db: DbSession,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    transaction_type: Annotated[int | None, Query(alias="type", ge=1, le=2)] = None,
    category_ids: Annotated[list[int] | None, Query()] = None,
    character_ids: Annotated[list[int] | None, Query()] = None,
    raid_instance_ids: Annotated[list[int] | None, Query()] = None,
    raid_instance_none: bool = False,
    sources: Annotated[list[int] | None, Query()] = None,
    keyword: str | None = None,
    include_hidden: bool = False,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> TransactionListResponse:
    return transaction_service.list_transactions(
        db,
        current_user,
        start_at=start_at,
        end_at=end_at,
        transaction_type=transaction_type,
        category_ids=category_ids,
        character_ids=character_ids,
        raid_instance_ids=raid_instance_ids,
        raid_instance_none=raid_instance_none,
        sources=sources,
        keyword=keyword,
        include_hidden=include_hidden,
        page=page,
        page_size=page_size,
    )


@router.post(
    "",
    response_model=TransactionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="记一笔",
)
def create_transaction(
    payload: TransactionCreate,
    current_user: CurrentUser,
    db: DbSession,
) -> TransactionResponse:
    return transaction_service.create_transaction(db, current_user, payload)


@router.post(
    "/batch",
    response_model=TransactionBatchResponse,
    status_code=status.HTTP_201_CREATED,
    summary="批量记账（按角色一次录入多条）",
)
def create_transactions_batch(
    payload: TransactionBatchCreate,
    current_user: CurrentUser,
    db: DbSession,
) -> TransactionBatchResponse:
    return transaction_service.create_transactions_batch(db, current_user, payload)


@router.get(
    "/raid-groups",
    response_model=RaidLedgerGroupList,
    summary="打团流水按副本与日期汇总",
)
def list_raid_groups(
    current_user: CurrentUser,
    db: DbSession,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    tz_offset_minutes: Annotated[int, Query(ge=-720, le=840)] = 480,
) -> RaidLedgerGroupList:
    return transaction_service.list_raid_groups(
        db,
        current_user,
        start_at=start_at,
        end_at=end_at,
        tz_offset_minutes=tz_offset_minutes,
    )


@router.get(
    "/daily-groups",
    response_model=DailyLedgerGroupList,
    summary="日常收支按日汇总",
)
def list_daily_groups(
    current_user: CurrentUser,
    db: DbSession,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    tz_offset_minutes: Annotated[int, Query(ge=-720, le=840)] = 480,
) -> DailyLedgerGroupList:
    return transaction_service.list_daily_groups(
        db,
        current_user,
        start_at=start_at,
        end_at=end_at,
        tz_offset_minutes=tz_offset_minutes,
    )


@router.get("/{transaction_id}", response_model=TransactionResponse, summary="流水详情")
def get_transaction(
    transaction_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> TransactionResponse:
    return transaction_service.get_transaction(db, current_user, transaction_id)


@router.patch("/{transaction_id}", response_model=TransactionResponse, summary="编辑流水")
def update_transaction(
    transaction_id: int,
    payload: TransactionUpdate,
    current_user: CurrentUser,
    db: DbSession,
) -> TransactionResponse:
    return transaction_service.update_transaction(db, current_user, transaction_id, payload)


@router.delete("/{transaction_id}", response_model=TransactionDeleteResponse, summary="删除流水")
def delete_transaction(
    transaction_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> TransactionDeleteResponse:
    return transaction_service.delete_transaction(db, current_user, transaction_id)


@router.patch(
    "/{transaction_id}/hidden",
    response_model=TransactionResponse,
    summary="隐藏或取消隐藏团队结算流水",
)
def set_transaction_hidden(
    transaction_id: int,
    payload: TransactionHiddenUpdate,
    current_user: CurrentUser,
    db: DbSession,
) -> TransactionResponse:
    return transaction_service.set_transaction_hidden(
        db, current_user, transaction_id, payload.hidden
    )
