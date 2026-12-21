import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, field_validator, model_validator


def _validate_category_name(value: str) -> str:
    value = value.strip()
    if not (1 <= len(value) <= 10):
        raise ValueError("分类名称须为 1 至 10 个字符")
    if re.search(r"[\r\n\t]", value):
        raise ValueError("分类名称不能包含换行或制表符")
    return value


def _validate_type(value: int) -> int:
    if value not in (1, 2):
        raise ValueError("分类类型须为 1 收入或 2 支出")
    return value


class CategoryCreate(BaseModel):
    type: int
    name: str

    @field_validator("type")
    @classmethod
    def validate_type(cls, value: int) -> int:
        return _validate_type(value)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _validate_category_name(value)


class CategoryUpdate(BaseModel):
    name: str | None = None
    enabled: int | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("分类名称不能为空")
        return _validate_category_name(value)

    @field_validator("enabled")
    @classmethod
    def validate_enabled(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("启停状态不能为空")
        if value not in (0, 1):
            raise ValueError("启停状态须为 0 或 1")
        return value

    @model_validator(mode="after")
    def validate_at_least_one(self) -> "CategoryUpdate":
        if not self.model_fields_set:
            raise ValueError("至少提供一个要修改的字段")
        return self


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: int
    name: str
    sort_order: int
    enabled: int
    is_system: bool
    transaction_count: int
    created_at: datetime
    updated_at: datetime


class CategoryDeleteResponse(BaseModel):
    message: str
