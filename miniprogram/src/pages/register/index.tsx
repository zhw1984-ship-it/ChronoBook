import { useEffect, useState } from "react";
import { View, Text, Input, Image, Button } from "@tarojs/components";
import Taro, { useShareAppMessage, useShareTimeline } from "@tarojs/taro";
import { ApiError, authApi } from "../../api";
import { SHARE_IMAGE, SHARE_PATH, SHARE_TITLE } from "../../share";
import { useAuth, useToast } from "../../auth";
import bookPng from "../../assets/book.png";

export default function RegisterPage() {
  useShareAppMessage(() => ({
    title: SHARE_TITLE,
    path: SHARE_PATH,
    imageUrl: SHARE_IMAGE,
  }));
  useShareTimeline(() => ({
    title: SHARE_TITLE,
    query: "",
    imageUrl: SHARE_IMAGE,
  }));
  const { user, loading, loginUser } = useAuth();
  const { showToast } = useToast();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) {
      void Taro.reLaunch({ url: "/pages/home/index" });
    }
  }, [loading, user]);

  const handleSubmit = async () => {
    if (submitting) return;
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
      if (!result.token) {
        setError("后端服务尚未更新：注册未返回令牌，请更新并重启后端服务");
        return;
      }
      loginUser(result.user, result.token);
      showToast("注册成功，先创建你的第一个游戏角色吧", "success");
      void Taro.reLaunch({ url: "/pages/characters/index" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "注册失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className="mobile-stage">
      <View className="mobile-shell auth-mobile-shell">
        <View className="mobile-auth-brand">
          <Image src={bookPng} mode="aspectFit" className="mobile-auth-book" />
          <View>
            <View className="mobile-auth-title">时光手帐</View>
            <View className="mobile-auth-sub">魔兽世界时光服 · 打团收支手帐</View>
          </View>
        </View>
        <View className="mobile-auth-card">
          <Text className="t-h2">创建你的手帐账号</Text>
          <Text className="t-p auth-subtitle">加入时光手帐，开启清晰打团记账</Text>
          <View className="form-stack">
            <View className="field">
              <Text>用户名</Text>
              <Input
                className="input"
                value={username}
                onInput={(event) => setUsername(event.detail.value)}
                placeholder="4 至 20 位字母、数字或下划线"
              />
            </View>
            <View className="field">
              <Text>邮箱</Text>
              <Input
                className="input"
                value={email}
                onInput={(event) => setEmail(event.detail.value)}
                placeholder="用于找回账号与登录"
              />
            </View>
            <View className="form-row-2">
              <View className="field">
                <Text>密码</Text>
                <Input
                  className="input"
                  password
                  value={password}
                  onInput={(event) => setPassword(event.detail.value)}
                  placeholder="8 至 20 位，含字母与数字"
                />
              </View>
              <View className="field">
                <Text>确认密码</Text>
                <Input
                  className="input"
                  password
                  value={confirmPassword}
                  onInput={(event) => setConfirmPassword(event.detail.value)}
                  placeholder="再次输入密码"
                />
              </View>
            </View>
            <View className="checkbox-row" onClick={() => setAgreed((prev) => !prev)}>
              <View className={`cb-check ${agreed ? "checked" : ""}`}>
                {agreed && <Text>✓</Text>}
              </View>
              <View className="legal-agree-text">
                <Text>我已阅读并同意</Text>
                <Text
                  className="legal-inline-link"
                  onClick={(event) => {
                    event.stopPropagation();
                    void Taro.navigateTo({ url: "/pages/terms/index" });
                  }}
                >
                  《用户协议》
                </Text>
                <Text>与</Text>
                <Text
                  className="legal-inline-link"
                  onClick={(event) => {
                    event.stopPropagation();
                    void Taro.navigateTo({ url: "/pages/privacy/index" });
                  }}
                >
                  《隐私政策》
                </Text>
                <Text>，仅用于个人打团记账</Text>
              </View>
            </View>
            {error && <View className="form-error">{error}</View>}
            <Button
              className="btn btn-primary btn-block"
              disabled={submitting}
              onClick={() => void handleSubmit()}
            >
              {submitting ? "正在创建…" : "注册并进入手帐"}
            </Button>
          </View>
          <View className="mobile-auth-footer">
            <Text>已有账号？</Text>
            <Text
              className="t-link"
              onClick={() => void Taro.navigateBack({ fail: () => Taro.reLaunch({ url: "/pages/login/index" }) })}
            >
              返回登录
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
