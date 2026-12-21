import type { RangeValue } from "./types";

export const GAME_CLASSES = [
  "战士",
  "圣骑士",
  "猎人",
  "潜行者",
  "牧师",
  "死亡骑士",
  "萨满祭司",
  "法师",
  "术士",
  "德鲁伊",
];

export const FACTIONS: Record<number, string> = {
  1: "联盟",
  2: "部落",
};

export const CLASS_COLORS: Record<string, string> = {
  战士: "#c79c6e",
  圣骑士: "#f58cba",
  猎人: "#abd473",
  潜行者: "#fff569",
  牧师: "#ffffff",
  死亡骑士: "#c41f3b",
  萨满祭司: "#0070de",
  法师: "#69ccf0",
  术士: "#9482c9",
  德鲁伊: "#ff7d0a",
};

export const CLASS_ICON_SLUGS: Record<string, string> = {
  战士: "warrior",
  圣骑士: "paladin",
  猎人: "hunter",
  潜行者: "rogue",
  牧师: "priest",
  死亡骑士: "deathknight",
  萨满祭司: "shaman",
  法师: "mage",
  术士: "warlock",
  德鲁伊: "druid",
};

export const MAX_AMOUNT_COPPER = 99_999_999_999;

export interface CopperParts {
  gold: number;
  silver: number;
  copper: number;
}

export function splitCopper(value: number): CopperParts {
  const safe = Math.max(0, Math.trunc(value));
  return {
    gold: Math.floor(safe / 10000),
    silver: Math.floor((safe % 10000) / 100),
    copper: safe % 100,
  };
}

export function combineCopper(gold: number, silver: number, copper: number): number {
  return gold * 10000 + silver * 100 + copper;
}

export function formatMoney(value: number): string {
  const parts = splitCopper(Math.abs(value));
  const segments: string[] = [];
  if (parts.gold > 0) segments.push(`${parts.gold}金`);
  if (parts.silver > 0 || (parts.gold > 0 && parts.copper > 0)) {
    segments.push(`${parts.silver}银`);
  }
  if (parts.copper > 0 || segments.length === 0) {
    segments.push(`${parts.copper}铜`);
  }
  return segments.join(" ");
}

export function formatSignedMoney(value: number, type: number): string {
  const sign = type === 1 ? "+" : "-";
  return `${sign}${formatMoney(value)}`;
}

export function formatGold(value: number): string {
  return `${Math.floor(Math.abs(value) / 10000)}金`;
}

export function formatSignedGold(value: number, type: number): string {
  const sign = type === 1 ? "+" : "-";
  return `${sign}${formatGold(value)}`;
}

export function parseUtc(value: string): Date {
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(value)) {
    const zoned = new Date(value);
    if (!Number.isNaN(zoned.getTime())) return zoned;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!match) return new Date(value);
  return new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6] ?? 0),
    ),
  );
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatDateTime(value: string): string {
  const date = parseUtc(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function formatDate(value: string): string {
  const date = parseUtc(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toLocalInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localInputFromUtc(value: string): string {
  return toLocalInputValue(parseUtc(value));
}

export function localInputToIso(value: string): string {
  const [datePart, timePart = "00:00"] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const local = new Date(year, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0, 0);
  return local.toISOString();
}

export function getCurrentCdRange(): { start_at: string; end_at: string } {
  const now = new Date();
  const daysSinceThursday = (now.getDay() - 4 + 7) % 7;
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysSinceThursday,
    0,
    0,
    0,
    0,
  );
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 6,
    23,
    59,
    59,
    999,
  );
  return { start_at: start.toISOString(), end_at: end.toISOString() };
}

export function localDayRangeIso(dateStr: string): { start_at: string; end_at: string } {
  const [year, month, day] = dateStr.split("-").map(Number);
  const start = new Date(year, (month || 1) - 1, day || 1, 0, 0, 0, 0);
  const end = new Date(year, (month || 1) - 1, day || 1, 23, 59, 59, 999);
  return { start_at: start.toISOString(), end_at: end.toISOString() };
}

export function formatRaidDate(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);
  const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][date.getDay()];
  return `${month || 0}月${day || 0}日 ${week ?? ""}`.trim();
}

export function formatTimeSpan(start: string, end: string): string {
  const startDate = parseUtc(start);
  if (Number.isNaN(startDate.getTime())) return "";
  const startText = `${pad(startDate.getHours())}:${pad(startDate.getMinutes())}`;
  const endDate = parseUtc(end);
  if (Number.isNaN(endDate.getTime())) return startText;
  const endText = `${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`;
  return startText === endText ? startText : `${startText}-${endText}`;
}

export type RangePreset = "week" | "month" | "last_month" | "last30" | "all" | "custom";

export function makeRangeValue(preset: RangePreset = "month"): RangeValue {
  return { preset, startDate: "", endDate: "" };
}

function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function rangeToQuery(range: RangeValue): { start_at?: string; end_at?: string } {
  const now = new Date();
  if (range.preset === "all") return {};
  if (range.preset === "custom") {
    if (!range.startDate && !range.endDate) return {};
    const start = range.startDate
      ? localInputToIso(`${range.startDate}T00:00`)
      : undefined;
    const end = range.endDate ? localInputToIso(`${range.endDate}T23:59`) : undefined;
    return {
      start_at: start,
      end_at: end,
    };
  }
  let start: Date;
  let end: Date;
  if (range.preset === "week") {
    const day = now.getDay() === 0 ? 7 : now.getDay();
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1, 0, 0, 0);
    end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
  } else if (range.preset === "month") {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (range.preset === "last_month") {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  } else {
    end = new Date(now);
    end.setHours(23, 59, 59, 999);
    start = new Date(now);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  }
  return { start_at: start.toISOString(), end_at: end.toISOString() };
}

export function defaultStatsRange(): RangeValue {
  const now = new Date();
  return {
    preset: "custom",
    startDate: toDateInput(new Date(now.getFullYear(), now.getMonth(), 1)),
    endDate: toDateInput(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

export const RANGE_PRESET_LABELS: Record<RangePreset, string> = {
  week: "本周",
  month: "本月",
  last_month: "上月",
  last30: "近 30 天",
  all: "全部",
  custom: "自定义",
};

export function factionLabel(faction: number): string {
  return FACTIONS[faction] ?? "未知";
}

// 供 UI 图标使用的字符符号
export const ICON_GLYPHS: Record<string, string> = {
  book: "账",
  plus: "+",
  users: "角",
  chart: "统",
  user: "我",
  folder: "夹",
  logout: "退",
  switch: "换",
  back: "‹",
  search: "搜",
  calendar: "历",
  edit: "编",
  trash: "删",
  close: "×",
  eye: "显",
  eyeOff: "隐",
  trophy: "奖",
};
