import { useEffect, useState } from "react";
import { View, Text, Input, Button } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { ApiError, authApi } from "../../api";
import { RequireAuth, useAuth, useToast } from "../../auth";
import { MobileShell } from "../../components/Shell";
import { Icon } from "../../components/ui";

function MeContent() {
  const { user, setUser, logoutUser, refreshUser } = useAuth();
  const { showToast } = useToast();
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

  const handleProfile = async () => {
    if (profileSaving) return;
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
      setProfileError(err instanceof ApiError ? err.message : "保存失败");
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePassword = async () => {
    if (passwordSaving) return;
    setPasswordError("");
    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError("请完整填写密码信息");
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
      showToast("密码修改成功", "success");
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : "修改失败");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    showToast("已退出登录", "success");
    void Taro.reLaunch({ url: "/pages/login/index" });
  };

  return (
    <MobileShell>
      {user?.must_change_password === 1 && (
        <View className="notice-banner m-notice">
          <Text>当前使用的是管理员重置后的临时密码，请先在下方修改密码。</Text>
        </View>
      )}
      <View className="panel m-profile-card">
        <View className="avatar large">
          <Text>{(user?.nickname || user?.username || "手").slice(0, 1).toUpperCase()}</Text>
        </View>
        <View>
          <Text className="t-h2">{user?.nickname || user?.username}</Text>
          <View className="m-sub">
            @{user?.username} · {user?.email}
          </View>
        </View>
      </View>

      <View
        className="panel m-menu-row"
        onClick={() => void Taro.navigateTo({ url: "/pages/achievements/index" })}
      >
        <View className="m-menu-left">
          <Icon name="trophy" size={18} />
          <Text>成就称号</Text>
        </View>
        <Text className="m-sub">查看我的称号 ›</Text>
      </View>

      <View
        className="panel m-menu-row"
        onClick={() => void Taro.navigateTo({ url: "/pages/categories/index" })}
      >
        <View className="m-menu-left">
          <Icon name="folder" size={18} />
          <Text>收支分类管理</Text>
        </View>
        <Text className="m-sub">前往 ›</Text>
      </View>

      {user?.role === 1 && (
        <View
          className="panel m-menu-row"
          onClick={() => showToast("管理后台请在电脑端网页操作", "info")}
        >
          <View className="m-menu-left">
            <Icon name="users" size={18} />
            <Text>管理后台</Text>
          </View>
          <Text className="m-sub">仅支持电脑端 ›</Text>
        </View>
      )}

      <View className="panel m-form-card">
        <View className="m-section-head">
          <Text className="t-h3">基础资料</Text>
        </View>
        <View className="form-stack">
          <View className="field">
            <Text>昵称</Text>
            <Input
              className="input"
              value={nickname}
              onInput={(event) => setNickname(event.detail.value)}
              maxlength={20}
              placeholder="2 至 20 位"
            />
          </View>
          <View className="field">
            <Text>邮箱</Text>
            <Input
              className="input"
              value={email}
              onInput={(event) => setEmail(event.detail.value)}
              maxlength={128}
            />
          </View>
          {profileError && <View className="form-error">{profileError}</View>}
          <Button
            className="btn btn-primary btn-block"
            disabled={profileSaving}
            onClick={() => void handleProfile()}
          >
            {profileSaving ? "保存中…" : "保存资料"}
          </Button>
        </View>
      </View>

      <View className="panel m-form-card">
        <View className="m-section-head">
          <Text className="t-h3">修改密码</Text>
        </View>
        <View className="form-stack">
          <View className="field">
            <Text>原密码</Text>
            <Input
              className="input"
              password
              value={oldPassword}
              onInput={(event) => setOldPassword(event.detail.value)}
            />
          </View>
          <View className="field">
            <Text>新密码</Text>
            <Input
              className="input"
              password
              value={newPassword}
              onInput={(event) => setNewPassword(event.detail.value)}
              placeholder="8 至 20 位，含字母与数字"
            />
          </View>
          <View className="field">
            <Text>确认新密码</Text>
            <Input
              className="input"
              password
              value={confirmPassword}
              onInput={(event) => setConfirmPassword(event.detail.value)}
            />
          </View>
          {passwordError && <View className="form-error">{passwordError}</View>}
          <Button
            className="btn btn-primary btn-block"
            disabled={passwordSaving}
            onClick={() => void handlePassword()}
          >
            {passwordSaving ? "修改中…" : "修改密码"}
          </Button>
        </View>
      </View>

      <Button
        className="btn btn-danger-outline btn-block m-logout-btn"
        onClick={() => void handleLogout()}
      >
        <Icon name="logout" size={16} />
        退出登录
      </Button>
    </MobileShell>
  );
}

export default function MePage() {
  return (
    <RequireAuth>
      <MeContent />
    </RequireAuth>
  );
}
