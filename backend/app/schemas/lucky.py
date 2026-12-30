from pydantic import BaseModel


class LuckyQuotaResponse(BaseModel):
    date: str
    base_chances: int
    bonus_chances: int
    total_chances: int
    used_chances: int
    remaining_chances: int
