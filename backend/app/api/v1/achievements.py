from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.schemas.achievement import AchievementSummary
from app.services import achievement_service

router = APIRouter(prefix="/achievements", tags=["成就称号"])


@router.get("/me", response_model=AchievementSummary, summary="我的成就称号")
def get_my_achievements(current_user: CurrentUser, db: DbSession) -> AchievementSummary:
    return achievement_service.get_achievement_summary(db, current_user)
