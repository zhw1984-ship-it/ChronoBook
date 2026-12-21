from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Category, LedgerTransaction, User
from app.schemas.category import (
    CategoryCreate,
    CategoryDeleteResponse,
    CategoryResponse,
    CategoryUpdate,
)

SYSTEM_OWNER_ID = 0
MAX_CUSTOM_CATEGORIES = 50


def _build_response(category: Category, transaction_count: int) -> CategoryResponse:
    return CategoryResponse(
        id=category.id,
        type=category.type,
        name=category.name,
        sort_order=category.sort_order,
        enabled=category.enabled,
        is_system=category.owner_user_id == SYSTEM_OWNER_ID,
        transaction_count=transaction_count,
        created_at=category.created_at,
        updated_at=category.updated_at,
    )


def _get_custom_category(
    db: Session,
    user: User,
    category_id: int,
    for_update: bool = False,
) -> Category:
    stmt = select(Category).where(Category.id == category_id)
    if for_update:
        stmt = stmt.with_for_update()
    category = db.execute(stmt).scalar_one_or_none()
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="分类不存在",
        )
    if category.owner_user_id == SYSTEM_OWNER_ID:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="系统预设分类不可修改",
        )
    if category.owner_user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="分类不存在",
        )
    return category


def _get_system_category(
    db: Session,
    category_id: int,
    for_update: bool = False,
) -> Category:
    stmt = select(Category).where(Category.id == category_id)
    if for_update:
        stmt = stmt.with_for_update()
    category = db.execute(stmt).scalar_one_or_none()
    if category is None or category.owner_user_id != SYSTEM_OWNER_ID:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="系统分类不存在",
        )
    return category


def _global_transaction_count(db: Session, category_id: int) -> int:
    return int(
        db.execute(
            select(func.count())
            .select_from(LedgerTransaction)
            .where(
                LedgerTransaction.category_id == category_id,
                LedgerTransaction.deleted_at.is_(None),
            )
        ).scalar_one()
    )


def _transaction_count(db: Session, user_id: int, category_id: int) -> int:
    return int(
        db.execute(
            select(func.count())
            .select_from(LedgerTransaction)
            .where(
                LedgerTransaction.user_id == user_id,
                LedgerTransaction.category_id == category_id,
                LedgerTransaction.deleted_at.is_(None),
            )
        ).scalar_one()
    )


def list_categories(
    db: Session,
    user: User,
    category_type: int | None = None,
    include_disabled: bool = True,
) -> list[CategoryResponse]:
    stmt = select(Category).where(
        or_(
            Category.owner_user_id == SYSTEM_OWNER_ID,
            Category.owner_user_id == user.id,
        )
    )
    if category_type is not None:
        stmt = stmt.where(Category.type == category_type)
    if not include_disabled:
        stmt = stmt.where(Category.enabled == 1)

    stmt = stmt.order_by(
        case((Category.owner_user_id == SYSTEM_OWNER_ID, 0), else_=1),
        Category.sort_order.asc(),
        Category.id.asc(),
    )
    categories = db.execute(stmt).scalars().all()

    count_rows = db.execute(
        select(LedgerTransaction.category_id, func.count())
        .where(
            LedgerTransaction.user_id == user.id,
            LedgerTransaction.deleted_at.is_(None),
        )
        .group_by(LedgerTransaction.category_id)
    ).all()
    counts = {category_id: int(count) for category_id, count in count_rows}
    return [_build_response(category, counts.get(category.id, 0)) for category in categories]


def create_category(
    db: Session,
    user: User,
    payload: CategoryCreate,
) -> CategoryResponse:
    custom_count = int(
        db.execute(
            select(func.count()).select_from(Category).where(Category.owner_user_id == user.id)
        ).scalar_one()
    )
    if custom_count >= MAX_CUSTOM_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"自定义分类数量已达上限 {MAX_CUSTOM_CATEGORIES} 个",
        )

    conflict_id = db.execute(
        select(Category.id)
        .where(
            Category.owner_user_id == user.id,
            Category.type == payload.type,
            Category.name == payload.name,
        )
        .limit(1)
    ).scalar_one_or_none()
    if conflict_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="同类型下已存在同名分类",
        )

    max_sort_order = int(
        db.execute(
            select(func.coalesce(func.max(Category.sort_order), 0)).where(
                Category.owner_user_id == user.id,
                Category.type == payload.type,
            )
        ).scalar_one()
    )
    category = Category(
        owner_user_id=user.id,
        type=payload.type,
        name=payload.name,
        sort_order=max_sort_order + 1,
        enabled=1,
    )
    db.add(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="同类型下已存在同名分类",
        ) from exc

    db.refresh(category)
    return _build_response(category, 0)


