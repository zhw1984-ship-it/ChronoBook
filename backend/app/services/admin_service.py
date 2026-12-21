import math
import secrets
import string
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.security import hash_password, utc_now
from app.models import (
    AdminAuditLog,
    Category,
    GameCharacter,
    LedgerTransaction,
    RaidInstance,
    Team,
    TeamMember,
    User,
    UserSession,
)
from app.schemas.admin import (
    AdminLedgerDetailResponse,
    AdminLedgerTransactionItem,
    AdminLedgerUserItem,
    AdminLedgerUserListResponse,
    AdminResetPasswordResponse,
    AdminRoleUpdateRequest,
    AdminStatusUpdateRequest,
    AdminSummary,
    AdminUserDetail,
    AdminUserItem,
    AdminUserListResponse,
    PermissionDefinition,
    RolePermissionConfig,
    RolePermissionMatrixResponse,
    TeamMembershipItem,
)

ROLE_NAMES = {0: "普通用户", 1: "系统管理员"}
STATUS_NAMES = {1: "正常", 0: "禁用"}
TEAM_ROLE_NAMES = {1: "团长", 2: "记账员", 3: "成员"}

PERMISSION_CATALOG: list[dict[str, str]] = [
    {
        "code": "personal.ledger",
        "name": "个人账本",
        "description": "记录、筛选、编辑与删除自己的个人收支流水",
        "category": "个人功能",
    },
    {
        "code": "personal.characters",
        "name": "角色管理",
        "description": "新增、编辑、删除自己的游戏角色并切换默认角色",
        "category": "个人功能",
    },
    {
        "code": "personal.categories",
        "name": "自定义分类",
        "description": "维护自己的自定义收入与支出分类",
        "category": "个人功能",
    },
    {
        "code": "personal.stats",
        "name": "个人统计",
        "description": "查看个人收支趋势、分类占比与角色/副本盈亏排行",
        "category": "个人功能",
    },
    {
        "code": "team.collaborate",
        "name": "团队协作",
        "description": "创建团队或加入团队，按团队角色参与团本账本",
        "category": "团队协作",
    },
    {
        "code": "admin.users.view",
        "name": "查看注册用户",
        "description": "查看注册用户列表、基础统计与对应用户的权限配置",
        "category": "管理后台",
    },
    {
        "code": "admin.users.role",
        "name": "分配系统角色",
        "description": "在普通用户与系统管理员之间调整用户的系统角色",
        "category": "管理后台",
    },
    {
        "code": "admin.users.status",
        "name": "启停账号",
        "description": "禁用或启用注册账号，禁用时记录原因并撤销用户会话",
        "category": "管理后台",
    },
    {
        "code": "admin.users.reset_password",
        "name": "重置用户密码",
        "description": "生成一次性临时密码并强制用户下次登录修改密码",
        "category": "管理后台",
    },
    {
        "code": "admin.audit",
        "name": "操作审计",
        "description": "管理操作写入只增不改的审计日志",
        "category": "管理后台",
    },
    {
        "code": "team.manage",
        "name": "团队管理",
        "description": "管理团队成员、邀请码、团队资料与转让或解散",
        "category": "团队角色",
    },
    {
        "code": "team.sessions",
        "name": "团次与拍品录入",
        "description": "创建团次，录入拍品、消费、补贴、罚款与参与成员",
        "category": "团队角色",
    },
    {
        "code": "team.settlement.publish",
        "name": "结算发布与作废",
        "description": "进行分金试算、发布结算或作废已发布结算",
        "category": "团队角色",
    },
    {
        "code": "team.bills.view",
        "name": "团队账单查看",
        "description": "查看所属团队的账单、分金明细与个人应得",
        "category": "团队角色",
    },
]

SYSTEM_ROLE_PERMISSIONS: dict[int, list[str]] = {
    0: [
        "personal.ledger",
        "personal.characters",
        "personal.categories",
        "personal.stats",
        "team.collaborate",
    ],
    1: [
        "personal.ledger",
        "personal.characters",
        "personal.categories",
        "personal.stats",
        "team.collaborate",
        "admin.users.view",
        "admin.users.role",
        "admin.users.status",
        "admin.users.reset_password",
        "admin.audit",
    ],
}

