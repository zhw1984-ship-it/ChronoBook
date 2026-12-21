import type { PersonalStats, Transaction } from "./types";
import { formatDate, formatMoney, formatSignedMoney } from "./utils";

export const POSTER_WIDTH = 750;
export const POSTER_EXPORT_SCALE = 2;

const FONT_FAMILY =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

const CONTENT_X = 48;
const CONTENT_WIDTH = POSTER_WIDTH - 96;
const CONTENT_TOP = 596;
const PANEL_GAP = 28;

export interface PosterRow {
  label: string;
  amountText: string;
  type: number;
}

export interface PosterBarItem {
  name: string;
  amountText: string;
  percent: number;
}

export interface PosterRankItem {
  name: string;
  amountText: string;
  positive: boolean;
}

export interface PosterInstanceRow {
  name: string;
  incomeText: string;
  expenseText: string;
  countText: string;
}

export interface PosterRemark {
  topItem?: string;
  tag?: string;
}

export interface PosterData {
  layout: "ledger" | "stats";
  eyebrow: string;
  title: string;
  subtitle: string;
  netLabel: string;
  netText: string;
  netPositive: boolean;
  incomeText: string;
  expenseText: string;
  sectionTitle: string;
  sectionRight: string;
  rows?: PosterRow[];
  bars?: PosterBarItem[];
  characterRanks?: PosterRankItem[];
  instances?: PosterInstanceRow[];
  remark?: PosterRemark;
}

export interface LedgerPosterInput {
  eyebrow: string;
  title: string;
  subtitle: string;
  income: number;
  expense: number;
  items: Transaction[];
  remark?: PosterRemark;
}

export interface StatsPosterOptions {
  eyebrow: string;
  title: string;
  subtitle: string;
}

function signedMoney(value: number): string {
  return `${value >= 0 ? "+" : "-"}${formatMoney(Math.abs(value))}`;
}

export function buildLedgerPosterData(input: LedgerPosterInput): PosterData {
  const net = input.income - input.expense;
  const sorted = [...input.items].sort((a, b) => b.amount_copper - a.amount_copper);
  const rows = sorted.slice(0, 7).map((tx) => ({
    label: tx.item_name ? `${tx.category_name} · ${tx.item_name}` : tx.category_name,
    amountText: formatSignedMoney(tx.amount_copper, tx.type),
    type: tx.type,
  }));
  return {
    layout: "ledger",
    eyebrow: input.eyebrow,
    title: input.title,
    subtitle: input.subtitle,
    netLabel: "净收益",
    netText: signedMoney(net),
    netPositive: net >= 0,
    incomeText: `+${formatMoney(input.income)}`,
    expenseText: `-${formatMoney(input.expense)}`,
    sectionTitle: "收支明细",
    sectionRight:
      sorted.length > 7 ? `共 ${input.items.length} 笔 · 展示前 7 笔` : `共 ${input.items.length} 笔`,
    rows,
    remark: input.remark,
  };
}

export function buildStatsPosterData(
  stats: PersonalStats,
  options: StatsPosterOptions,
): PosterData {
  const bars = stats.expense_category_share.slice(0, 5).map((item) => ({
    name: item.category_name,
    amountText: formatMoney(item.amount_copper),
    percent: item.percentage,
  }));
  const characterRanks = stats.character_ranking.map((item) => ({
    name: item.character_name,
    amountText: signedMoney(item.net_copper),
    positive: item.net_copper >= 0,
  }));
  const instances = stats.raid_instance_ranking.slice(0, 12).map((item) => ({
    name: item.raid_instance_name,
    incomeText: `+${formatMoney(item.income_copper)}`,
    expenseText: `-${formatMoney(item.expense_copper)}`,
    countText: `共 ${item.transaction_count} 笔`,
  }));
  const net = stats.net_income_copper;
  return {
    layout: "stats",
    eyebrow: options.eyebrow,
    title: options.title,
    subtitle: options.subtitle,
    netLabel: "净收益",
    netText: signedMoney(net),
    netPositive: net >= 0,
    incomeText: `+${formatMoney(stats.total_income_copper)}`,
    expenseText: `-${formatMoney(stats.total_expense_copper)}`,
    sectionTitle: "支出分类占比",
    sectionRight: `合计 ${formatMoney(stats.total_expense_copper)}`,
    bars,
    characterRanks,
    instances,
  };
}

function barsPanelHeight(data: PosterData): number {
  const count = Math.max((data.bars ?? []).slice(0, 5).length, 1);
  return 112 + count * 46 + 24;
}

