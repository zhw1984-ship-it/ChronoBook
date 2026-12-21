from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DefaultCharacterInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    server: str
    faction: int
    class_name: str
    spec: str | None


class DashboardOverviewResponse(BaseModel):
    week_start: datetime
    week_end: datetime
    week_income_copper: int
    week_expense_copper: int
    week_net_copper: int
    total_income_copper: int
    total_expense_copper: int
    total_net_copper: int
    default_character: DefaultCharacterInfo | None
