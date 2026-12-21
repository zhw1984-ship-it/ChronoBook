import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, field_validator, model_validator

CHARACTER_NAME_PATTERN = re.compile(r"^[\u4e00-\u9fffA-Za-z0-9]{2,20}$")


def _validate_name(value: str) -> str:
    value = value.strip()
    if not CHARACTER_NAME_PATTERN.fullmatch(value):
        raise ValueError("角色名须为 2 至 20 位中文、英文字母或数字")
    return value


def _validate_server(value: str) -> str:
    value = value.strip()
    if not (2 <= len(value) <= 32):
        raise ValueError("服务器长度须为 2 至 32 个字符")
    return value


def _validate_faction(value: int) -> int:
    if value not in (1, 2):
        raise ValueError("阵营须为联盟或部落")
    return value


def _validate_class_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("请选择职业")
    if len(value) > 32:
        raise ValueError("职业名称长度不能超过 32 个字符")
    return value


def _normalize_spec(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if len(value) > 20:
        raise ValueError("专精长度不能超过 20 个字符")
    return value


def _normalize_note(value: str | None) -> str | None:
    if value is None:
        return None
    value = re.sub(r"\s+", " ", value).strip()
    if not value:
        return None
    if len(value) > 100:
        raise ValueError("备注长度不能超过 100 个字符")
    return value


class CharacterCreate(BaseModel):
    name: str
    server: str
    faction: int
    class_name: str
    spec: str | None = None
    note: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _validate_name(value)

    @field_validator("server")
    @classmethod
    def validate_server(cls, value: str) -> str:
        return _validate_server(value)

    @field_validator("faction")
    @classmethod
    def validate_faction(cls, value: int) -> int:
        return _validate_faction(value)

    @field_validator("class_name")
    @classmethod
    def validate_class_name(cls, value: str) -> str:
        return _validate_class_name(value)

    @field_validator("spec")
    @classmethod
    def validate_spec(cls, value: str | None) -> str | None:
        return _normalize_spec(value)

    @field_validator("note")
    @classmethod
    def validate_note(cls, value: str | None) -> str | None:
        return _normalize_note(value)


class CharacterUpdate(BaseModel):
    name: str | None = None
    server: str | None = None
    faction: int | None = None
    class_name: str | None = None
    spec: str | None = None
    note: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("角色名不能为空")
        return _validate_name(value)

    @field_validator("server")
    @classmethod
    def validate_server(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("服务器不能为空")
        return _validate_server(value)

    @field_validator("faction")
    @classmethod
    def validate_faction(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("阵营不能为空")
        return _validate_faction(value)

    @field_validator("class_name")
    @classmethod
    def validate_class_name(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("请选择职业")
        return _validate_class_name(value)

    @field_validator("spec")
    @classmethod
    def validate_spec(cls, value: str | None) -> str | None:
        return _normalize_spec(value)

    @field_validator("note")
    @classmethod
    def validate_note(cls, value: str | None) -> str | None:
        return _normalize_note(value)

    @model_validator(mode="after")
    def validate_at_least_one(self) -> "CharacterUpdate":
        if not self.model_fields_set:
            raise ValueError("至少提供一个要修改的字段")
        return self


class CharacterResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    server: str
    faction: int
    class_name: str
    spec: str | None
    note: str | None
    is_default: int
    transaction_count: int
    created_at: datetime
    updated_at: datetime


class CharacterDeleteResponse(BaseModel):
    message: str
    transaction_count: int
    new_default_character_id: int | None
