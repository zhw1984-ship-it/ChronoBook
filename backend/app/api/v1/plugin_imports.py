from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.schemas.plugin_import import (
    PluginImportCommitResponse,
    PluginImportPreview,
    PluginImportRequest,
)
from app.services import plugin_import_service

router = APIRouter(prefix="/plugin-imports", tags=["插件导入"])


@router.post("/preview", response_model=PluginImportPreview, summary="预览插件导出数据")
def preview_plugin_import(
    payload: PluginImportRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> PluginImportPreview:
    return plugin_import_service.preview_plugin_import(db, current_user, payload)


@router.post("/commit", response_model=PluginImportCommitResponse, summary="同步插件导出数据")
def commit_plugin_import(
    payload: PluginImportRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> PluginImportCommitResponse:
    return plugin_import_service.commit_plugin_import(db, current_user, payload)
