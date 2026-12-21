from pydantic import BaseModel


class AchievementItem(BaseModel):
    id: int
    code: str
    title: str
    description: str | None
    metric: int
    metric_name: str
    threshold_copper: int
    sort_order: int
    unlocked: bool
    progress_percent: float
    remaining_copper: int


class AchievementSummary(BaseModel):
    total_income_copper: int
    total_expense_copper: int
    unlocked_count: int
    total_count: int
    income_title: str | None
    expense_title: str | None
    items: list[AchievementItem]