TEAM_ROLE_PERMISSIONS: dict[int, list[str]] = {
    1: ["team.manage", "team.sessions", "team.settlement.publish", "team.bills.view"],
    2: ["team.sessions", "team.bills.view"],
    3: ["team.bills.view"],
}

SYSTEM_ROLE_DESCRIPTIONS = {
    0: "维护个人账本与角色，按团队角色参与团队团本记账",
    1: "拥有普通用户全部功能，并可进入管理后台管理注册用户与权限配置",
}

TEAM_ROLE_DESCRIPTIONS = {
    1: "团队所有者，可管理成员、团次、拍品与结算发布/作废",
    2: "负责录入团次、拍品、补贴与罚款，不能发布或作废结算",
    3: "查看团队账单与个人分金明细",
}


def _role_configs() -> list[RolePermissionConfig]:
    return [
        RolePermissionConfig(
            role=role,
            role_name=ROLE_NAMES[role],
            description=SYSTEM_ROLE_DESCRIPTIONS[role],
            permissions=SYSTEM_ROLE_PERMISSIONS[role],
        )
        for role in (0, 1)
    ]


def _team_role_configs() -> list[RolePermissionConfig]:
    return [
        RolePermissionConfig(
            role=role,
            role_name=TEAM_ROLE_NAMES[role],
            description=TEAM_ROLE_DESCRIPTIONS[role],
            permissions=TEAM_ROLE_PERMISSIONS[role],
        )
        for role in (1, 2, 3)
    ]


def get_permission_matrix() -> RolePermissionMatrixResponse:
    return RolePermissionMatrixResponse(
        permissions=[PermissionDefinition(**item) for item in PERMISSION_CATALOG],
        system_roles=_role_configs(),
        team_roles=_team_role_configs(),
    )


def _normalize_datetime(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone(UTC).replace(tzinfo=None)
    return value


def _user_counts(
    db: Session,
    user_ids: list[int],
) -> tuple[dict[int, int], dict[int, int], dict[int, int]]:
    if not user_ids:
        return {}, {}, {}

    character_rows = db.execute(
        select(GameCharacter.user_id, func.count())
        .where(
            GameCharacter.user_id.in_(user_ids),
            GameCharacter.deleted_at.is_(None),
        )
        .group_by(GameCharacter.user_id)
    ).all()
    transaction_rows = db.execute(
        select(LedgerTransaction.user_id, func.count())
        .where(
            LedgerTransaction.user_id.in_(user_ids),
            LedgerTransaction.deleted_at.is_(None),
        )
        .group_by(LedgerTransaction.user_id)
    ).all()
    team_rows = db.execute(
        select(Team.owner_user_id, func.count())
        .where(
            Team.owner_user_id.in_(user_ids),
            Team.deleted_at.is_(None),
        )
        .group_by(Team.owner_user_id)
    ).all()
    return (
        {int(user_id): int(count) for user_id, count in character_rows},
        {int(user_id): int(count) for user_id, count in transaction_rows},
        {int(user_id): int(count) for user_id, count in team_rows},
    )


def _build_user_item(
    user: User,
    character_count: int,
    transaction_count: int,
    created_team_count: int,
) -> AdminUserItem:
    return AdminUserItem(
        id=user.id,
        username=user.username,
        email=user.email,
        nickname=user.nickname,
        role=user.role,
        role_name=ROLE_NAMES.get(user.role, "未知"),
        status=user.status,
        status_name=STATUS_NAMES.get(user.status, "未知"),
        must_change_password=user.must_change_password,
        last_login_at=user.last_login_at,
        locked_until=user.locked_until,
        created_at=user.created_at,
        character_count=character_count,
        transaction_count=transaction_count,
        created_team_count=created_team_count,
    )


def _get_target_user(db: Session, user_id: int, for_update: bool = False) -> User:
    stmt = select(User).where(User.id == user_id, User.deleted_at.is_(None))
    if for_update:
        stmt = stmt.with_for_update()
    user = db.execute(stmt).scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="用户不存在",
        )
    return user


