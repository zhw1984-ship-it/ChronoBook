import Taro from "@tarojs/taro";
import type {
  AchievementSummary,
  AuthResponse,
  Category,
  Character,
  CharacterDeleteResult,
  DashboardOverview,
  PersonalStats,
  RaidInstance,
  DailyLedgerGroupList,
  GoldHistoryResponse,
  NewsItem,
  NewsListResponse,
  NewsRefreshResponse,
  RaidLedgerGroupList,
  Transaction,
  TransactionBatchResponse,
  TransactionList,
  User,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type QueryValue = string | number | boolean | null | undefined | Array<string | number>;
type QueryParams = Record<string, QueryValue>;

export const API_BASE_URL = process.env.TARO_APP_API_BASE || "http://127.0.0.1:8000/api/v1";

export function apiAssetUrl(path?: string | null): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, "");
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

const TOKEN_KEY = "cb_token";

export function getToken(): string {
  try {
    return Taro.getStorageSync(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setToken(token: string): void {
  Taro.setStorageSync(TOKEN_KEY, token);
}

export function clearToken(): void {
  Taro.removeStorageSync(TOKEN_KEY);
}

function buildQuery(params?: QueryParams): string {
  if (!params) return "";
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(item))}`);
      }
    } else {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return pairs.length > 0 ? `?${pairs.join("&")}` : "";
}

function extractDetail(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object" || !("detail" in data)) return fallback;
  const detail = (data as { detail: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (item && typeof item === "object" && "msg" in item) {
          return String((item as { msg: unknown }).msg).replace(/^Value error,\s*/, "");
        }
        return String(item);
      })
      .join("；");
  }
  return fallback;
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function request<T>(
  path: string,
  init?: { method?: Method; body?: unknown },
): Promise<T> {
  const token = getToken();
  const header: Record<string, string> = {
    "content-type": "application/json",
  };
  if (token) {
    header.Authorization = `Bearer ${token}`;
  }
  let response: Taro.request.SuccessCallbackResult<unknown>;
  try {
    response = await Taro.request({
      url: `${API_BASE_URL}${path}`,
      method: init?.method ?? "GET",
      data: init?.body,
      header,
    });
  } catch (error) {
    const errMsg =
      (error as { errMsg?: string } | null)?.errMsg ||
      (error as Error | null)?.message ||
      "未知网络错误";
    throw new ApiError(0, `网络请求失败：${errMsg}`);
  }
  if (response.statusCode === 204) return undefined as T;
  const data = response.data;
  if (response.statusCode < 200 || response.statusCode >= 300) {
    if (response.statusCode === 401) {
      clearToken();
    }
    throw new ApiError(response.statusCode, extractDetail(data, "请求失败，请稍后重试"));
  }
  return data as T;
}

export interface TransactionQuery {
  start_at?: string;
  end_at?: string;
  type?: number;
  category_ids?: number[];
  character_ids?: number[];
  raid_instance_ids?: number[];
  raid_instance_none?: boolean;
  sources?: number[];
  keyword?: string;
  include_hidden?: boolean;
  page?: number;
  page_size?: number;
}

export interface StatsQuery {
  start_at?: string;
  end_at?: string;
  character_ids?: number[];
  raid_instance_ids?: number[];
  category_ids?: number[];
}

export interface WechatLoginResult {
  need_bind?: boolean;
  bind_token?: string | null;
  user?: User;
  expires_at?: string;
  token?: string | null;
}

export const authApi = {
  me: () => request<User>("/auth/me"),
  login: (account: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: { account, password },
    }),
  wechatLogin: (code: string) =>
    request<WechatLoginResult>("/auth/wechat-login", {
      method: "POST",
      body: { code },
    }),
  wechatBind: (bind_token: string, account: string, password: string) =>
    request<AuthResponse>("/auth/wechat-bind", {
      method: "POST",
      body: { bind_token, account, password },
    }),
  register: (payload: {
    username: string;
    email: string;
    password: string;
    confirm_password: string;
    agreed_terms: boolean;
  }) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: payload,
    }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  updateProfile: (payload: { nickname?: string; email?: string }) =>
    request<User>("/auth/me", {
      method: "PATCH",
      body: payload,
    }),
  changePassword: (payload: {
    old_password: string;
    new_password: string;
    confirm_password: string;
  }) =>
    request<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: payload,
    }),
  forgotPassword: (account: string) =>
    request<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      body: { account },
    }),
};

export const charactersApi = {
  list: () => request<Character[]>("/characters"),
  create: (payload: {
    name: string;
    server: string;
    faction: number;
    class_name: string;
    spec?: string | null;
    note?: string | null;
  }) =>
    request<Character>("/characters", {
      method: "POST",
      body: payload,
    }),
  update: (
    id: number,
    payload: {
      name?: string;
      server?: string;
      faction?: number;
      class_name?: string;
      spec?: string | null;
      note?: string | null;
    },
  ) =>
    request<Character>(`/characters/${id}`, {
      method: "PATCH",
      body: payload,
    }),
  remove: (id: number) =>
    request<CharacterDeleteResult>(`/characters/${id}`, { method: "DELETE" }),
  setDefault: (id: number) =>
    request<Character>(`/characters/${id}/default`, { method: "POST" }),
};

export const categoriesApi = {
  list: (params?: { type?: number; include_disabled?: boolean }) =>
    request<Category[]>(`/categories${buildQuery(params)}`),
  create: (payload: { type: number; name: string }) =>
    request<Category>("/categories", {
      method: "POST",
      body: payload,
    }),
  update: (id: number, payload: { name?: string; enabled?: number }) =>
    request<Category>(`/categories/${id}`, {
      method: "PATCH",
      body: payload,
    }),
  remove: (id: number) =>
    request<{ message: string }>(`/categories/${id}`, { method: "DELETE" }),
};

export const transactionsApi = {
  list: (params?: TransactionQuery) =>
    request<TransactionList>(`/transactions${buildQuery(params as QueryParams)}`),
  raidGroups: (params?: { start_at?: string; end_at?: string; tz_offset_minutes?: number }) =>
    request<RaidLedgerGroupList>(`/transactions/raid-groups${buildQuery(params)}`),
  dailyGroups: (params?: { start_at?: string; end_at?: string; tz_offset_minutes?: number }) =>
    request<DailyLedgerGroupList>(`/transactions/daily-groups${buildQuery(params)}`),
  get: (id: number) => request<Transaction>(`/transactions/${id}`),
  create: (payload: {
    type: number;
    amount_copper: number;
    category_id: number;
    character_id?: number | null;
    raid_instance_id?: number | null;
    raid_session_id?: number | null;
    occurred_at: string;
    note?: string | null;
    item_name?: string | null;
  }) =>
    request<Transaction>("/transactions", {
      method: "POST",
      body: payload,
    }),
  createBatch: (payload: {
    items: Array<{
      type: number;
      amount_copper: number;
      category_id: number;
      character_id?: number | null;
      raid_instance_id?: number | null;
      raid_session_id?: number | null;
      occurred_at: string;
      note?: string | null;
      item_name?: string | null;
    }>;
  }) =>
    request<TransactionBatchResponse>("/transactions/batch", {
      method: "POST",
      body: payload,
    }),
  update: (
    id: number,
    payload: {
      type?: number;
      amount_copper?: number;
      category_id?: number;
      character_id?: number | null;
      raid_instance_id?: number | null;
      raid_session_id?: number | null;
      occurred_at?: string;
      note?: string | null;
      item_name?: string | null;
      expected_updated_at?: string;
    },
  ) =>
    request<Transaction>(`/transactions/${id}`, {
      method: "PATCH",
      body: payload,
    }),
  remove: (id: number) =>
    request<{ message: string }>(`/transactions/${id}`, { method: "DELETE" }),
  setHidden: (id: number, hidden: number) =>
    request<Transaction>(`/transactions/${id}/hidden`, {
      method: "PATCH",
      body: { hidden },
    }),
};

export const dashboardApi = {
  overview: () => request<DashboardOverview>("/dashboard/overview"),
};

export const statsApi = {
  personal: (params?: StatsQuery) =>
    request<PersonalStats>(`/stats/personal${buildQuery(params as QueryParams)}`),
};

export const raidInstancesApi = {
  list: (params?: { type?: number; expansion?: string }) =>
    request<RaidInstance[]>(`/raid-instances${buildQuery(params)}`),
};

export const achievementsApi = {
  me: () => request<AchievementSummary>("/achievements/me"),
};

export const newsApi = {
  list: () => request<NewsListResponse>("/news"),
  goldHistory: (market: string, days = 30) =>
    request<GoldHistoryResponse>(
      `/news/gold-history?market=${encodeURIComponent(market)}&days=${days}`,
    ),
  get: (id: number) => request<NewsItem>(`/news/${id}`),
  banners: () => request<NewsItem[]>("/news/banners"),
  refresh: () => request<NewsRefreshResponse>("/news/refresh", { method: "POST" }),
  updateDisplay: (id: number, payload: { is_pinned?: number; is_banner?: number }) =>
    request<NewsItem>(`/news/${id}/display`, {
      method: "PATCH",
      body: payload,
    }),
};