function instancesPanelHeight(data: PosterData): number {
  const count = Math.max((data.instances ?? []).slice(0, 12).length, 1);
  return 112 + count * 62 + 24;
}

function ranksPanelHeight(data: PosterData): number {
  const count = Math.max((data.characterRanks ?? []).length, 1);
  return 96 + count * 46 + 24;
}

function ledgerPanelHeight(data: PosterData): number {
  const count = Math.max((data.rows ?? []).slice(0, 7).length, 1);
  return 124 + count * 54 + 24;
}

function remarkPanelHeight(data: PosterData): number {
  const remark = data.remark;
  const hasItem = Boolean(remark?.topItem);
  const hasTag = Boolean(remark?.tag);
  if (!hasItem && !hasTag) return 0;
  if (hasItem && hasTag) return 206;
  if (hasItem) return 142;
  return 114;
}

function contentStartY(data: PosterData): number {
  const remarkHeight = remarkPanelHeight(data);
  return CONTENT_TOP + (remarkHeight > 0 ? remarkHeight + PANEL_GAP : 0);
}

export function getPosterHeight(data: PosterData): number {
  let y = contentStartY(data);
  if (data.layout === "stats") {
    y += barsPanelHeight(data) + PANEL_GAP;
    y += instancesPanelHeight(data) + PANEL_GAP;
    y += ranksPanelHeight(data);
  } else {
    y += ledgerPanelHeight(data);
  }
  return y + 106;
}

function setFont(
  ctx: CanvasRenderingContext2D,
  size: number,
  weight: number = 400,
): void {
  ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = `${text.slice(0, mid)}…`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low > 0 ? `${text.slice(0, low)}…` : "…";
}

interface DrawTextOptions {
  size: number;
  weight?: number;
  color: string;
  align?: CanvasTextAlign;
  maxWidth?: number;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: DrawTextOptions,
): void {
  setFont(ctx, options.size, options.weight ?? 400);
  ctx.fillStyle = options.color;
  ctx.textAlign = options.align ?? "left";
  ctx.textBaseline = "alphabetic";
  const content = options.maxWidth ? fitText(ctx, text, options.maxWidth) : text;
  ctx.fillText(content, x, y);
}