def _get_user_detail(db: Session, user: User) -> AdminUserDetail:
    character_counts, transaction_counts, team_counts = _user_counts(db, [user.id])
    item = _build_user_item(
        user,
        character_counts.get(user.id, 0),
        transaction_counts.get(user.id, 0),
        team_counts.get(user.id, 0),
    )
    system_config = next(config for config in _role_configs() if config.role == user.role)
    membership_rows = db.execute(
        select(TeamMember, Team)
        .join(Team, Team.id == TeamMember.team_id)
        .where(
            TeamMember.user_id == user.id,
            Team.deleted_at.is_(None),
        )
        .order_by(TeamMember.joined_at.desc(), TeamMember.id.desc())
    ).all()
    memberships = [
        TeamMembershipItem(
            team_id=team.id,
            team_name=team.name,
            team_role=member.role,
            team_role_name=TEAM_ROLE_NAMES.get(member.role, "未知"),
            joined_at=member.joined_at,
            permissions=TEAM_ROLE_PERMISSIONS.get(member.role, []),
        )
        for member, team in membership_rows
    ]
    return AdminUserDetail(
        **item.model_dump(),
        permissions=system_config.permissions,
        permission_config=system_config,
        team_memberships=memberships,
    )


def list_users(
    db: Session,
    *,
    keyword: str | None = None,
    status_filter: int | None = None,
    role_filter: int | None = None,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    page: int = 1,
    page_size: int = 20,
) -> AdminUserListResponse:
    summary_row = db.execute(
        select(
            func.count(User.id),
            func.coalesce(func.sum(case((User.status == 1, 1), else_=0)), 0),
            func.coalesce(func.sum(case((User.status == 0, 1), else_=0)), 0),
            func.coalesce(func.sum(case((User.role == 1, 1), else_=0)), 0),
        ).where(User.deleted_at.is_(None))
    ).one()
    summary = AdminSummary(
        total_users=int(summary_row[0] or 0),
        active_users=int(summary_row[1] or 0),
        disabled_users=int(summary_row[2] or 0),
        admin_users=int(summary_row[3] or 0),
    )

    conditions = [User.deleted_at.is_(None)]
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
                    User.username.contains(keyword, autoescape=True),
                    User.email.contains(keyword, autoescape=True),
                    User.nickname.contains(keyword, autoescape=True),
                )
            )
    if status_filter is not None:
        conditions.append(User.status == status_filter)
    if role_filter is not None:
        conditions.append(User.role == role_filter)
    start_at = _normalize_datetime(start_at)
    end_at = _normalize_datetime(end_at)
    if start_at is not None and end_at is not None and start_at > end_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="开始时间不能晚于结束时间",
        )
    if start_at is not None:
        conditions.append(User.created_at >= start_at)
    if end_at is not None:
        conditions.append(User.created_at <= end_at)

    total = int(db.execute(select(func.count()).select_from(User).where(*conditions)).scalar_one())
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    if total_pages > 0 and page > total_pages:
        page = total_pages
    elif total_pages == 0:
        page = 1

    users = []
    if total > 0:
        users = list(
            db.execute(
                select(User)
                .where(*conditions)
                .order_by(User.created_at.desc(), User.id.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
            .scalars()
            .all()
        )
    user_ids = [user.id for user in users]
    character_counts, transaction_counts, team_counts = _user_counts(db, user_ids)
    items = [
        _build_user_item(
            user,
            character_counts.get(user.id, 0),
            transaction_counts.get(user.id, 0),
            team_counts.get(user.id, 0),
        )
        for user in users
    ]
    return AdminUserListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=summary,
    )


def get_user_detail(db: Session, user_id: int) -> AdminUserDetail:
    target = _get_target_user(db, user_id)
    return _get_user_detail(db, target)


def _write_audit(
    db: Session,
    operator_id: int,
    action: str,
    target_id: int,
    detail: dict,
    ip: str | None,
) -> None:
    db.add(
        AdminAuditLog(
            operator_user_id=operator_id,
            action=action,
            target_type="user",
            target_id=target_id,
            result=1,
            detail_json=detail,
            ip=ip,
        )
    )


def update_user_role(
    db: Session,
    admin: User,
    user_id: int,
    payload: AdminRoleUpdateRequest,
    ip: str | None = None,
) -> AdminUserDetail:
    target = _get_target_user(db, user_id, for_update=True)
    if target.role == payload.role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="用户已经是该角色",
        )
    if target.role == 1 and payload.role == 0:
        remaining_admins = int(
            db.execute(
                select(func.count())
                .select_from(User)
                .where(
                    User.id != target.id,
                    User.role == 1,
                    User.status == 1,
                    User.deleted_at.is_(None),
                )
            ).scalar_one()
        )
        if remaining_admins == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="系统至少保留一名管理员",
            )
    old_role = target.role
    target.role = payload.role
    _write_audit(
        db,
        admin.id,
        "admin.user.role_change",
        target.id,
        {"old_role": old_role, "new_role": payload.role},
        ip,
    )
    db.commit()
    db.refresh(target)
    return _get_user_detail(db, target)


