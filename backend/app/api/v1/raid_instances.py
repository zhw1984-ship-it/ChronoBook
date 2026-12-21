from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession
from app.schemas.raid_instance import RaidInstanceResponse
from app.services import raid_instance_service

router = APIRouter(prefix="/raid-instances", tags=["副本字典"])


@router.get("", response_model=list[RaidInstanceResponse], summary="副本字典列表")
def list_raid_instances(
    current_user: CurrentUser,
    db: DbSession,
    raid_type: Annotated[int | None, Query(alias="type", ge=1, le=3)] = None,
    expansion: str | None = None,
) -> list[RaidInstanceResponse]:
    return raid_instance_service.list_raid_instances(
        db,
        raid_type=raid_type,
        expansion=expansion,
    )
