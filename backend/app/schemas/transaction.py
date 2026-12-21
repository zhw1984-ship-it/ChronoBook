from datetime import UTC, datetime, timedelta

from pydantic import BaseModel, ConfigDict, field_validator, model_validator

from app.core.security import utc_now

MAX_AMOUNT_COPPER = 99_999_999_999
MIN_OCCURRED_AT = datetime(2004, 1, 1)


def _normalize_datetime(value: datetime) -> datetime:
    if value.tzinfo is not None:
        return value.astimezone(UTC).replace(tzinfo=None)
    return value


def _validate_occurred_at(value: datetime) -> datetime:
    value = _normalize_datetime(value)
    if value > utc_now() + timedelta(minutes=5):
        raise ValueError("发生时间不得晚于当前时间 5 分钟")
    if value < MIN_OCCURRED_AT:
        raise ValueError("发生时间不得早于 2004-01-01")
    return value


def _validate_type(value: int | None) -> int:
    if value is None:
        raise ValueError("流水类型不能为空")
    if value not in (1, 2):
        raise ValueError("流水类型须为 1 收入或 2 支出")
    return value


def _validate_amount(value: int | None) -> int:
    if value is None:
        raise ValueError("金额不能为空")
    if value < 1:
        raise ValueError("金额必须大于 0")
    if value > MAX_AMOUNT_COPPER:
        raise ValueError("金额不得超过 9999999 金 99 银 99 铜")
    return value