def update_user_status(
    db: Session,
    admin: User,
    user_id: int,
    payload: AdminStatusUpdateRequest,
    ip: str | None = None,
) -> AdminUserDetail:
    try:
        payload.validate_for_status()
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    target = _get_target_user(db, user_id, for_update=True)
    if target.id == admin.id and payload.status == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="不能禁用当前登录的管理员账号",
        )
    if target.status == payload.status:
        message = "账号已处于禁用状态" if payload.status == 0 else "账号已处于启用状态"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=message,
        )

    if payload.status == 0:
        target.status = 0
        target.failed_login_count = 0
        target.locked_until = None
        db.execute(
            update(UserSession)
            .where(
                UserSession.user_id == target.id,
                UserSession.revoked_at.is_(None),
            )
            .values(revoked_at=utc_now())
        )
        _write_audit(
            db,
            admin.id,
            "admin.user.disable",
            target.id,
            {"reason": payload.reason},
            ip,
        )
    else:
        target.status = 1
        target.failed_login_count = 0
        target.locked_until = None
        detail = {"reason": payload.reason} if payload.reason else {}
        _write_audit(
            db,
            admin.id,
            "admin.user.enable",
            target.id,
            detail,
            ip,
        )
    db.commit()
    db.refresh(target)
    return _get_user_detail(db, target)


def _generate_temporary_password(length: int = 12) -> str:
    alphabet = string.ascii_letters + string.digits
    required = [
        secrets.choice(string.ascii_uppercase),
        secrets.choice(string.ascii_lowercase),
        secrets.choice(string.digits),
    ]
    remaining = [secrets.choice(alphabet) for _ in range(length - len(required))]
    chars = required + remaining
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


def reset_user_password(
    db: Session,
    admin: User,
    user_id: int,
    ip: str | None = None,
) -> AdminResetPasswordResponse:
    target = _get_target_user(db, user_id, for_update=True)
    if target.id == admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="请在个人资料中修改自己的密码",
        )
    temporary_password = _generate_temporary_password()
    target.password_hash = hash_password(temporary_password)
    target.must_change_password = 1
    target.failed_login_count = 0
    target.locked_until = None
    db.execute(
        update(UserSession)
        .where(
            UserSession.user_id == target.id,
            UserSession.revoked_at.is_(None),
        )
        .values(revoked_at=utc_now())
    )
    _write_audit(
        db,
        admin.id,
        "admin.user.reset_password",
        target.id,
        {"must_change_password": True},
        ip,
    )
    db.commit()
    return AdminResetPasswordResponse(
        message="密码已重置，请将临时密码安全告知用户，关闭弹窗后不再显示",
        temporary_password=temporary_password,
        must_change_password=1,
    )


