from fastapi import APIRouter

from app.api.v1 import (
    achievements,
    admin,
    auth,
    categories,
    characters,
    dashboard,
    health,
    lucky,
    news,
    plugin_imports,
    raid_instances,
    stats,
    transactions,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(characters.router)
api_router.include_router(categories.router)
api_router.include_router(transactions.router)
api_router.include_router(plugin_imports.router)
api_router.include_router(dashboard.router)
api_router.include_router(stats.router)
api_router.include_router(raid_instances.router)
api_router.include_router(achievements.router)
api_router.include_router(news.router)
api_router.include_router(lucky.router)
api_router.include_router(admin.router)
