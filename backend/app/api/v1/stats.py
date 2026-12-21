from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession
from app.schemas.stats import PersonalStatsResponse
from app.services import stats_service

router = APIRouter(prefix="/stats", tags=["统计"])


@router.get("/personal", response_model=PersonalStatsResponse, summary="个人统计")
def get_personal_stats(
    current_user: CurrentUser,
    db: DbSession,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    character_ids: Annotated[list[int] | None, Query()] = None,
    raid_instance_ids: Annotated[list[int] | None, Query()] = None,
    category_ids: Annotated[list[int] | None, Query()] = None,
) -> PersonalStatsResponse:
    return stats_service.get_personal_stats(
        db,
        current_user,
        start_at=start_at,
        end_at=end_at,
        character_ids=character_ids,
        raid_instance_ids=raid_instance_ids,
        category_ids=category_ids,
    )