def _ledger_aggregate_rows(
    db: Session,
    user_ids: list[int],
) -> dict[int, tuple[int, int, int, datetime | None]]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(
            LedgerTransaction.user_id,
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
            func.count(LedgerTransaction.id),
            func.max(LedgerTransaction.occurred_at),
        )
        .where(
            LedgerTransaction.user_id.in_(user_ids),
            LedgerTransaction.deleted_at.is_(None),
            LedgerTransaction.hidden == 0,
        )
        .group_by(LedgerTransaction.user_id)
    ).all()
    return {
        int(user_id): (int(income), int(expense), int(count), last_at)
        for user_id, income, expense, count, last_at in rows
    }


def _build_ledger_user_item(
    user: User,
    aggregate: tuple[int, int, int, datetime | None] | None,
) -> AdminLedgerUserItem:
    income, expense, count, last_at = aggregate or (0, 0, 0, None)
    return AdminLedgerUserItem(
        id=user.id,
        username=user.username,
        email=user.email,
        nickname=user.nickname,
        role=user.role,
        role_name=ROLE_NAMES.get(user.role, "未知"),
        status=user.status,
        status_name=STATUS_NAMES.get(user.status, "未知"),
        income_copper=income,
        expense_copper=expense,
        net_copper=income - expense,
        transaction_count=count,
        last_transaction_at=last_at,
        created_at=user.created_at,
    )


def list_user_ledgers(
    db: Session,
    *,
    keyword: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> AdminLedgerUserListResponse:
    conditions = [User.deleted_at.is_(None)]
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
                    User.username.contains(keyword, autoescape=True),
                    User.email.contains(keyword, autoescape=True),
                    User.nickname.contains(keyword, autoescape=True),
                )
            )

    total = int(db.execute(select(func.count()).select_from(User).where(*conditions)).scalar_one())
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    if total_pages > 0 and page > total_pages:
        page = total_pages
    elif total_pages == 0:
        page = 1

    users = []
    if total > 0:
        users = list(
            db.execute(
                select(User)
                .where(*conditions)
                .order_by(User.created_at.desc(), User.id.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
            .scalars()
            .all()
        )
    aggregates = _ledger_aggregate_rows(db, [user.id for user in users])
    return AdminLedgerUserListResponse(
        items=[_build_ledger_user_item(user, aggregates.get(user.id)) for user in users],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


def get_user_ledger(
    db: Session,
    user_id: int,
    *,
    page: int = 1,
    page_size: int = 20,
) -> AdminLedgerDetailResponse:
    target = _get_target_user(db, user_id)
    aggregate = _ledger_aggregate_rows(db, [target.id]).get(target.id)
    user_item = _build_ledger_user_item(target, aggregate)
    total = user_item.transaction_count
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    if total_pages > 0 and page > total_pages:
        page = total_pages
    elif total_pages == 0:
        page = 1

    items: list[AdminLedgerTransactionItem] = []
    if total > 0:
        rows = db.execute(
            select(LedgerTransaction, Category.name, GameCharacter.name, RaidInstance.name)
            .join(Category, Category.id == LedgerTransaction.category_id)
            .outerjoin(GameCharacter, GameCharacter.id == LedgerTransaction.character_id)
            .outerjoin(RaidInstance, RaidInstance.id == LedgerTransaction.raid_instance_id)
            .where(
                LedgerTransaction.user_id == target.id,
                LedgerTransaction.deleted_at.is_(None),
                LedgerTransaction.hidden == 0,
            )
            .order_by(LedgerTransaction.occurred_at.desc(), LedgerTransaction.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()
        items = [
            AdminLedgerTransactionItem(
                id=transaction.id,
                type=transaction.type,
                amount_copper=transaction.amount_copper,
                category_id=transaction.category_id,
                category_name=category_name,
                character_id=transaction.character_id,
                character_name=character_name,
                raid_instance_id=transaction.raid_instance_id,
                raid_instance_name=raid_instance_name,
                occurred_at=transaction.occurred_at,
                note=transaction.note,
                source=transaction.source,
                created_at=transaction.created_at,
            )
            for transaction, category_name, character_name, raid_instance_name in rows
        ]

    return AdminLedgerDetailResponse(
        user=user_item,
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
