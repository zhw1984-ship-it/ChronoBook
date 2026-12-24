import { useEffect, useState } from "react";
import { View, Text, Input, Button } from "@tarojs/components";
import Taro, { useShareAppMessage, useShareTimeline } from "@tarojs/taro";
import { ApiError, authApi } from "../../api";
import { SHARE_IMAGE, SHARE_PATH, SHARE_TITLE } from "../../share";
import { useAuth } from "../../auth";

export default function ForgotPasswordPage() {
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
  const { user, loading } = useAuth();
  const [account, setAccount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!loading && user) {
      void Taro.reLaunch({ url: "/pages/home/index" });
    }
  }, [loading, user]);

  const handleSubmit = async () => {
    if (submitting) return;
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
    <View className="mobile-stage">
      <View className="mobile-shell auth-mobile-shell">
        <View className="mobile-auth-card">
          <Text className="t-h2">找回登录密码</Text>
          <Text className="t-p auth-subtitle">
            输入用户名或邮箱，系统将重置密码并发送至你的注册邮箱
          </Text>
          {message ? (
            <View className="form-stack">
              <View className="notice-banner auth-notice">
                <Text>{message}</Text>
              </View>
              <Text className="t-p">
                如果没有收到邮件，请检查垃圾邮件箱；仍无法登录可联系管理员重置密码。
              </Text>
              <Button
                className="btn btn-primary btn-block"
                onClick={() => void Taro.reLaunch({ url: "/pages/login/index" })}
              >
                返回登录
              </Button>
            </View>
          ) : (
            <View className="form-stack">
              <View className="field">
                <Text>用户名或邮箱</Text>
                <Input
                  className="input"
                  value={account}
                  onInput={(event) => setAccount(event.detail.value)}
                  placeholder="请输入注册时使用的用户名或邮箱"
                />
              </View>
              <Text className="t-p">
                提交后系统会立即重置你的密码，并将新密码发送至注册邮箱，原密码与已登录会话将失效。
              </Text>
              {error && <View className="form-error">{error}</View>}
              <Button
                className="btn btn-primary btn-block"
                disabled={submitting}
                onClick={() => void handleSubmit()}
              >
                {submitting ? "正在发送…" : "重置密码并发送邮件"}
              </Button>
              <Button
                className="btn btn-ghost btn-block"
                onClick={() => void Taro.navigateBack()}
              >
                返回登录
              </Button>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
