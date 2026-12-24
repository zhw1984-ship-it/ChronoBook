import { useEffect, useState } from "react";
import { View, Text, Input, Image, Button } from "@tarojs/components";
import Taro, { useShareAppMessage, useShareTimeline } from "@tarojs/taro";
import { ApiError, authApi } from "../../api";
import { SHARE_IMAGE, SHARE_PATH, SHARE_TITLE } from "../../share";
import type { AuthResponse } from "../../types";
import { useAuth, useToast } from "../../auth";
import { Icon } from "../../components/ui";
import bookPng from "../../assets/book.png";

export default function LoginPage() {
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
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [bindToken, setBindToken] = useState("");

  useEffect(() => {
    if (!loading && user) {
      void Taro.reLaunch({ url: "/pages/home/index" });
    }
  }, [loading, user]);

  const finishLogin = (result: AuthResponse) => {
    if (!result.token) {
      setError("后端服务尚未更新：登录未返回令牌，请更新并重启后端服务");
      return;
    }
    loginUser(result.user, result.token);
    if (result.user.must_change_password === 1) {
      showToast("当前使用临时密码，请先修改密码", "info");
      void Taro.reLaunch({ url: "/pages/me/index" });
    } else {
      showToast(`欢迎回来，${result.user.nickname || result.user.username}`, "success");
      void Taro.reLaunch({ url: "/pages/home/index" });
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setError("");
    if (!account.trim() || !password) {
      setError("请输入用户名或邮箱与密码");
      return;
    }
    setSubmitting(true);
    try {
      const result = await authApi.login(account.trim(), password);
      finishLogin(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "登录失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleWechatLogin = async () => {
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const loginResult = await Taro.login();
      if (!loginResult.code) {
        setError("获取微信登录凭证失败，请稍后重试");
        return;
      }
      const result = await authApi.wechatLogin(loginResult.code);
      if (result.need_bind) {
        if (!result.bind_token) {
          setError("后端服务尚未更新：微信登录未返回绑定凭证");
          return;
        }
        setBindToken(result.bind_token);
        setError("");
        return;
      }
      finishLogin(result as AuthResponse);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "微信登录失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBind = async () => {
    if (submitting || !bindToken) return;
    setError("");
    if (!account.trim() || !password) {
      setError("首次微信登录需要输入现有手帐账号和密码完成绑定");
      return;
    }
    setSubmitting(true);
    try {
      const result = await authApi.wechatBind(bindToken, account.trim(), password);
      finishLogin(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "绑定失败，请稍后重试");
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
          <Text className="t-h2">登录时光手帐</Text>
          <Text className="t-p auth-subtitle">
            {bindToken ? "首次微信登录，请绑定现有手帐账号" : "继续记录你的每一次冒险"}
          </Text>
          <View className="form-stack">
            <View className="field">
              <Text>用户名或邮箱</Text>
              <Input
                className="input"
                value={account}
                onInput={(event) => setAccount(event.detail.value)}
                placeholder="请输入用户名或邮箱"
              />
            </View>
            <View className="field">
              <Text>密码</Text>
              <View className="input-with-btn">
                <Input
                  className="input"
                  password={!showPassword}
                  value={password}
                  onInput={(event) => setPassword(event.detail.value)}
                  placeholder="请输入密码"
                />
                <View className="input-inner-btn" onClick={() => setShowPassword((v) => !v)}>
                  <Icon name={showPassword ? "eyeOff" : "eye"} size={18} />
                </View>
              </View>
            </View>
            {!bindToken && (
              <View className="auth-inline-links">
                <Text
                  className="t-link"
                  onClick={() => void Taro.navigateTo({ url: "/pages/forgot-password/index" })}
                >
                  忘记密码？
                </Text>
              </View>
            )}
            {bindToken && (
              <Text className="t-p">
                绑定成功后，下次可直接使用微信一键登录。
              </Text>
            )}
            {error && <View className="form-error">{error}</View>}
            {bindToken ? (
              <>
                <Button
                  className="btn btn-primary btn-block"
                  disabled={submitting}
                  onClick={() => void handleBind()}
                >
                  {submitting ? "正在绑定…" : "绑定微信并登录"}
                </Button>
                <Button
                  className="btn btn-ghost btn-block"
                  disabled={submitting}
                  onClick={() => {
                    setBindToken("");
                    setError("");
                  }}
                >
                  返回普通登录
                </Button>
              </>
            ) : (
              <>
                <Button
                  className="btn btn-primary btn-block"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                >
                  {submitting ? "正在进入…" : "登录"}
                </Button>
                <Button
                  className="btn btn-ghost btn-block"
                  disabled={submitting}
                  onClick={() => void handleWechatLogin()}
                >
                  微信一键登录
                </Button>
              </>
            )}
          </View>
          <View className="mobile-auth-footer">
            <Text>还没有账号？</Text>
            <Text
              className="t-link"
              onClick={() => void Taro.navigateTo({ url: "/pages/register/index" })}
            >
              立即注册
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
