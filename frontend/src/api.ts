import type {
  AchievementSummary,
  AdminLedgerDetail,
  AdminLedgerUserList,
  AdminResetPasswordResult,
  AdminUserDetail,
  AdminUserList,
  AuthResponse,
  Category,
  Character,
  CharacterDeleteResult,
  DashboardOverview,
  PersonalStats,
  PluginImportCommitResult,
  PluginImportPreview,
  RaidInstance,
  DailyLedgerGroupList,
  RaidLedgerGroupList,
  RolePermissionMatrix,
  GoldHistoryResponse,
  LuckyQuota,
  NewsItem,
  NewsListResponse,
  NewsRefreshResponse,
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

function buildQuery(params?: QueryParams): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) search.append(key, String(item));
    } else {
      search.append(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : "";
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

const API_BASE_URL = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/v1`;

export function gearIconUrl(path?: string | null): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    ...init,
    headers,
  });
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();
  if (!response.ok) {
    throw new ApiError(response.status, extractDetail(data, "请求失败，请稍后重试"));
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

export const authApi = {
  me: () => request<User>("/auth/me"),
  login: (account: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ account, password }),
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
      body: JSON.stringify(payload),
    }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  updateProfile: (payload: { nickname?: string; email?: string }) =>
    request<User>("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: {
    old_password: string;
    new_password: string;
    confirm_password: string;
  }) =>
    request<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  forgotPassword: (account: string) =>
    request<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ account }),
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
      body: JSON.stringify(payload),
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
      body: JSON.stringify(payload),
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
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: { name?: string; enabled?: number }) =>
    request<Category>(`/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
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
      body: JSON.stringify(payload),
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
      body: JSON.stringify(payload),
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
      body: JSON.stringify(payload),
    }),
  remove: (id: number) =>
    request<{ message: string }>(`/transactions/${id}`, { method: "DELETE" }),
  setHidden: (id: number, hidden: number) =>
    request<Transaction>(`/transactions/${id}/hidden`, {
      method: "PATCH",
      body: JSON.stringify({ hidden }),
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

export interface AdminUsersQuery {
  keyword?: string;
  status?: number;
  role?: number;
  start_at?: string;
  end_at?: string;
  page?: number;
  page_size?: number;
}

export interface RaidInstancePayload {
  name?: string;
  type?: number;
  expansion?: string;
  sort_order?: number;
  enabled?: number;
  is_current?: number;
}

async function uploadFile<T>(path: string, file: File): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();
  if (!response.ok) {
    throw new ApiError(response.status, extractDetail(data, "上传失败，请稍后重试"));
  }
  return data as T;
}

export const adminApi = {
  permissions: () => request<RolePermissionMatrix>("/admin/permissions"),
  users: (params?: AdminUsersQuery) =>
    request<AdminUserList>(`/admin/users${buildQuery(params as QueryParams)}`),
  userDetail: (id: number) => request<AdminUserDetail>(`/admin/users/${id}`),
  updateRole: (id: number, role: number) =>
    request<AdminUserDetail>(`/admin/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  updateStatus: (id: number, status: number, reason?: string) =>
    request<AdminUserDetail>(`/admin/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason }),
    }),
  resetPassword: (id: number, newPassword?: string) =>
    request<AdminResetPasswordResult>(`/admin/users/${id}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ new_password: newPassword || null }),
    }),
  ledgers: (params?: { keyword?: string; page?: number; page_size?: number }) =>
    request<AdminLedgerUserList>(`/admin/ledgers${buildQuery(params as QueryParams)}`),
  ledgerDetail: (userId: number, params?: { page?: number; page_size?: number }) =>
    request<AdminLedgerDetail>(
      `/admin/ledgers/${userId}${buildQuery(params as QueryParams)}`,
    ),
  raidInstances: () => request<RaidInstance[]>("/admin/raid-instances"),
  createRaidInstance: (payload: RaidInstancePayload) =>
    request<RaidInstance>("/admin/raid-instances", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateRaidInstance: (id: number, payload: RaidInstancePayload) =>
    request<RaidInstance>(`/admin/raid-instances/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  uploadRaidImage: (id: number, file: File) =>
    uploadFile<RaidInstance>(`/admin/raid-instances/${id}/image`, file),
  deleteRaidImage: (id: number) =>
    request<RaidInstance>(`/admin/raid-instances/${id}/image`, {
      method: "DELETE",
    }),
  categories: (params?: { type?: number }) =>
    request<Category[]>(`/admin/categories${buildQuery(params)}`),
  createCategory: (payload: { type: number; name: string }) =>
    request<Category>("/admin/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCategory: (id: number, payload: { name?: string; enabled?: number }) =>
    request<Category>(`/admin/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: number) =>
    request<{ message: string }>(`/admin/categories/${id}`, { method: "DELETE" }),
};

export const newsApi = {
  list: () => request<NewsListResponse>("/news"),
  goldHistory: (market: string, days = 30) =>
    request<GoldHistoryResponse>(`/news/gold-history?market=${encodeURIComponent(market)}&days=${days}`),
  banners: () => request<NewsItem[]>("/news/banners"),
  refresh: () => request<NewsRefreshResponse>("/news/refresh", { method: "POST" }),
  updateDisplay: (id: number, payload: { is_pinned?: number; is_banner?: number }) =>
    request<NewsItem>(`/news/${id}/display`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};

export const luckyApi = {
  getQuota: () => request<LuckyQuota>("/lucky/quota", { cache: "no-store" }),
  draw: () => request<LuckyQuota>("/lucky/draw", { method: "POST" }),
};

export interface PluginImportPayload {
  payload: string | Record<string, unknown>;
  create_missing_characters: boolean;
}

export const pluginImportApi = {
  preview: (payload: PluginImportPayload) =>
    request<PluginImportPreview>("/plugin-imports/preview", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  commit: (payload: PluginImportPayload) =>
    request<PluginImportCommitResult>("/plugin-imports/commit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
