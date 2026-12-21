from datetime import timedelta
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import utc_now
from app.models import User
from app.services import auth_service

DbSession = Annotated[Session, Depends(get_db)]


def set_session_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_expire_days * 24 * 60 * 60,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


def extract_session_token(request: Request) -> str | None:
    """从 Authorization: Bearer 头或 Cookie 中解析会话令牌，兼容小程序与浏览器端。"""
    authorization = request.headers.get("authorization")
    if authorization:
        scheme, _, value = authorization.partition(" ")
        if scheme.lower() == "bearer" and value.strip():
            return value.strip()
    settings = get_settings()
    return request.cookies.get(settings.session_cookie_name)


def get_current_user(request: Request, response: Response, db: DbSession) -> User:
    settings = get_settings()
    token = extract_session_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="未登录或会话已过期",
        )
    authenticated = auth_service.get_user_with_session(db, token)
    if authenticated is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="未登录或会话已过期",
        )
    user, user_session = authenticated
    now = utc_now()
    renew_threshold = timedelta(days=max(1, settings.session_expire_days // 2))
    if user_session.expires_at - now < renew_threshold:
        user_session.expires_at = now + timedelta(days=settings.session_expire_days)
        db.commit()
        set_session_cookie(response, token)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_admin(current_user: CurrentUser) -> User:
    if current_user.role != 1:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="需要管理员权限",
        )
    return current_user


AdminUser = Annotated[User, Depends(require_admin)]
