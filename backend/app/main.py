from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    raid_upload_dir = settings.uploads_dir / "raids"
    raid_upload_dir.mkdir(parents=True, exist_ok=True)

    application = FastAPI(
        title="时光手帐 API",
        version="0.1.0",
        docs_url="/docs",
        redoc_url=None,
    )
    application.include_router(api_router, prefix="/api/v1")
    application.mount(
        "/api/v1/uploads/raids",
        StaticFiles(directory=raid_upload_dir),
        name="raid-uploads",
    )
    return application


app = create_app()