def _validate_note(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if len(value) > 200:
        raise ValueError("备注长度不能超过 200 个字符")
    return value


def _validate_item_name(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if len(value) > 100:
        raise ValueError("物品名称长度不能超过 100 个字符")
    return value


def _validate_positive_id(value: int | None, message: str) -> int | None:
    if value is None:
        return None
    if value < 1:
        raise ValueError(message)
    return value


class TransactionCreate(BaseModel):
    type: int
    amount_copper: int
    category_id: int
    character_id: int | None = None
    raid_instance_id: int | None = None
    raid_session_id: int | None = None
    occurred_at: datetime
    note: str | None = None
    item_name: str | None = None

    @field_validator("type")
    @classmethod
    def validate_type(cls, value: int) -> int:
        return _validate_type(value)

    @field_validator("amount_copper")
    @classmethod
    def validate_amount(cls, value: int) -> int:
        return _validate_amount(value)

    @field_validator("category_id")
    @classmethod
    def validate_category_id(cls, value: int) -> int:
        if value < 1:
            raise ValueError("请选择分类")
        return value

    @field_validator("character_id")
    @classmethod
    def validate_character_id(cls, value: int | None) -> int | None:
        return _validate_positive_id(value, "角色标识无效")

    @field_validator("raid_instance_id")
    @classmethod
    def validate_raid_instance_id(cls, value: int | None) -> int | None:
        return _validate_positive_id(value, "副本标识无效")

    @field_validator("raid_session_id")
    @classmethod
    def validate_raid_session_id(cls, value: int | None) -> int | None:
        return _validate_positive_id(value, "团次标识无效")

    @field_validator("occurred_at")
    @classmethod
    def validate_occurred_at(cls, value: datetime) -> datetime:
        return _validate_occurred_at(value)

    @field_validator("note")
    @classmethod
    def validate_note(cls, value: str | None) -> str | None:
        return _validate_note(value)

    @field_validator("item_name")
    @classmethod
    def validate_item_name(cls, value: str | None) -> str | None:
        return _validate_item_name(value)


class TransactionBatchCreate(BaseModel):
    items: list[TransactionCreate]

    @field_validator("items")
    @classmethod
    def validate_items(cls, value: list[TransactionCreate]) -> list[TransactionCreate]:
        if not value:
            raise ValueError("请至少填写一条流水")
        if len(value) > 100:
            raise ValueError("单次最多保存 100 条流水")
        return value


class TransactionUpdate(BaseModel):
    type: int | None = None
    amount_copper: int | None = None
    category_id: int | None = None
    character_id: int | None = None
    raid_instance_id: int | None = None
    raid_session_id: int | None = None
    occurred_at: datetime | None = None
    note: str | None = None
    item_name: str | None = None
    expected_updated_at: datetime | None = None

    @field_validator("type")
    @classmethod
    def validate_type(cls, value: int | None) -> int:
        return _validate_type(value)

    @field_validator("amount_copper")
    @classmethod
    def validate_amount(cls, value: int | None) -> int:
        return _validate_amount(value)

    @field_validator("category_id")
    @classmethod
    def validate_category_id(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("分类不能为空")
        if value < 1:
            raise ValueError("请选择分类")
        return value

    @field_validator("character_id")
    @classmethod
    def validate_character_id(cls, value: int | None) -> int | None:
        return _validate_positive_id(value, "角色标识无效")

    @field_validator("raid_instance_id")
    @classmethod
    def validate_raid_instance_id(cls, value: int | None) -> int | None:
        return _validate_positive_id(value, "副本标识无效")

    @field_validator("raid_session_id")
    @classmethod
    def validate_raid_session_id(cls, value: int | None) -> int | None:
        return _validate_positive_id(value, "团次标识无效")

    @field_validator("occurred_at")
    @classmethod
    def validate_occurred_at(cls, value: datetime | None) -> datetime:
        if value is None:
            raise ValueError("发生时间不能为空")
        return _validate_occurred_at(value)

    @field_validator("note")
    @classmethod
    def validate_note(cls, value: str | None) -> str | None:
        return _validate_note(value)

    @field_validator("item_name")
    @classmethod
    def validate_item_name(cls, value: str | None) -> str | None:
        return _validate_item_name(value)

    @field_validator("expected_updated_at")
    @classmethod
    def normalize_expected_updated_at(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        return _normalize_datetime(value)

    @model_validator(mode="after")
    def validate_at_least_one(self) -> "TransactionUpdate":
        mutable_fields = self.model_fields_set - {"expected_updated_at"}
        if not mutable_fields:
            raise ValueError("至少提供一个要修改的字段")
        return self


class TransactionHiddenUpdate(BaseModel):
    hidden: int

    @field_validator("hidden")
    @classmethod
    def validate_hidden(cls, value: int) -> int:
        if value not in (0, 1):
            raise ValueError("隐藏状态须为 0 或 1")
        return value


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: int
    amount_copper: int
    category_id: int
    category_name: str
    character_id: int | None
    character_name: str | None
    character_deleted: bool
    raid_instance_id: int | None
    raid_instance_name: str | None
    raid_session_id: int | None
    occurred_at: datetime
    note: str | None
    item_name: str | None
    source: int
    hidden: int
    created_at: datetime
    updated_at: datetime


class TransactionBatchResponse(BaseModel):
    items: list[TransactionResponse]
    count: int


class TransactionListResponse(BaseModel):
    items: list[TransactionResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
    income_total_copper: int
    expense_total_copper: int
    net_total_copper: int


class RaidLedgerGroup(BaseModel):
    raid_instance_id: int | None
    raid_instance_name: str
    raid_instance_image_url: str | None
    character_id: int | None
    character_name: str | None
    date: str
    started_at: datetime
    ended_at: datetime
    income_total_copper: int
    expense_total_copper: int
    transaction_count: int


class RaidLedgerGroupList(BaseModel):
    items: list[RaidLedgerGroup]
    total: int
    income_total_copper: int
    expense_total_copper: int


class DailyLedgerGroup(BaseModel):
    date: str
    income_total_copper: int
    expense_total_copper: int
    transaction_count: int


class DailyLedgerGroupList(BaseModel):
    items: list[DailyLedgerGroup]
    total: int
    income_total_copper: int
    expense_total_copper: int


class TransactionDeleteResponse(BaseModel):
    message: str