function drawAutoText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: number,
  color: string,
  align: CanvasTextAlign,
): void {
  let size = startSize;
  setFont(ctx, size, weight);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    setFont(ctx, size, weight);
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(fitText(ctx, text, maxWidth), x, y);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  roundRectPath(ctx, x, y, width, height, 26);
  ctx.fillStyle = "#131416";
  ctx.fill();
  ctx.strokeStyle = "#26272b";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawBackground(ctx: CanvasRenderingContext2D, totalHeight: number): void {
  const w = POSTER_WIDTH;
  const h = totalHeight;
  ctx.fillStyle = "#0a0a0c";
  ctx.fillRect(0, 0, w, h);

  const goldGlow = ctx.createRadialGradient(650, 50, 20, 650, 50, 470);
  goldGlow.addColorStop(0, "rgba(240, 178, 58, 0.22)");
  goldGlow.addColorStop(0.55, "rgba(240, 178, 58, 0.06)");
  goldGlow.addColorStop(1, "rgba(240, 178, 58, 0)");
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, w, h);

  const blueGlow = ctx.createRadialGradient(60, h - 50, 20, 60, h - 50, 430);
  blueGlow.addColorStop(0, "rgba(61, 155, 255, 0.16)");
  blueGlow.addColorStop(0.6, "rgba(61, 155, 255, 0.04)");
  blueGlow.addColorStop(1, "rgba(61, 155, 255, 0)");
  ctx.fillStyle = blueGlow;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(240, 178, 58, 0.14)";
  ctx.beginPath();
  ctx.arc(700, 30, 170, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(700, 30, 230, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(61, 155, 255, 0.12)";
  ctx.beginPath();
  ctx.arc(10, h + 10, 215, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  roundRectPath(ctx, 22, 22, w - 44, h - 44, 30);
  ctx.strokeStyle = "rgba(240, 178, 58, 0.22)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHeader(ctx: CanvasRenderingContext2D): void {
  const w = POSTER_WIDTH;
  const logoGradient = ctx.createLinearGradient(48, 52, 96, 100);
  logoGradient.addColorStop(0, "#f8c152");
  logoGradient.addColorStop(1, "#c3943f");
  roundRectPath(ctx, 48, 52, 48, 48, 13);
  ctx.fillStyle = logoGradient;
  ctx.fill();
  drawText(ctx, "时", 72, 88, {
    size: 28,
    weight: 700,
    color: "#17120a",
    align: "center",
  });
  drawText(ctx, "时光手帐", 114, 76, { size: 30, weight: 700, color: "#fff6e2" });
  drawText(ctx, "CHRONOBOOK", 114, 99, { size: 14, weight: 700, color: "#8f8261" });

  const pillText = "时光服 · 打团记账";
  setFont(ctx, 17, 700);
  const pillWidth = ctx.measureText(pillText).width + 34;
  const pillX = w - 48 - pillWidth;
  roundRectPath(ctx, pillX, 58, pillWidth, 36, 18);
  ctx.fillStyle = "rgba(240, 178, 58, 0.1)";
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 178, 58, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, pillText, pillX + pillWidth / 2, 83, {
    size: 17,
    weight: 700,
    color: "#f5c451",
    align: "center",
  });

  const divider = ctx.createLinearGradient(48, 0, w - 48, 0);
  divider.addColorStop(0, "rgba(240, 178, 58, 0.45)");
  divider.addColorStop(1, "rgba(240, 178, 58, 0)");
  ctx.fillStyle = divider;
  ctx.fillRect(48, 126, w - 96, 1.5);
}

function drawHero(ctx: CanvasRenderingContext2D, data: PosterData): void {
  const x = CONTENT_X;
  const y = 356;
  const width = CONTENT_WIDTH;
  const height = 206;
  const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(
    0,
    data.netPositive ? "rgba(240, 178, 58, 0.18)" : "rgba(255, 107, 107, 0.14)",
  );
  gradient.addColorStop(0.6, "rgba(20, 20, 24, 0.96)");
  gradient.addColorStop(1, "rgba(14, 14, 17, 0.98)");
  roundRectPath(ctx, x, y, width, height, 30);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = data.netPositive
    ? "rgba(240, 178, 58, 0.4)"
    : "rgba(255, 107, 107, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawText(ctx, data.netLabel, x + 40, y + 62, {
    size: 25,
    weight: 600,
    color: "#b9a97f",
  });
  drawAutoText(
    ctx,
    data.netText,
    x + 40,
    y + 166,
    392,
    76,
    38,
    700,
    data.netPositive ? "#ffd76e" : "#ff6b6b",
    "left",
  );

  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fillRect(x + 448, y + 38, 1.5, height - 76);

  const rightX = x + width - 40;
  drawText(ctx, "收入", rightX, y + 74, {
    size: 22,
    color: "#9a9da5",
    align: "right",
  });
  drawAutoText(ctx, data.incomeText, rightX, y + 110, 190, 31, 18, 700, "#f5c451", "right");
  drawText(ctx, "支出", rightX, y + 156, {
    size: 22,
    color: "#9a9da5",
    align: "right",
  });
  drawAutoText(ctx, data.expenseText, rightX, y + 192, 190, 31, 18, 700, "#ff6b6b", "right");
}

function drawPanelHeader(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  title: string,
  right: string,
): void {
  drawText(ctx, title, x + 36, y + 64, {
    size: 28,
    weight: 700,
    color: "#f5f5f6",
  });
  drawText(ctx, right, x + width - 36, y + 62, {
    size: 21,
    color: "#85888e",
    align: "right",
  });
}

function drawRemarkPanel(ctx: CanvasRenderingContext2D, data: PosterData, y: number): void {
  const remark = data.remark;
  if (!remark) return;
  const x = CONTENT_X;
  const width = CONTENT_WIDTH;
  const height = remarkPanelHeight(data);
  const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(0, "rgba(240, 178, 58, 0.17)");
  gradient.addColorStop(1, "rgba(18, 18, 21, 0.98)");
  roundRectPath(ctx, x, y, width, height, 26);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 178, 58, 0.36)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  roundRectPath(ctx, x + 24, y + 24, 6, height - 48, 3);
  ctx.fillStyle = "#f5c451";
  ctx.fill();

  let pillTop = y + 34;
  if (remark.topItem) {
    drawText(ctx, "本车最贵的一件", x + 50, y + 52, {
      size: 20,
      weight: 600,
      color: "#b9a97f",
    });
    drawText(ctx, remark.topItem, x + 50, y + 100, {
      size: 30,
      weight: 700,
      color: "#fff6e2",
      maxWidth: width - 84,
    });
    pillTop = y + 126;
  }
  if (remark.tag) {
    setFont(ctx, 24, 700);
    const pillWidth = Math.min(ctx.measureText(remark.tag).width + 48, width - 84);
    roundRectPath(ctx, x + 50, pillTop, pillWidth, 48, 24);
    ctx.fillStyle = "rgba(240, 178, 58, 0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 178, 58, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, remark.tag, x + 50 + 24, pillTop + 33, {
      size: 24,
      weight: 700,
      color: "#f5c451",
      maxWidth: pillWidth - 48,
    });
  }
}

