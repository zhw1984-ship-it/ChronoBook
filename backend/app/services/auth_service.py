import base64
import binascii
import hashlib
import hmac
import json
import math
import time
from datetime import datetime, timedelta
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from fastapi import HTTPException, status
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.mail import MailConfigError, MailSendError, send_password_reset_email
from app.core.security import (
    generate_session_token,
    generate_temporary_password,
    hash_password,
    hash_session_token,
    utc_now,
    verify_password,
)
from app.models import User, UserSession
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
)


def _normalize_user_agent(user_agent: str | None) -> str | None:
    if not user_agent:
        return None
    return user_agent[:255]


def _create_session(
    db: Session,
    user: User,
    ip: str | None,
    user_agent: str | None,
) -> tuple[str, datetime]:
    settings = get_settings()
    token = generate_session_token()
    expires_at = utc_now() + timedelta(days=settings.session_expire_days)
    db.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_session_token(token),
            expires_at=expires_at,
            ip=ip,
            user_agent=_normalize_user_agent(user_agent),
        )
    )
    return token, expires_at


def register_user(
    db: Session,
    payload: RegisterRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[User, str, datetime]:
    conflict_id = db.execute(
        select(User.id)
        .where(or_(User.username == payload.username, User.email == payload.email))
        .limit(1)
    ).scalar_one_or_none()
    if conflict_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="用户名或邮箱已被使用",
        )

    user = User(
        username=payload.username,
        email=payload.email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.flush()
        token, expires_at = _create_session(db, user, ip, user_agent)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="用户名或邮箱已被使用",
        ) from exc

    db.refresh(user)
    return user, token, expires_at


def login_user(
    db: Session,
    payload: LoginRequest,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[User, str, datetime]:
    settings = get_settings()
    account = payload.account.strip().lower()
    user = db.execute(
        select(User).where(or_(User.username == account, User.email == account)).with_for_update()
    ).scalar_one_or_none()

    if user is None or user.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )

    if user.status != 1:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="账号已被禁用，请联系管理员",
        )

    now = utc_now()
    if user.locked_until is not None:
        if user.locked_until > now:
            remaining_minutes = max(1, math.ceil((user.locked_until - now).total_seconds() / 60))
            raise HTTPException(
                status_code=423,
                detail=f"账号已锁定，请在 {remaining_minutes} 分钟后重试",
            )
        user.locked_until = None
        user.failed_login_count = 0

    if not verify_password(user.password_hash, payload.password):
        user.failed_login_count += 1
        if user.failed_login_count >= settings.login_max_failures:
            user.locked_until = now + timedelta(minutes=settings.login_lock_minutes)
            user.failed_login_count = 0
            db.commit()
            raise HTTPException(
                status_code=423,
                detail=f"连续登录失败次数过多，账号已锁定 {settings.login_lock_minutes} 分钟",
            )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    token, expires_at = _create_session(db, user, ip, user_agent)
    db.commit()
    db.refresh(user)
    return user, token, expires_at


WECHAT_SESSION_URL = "https://api.weixin.qq.com/sns/jscode2session"
WECHAT_BIND_TTL_SECONDS = 600


def _wechat_api_secret() -> str:
    secret = get_settings().wechat_appsecret.get_secret_value().strip()
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="微信登录暂未配置，请联系管理员",
        )
    return secret


def _exchange_wechat_code(code: str) -> str:
    settings = get_settings()
    secret = _wechat_api_secret()
    query = urlencode(
        {
            "appid": settings.wechat_appid,
            "secret": secret,
            "js_code": code,
            "grant_type": "authorization_code",
        }
    )
    try:
        with urlopen(f"{WECHAT_SESSION_URL}?{query}", timeout=8) as response:
            data = json.loads(response.read().decode("utf-8"))
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="微信登录服务暂时不可用，请稍后重试",
        ) from exc
    openid = data.get("openid")
    if not openid:
        errcode = data.get("errcode")
        if errcode == 40029:
            detail = "微信登录凭证无效，请重新尝试"
        elif errcode == 40163:
            detail = "微信登录凭证已使用，请重新尝试"
        else:
            detail = "微信登录失败，请稍后重试"
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)
    return str(openid)