def update_category(
    db: Session,
    user: User,
    category_id: int,
    payload: CategoryUpdate,
) -> CategoryResponse:
    category = _get_custom_category(db, user, category_id, for_update=True)
    fields = payload.model_fields_set

    if "name" in fields and payload.name is not None and payload.name != category.name:
        conflict_id = db.execute(
            select(Category.id)
            .where(
                Category.owner_user_id == user.id,
                Category.type == category.type,
                Category.name == payload.name,
                Category.id != category.id,
            )
            .limit(1)
        ).scalar_one_or_none()
        if conflict_id is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="同类型下已存在同名分类",
            )
        category.name = payload.name

    if "enabled" in fields and payload.enabled is not None:
        category.enabled = payload.enabled

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="同类型下已存在同名分类",
        ) from exc

    db.refresh(category)
    return _build_response(category, _transaction_count(db, user.id, category.id))


def delete_category(
    db: Session,
    user: User,
    category_id: int,
) -> CategoryDeleteResponse:
    category = _get_custom_category(db, user, category_id, for_update=True)
    transaction_count = _transaction_count(db, user.id, category.id)
    if transaction_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"该分类已被 {transaction_count} 条流水引用，不能删除，只能停用",
        )

    db.delete(category)
    db.commit()
    return CategoryDeleteResponse(message="分类已删除")


def list_system_categories(
    db: Session,
    category_type: int | None = None,
) -> list[CategoryResponse]:
    stmt = select(Category).where(Category.owner_user_id == SYSTEM_OWNER_ID)
    if category_type is not None:
        stmt = stmt.where(Category.type == category_type)
    stmt = stmt.order_by(Category.type.asc(), Category.sort_order.asc(), Category.id.asc())
    categories = db.execute(stmt).scalars().all()

    count_rows = db.execute(
        select(LedgerTransaction.category_id, func.count())
        .where(LedgerTransaction.deleted_at.is_(None))
        .group_by(LedgerTransaction.category_id)
    ).all()
    counts = {category_id: int(count) for category_id, count in count_rows}
    return [_build_response(category, counts.get(category.id, 0)) for category in categories]


def create_system_category(
    db: Session,
    payload: CategoryCreate,
) -> CategoryResponse:
    conflict_id = db.execute(
        select(Category.id)
        .where(
            Category.owner_user_id == SYSTEM_OWNER_ID,
            Category.type == payload.type,
            Category.name == payload.name,
        )
        .limit(1)
    ).scalar_one_or_none()
    if conflict_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="同类型下已存在同名系统分类",
        )

    max_sort_order = int(
        db.execute(
            select(func.coalesce(func.max(Category.sort_order), 0)).where(
                Category.owner_user_id == SYSTEM_OWNER_ID,
                Category.type == payload.type,
                Category.sort_order < 99,
            )
        ).scalar_one()
    )
    category = Category(
        owner_user_id=SYSTEM_OWNER_ID,
        type=payload.type,
        name=payload.name,
        sort_order=min(max_sort_order + 1, 98),
        enabled=1,
    )
    db.add(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="同类型下已存在同名系统分类",
        ) from exc

    db.refresh(category)
    return _build_response(category, 0)


def update_system_category(
    db: Session,
    category_id: int,
    payload: CategoryUpdate,
) -> CategoryResponse:
    category = _get_system_category(db, category_id, for_update=True)
    fields = payload.model_fields_set

    if "name" in fields and payload.name is not None and payload.name != category.name:
        conflict_id = db.execute(
            select(Category.id)
            .where(
                Category.owner_user_id == SYSTEM_OWNER_ID,
                Category.type == category.type,
                Category.name == payload.name,
                Category.id != category.id,
            )
            .limit(1)
        ).scalar_one_or_none()
        if conflict_id is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="同类型下已存在同名系统分类",
            )
        category.name = payload.name

    if "enabled" in fields and payload.enabled is not None:
        category.enabled = payload.enabled

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="同类型下已存在同名系统分类",
        ) from exc

    db.refresh(category)
    return _build_response(category, _global_transaction_count(db, category.id))


def delete_system_category(
    db: Session,
    category_id: int,
) -> CategoryDeleteResponse:
    category = _get_system_category(db, category_id, for_update=True)
    transaction_count = _global_transaction_count(db, category.id)
    if transaction_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"该分类已被 {transaction_count} 条流水引用，不能删除，只能停用",
        )

    db.delete(category)
    db.commit()
    return CategoryDeleteResponse(message="分类已删除")
