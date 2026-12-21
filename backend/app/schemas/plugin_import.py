from datetime import datetime
from typing import Any

from pydantic import BaseModel, field_validator


class PluginImportRequest(BaseModel):
    payload: Any
    create_missing_characters: bool = True

    @field_validator("payload")
    @classmethod
    def validate_payload(cls, value: Any) -> Any:
        if isinstance(value, str):
            if not value.strip():
                raise ValueError("请粘贴插件导出的 JSON 数据")
            return value
        if isinstance(value, dict):
            return value
        raise ValueError("插件数据格式不正确")


class PluginCharacterPreview(BaseModel):
    source_key: str
    name: str
    server: str
    faction: int | None
    faction_name: str | None
    class_name: str | None
    level: int | None
    matched_character_id: int | None
    matched_character_name: str | None
    matched_character_server: str | None
    match_type: str
    message: str | None


class PluginRecordPreview(BaseModel):
    index: int
    character_name: str
    character_server: str
    external_id: str | None
    type: int
    amount_copper: int
    category_name: str | None
    mapped_category_name: str | None
    category_fallback: bool
    occurred_at: datetime | None
    raid_instance_name: str | None
    mapped_raid_instance_name: str | None
    note: str | None
    item_name: str | None = None
    status: str
    message: str | None


class PluginImportPreview(BaseModel):
    exported_at: str | None
    characters: list[PluginCharacterPreview]
    records: list[PluginRecordPreview]
    total_count: int
    valid_count: int
    duplicate_count: int
    error_count: int
    income_total_copper: int
    expense_total_copper: int


class PluginImportErrorItem(BaseModel):
    index: int
    character_name: str | None
    external_id: str | None
    message: str


class PluginImportCommitResponse(BaseModel):
    imported_count: int
    duplicate_count: int
    error_count: int
    created_character_count: int
    created_characters: list[str]
    income_total_copper: int
    expense_total_copper: int
    errors: list[PluginImportErrorItem]
