from functools import lru_cache
from pathlib import Path
from urllib.parse import quote_plus

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]
ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_env: str = "development"
    app_timezone: str = "Asia/Shanghai"

    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_name: str = "chronobook"
    db_user: str = "chronobook_app"
    db_password: SecretStr = SecretStr("")
    db_echo: bool = False

    session_cookie_name: str = "chronobook_session"
    session_cookie_secure: bool | None = None
    session_expire_days: int = 30
    login_max_failures: int = 5
    login_lock_minutes: int = 15

    wechat_appid: str = "wxb653a9c23bf00738"
    wechat_appsecret: SecretStr = SecretStr("")

    smtp_host: str = "smtp.qq.com"
    smtp_port: int = 465
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_from: str = ""
    smtp_from_name: str = "时光手帐"
    smtp_use_ssl: bool = True
    smtp_timeout_seconds: int = 10
    forgot_password_cooldown_seconds: int = 60

    @property
    def uploads_dir(self) -> Path:
        return ROOT_DIR / "uploads"

    @property
    def cookie_secure(self) -> bool:
        if self.session_cookie_secure is not None:
            return self.session_cookie_secure
        return self.app_env.lower() == "production"

    @property
    def database_url(self) -> str:
        user = quote_plus(self.db_user)
        password = quote_plus(self.db_password.get_secret_value())
        return (
            f"mysql+pymysql://{user}:{password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}?charset=utf8mb4"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
