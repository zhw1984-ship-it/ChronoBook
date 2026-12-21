from datetime import datetime
from typing import Any

from pydantic import BaseModel, field_validator, model_validator


class NewsItemResponse(BaseModel):
    id: int
    kind: int
    kind_name: str
    title: str
    summary: str | None
    content: str | None = None
    url: str | None
    source_name: str
    payload: dict[str, Any] | None
    published_at: datetime | None
    fetched_at: datetime
    is_pinned: int
    is_banner: int
    created_at: datetime
    updated_at: datetime


class NewsListResponse(BaseModel):
    items: list[NewsItemResponse]
    last_refreshed_at: datetime | None


class GoldPriceHistoryPoint(BaseModel):
    date: str
    price: float
    gold_per_rmb: float
    sample_count: int
    source: str
    source_updated_at: datetime | None = None


class GoldPriceHistoryResponse(BaseModel):
    market: str
    market_name: str
    unit: str
    days: int
    updated_at: datetime | None = None
    latest: GoldPriceHistoryPoint | None = None
    points: list[GoldPriceHistoryPoint]
    note: str | None = None
    disclaimer: str


class NewsRefreshResponse(BaseModel):
    items: list[NewsItemResponse]
    last_refreshed_at: datetime | None
    added: int
    updated: int
    errors: list[str]
    message: str


class NewsDisplayUpdateRequest(BaseModel):
    is_pinned: int | None = None
    is_banner: int | None = None

    @field_validator("is_pinned", "is_banner")
    @classmethod
    def validate_flag(cls, value: int | None) -> int | None:
        if value is not None and value not in (0, 1):
            raise ValueError("配置值只能是 0 或 1")
        return value

    @model_validator(mode="after")
    def validate_at_least_one(self) -> "NewsDisplayUpdateRequest":
        if self.is_pinned is None and self.is_banner is None:
            raise ValueError("请至少提供一个展示配置字段")
        return self
