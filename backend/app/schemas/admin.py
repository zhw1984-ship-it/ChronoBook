from datetime import datetime

from pydantic import BaseModel, field_validator

from app.schemas.auth import validate_password_strength


class PermissionDefinition(BaseModel):
    code: str
    name: str
    description: str
    category: str


class RolePermissionConfig(BaseModel):
    role: int
    role_name: str
    description: str
    permissions: list[str]


class RolePermissionMatrixResponse(BaseModel):
    permissions: list[PermissionDefinition]
    system_roles: list[RolePermissionConfig]
    team_roles: list[RolePermissionConfig]


class AdminSummary(BaseModel):
    total_users: int
    active_users: int
    disabled_users: int
    admin_users: int


class AdminUserItem(BaseModel):
    id: int
    username: str
    email: str
    nickname: str | None
    role: int
    role_name: str
    status: int
    status_name: str
    must_change_password: int
    last_login_at: datetime | None
    locked_until: datetime | None
    created_at: datetime
    character_count: int
    transaction_count: int
    created_team_count: int


class TeamMembershipItem(BaseModel):
    team_id: int
    team_name: str
    team_role: int
    team_role_name: str
    joined_at: datetime
    permissions: list[str]


class AdminUserDetail(AdminUserItem):
    permissions: list[str]
    permission_config: RolePermissionConfig
    team_memberships: list[TeamMembershipItem]


class AdminUserListResponse(BaseModel):
    items: list[AdminUserItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: AdminSummary


class AdminRoleUpdateRequest(BaseModel):
    role: int

    @field_validator("role")
    @classmethod
    def validate_role(cls, value: int) -> int:
        if value not in (0, 1):
            raise ValueError("系统角色须为 0 普通用户或 1 系统管理员")
        return value


class AdminStatusUpdateRequest(BaseModel):
    status: int
    reason: str | None = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: int) -> int:
        if value not in (0, 1):
            raise ValueError("账号状态须为 0 禁用或 1 启用")
        return value

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if len(value) > 200:
            raise ValueError("原因长度不能超过 200 个字符")
        return value

    def validate_for_status(self) -> None:
        if self.status == 0 and not self.reason:
            raise ValueError("禁用账号必须填写原因")


class AdminResetPasswordRequest(BaseModel):
    new_password: str | None = None

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not value:
            return None
        return validate_password_strength(value)


class AdminResetPasswordResponse(BaseModel):
    message: str
    temporary_password: str
    must_change_password: int


class AdminLedgerUserItem(BaseModel):
    id: int
    username: str
    email: str
    nickname: str | None
    role: int
    role_name: str
    status: int
    status_name: str
    income_copper: int
    expense_copper: int
    net_copper: int
    transaction_count: int
    last_transaction_at: datetime | None
    created_at: datetime


class AdminLedgerUserListResponse(BaseModel):
    items: list[AdminLedgerUserItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminLedgerTransactionItem(BaseModel):
    id: int
    type: int
    amount_copper: int
    category_id: int
    category_name: str
    character_id: int | None
    character_name: str | None
    raid_instance_id: int | None
    raid_instance_name: str | None
    occurred_at: datetime
    note: str | None
    source: int
    created_at: datetime


class AdminLedgerDetailResponse(BaseModel):
    user: AdminLedgerUserItem
    items: list[AdminLedgerTransactionItem]
    total: int
    page: int
    page_size: int
    total_pages: int
