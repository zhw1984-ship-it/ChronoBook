import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { View, Text, Image } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { ApiError, authApi, clearToken, getToken, setToken } from "./api";
import type { User } from "./types";
import bookPng from "./assets/book.png";

export type ToastKind = "success" | "error" | "info";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  loginUser: (user: User, token?: string | null) => void;
  logoutUser: () => Promise<void>;
  setUser: (user: User | null) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const current = await authApi.me();
      setUser(current);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const loginUser = useCallback((nextUser: User, token?: string | null) => {
    if (token) setToken(token);
    setUser(nextUser);
  }, []);

  const logoutUser = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // 会话可能已失效，仍然清理本地状态
    }
    clearToken();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, loginUser, logoutUser, setUser, refreshUser }),
    [user, loading, loginUser, logoutUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      void Taro.reLaunch({ url: "/pages/login/index" });
    }
  }, [loading, user]);

  if (loading) {
    return (
      <View className="boot-screen">
        <Image src={bookPng} mode="aspectFit" className="boot-book" />
        <Text>正在翻开手帐…</Text>
      </View>
    );
  }
  if (!user) return null;
  return <>{children}</>;
}

export function useToast() {
  const showToast = useCallback((message: string, kind: ToastKind = "info") => {
    if (kind === "error" && message.length > 12) {
      void Taro.showModal({ title: "提示", content: message, showCancel: false });
      return;
    }
    void Taro.showToast({
      title: message,
      icon: kind === "success" ? "success" : "none",
      duration: kind === "error" ? 3000 : 2200,
    });
  }, []);
  return { showToast };
}
