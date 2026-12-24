import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError, authApi } from "../api";
import { useAuth, useToast } from "../auth";
import { Icon } from "../components/ui";
import { assetUrl, isMobilePath } from "../utils";

function AuthFrame({
  mobile,
  title,
  subtitle,
  children,
  footer,
}: {
  mobile: boolean;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  useEffect(() => {
    if (!mobile) return;
    document.body.classList.add("cb-mobile-route");
    return () => document.body.classList.remove("cb-mobile-route");
  }, [mobile]);

  if (mobile) {
    return (
      <div className="mobile-stage">
        <div className="phone-frame">
          <div className="phone-island" />
          <div className="phone-screen">
            <div className="mobile-shell auth-mobile-shell">
              <div className="mobile-auth-brand">
                <img src={assetUrl("book.png")} alt="时光手帐" />
                <div>
                  <div className="mobile-auth-title">时光手帐</div>
                  <div className="mobile-auth-sub">魔兽世界时光服 · 打团收支手帐</div>
                </div>
              </div>
              <div className="mobile-auth-card">
                <h2>{title}</h2>
                <p className="auth-subtitle">{subtitle}</p>
                {children}
                <div className="mobile-auth-footer">{footer}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="desktop-root auth-stage">
      <div className="auth-shell">
        <div className="auth-visual">
          <div className="auth-visual-eyebrow">TIME LEDGER · 艾泽拉斯手帐</div>
          <div className="auth-visual-art">
            <img src={assetUrl("book.png")} alt="时光手帐" className="auth-book" />
          </div>
          <div className="auth-visual-title">时光手帐</div>
          <div className="auth-visual-sub">把每一次打团的汗水与收获，都记在艾泽拉斯的星空下。</div>
          <ul className="auth-feature-list">
            <li>个人打团收入与消费清晰记账</li>
            <li>角色、副本与收支分类多维筛选</li>
            <li>月度趋势与角色盈亏一目了然</li>
          </ul>
        </div>
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
          <div className="auth-card-footer">{footer}</div>
          <div className="auth-plugin-download">
            <span>PC 端游戏插件</span>
            <Link to="/download">
              <Icon name="download" size={14} />
              插件使用说明与下载
            </Link>
          </div>
        </div>
      </div>
      <div className="auth-copyright">© 2026 时光手帐 · 魔兽世界时光服打团记账</div>
    </div>
  );
}

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const mobile = isMobilePath(location.pathname);
  const { user, loading, loginUser } = useAuth();
  const { showToast } = useToast();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!loading && user) {
    return <Navigate to={mobile ? "/m" : "/"} replace />;
  }

  const from = (location.state as { from?: string } | null)?.from;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!account.trim() || !password) {
      setError("请输入用户名或邮箱与密码");
      return;
    }
    setSubmitting(true);
    try {
      const result = await authApi.login(account.trim(), password);
      loginUser(result.user);
      if (result.user.must_change_password === 1) {
        showToast("当前使用临时密码，请先修改密码", "info");
        navigate(mobile ? "/m/me" : "/profile", { replace: true });
      } else {
        showToast(`欢迎回来，${result.user.nickname || result.user.username}`, "success");
        navigate(from || (mobile ? "/m" : "/"), { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "登录失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame
      mobile={mobile}
      title="登录时光手帐"
      subtitle="继续记录你的每一次冒险"
      footer={
        <>
          还没有账号？
          <Link to={mobile ? "/m/register" : "/register"}>立即注册</Link>
        </>
      }
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>用户名或邮箱</span>
          <input
            className="input"
            value={account}
            onChange={(event) => setAccount(event.target.value)}
            placeholder="请输入用户名或邮箱"
            autoComplete="username"
            autoFocus
          />
        </label>
        <label className="field">
          <span>密码</span>
          <div className="input-with-btn">
            <input
              className="input"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="请输入密码"
              autoComplete="current-password"
            />
            <button
              type="button"
              className="input-inner-btn"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "隐藏密码" : "显示密码"}
            >
              <Icon name={showPassword ? "eyeOff" : "eye"} size={20} />
            </button>
          </div>
        </label>
        <div className="auth-inline-links">
          <Link to={mobile ? "/m/forgot-password" : "/forgot-password"}>忘记密码？</Link>
        </div>
        {error && <div className="form-error">{error}</div>}
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? "正在进入…" : "登录"}
        </button>
      </form>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const mobile = isMobilePath(location.pathname);
  const { user, loading } = useAuth();
  const [account, setAccount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  if (!loading && user) {
    return <Navigate to={mobile ? "/m" : "/"} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!account.trim()) {
      setError("请输入用户名或邮箱");
      return;
    }
    setSubmitting(true);
    try {
      const result = await authApi.forgotPassword(account.trim());
      setMessage(result.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "重置失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame
      mobile={mobile}
      title="找回登录密码"
      subtitle="输入用户名或邮箱，系统将重置密码并发送至你的注册邮箱"
      footer={
        <>
          想起密码了？
          <Link to={mobile ? "/m/login" : "/login"}>返回登录</Link>
        </>
      }
    >
      {message ? (
        <div className="form-stack">
          <div className="notice-banner auth-notice">{message}</div>
          <div className="field-hint">
            如果没有收到邮件，请检查垃圾邮件箱；仍无法登录可联系管理员重置密码。
          </div>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => navigate(mobile ? "/m/login" : "/login")}
          >
            返回登录
          </button>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleSubmit}>
          <label className="field">
            <span>用户名或邮箱</span>
            <input
              className="input"
              value={account}
              onChange={(event) => setAccount(event.target.value)}
              placeholder="请输入注册时使用的用户名或邮箱"
              autoComplete="username"
              autoFocus
            />
          </label>
          <div className="field-hint">
            提交后系统会立即重置你的密码，并将新密码发送至注册邮箱，原密码与已登录会话将失效。
          </div>
          {error && <div className="form-error">{error}</div>}
          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? "正在发送…" : "重置密码并发送邮件"}
          </button>
        </form>
      )}
    </AuthFrame>
  );
}

