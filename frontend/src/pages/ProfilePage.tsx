import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, authApi } from "../api";
import { useAuth, useToast } from "../auth";
import { DesktopShell } from "../components/Shell";
import { Icon } from "../components/ui";
import { formatDateTime } from "../utils";

export function ProfilePage() {
  const { user, setUser, logoutUser, refreshUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(user?.nickname ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    setNickname(user?.nickname ?? "");
    setEmail(user?.email ?? "");
  }, [user]);

  const handleProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileError("");
    if (!nickname.trim() && !email.trim()) {
      setProfileError("昵称与邮箱至少填写一项");
      return;
    }
    setProfileSaving(true);
    try {
      const payload: { nickname?: string; email?: string } = {};
      if (nickname.trim()) payload.nickname = nickname.trim();
      if (email.trim()) payload.email = email.trim();
      const updated = await authApi.updateProfile(payload);
      setUser(updated);
      showToast("个人资料已更新", "success");
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError("");
    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError("请完整填写原密码、新密码与确认密码");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("两次输入的新密码不一致");
      return;
    }
    setPasswordSaving(true);
    try {
      await authApi.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refreshUser();
      showToast("密码修改成功，其他设备已退出登录", "success");
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : "修改失败，请稍后重试");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    showToast("已退出登录", "success");
    navigate("/login");
  };

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">PROFILE · 个人资料</div>
          <h1>手帐主人信息</h1>
          <p>管理你的账号资料与登录密码。</p>
        </div>
      </div>

      {user?.must_change_password === 1 && (
        <div className="notice-banner">
          <span>当前账号使用的是管理员重置后的临时密码，请先在下方修改密码。</span>
        </div>
      )}

      <div className="profile-grid">
        <section className="panel profile-card">
          <div className="profile-head">
            <div className="avatar large">
              {(user?.nickname || user?.username || "手").slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h3>{user?.nickname || user?.username}</h3>
              <div className="muted">@{user?.username}</div>
              <div className="muted small">注册于 {user ? formatDateTime(user.created_at) : "—"}</div>
            </div>
          </div>
          <div className="profile-meta-list">
            <div>
              <span className="muted">账号角色</span>
              <span>{user?.role === 1 ? "管理员" : "普通用户"}</span>
            </div>
            <div>
              <span className="muted">账号状态</span>
              <span>{user?.status === 1 ? "正常" : "已禁用"}</span>
            </div>
            <div>
              <span className="muted">自定义分类管理</span>
              <button
                type="button"
                className="link-action"
                onClick={() => navigate("/categories")}
              >
                前往分类管理 →
              </button>
            </div>
          </div>
          <button type="button" className="btn btn-danger-outline btn-block" onClick={() => void handleLogout()}>
            <Icon name="logout" size={16} />
            退出登录
          </button>
        </section>

        <div className="profile-forms">
          <section className="panel">
            <div className="panel-title-row">
              <h3>基础资料</h3>
              <span className="muted">昵称 2 至 20 位，可含中文、字母、数字与下划线</span>
            </div>
            <form className="form-stack" onSubmit={handleProfile}>
              <div className="form-row-2">
                <label className="field">
                  <span>昵称</span>
                  <input
                    className="input"
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                    placeholder="例如：银月游侠"
                    maxLength={20}
                  />
                </label>
                <label className="field">
                  <span>邮箱</span>
                  <input
                    className="input"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="用于登录与找回账号"
                    maxLength={128}
                  />
                </label>
              </div>
              {profileError && <div className="form-error">{profileError}</div>}
              <div className="form-actions end">
                <button type="submit" className="btn btn-primary" disabled={profileSaving}>
                  {profileSaving ? "正在保存…" : "保存资料"}
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-title-row">
              <h3>修改密码</h3>
              <span className="muted">修改后其他设备上的会话会被撤销</span>
            </div>
            <form className="form-stack" onSubmit={handlePassword}>
              <label className="field">
                <span>原密码</span>
                <input
                  className="input"
                  type="password"
                  value={oldPassword}
                  onChange={(event) => setOldPassword(event.target.value)}
                  placeholder="请输入当前密码"
                  autoComplete="current-password"
                />
              </label>
              <div className="form-row-2">
                <label className="field">
                  <span>新密码</span>
                  <input
                    className="input"
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="8 至 20 位，含字母与数字"
                    autoComplete="new-password"
                  />
                </label>
                <label className="field">
                  <span>确认新密码</span>
                  <input
                    className="input"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="再次输入新密码"
                    autoComplete="new-password"
                  />
                </label>
              </div>
              {passwordError && <div className="form-error">{passwordError}</div>}
              <div className="form-actions end">
                <button type="submit" className="btn btn-primary" disabled={passwordSaving}>
                  {passwordSaving ? "正在修改…" : "确认修改密码"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </DesktopShell>
  );
}
