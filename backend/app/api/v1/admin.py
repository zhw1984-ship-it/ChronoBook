from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query, Request, status

from app.api.deps import AdminUser, DbSession
from app.schemas.category import (
    CategoryCreate,
    CategoryDeleteResponse,
    CategoryResponse,
    CategoryUpdate,
)
from app.schemas.admin import (
    AdminLedgerDetailResponse,
    AdminLedgerUserListResponse,
    AdminResetPasswordRequest,
    AdminResetPasswordResponse,
    AdminRoleUpdateRequest,
    AdminStatusUpdateRequest,
    AdminUserDetail,
    AdminUserListResponse,
    RolePermissionMatrixResponse,
)
from app.schemas.raid_instance import (
    RaidInstanceCreateRequest,
    RaidInstanceResponse,
    RaidInstanceUpdateRequest,
)
from app.services import admin_service, category_service, raid_instance_service

router = APIRouter(prefix="/admin", tags=["管理后台"])


def _client_ip(request: Request) -> str | None:
    if request.client is None:
        return None
    return request.client.host


@router.get("/permissions", response_model=RolePermissionMatrixResponse, summary="角色权限配置")
def get_permission_matrix(admin: AdminUser) -> RolePermissionMatrixResponse:
    return admin_service.get_permission_matrix()


@router.get("/users", response_model=AdminUserListResponse, summary="注册用户列表")
def list_users(
    admin: AdminUser,
    db: DbSession,
    keyword: str | None = None,
    status_filter: Annotated[int | None, Query(alias="status", ge=0, le=1)] = None,
    role_filter: Annotated[int | None, Query(alias="role", ge=0, le=1)] = None,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> AdminUserListResponse:
    return admin_service.list_users(
        db,
        keyword=keyword,
        status_filter=status_filter,
        role_filter=role_filter,
        start_at=start_at,
        end_at=end_at,
        page=page,
        page_size=page_size,
    )


@router.get("/users/{user_id}", response_model=AdminUserDetail, summary="用户详情与权限配置")
def get_user_detail(
    user_id: int,
    admin: AdminUser,
    db: DbSession,
) -> AdminUserDetail:
    return admin_service.get_user_detail(db, user_id)


@router.patch("/users/{user_id}/role", response_model=AdminUserDetail, summary="调整系统角色")
def update_user_role(
    user_id: int,
    payload: AdminRoleUpdateRequest,
    admin: AdminUser,
    db: DbSession,
    request: Request,
) -> AdminUserDetail:
    return admin_service.update_user_role(
        db,
        admin,
        user_id,
        payload,
        ip=_client_ip(request),
    )


@router.patch("/users/{user_id}/status", response_model=AdminUserDetail, summary="启用或禁用账号")
def update_user_status(
    user_id: int,
    payload: AdminStatusUpdateRequest,
    admin: AdminUser,
    db: DbSession,
    request: Request,
) -> AdminUserDetail:
    return admin_service.update_user_status(
        db,
        admin,
        user_id,
        payload,
        ip=_client_ip(request),
    )


@router.post(
    "/users/{user_id}/reset-password",
    response_model=AdminResetPasswordResponse,
    summary="重置用户密码",
)
def reset_user_password(
    user_id: int,
    admin: AdminUser,
    db: DbSession,
    request: Request,
    payload: AdminResetPasswordRequest | None = None,
) -> AdminResetPasswordResponse:
    return admin_service.reset_user_password(
        db,
        admin,
        user_id,
        ip=_client_ip(request),
        new_password=payload.new_password if payload else None,
    )


@router.get("/raid-instances", response_model=list[RaidInstanceResponse], summary="副本字典维护列表")
def list_admin_raid_instances(admin: AdminUser, db: DbSession) -> list[RaidInstanceResponse]:
    return raid_instance_service.list_admin_raid_instances(db)


@router.post(
    "/raid-instances",
    response_model=RaidInstanceResponse,
    status_code=201,
    summary="新增副本",
)
def create_raid_instance(
    payload: RaidInstanceCreateRequest,
    admin: AdminUser,
    db: DbSession,
) -> RaidInstanceResponse:
    return raid_instance_service.create_raid_instance(db, payload)


@router.patch(
    "/raid-instances/{instance_id}",
    response_model=RaidInstanceResponse,
    summary="修改副本信息或当前阶段标记",
)
def update_raid_instance(
    instance_id: int,
    payload: RaidInstanceUpdateRequest,
    admin: AdminUser,
    db: DbSession,
) -> RaidInstanceResponse:
    return raid_instance_service.update_raid_instance(db, instance_id, payload)


@router.post(
    "/raid-instances/{instance_id}/image",
    response_model=RaidInstanceResponse,
    summary="上传或替换副本贴图",
)
async def upload_raid_image(
    instance_id: int,
    request: Request,
    admin: AdminUser,
    db: DbSession,
) -> RaidInstanceResponse:
    content_type = request.headers.get("content-type", "")
    content = await request.body()
    return raid_instance_service.upload_raid_image(db, instance_id, content_type, content)


@router.delete(
    "/raid-instances/{instance_id}/image",
    response_model=RaidInstanceResponse,
    summary="删除副本贴图",
)
def delete_raid_image(
    instance_id: int,
    admin: AdminUser,
    db: DbSession,
) -> RaidInstanceResponse:
    return raid_instance_service.delete_raid_image(db, instance_id)


@router.get(
    "/categories",
    response_model=list[CategoryResponse],
    summary="系统分类维护列表",
)
def list_admin_categories(
    admin: AdminUser,
    db: DbSession,
    category_type: Annotated[int | None, Query(alias="type", ge=1, le=2)] = None,
) -> list[CategoryResponse]:
    return category_service.list_system_categories(db, category_type=category_type)


@router.post(
    "/categories",
    response_model=CategoryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="新增系统分类",
)
def create_admin_category(
    payload: CategoryCreate,
    admin: AdminUser,
    db: DbSession,
) -> CategoryResponse:
    return category_service.create_system_category(db, payload)


@router.patch(
    "/categories/{category_id}",
    response_model=CategoryResponse,
    summary="编辑或启停系统分类",
)
def update_admin_category(
    category_id: int,
    payload: CategoryUpdate,
    admin: AdminUser,
    db: DbSession,
) -> CategoryResponse:
    return category_service.update_system_category(db, category_id, payload)


@router.delete(
    "/categories/{category_id}",
    response_model=CategoryDeleteResponse,
    summary="删除系统分类",
)
def delete_admin_category(
    category_id: int,
    admin: AdminUser,
    db: DbSession,
) -> CategoryDeleteResponse:
    return category_service.delete_system_category(db, category_id)


@router.get(
    "/ledgers",
    response_model=AdminLedgerUserListResponse,
    summary="全部用户手帐概览",
)
def list_admin_ledgers(
    admin: AdminUser,
    db: DbSession,
    keyword: str | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> AdminLedgerUserListResponse:
    return admin_service.list_user_ledgers(
        db,
        keyword=keyword,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/ledgers/{user_id}",
    response_model=AdminLedgerDetailResponse,
    summary="用户手帐明细",
)
def get_admin_user_ledger(
    user_id: int,
    admin: AdminUser,
    db: DbSession,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> AdminLedgerDetailResponse:
    return admin_service.get_user_ledger(db, user_id, page=page, page_size=page_size)
