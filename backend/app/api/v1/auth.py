from fastapi import APIRouter, Request, Response, status

from app.api.deps import CurrentUser, DbSession, extract_session_token, set_session_cookie
from app.core.config import get_settings
from app.schemas.auth import (
    AuthResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    ProfileUpdateRequest,
    RegisterRequest,
    UserResponse,
    WechatBindRequest,
    WechatLoginRequest,
    WechatLoginResponse,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["认证"])


def _client_meta(request: Request) -> tuple[str | None, str | None]:
    ip = request.client.host if request.client else None
    return ip, request.headers.get("user-agent")


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="用户注册",
)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: DbSession,
) -> AuthResponse:
    ip, user_agent = _client_meta(request)
    user, token, expires_at = auth_service.register_user(
        db,
        payload,
        ip=ip,
        user_agent=user_agent,
    )
    set_session_cookie(response, token)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        expires_at=expires_at,
        token=token,
    )


@router.post("/login", response_model=AuthResponse, summary="用户登录")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: DbSession,
) -> AuthResponse:
    ip, user_agent = _client_meta(request)
    user, token, expires_at = auth_service.login_user(
        db,
        payload,
        ip=ip,
        user_agent=user_agent,
    )
    set_session_cookie(response, token)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        expires_at=expires_at,
        token=token,
    )


@router.post("/wechat-login", response_model=WechatLoginResponse, summary="微信登录")
def wechat_login(
    payload: WechatLoginRequest,
    request: Request,
    response: Response,
    db: DbSession,
) -> WechatLoginResponse:
    ip, user_agent = _client_meta(request)
    user, token, expires_at, bind_token = auth_service.wechat_login(
        db,
        payload.code,
        ip=ip,
        user_agent=user_agent,
    )
    if user is None:
        return WechatLoginResponse(need_bind=True, bind_token=bind_token)
    set_session_cookie(response, token)
    return WechatLoginResponse(
        user=UserResponse.model_validate(user),
        expires_at=expires_at,
        token=token,
    )


@router.post("/wechat-bind", response_model=AuthResponse, summary="绑定微信并登录")
def wechat_bind(
    payload: WechatBindRequest,
    request: Request,
    response: Response,
    db: DbSession,
) -> AuthResponse:
    ip, user_agent = _client_meta(request)
    user, token, expires_at = auth_service.wechat_bind(
        db,
        payload.bind_token,
        payload.account,
        payload.password,
        ip=ip,
        user_agent=user_agent,
    )
    set_session_cookie(response, token)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        expires_at=expires_at,
        token=token,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="退出登录")
def logout(request: Request, response: Response, db: DbSession) -> None:
    settings = get_settings()
    token = extract_session_token(request)
    auth_service.logout_user(db, token)
    response.delete_cookie(key=settings.session_cookie_name, path="/")


@router.get("/me", response_model=UserResponse, summary="获取当前用户")
def get_me(current_user: CurrentUser) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse, summary="修改当前用户资料")
def update_me(
    payload: ProfileUpdateRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> UserResponse:
    user = auth_service.update_profile(db, current_user, payload)
    return UserResponse.model_validate(user)


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    summary="忘记密码：重置并邮件发送新密码",
)
def forgot_password(
    payload: ForgotPasswordRequest,
    db: DbSession,
) -> MessageResponse:
    auth_service.reset_password_by_email(db, payload)
    return MessageResponse(message="密码已重置，新密码已发送至注册邮箱，请查收邮件后登录并修改密码")


@router.post("/change-password", response_model=MessageResponse, summary="修改密码")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current_user: CurrentUser,
    db: DbSession,
) -> MessageResponse:
    token = extract_session_token(request)
    auth_service.change_password(db, current_user, payload, current_token=token)
    return MessageResponse(message="密码修改成功")
