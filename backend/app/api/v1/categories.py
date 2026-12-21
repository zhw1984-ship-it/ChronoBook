from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.category import (
    CategoryCreate,
    CategoryDeleteResponse,
    CategoryResponse,
    CategoryUpdate,
)
from app.services import category_service

router = APIRouter(prefix="/categories", tags=["分类"])


@router.get("", response_model=list[CategoryResponse], summary="分类列表")
def list_categories(
    current_user: CurrentUser,
    db: DbSession,
    category_type: Annotated[int | None, Query(alias="type", ge=1, le=2)] = None,
    include_disabled: bool = True,
) -> list[CategoryResponse]:
    return category_service.list_categories(
        db,
        current_user,
        category_type=category_type,
        include_disabled=include_disabled,
    )


@router.post(
    "",
    response_model=CategoryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="新增自定义分类",
)
def create_category(
    payload: CategoryCreate,
    current_user: CurrentUser,
    db: DbSession,
) -> CategoryResponse:
    return category_service.create_category(db, current_user, payload)


@router.patch("/{category_id}", response_model=CategoryResponse, summary="编辑自定义分类")
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    current_user: CurrentUser,
    db: DbSession,
) -> CategoryResponse:
    return category_service.update_category(db, current_user, category_id, payload)


@router.delete("/{category_id}", response_model=CategoryDeleteResponse, summary="删除自定义分类")
def delete_category(
    category_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> CategoryDeleteResponse:
    return category_service.delete_category(db, current_user, category_id)
