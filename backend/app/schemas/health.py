from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    database: str
    app_env: str
