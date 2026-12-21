from pydantic import BaseModel, field_validator

ALLOWED_EXPANSIONS = ("经典旧世", "燃烧的远征", "巫妖王之怒")
ALLOWED_TYPES = (1, 2, 3)


class RaidInstanceResponse(BaseModel):
    id: int
    name: str
    type: int
    type_name: str
    expansion: str | None
    image_url: str | None
    is_current: int
    sort_order: int
    enabled: int


def _validate_name(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        raise ValueError("副本名称不能为空")
    if len(value) > 64:
        raise ValueError("副本名称不能超过 64 个字符")
    return value


def _validate_expansion(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if value not in ALLOWED_EXPANSIONS:
        raise ValueError("版本阶段只能是经典旧世、燃烧的远征或巫妖王之怒")
    return value


class RaidInstanceCreateRequest(BaseModel):
    name: str
    type: int = 1
    expansion: str = "经典旧世"
    sort_order: int = 0
    enabled: int = 1
    is_current: int = 0

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        result = _validate_name(value)
        assert result is not None
        return result

    @field_validator("expansion")
    @classmethod
    def validate_expansion(cls, value: str) -> str:
        result = _validate_expansion(value)
        assert result is not None
        return result

    @field_validator("type")
    @classmethod
    def validate_type(cls, value: int) -> int:
        if value not in ALLOWED_TYPES:
            raise ValueError("副本类型只能是团本、五人本或其他")
        return value

    @field_validator("enabled", "is_current")
    @classmethod
    def validate_flag(cls, value: int) -> int:
        if value not in (0, 1):
            raise ValueError("状态只能是 0 或 1")
        return value


class RaidInstanceUpdateRequest(BaseModel):
    name: str | None = None
    type: int | None = None
    expansion: str | None = None
    sort_order: int | None = None
    enabled: int | None = None
    is_current: int | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        return _validate_name(value)

    @field_validator("expansion")
    @classmethod
    def validate_expansion(cls, value: str | None) -> str | None:
        return _validate_expansion(value)

    @field_validator("type")
    @classmethod
    def validate_type(cls, value: int | None) -> int | None:
        if value is not None and value not in ALLOWED_TYPES:
            raise ValueError("副本类型只能是团本、五人本或其他")
        return value

    @field_validator("enabled", "is_current")
    @classmethod
    def validate_flag(cls, value: int | None) -> int | None:
        if value is not None and value not in (0, 1):
            raise ValueError("状态只能是 0 或 1")
        return value