export function RegisterPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const mobile = isMobilePath(location.pathname);
  const { user, loading, loginUser } = useAuth();
  const { showToast } = useToast();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!loading && user) {
    return <Navigate to={mobile ? "/m" : "/"} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!agreed) {
      setError("请先阅读并同意用户协议与隐私政策");
      return;
    }
    if (password !== confirmPassword) {
      setError("两次输入的密码不一致");
      return;
    }
    setSubmitting(true);
    try {
      const result = await authApi.register({
        username: username.trim(),
        email: email.trim(),
        password,
        confirm_password: confirmPassword,
        agreed_terms: agreed,
      });
      loginUser(result.user);
      showToast("注册成功，先创建你的第一个游戏角色吧", "success");
      navigate(mobile ? "/m/characters" : "/characters", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "注册失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame
      mobile={mobile}
      title="创建你的手帐账号"
      subtitle="加入时光手帐，开启清晰打团记账"
      footer={
        <>
          已有账号？
          <Link to={mobile ? "/m/login" : "/login"}>返回登录</Link>
        </>
      }
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>用户名</span>
          <input
            className="input"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="4 至 20 位字母、数字或下划线"
            autoComplete="username"
            autoFocus
          />
        </label>
        <label className="field">
          <span>邮箱</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="用于找回账号与登录"
            autoComplete="email"
          />
        </label>
        <div className="form-row-2">
          <label className="field">
            <span>密码</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="8 至 20 位，含字母与数字"
              autoComplete="new-password"
            />
          </label>
          <label className="field">
            <span>确认密码</span>
            <input
              className="input"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="再次输入密码"
              autoComplete="new-password"
            />
          </label>
        </div>
        <div className="checkbox-row">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
          />
          <span>
            我已阅读并同意
            <Link
              className="auth-legal-link"
              to={mobile ? "/m/terms" : "/terms"}
              target="_blank"
              rel="noreferrer"
            >
              《用户协议》
            </Link>
            与
            <Link
              className="auth-legal-link"
              to={mobile ? "/m/privacy" : "/privacy"}
              target="_blank"
              rel="noreferrer"
            >
              《隐私政策》
            </Link>
            ，仅用于个人打团记账
          </span>
        </div>
        {error && <div className="form-error">{error}</div>}
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? "正在创建…" : "注册并进入手帐"}
        </button>
      </form>
    </AuthFrame>
  );
}
