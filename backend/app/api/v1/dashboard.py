from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.schemas.dashboard import DashboardOverviewResponse
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["首页"])


@router.get("/overview", response_model=DashboardOverviewResponse, summary="首页概览")
def get_overview(current_user: CurrentUser, db: DbSession) -> DashboardOverviewResponse:
    return dashboard_service.get_overview(db, current_user)