def _sign_bind_token(openid: str) -> str:
    secret = _wechat_api_secret()
    expires = int(utc_now().timestamp()) + WECHAT_BIND_TTL_SECONDS
    payload = f"{openid}:{expires}"
    signature = hmac.new(
        secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return base64.urlsafe_b64encode(f"{payload}:{signature}".encode()).decode("ascii")


def _verify_bind_token(bind_token: str) -> str:
    secret = _wechat_api_secret()
    try:
        raw = base64.urlsafe_b64decode(bind_token.encode("ascii")).decode("utf-8")
        openid, expires_text, signature = raw.rsplit(":", 2)
        expires = int(expires_text)
    except (ValueError, UnicodeDecodeError, binascii.Error) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="绑定请求无效，请重新使用微信登录",
        ) from exc
    payload = f"{openid}:{expires}"
    expected = hmac.new(
        secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(signature, expected) or expires < int(utc_now().timestamp()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="绑定请求已过期，请重新使用微信登录",
        )
    return openid


def wechat_login(
    db: Session,
    code: str,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[User | None, str | None, datetime | None, str | None]:
    """微信登录；未绑定账号时返回 bind_token 供下一步绑定使用。"""
    openid = _exchange_wechat_code(code)
    user = db.execute(select(User).where(User.wechat_openid == openid)).scalar_one_or_none()
    if user is None or user.deleted_at is not None:
        return None, None, None, _sign_bind_token(openid)
    if user.status != 1:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="账号已被禁用，请联系管理员",
        )
    now = utc_now()
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    token, expires_at = _create_session(db, user, ip, user_agent)
    db.commit()
    db.refresh(user)
    return user, token, expires_at, None


def wechat_bind(
    db: Session,
    bind_token: str,
    account: str,
    password: str,
    ip: str | None = None,
    user_agent: str | None = None,
) -> tuple[User, str, datetime]:
    """首次微信登录：校验账号密码后绑定 openid 并签发会话。"""
    settings = get_settings()
    openid = _verify_bind_token(bind_token)
    account = account.strip().lower()
    user = db.execute(
        select(User).where(or_(User.username == account, User.email == account)).with_for_update()
    ).scalar_one_or_none()
    if user is None or user.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )
    if user.status != 1:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="账号已被禁用，请联系管理员",
        )
    now = utc_now()
    if user.locked_until is not None:
        if user.locked_until > now:
            remaining_minutes = max(1, math.ceil((user.locked_until - now).total_seconds() / 60))
            raise HTTPException(
                status_code=423,
                detail=f"账号已锁定，请在 {remaining_minutes} 分钟后重试",
            )
        user.locked_until = None
        user.failed_login_count = 0
    if not verify_password(user.password_hash, password):
        user.failed_login_count += 1
        if user.failed_login_count >= settings.login_max_failures:
            user.locked_until = now + timedelta(minutes=settings.login_lock_minutes)
            user.failed_login_count = 0
            db.commit()
            raise HTTPException(
                status_code=423,
                detail=f"连续登录失败次数过多，账号已锁定 {settings.login_lock_minutes} 分钟",
            )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )
    if user.wechat_openid is not None and user.wechat_openid != openid:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该账号已绑定其他微信",
        )
    other_id = db.execute(
        select(User.id).where(User.wechat_openid == openid, User.id != user.id).limit(1)
    ).scalar_one_or_none()
    if other_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该微信已绑定其他账号，请使用对应账号登录",
        )
    user.wechat_openid = openid
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    token, expires_at = _create_session(db, user, ip, user_agent)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该微信已绑定其他账号，请使用对应账号登录",
        ) from exc
    db.refresh(user)
    return user, token, expires_at


def get_user_with_session(
    db: Session, token: str | None
) -> tuple[User, UserSession] | None:
    if not token:
        return None
    now = utc_now()
    row = db.execute(
        select(User, UserSession)
        .join(UserSession, UserSession.user_id == User.id)
        .where(
            UserSession.token_hash == hash_session_token(token),
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
            User.status == 1,
            User.deleted_at.is_(None),
        )
    ).first()
    if row is None:
        return None
    return row[0], row[1]


def logout_user(db: Session, token: str | None) -> None:
    if not token:
        return
    user_session = db.execute(
        select(UserSession).where(
            UserSession.token_hash == hash_session_token(token),
            UserSession.revoked_at.is_(None),
        )
    ).scalar_one_or_none()
    if user_session is None:
        return
    user_session.revoked_at = utc_now()
    db.commit()


def update_profile(
    db: Session,
    user: User,
    payload: ProfileUpdateRequest,
) -> User:
    if payload.email is not None and payload.email != user.email:
        conflict_id = db.execute(
            select(User.id).where(User.email == payload.email, User.id != user.id).limit(1)
        ).scalar_one_or_none()
        if conflict_id is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="邮箱已被使用",
            )
        user.email = payload.email

    if payload.nickname is not None:
        user.nickname = payload.nickname

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="邮箱已被使用",
        ) from exc

    db.refresh(user)
    return user


def change_password(
    db: Session,
    user: User,
    payload: ChangePasswordRequest,
    current_token: str | None = None,
) -> None:
    if not verify_password(user.password_hash, payload.old_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="原密码错误",
        )
    if payload.new_password == payload.old_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="新密码不能与原密码相同",
        )

    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = 0

    revoke_conditions = [
        UserSession.user_id == user.id,
        UserSession.revoked_at.is_(None),
    ]
    if current_token:
        revoke_conditions.append(UserSession.token_hash != hash_session_token(current_token))
    db.execute(update(UserSession).where(*revoke_conditions).values(revoked_at=utc_now()))
    db.commit()


_forgot_password_last_sent: dict[int, float] = {}


def reset_password_by_email(db: Session, payload: ForgotPasswordRequest) -> None:
    settings = get_settings()
    account = payload.account.strip().lower()
    user = db.execute(
        select(User).where(or_(User.username == account, User.email == account)).with_for_update()
    ).scalar_one_or_none()
    if user is None or user.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="未找到该账号，请检查用户名或邮箱",
        )
    if user.status != 1:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="账号已被禁用，请联系管理员处理",
        )

    cooldown = settings.forgot_password_cooldown_seconds
    last_sent = _forgot_password_last_sent.get(user.id)
    if last_sent is not None and cooldown > 0:
        elapsed = time.monotonic() - last_sent
        if elapsed < cooldown:
            remaining = max(1, math.ceil(cooldown - elapsed))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"操作过于频繁，请在 {remaining} 秒后重试",
            )

    new_password = generate_temporary_password()
    user.password_hash = hash_password(new_password)
    user.must_change_password = 1
    user.failed_login_count = 0
    user.locked_until = None
    db.execute(
        update(UserSession)
        .where(
            UserSession.user_id == user.id,
            UserSession.revoked_at.is_(None),
        )
        .values(revoked_at=utc_now())
    )
    try:
        send_password_reset_email(user.email, user.nickname or user.username, new_password)
    except MailConfigError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="邮件服务尚未配置，请联系管理员重置密码",
        ) from exc
    except MailSendError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="重置邮件发送失败，请稍后重试或联系管理员重置密码",
        ) from exc
    db.commit()
    _forgot_password_last_sent[user.id] = time.monotonic()
