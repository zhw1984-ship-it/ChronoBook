from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import LedgerTransaction, LuckyDrawQuota, User
from app.schemas.lucky import LuckyQuotaResponse

DAILY_BASE_CHANCES = 3


def _today_range() -> tuple[date, datetime, datetime]:
    """返回北京时间当日日期及对应的 UTC 时间范围（naive UTC）。"""
    timezone = ZoneInfo(get_settings().app_timezone)
    now_local = datetime.now(timezone)
    today = now_local.date()
    start_local = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    end_local = start_local + timedelta(days=1)
    start_utc = start_local.astimezone(UTC).replace(tzinfo=None)
    end_utc = end_local.astimezone(UTC).replace(tzinfo=None)
    return today, start_utc, end_utc


def _count_daily_bonus(db: Session, user_id: int, start_utc: datetime, end_utc: datetime) -> int:
    count = db.execute(
        select(func.count(LedgerTransaction.id)).where(
            LedgerTransaction.user_id == user_id,
            LedgerTransaction.deleted_at.is_(None),
            LedgerTransaction.created_at >= start_utc,
            LedgerTransaction.created_at < end_utc,
        )
    ).scalar_one()
    return int(count or 0)


def _used_count(db: Session, user_id: int, quota_date: date) -> int:
    used = db.execute(
        select(LuckyDrawQuota.used_count).where(
            LuckyDrawQuota.user_id == user_id,
            LuckyDrawQuota.quota_date == quota_date,
        )
    ).scalar_one_or_none()
    return int(used or 0)


def _build_quota_response(
    quota_date: date,
    bonus: int,
    used: int,
) -> LuckyQuotaResponse:
    total = DAILY_BASE_CHANCES + bonus
    return LuckyQuotaResponse(
        date=quota_date.isoformat(),
        base_chances=DAILY_BASE_CHANCES,
        bonus_chances=bonus,
        total_chances=total,
        used_chances=used,
        remaining_chances=max(0, total - used),
    )


def get_quota(db: Session, user: User) -> LuckyQuotaResponse:
    today, start_utc, end_utc = _today_range()
    bonus = _count_daily_bonus(db, user.id, start_utc, end_utc)
    used = _used_count(db, user.id, today)
    return _build_quota_response(today, bonus, used)


def consume_draw(db: Session, user: User) -> LuckyQuotaResponse:
    """消耗一次抽签机会；并发安全地递增当日已使用次数。"""
    today, start_utc, end_utc = _today_range()
    bonus = _count_daily_bonus(db, user.id, start_utc, end_utc)
    total = DAILY_BASE_CHANCES + bonus

    db.execute(
        text(
            """
            INSERT IGNORE INTO lucky_draw_quotas (user_id, quota_date, used_count)
            VALUES (:user_id, :quota_date, 0)
            """
        ),
        {"user_id": user.id, "quota_date": today},
    )
    result = db.execute(
        text(
            """
            UPDATE lucky_draw_quotas
            SET used_count = used_count + 1
            WHERE user_id = :user_id
              AND quota_date = :quota_date
              AND used_count < :total
            """
        ),
        {"user_id": user.id, "quota_date": today, "total": total},
    )
    if result.rowcount == 0:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="今日抽签次数已用完，记一笔账可增加一次抽签机会",
        )
    db.commit()
    used = _used_count(db, user.id, today)
    return _build_quota_response(today, bonus, used)
