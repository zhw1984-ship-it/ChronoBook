from fastapi import APIRouter, Query, Request
from fastapi.responses import Response

from app.api.deps import AdminUser, CurrentUser, DbSession
from app.schemas.news import (
    GoldPriceHistoryResponse,
    NewsDisplayUpdateRequest,
    NewsItemResponse,
    NewsListResponse,
    NewsRefreshResponse,
)
from app.services import news_service

router = APIRouter(prefix="/news", tags=["资讯中心"])


def _client_ip(request: Request) -> str | None:
    if request.client is None:
        return None
    return request.client.host


@router.get("", response_model=NewsListResponse, summary="资讯与金价列表")
def list_news(current_user: CurrentUser, db: DbSession) -> NewsListResponse:
    return news_service.list_news(db)


@router.get("/banners", response_model=list[NewsItemResponse], summary="首页Banner资讯")
def list_news_banners(current_user: CurrentUser, db: DbSession) -> list[NewsItemResponse]:
    return news_service.list_banners(db)


@router.get(
    "/gold-history",
    response_model=GoldPriceHistoryResponse,
    summary="金价历史走势",
)
def get_gold_history(
    current_user: CurrentUser,
    db: DbSession,
    market: str = Query(default="time", pattern="^(time|infinite)$"),
    days: int = Query(default=30, ge=7, le=90),
) -> GoldPriceHistoryResponse:
    return news_service.get_gold_history(db, market=market, days=days)


@router.get("/gear-icon/{icon}", summary="装备图标（代理缓存）")
def get_gear_icon(icon: str) -> Response:
    return Response(
        content=news_service.get_gear_icon(icon),
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=604800"},
    )


@router.get("/{news_id}", response_model=NewsItemResponse, summary="资讯详情")
def get_news_detail(
    news_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> NewsItemResponse:
    return news_service.get_news(db, news_id)


@router.post("/refresh", response_model=NewsRefreshResponse, summary="手动拉取最新资讯与金价")
def refresh_news(
    admin: AdminUser,
    db: DbSession,
    request: Request,
) -> NewsRefreshResponse:
    return news_service.refresh_news(db, admin.id, ip=_client_ip(request))


@router.patch(
    "/{news_id}/display",
    response_model=NewsItemResponse,
    summary="配置资讯置顶与首页Banner",
)
def update_news_display(
    news_id: int,
    payload: NewsDisplayUpdateRequest,
    admin: AdminUser,
    db: DbSession,
    request: Request,
) -> NewsItemResponse:
    return news_service.update_display(
        db,
        news_id,
        payload,
        admin.id,
        ip=_client_ip(request),
    )
