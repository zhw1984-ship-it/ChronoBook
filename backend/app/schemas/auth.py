import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_]{4,20}$")
NICKNAME_PATTERN = re.compile(r"^[\u4e00-\u9fffA-Za-z0-9_]{2,20}$")


def validate_password_strength(password: str) -> str:
    if not (8 <= len(password) <= 20):
        raise ValueError("密码须为 8 至 20 位，且同时包含字母和数字")
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise ValueError("密码须为 8 至 20 位，且同时包含字母和数字")
    return password


class RegisterRequest(BaseModel):
    username: str
    email: EmailStr
    password: str
    confirm_password: str
    agreed_terms: bool = False

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        value = value.strip()
        if not USERNAME_PATTERN.fullmatch(value):
            raise ValueError("用户名须为 4 至 20 位字母、数字或下划线")
        return value.lower()

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        normalized = str(value).strip().lower()
        if len(normalized) > 128:
            raise ValueError("邮箱长度不能超过 128 个字符")
        return normalized

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return validate_password_strength(value)

    @model_validator(mode="after")
    def validate_register(self) -> "RegisterRequest":
        if self.password != self.confirm_password:
            raise ValueError("两次输入的密码不一致")
        if self.password.lower() == self.username.lower():
            raise ValueError("密码不能与用户名相同")
        if not self.agreed_terms:
            raise ValueError("请先阅读并同意用户协议与隐私说明")
        return self


class LoginRequest(BaseModel):
    account: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=64)


class ProfileUpdateRequest(BaseModel):
    nickname: str | None = None
    email: EmailStr | None = None

    @field_validator("nickname")
    @classmethod
    def validate_nickname(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not NICKNAME_PATTERN.fullmatch(value):
            raise ValueError("昵称须为 2 至 20 位中文、字母、数字或下划线")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr | None) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip().lower()
        if len(normalized) > 128:
            raise ValueError("邮箱长度不能超过 128 个字符")
        return normalized

    @model_validator(mode="after")
    def validate_at_least_one(self) -> "ProfileUpdateRequest":
        if self.nickname is None and self.email is None:
            raise ValueError("昵称与邮箱至少填写一项")
        return self


class ChangePasswordRequest(BaseModel):
    old_password: str = Field(min_length=1, max_length=64)
    new_password: str
    confirm_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return validate_password_strength(value)

    @model_validator(mode="after")
    def validate_change_password(self) -> "ChangePasswordRequest":
        if self.new_password != self.confirm_password:
            raise ValueError("两次输入的新密码不一致")
        if self.new_password == self.old_password:
            raise ValueError("新密码不能与原密码相同")
        return self


class ForgotPasswordRequest(BaseModel):
    account: str = Field(min_length=1, max_length=128)

    @field_validator("account")
    @classmethod
    def normalize_account(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not normalized:
            raise ValueError("请输入用户名或邮箱")
        return normalized


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    nickname: str | None
    role: int
    status: int
    must_change_password: int
    created_at: datetime


class AuthResponse(BaseModel):
    user: UserResponse
    expires_at: datetime
    token: str | None = None


class WechatLoginRequest(BaseModel):
    code: str = Field(min_length=1, max_length=128)


class WechatLoginResponse(BaseModel):
    need_bind: bool = False
    bind_token: str | None = None
    user: UserResponse | None = None
    expires_at: datetime | None = None
    token: str | None = None


class WechatBindRequest(BaseModel):
    bind_token: str = Field(min_length=10, max_length=2048)
    account: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=64)


class MessageResponse(BaseModel):
    message: str
