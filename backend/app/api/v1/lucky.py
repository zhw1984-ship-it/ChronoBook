from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.schemas.lucky import LuckyQuotaResponse
from app.services import lucky_service

router = APIRouter(prefix="/lucky", tags=["抽签"])


@router.get("/quota", response_model=LuckyQuotaResponse, summary="今日抽签次数")
def get_lucky_quota(current_user: CurrentUser, db: DbSession) -> LuckyQuotaResponse:
    return lucky_service.get_quota(db, current_user)


@router.post("/draw", response_model=LuckyQuotaResponse, summary="消耗一次抽签机会")
def consume_lucky_draw(current_user: CurrentUser, db: DbSession) -> LuckyQuotaResponse:
    return lucky_service.consume_draw(db, current_user)
