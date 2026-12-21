import smtplib
from email.message import EmailMessage
from email.utils import formataddr

from app.core.config import get_settings


class MailConfigError(RuntimeError):
    """邮件服务未配置完成。"""


class MailSendError(RuntimeError):
    """邮件发送失败。"""


def send_password_reset_email(to_email: str, username: str, new_password: str) -> None:
    settings = get_settings()
    sender = (settings.smtp_from or settings.smtp_user).strip()
    password = settings.smtp_password.get_secret_value()
    if not settings.smtp_host or not settings.smtp_user or not password or not sender:
        raise MailConfigError("邮件服务尚未配置")

    message = EmailMessage()
    message["Subject"] = "【时光手帐】密码重置通知"
    message["From"] = formataddr((settings.smtp_from_name, sender))
    message["To"] = to_email
    message.set_content(
        f"你好，{username}：\n\n"
        "我们收到了你的忘记密码请求，已为你重置登录密码。\n\n"
        f"新密码：{new_password}\n\n"
        "请使用新密码登录时光手帐，登录后请尽快前往「我的」页面修改为仅你本人知晓的新密码。\n"
        "如果这不是你本人的操作，请立即联系管理员处理。\n\n"
        "—— 时光手帐系统邮件，请勿直接回复"
    )

    try:
        if settings.smtp_use_ssl:
            with smtplib.SMTP_SSL(
                settings.smtp_host,
                settings.smtp_port,
                timeout=settings.smtp_timeout_seconds,
            ) as server:
                server.login(settings.smtp_user, password)
                server.send_message(message)
        else:
            with smtplib.SMTP(
                settings.smtp_host,
                settings.smtp_port,
                timeout=settings.smtp_timeout_seconds,
            ) as server:
                server.starttls()
                server.login(settings.smtp_user, password)
                server.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        raise MailSendError(str(exc)) from exc