function drawLedgerPanel(
  ctx: CanvasRenderingContext2D,
  data: PosterData,
  startY: number,
): number {
  const x = CONTENT_X;
  const y = startY;
  const width = CONTENT_WIDTH;
  const height = ledgerPanelHeight(data);
  drawPanel(ctx, x, y, width, height);
  drawPanelHeader(ctx, x, y, width, data.sectionTitle, data.sectionRight);

  const rows = (data.rows ?? []).slice(0, 7);
  if (rows.length === 0) {
    drawText(ctx, "暂无明细", POSTER_WIDTH / 2, y + 180, {
      size: 24,
      color: "#7c8088",
      align: "center",
    });
    return y + height;
  }
  const rowStart = y + 124;
  const rowHeight = 54;
  rows.forEach((row, index) => {
    const top = rowStart + index * rowHeight;
    const baseY = top + 34;
    ctx.beginPath();
    ctx.arc(x + 44, baseY - 9, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = row.type === 1 ? "#f5c451" : "#ff6b6b";
    ctx.fill();
    drawText(ctx, row.label, x + 66, baseY, {
      size: 25,
      color: "#e5e6e9",
      maxWidth: 402,
    });
    drawText(ctx, row.amountText, x + width - 36, baseY, {
      size: 25,
      weight: 700,
      color: row.type === 1 ? "#f5c451" : "#ff6b6b",
      align: "right",
    });
    if (index < rows.length - 1) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
      ctx.fillRect(x + 36, top + 48, width - 72, 1);
    }
  });
  return y + height;
}

function drawBarsPanel(ctx: CanvasRenderingContext2D, data: PosterData, y: number): number {
  const x = CONTENT_X;
  const width = CONTENT_WIDTH;
  const height = barsPanelHeight(data);
  drawPanel(ctx, x, y, width, height);
  drawPanelHeader(ctx, x, y, width, data.sectionTitle, data.sectionRight);

  const bars = (data.bars ?? []).slice(0, 5);
  if (bars.length === 0) {
    drawText(ctx, "本期暂无支出", POSTER_WIDTH / 2, y + 170, {
      size: 24,
      color: "#7c8088",
      align: "center",
    });
    return y + height;
  }
  const trackX = x + 36;
  const trackWidth = width - 72;
  bars.forEach((bar, index) => {
    const top = y + 112 + index * 46;
    drawText(ctx, bar.name, trackX, top + 16, {
      size: 23,
      weight: 600,
      color: "#d9dbe0",
      maxWidth: 340,
    });
    drawText(
      ctx,
      `${bar.amountText} · ${bar.percent.toFixed(1)}%`,
      x + width - 36,
      top + 16,
      { size: 20, color: "#a7abb3", align: "right" },
    );
    roundRectPath(ctx, trackX, top + 26, trackWidth, 7, 3.5);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fill();
    const ratio = Math.min(Math.max(bar.percent, 0), 100) / 100;
    const fillWidth = Math.max(8, trackWidth * ratio);
    roundRectPath(ctx, trackX, top + 26, fillWidth, 7, 3.5);
    const barGradient = ctx.createLinearGradient(trackX, 0, trackX + trackWidth, 0);
    barGradient.addColorStop(0, "#c79a45");
    barGradient.addColorStop(1, "#f8c152");
    ctx.fillStyle = barGradient;
    ctx.fill();
  });
  return y + height;
}

