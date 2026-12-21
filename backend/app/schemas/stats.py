from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel


class TrendPoint(BaseModel):
    bucket_start: date
    income_copper: int
    expense_copper: int
    net_copper: int


class ExpenseCategoryShareItem(BaseModel):
    category_id: int | None
    category_name: str
    amount_copper: int
    percentage: float


class CategoryBreakdownItem(BaseModel):
    category_id: int
    category_name: str
    type: int
    income_copper: int
    expense_copper: int
    net_copper: int
    transaction_count: int


class CharacterRankingItem(BaseModel):
    character_id: int | None
    character_name: str
    character_deleted: bool
    income_copper: int
    expense_copper: int
    net_copper: int
    transaction_count: int


class RaidInstanceRankingItem(BaseModel):
    raid_instance_id: int
    raid_instance_name: str
    income_copper: int
    expense_copper: int
    net_copper: int
    transaction_count: int


class PersonalStatsResponse(BaseModel):
    start_at: datetime
    end_at: datetime
    granularity: Literal["day", "week"]
    total_income_copper: int
    total_expense_copper: int
    net_income_copper: int
    transaction_count: int
    raid_session_count: int
    trend: list[TrendPoint]
    expense_category_share: list[ExpenseCategoryShareItem]
    category_breakdown: list[CategoryBreakdownItem]
    character_ranking: list[CharacterRankingItem]
    raid_instance_ranking: list[RaidInstanceRankingItem]