function drawInstancesPanel(
  ctx: CanvasRenderingContext2D,
  data: PosterData,
  y: number,
): number {
  const x = CONTENT_X;
  const width = CONTENT_WIDTH;
  const height = instancesPanelHeight(data);
  drawPanel(ctx, x, y, width, height);
  const instances = (data.instances ?? []).slice(0, 12);
  drawPanelHeader(ctx, x, y, width, "各副本收支", `共 ${instances.length} 个副本`);

  if (instances.length === 0) {
    drawText(ctx, "暂无副本收支数据", POSTER_WIDTH / 2, y + 170, {
      size: 24,
      color: "#7c8088",
      align: "center",
    });
    return y + height;
  }

  // 列标题
  drawText(ctx, "收入", x + width - 230, y + 92, {
    size: 18,
    color: "#7c8088",
    align: "right",
  });
  drawText(ctx, "支出", x + width - 36, y + 92, {
    size: 18,
    color: "#7c8088",
    align: "right",
  });

  instances.forEach((item, index) => {
    const top = y + 112 + index * 62;
    drawText(ctx, item.name, x + 36, top + 26, {
      size: 25,
      weight: 600,
      color: "#e9eaec",
      maxWidth: 300,
    });
    drawText(ctx, item.countText, x + 36, top + 50, {
      size: 18,
      color: "#7c8088",
    });
    drawAutoText(
      ctx,
      item.incomeText,
      x + width - 230,
      top + 28,
      182,
      23,
      16,
      700,
      "#f5c451",
      "right",
    );
    drawAutoText(
      ctx,
      item.expenseText,
      x + width - 36,
      top + 28,
      182,
      23,
      16,
      700,
      "#ff6b6b",
      "right",
    );
    if (index < instances.length - 1) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
      ctx.fillRect(x + 36, top + 57, width - 72, 1);
    }
  });
  return y + height;
}

function drawRanksPanel(ctx: CanvasRenderingContext2D, data: PosterData, y: number): number {
  const x = CONTENT_X;
  const width = CONTENT_WIDTH;
  const height = ranksPanelHeight(data);
  drawPanel(ctx, x, y, width, height);
  const items = data.characterRanks ?? [];
  drawPanelHeader(ctx, x, y, width, "全部角色收益", `共 ${items.length} 个角色`);

  if (items.length === 0) {
    drawText(ctx, "暂无角色数据", POSTER_WIDTH / 2, y + 150, {
      size: 24,
      color: "#7c8088",
      align: "center",
    });
    return y + height;
  }
  items.forEach((item, index) => {
    const baseY = y + 96 + index * 46 + 28;
    ctx.beginPath();
    ctx.arc(x + 54, baseY - 8, 15, 0, Math.PI * 2);
    ctx.fillStyle = index === 0 ? "#f5c451" : "rgba(245, 196, 81, 0.18)";
    ctx.fill();
    drawText(ctx, String(index + 1), x + 54, baseY - 2, {
      size: 18,
      weight: 700,
      color: index === 0 ? "#17120a" : "#f5c451",
      align: "center",
    });
    drawText(ctx, item.name, x + 84, baseY, {
      size: 24,
      color: "#e5e6e9",
      maxWidth: 380,
    });
    drawText(ctx, item.amountText, x + width - 36, baseY, {
      size: 24,
      weight: 700,
      color: item.positive ? "#f5c451" : "#ff6b6b",
      align: "right",
    });
  });
  return y + height;
}

function drawStatsPanels(
  ctx: CanvasRenderingContext2D,
  data: PosterData,
  startY: number,
): number {
  let y = startY;
  y = drawBarsPanel(ctx, data, y) + PANEL_GAP;
  y = drawInstancesPanel(ctx, data, y) + PANEL_GAP;
  y = drawRanksPanel(ctx, data, y);
  return y;
}

export function drawPoster(ctx: CanvasRenderingContext2D, data: PosterData): void {
  const totalHeight = getPosterHeight(data);
  ctx.save();
  drawBackground(ctx, totalHeight);
  drawHeader(ctx);

  drawText(ctx, data.eyebrow, 48, 186, {
    size: 22,
    weight: 700,
    color: "#f5c451",
  });
  drawText(ctx, data.title, 48, 264, {
    size: 58,
    weight: 700,
    color: "#ffffff",
    maxWidth: POSTER_WIDTH - 96,
  });
  drawText(ctx, data.subtitle, 48, 318, {
    size: 26,
    color: "#a7abb3",
    maxWidth: POSTER_WIDTH - 96,
  });

  drawHero(ctx, data);
  if (remarkPanelHeight(data) > 0) {
    drawRemarkPanel(ctx, data, CONTENT_TOP);
  }

  const startY = contentStartY(data);
  let contentBottom = startY;
  if (data.layout === "stats") {
    contentBottom = drawStatsPanels(ctx, data, startY);
  } else {
    contentBottom = drawLedgerPanel(ctx, data, startY);
  }

  drawText(ctx, "— 时光手帐 · 记录每一场团的荣耀与收获 —", POSTER_WIDTH / 2, contentBottom + 64, {
    size: 20,
    color: "#7c8088",
    align: "center",
  });
  ctx.restore();
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatPosterDateRange(startAt: string, endAt: string): string {
  return `${formatDate(startAt)} 至 ${formatDate(endAt)}`;
}

export function todayPosterStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours(),
  )}${pad(now.getMinutes())}`;
}
