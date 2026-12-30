import Taro from "@tarojs/taro";
import { webAssetUrl } from "../api";
import { CLASS_ICON_SLUGS } from "../utils";
import type { Character } from "../types";
import type { LuckyDrawResult } from "./luckyDraw";

export const LUCKY_POSTER_WIDTH = 750;
export const LUCKY_POSTER_HEIGHT = 1096;
export const LUCKY_POSTER_EXPORT_SCALE = 2;

const FONT_FAMILY =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const SERIF_FAMILY = '"Songti SC", "STSong", "Noto Serif SC", serif';

const CONTENT_X = 44;
const CONTENT_WIDTH = LUCKY_POSTER_WIDTH - CONTENT_X * 2;
const GEAR_TOP = 340;
const FORTUNE_TOP = 680;
const FOOTER_TOP = 1046;

export interface LuckyPosterInput {
  character: Character;
  result: LuckyDrawResult;
}

export interface LuckyPosterAssets {
  gear: any | null;
  panda: any | null;
  classIcon: any | null;
}

function setFont(ctx: CanvasRenderingContext2D, size: number, weight: number, serif = false): void {
  ctx.font = `${weight} ${size}px ${serif ? SERIF_FAMILY : FONT_FAMILY}`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let content = text;
  while (content.length > 1 && ctx.measureText(`${content}…`).width > maxWidth) {
    content = content.slice(0, -1);
  }
  return `${content}…`;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    size: number;
    weight?: number;
    color: string;
    align?: CanvasTextAlign;
    maxWidth?: number;
    serif?: boolean;
  },
): void {
  setFont(ctx, options.size, options.weight ?? 400, options.serif);
  ctx.fillStyle = options.color;
  ctx.textAlign = options.align ?? "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(options.maxWidth ? fitText(ctx, text, options.maxWidth) : text, x, y);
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
): void {
  let size = startSize;
  setFont(ctx, size, weight);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    setFont(ctx, size, weight);
  }
  ctx.fillStyle = color;
  ctx.textAlign = "left";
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

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  size: number,
  weight: number,
  serif: boolean,
  maxLines: number,
): string[] {
  setFont(ctx, size, weight, serif);
  const lines: string[] = [];
  let current = "";
  for (const ch of Array.from(text)) {
    if (ch === "\n") {
      lines.push(current);
      current = "";
      continue;
    }
    const next = current + ch;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines.length > 0 ? lines : [""];
  const kept = lines.slice(0, maxLines);
  const rest = lines.slice(maxLines - 1).join("");
  kept[maxLines - 1] = fitText(ctx, rest, maxWidth);
  return kept;
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  image: any,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  if (!image || !image.width || !image.height) return;
  ctx.save();
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.clip();
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  ctx.drawImage(
    image,
    x + (width - drawWidth) / 2,
    y + (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D): void {
  const w = LUCKY_POSTER_WIDTH;
  const h = LUCKY_POSTER_HEIGHT;
  ctx.fillStyle = "#0a0a0c";
  ctx.fillRect(0, 0, w, h);

  const goldGlow = ctx.createRadialGradient(640, 70, 20, 640, 70, 460);
  goldGlow.addColorStop(0, "rgba(240, 178, 58, 0.24)");
  goldGlow.addColorStop(0.55, "rgba(240, 178, 58, 0.06)");
  goldGlow.addColorStop(1, "rgba(240, 178, 58, 0)");
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, w, h);

  const blueGlow = ctx.createRadialGradient(50, h - 80, 20, 50, h - 80, 420);
  blueGlow.addColorStop(0, "rgba(61, 155, 255, 0.16)");
  blueGlow.addColorStop(0.6, "rgba(61, 155, 255, 0.04)");
  blueGlow.addColorStop(1, "rgba(61, 155, 255, 0)");
  ctx.fillStyle = blueGlow;
  ctx.fillRect(0, 0, w, h);

  roundRectPath(ctx, 20, 20, w - 40, h - 40, 30);
  ctx.strokeStyle = "rgba(240, 178, 58, 0.24)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHeader(ctx: CanvasRenderingContext2D): void {
  const w = LUCKY_POSTER_WIDTH;
  const logoGradient = ctx.createLinearGradient(44, 48, 92, 96);
  logoGradient.addColorStop(0, "#f8c152");
  logoGradient.addColorStop(1, "#c3943f");
  roundRectPath(ctx, 44, 48, 48, 48, 13);
  ctx.fillStyle = logoGradient;
  ctx.fill();
  drawText(ctx, "时", 68, 84, { size: 28, weight: 700, color: "#17120a", align: "center" });
  drawText(ctx, "时光手帐", 110, 74, { size: 30, weight: 700, color: "#fff6e2" });
  drawText(ctx, "CHRONOBOOK", 110, 97, { size: 14, weight: 700, color: "#8f8261" });

  const pillText = "2027 · 游戏运抽签";
  setFont(ctx, 17, 700);
  const pillWidth = ctx.measureText(pillText).width + 34;
  const pillX = w - 44 - pillWidth;
  roundRectPath(ctx, pillX, 54, pillWidth, 36, 18);
  ctx.fillStyle = "rgba(240, 178, 58, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 178, 58, 0.44)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, pillText, pillX + pillWidth / 2, 79, {
    size: 17,
    weight: 700,
    color: "#f5c451",
    align: "center",
  });

  const divider = ctx.createLinearGradient(44, 0, w - 44, 0);
  divider.addColorStop(0, "rgba(240, 178, 58, 0.45)");
  divider.addColorStop(1, "rgba(240, 178, 58, 0)");
  ctx.fillStyle = divider;
  ctx.fillRect(44, 122, w - 88, 1.5);
}

function drawTitleArea(
  ctx: CanvasRenderingContext2D,
  input: LuckyPosterInput,
  assets: LuckyPosterAssets,
): void {
  const { character, result } = input;

  if (assets.panda) {
    drawImageCover(ctx, assets.panda, 566, 144, 140, 140, 22);
    ctx.save();
    roundRectPath(ctx, 566, 144, 140, 140, 22);
    ctx.strokeStyle = "rgba(245, 196, 81, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  setFont(ctx, 18, 800);
  const signWidth = Math.max(78, ctx.measureText(result.sign).width + 28);
  roundRectPath(ctx, 44, 144, signWidth, 32, 16);
  ctx.fillStyle = "rgba(240, 178, 58, 0.18)";
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 196, 81, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, result.sign, 44 + signWidth / 2, 167, {
    size: 18,
    weight: 800,
    color: "#f5c451",
    align: "center",
  });

  drawAutoText(ctx, "2027 年游戏运签", 44, 232, 500, 44, 30, 800, "#ffe9b0");
  drawText(ctx, "熊猫已替你烧完三炷香，签文如下", 44, 270, {
    size: 20,
    color: "#9ba0a8",
  });

  if (assets.classIcon) {
    drawImageCover(ctx, assets.classIcon, 44, 296, 36, 36, 9);
    ctx.save();
    roundRectPath(ctx, 44, 296, 36, 36, 9);
    ctx.strokeStyle = "rgba(245, 196, 81, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  const charText = `${character.name} · ${character.class_name} · ${character.server}`;
  drawText(ctx, charText, assets.classIcon ? 92 : 44, 322, {
    size: 21,
    weight: 600,
    color: "#e8d8b0",
    maxWidth: 500,
  });
}

function drawGearPanel(
  ctx: CanvasRenderingContext2D,
  input: LuckyPosterInput,
  assets: LuckyPosterAssets,
): void {
  const gear = input.result.gear;
  const legendary = gear.quality === "传说";
  const x = CONTENT_X;
  const y = GEAR_TOP;
  const width = CONTENT_WIDTH;
  const height = 316;

  const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(0, legendary ? "rgba(255, 128, 0, 0.22)" : "rgba(163, 53, 238, 0.18)");
  gradient.addColorStop(0.62, "rgba(20, 18, 24, 0.97)");
  gradient.addColorStop(1, "rgba(13, 14, 18, 0.98)");
  roundRectPath(ctx, x, y, width, height, 28);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = legendary ? "rgba(255, 128, 0, 0.58)" : "rgba(163, 53, 238, 0.46)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawText(ctx, "本命装备", x + 32, y + 46, { size: 20, weight: 600, color: "#a9adb5" });

  setFont(ctx, 17, 800);
  const qualityText = gear.quality;
  const qualityWidth = ctx.measureText(qualityText).width + 24;
  const qualityX = x + width - 32 - qualityWidth;
  roundRectPath(ctx, qualityX, y + 25, qualityWidth, 28, 7);
  ctx.fillStyle = legendary ? "rgba(255, 128, 0, 0.2)" : "rgba(163, 53, 238, 0.2)";
  ctx.fill();
  ctx.strokeStyle = legendary ? "rgba(255, 128, 0, 0.6)" : "rgba(163, 53, 238, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, qualityText, qualityX + qualityWidth / 2, y + 46, {
    size: 17,
    weight: 800,
    color: legendary ? "#ffb35c" : "#d7a8ff",
    align: "center",
  });

  const iconX = x + 32;
  const iconY = y + 66;
  const iconSize = 112;
  roundRectPath(ctx, iconX, iconY, iconSize, iconSize, 18);
  ctx.fillStyle = "rgba(8, 8, 12, 0.75)";
  ctx.fill();
  if (assets.gear) {
    drawImageCover(ctx, assets.gear, iconX + 4, iconY + 4, iconSize - 8, iconSize - 8, 14);
  } else {
    drawText(ctx, "装", iconX + iconSize / 2, iconY + 70, {
      size: 40,
      weight: 800,
      color: legendary ? "#ffb35c" : "#d7a8ff",
      align: "center",
    });
  }
  ctx.save();
  roundRectPath(ctx, iconX, iconY, iconSize, iconSize, 18);
  ctx.strokeStyle = legendary ? "rgba(255, 128, 0, 0.7)" : "rgba(163, 53, 238, 0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const nameX = iconX + iconSize + 24;
  const nameMaxWidth = x + width - 32 - nameX;
  drawAutoText(
    ctx,
    gear.name,
    nameX,
    y + 118,
    nameMaxWidth,
    34,
    22,
    800,
    legendary ? "#ffb35c" : "#d7a8ff",
  );
  drawText(ctx, `${gear.slot} · ${gear.raid}`, nameX, y + 156, {
    size: 19,
    color: "#a9adb5",
    maxWidth: nameMaxWidth,
  });

  const lineGradient = ctx.createLinearGradient(x + 32, 0, x + width - 32, 0);
  lineGradient.addColorStop(0, "rgba(255, 255, 255, 0.12)");
  lineGradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = lineGradient;
  ctx.fillRect(x + 32, y + 196, width - 64, 1);

  const blurbLines = wrapLines(ctx, gear.blurb, width - 64, 23, 400, false, 2);
  blurbLines.forEach((line, index) => {
    drawText(ctx, line, x + 32, y + 236 + index * 38, { size: 23, color: "#c9ccd2" });
  });
}

function drawFortunePanel(ctx: CanvasRenderingContext2D, result: LuckyDrawResult): void {
  const x = CONTENT_X;
  const top = FORTUNE_TOP;
  const width = CONTENT_WIDTH;
  const height = 292;

  const gradient = ctx.createLinearGradient(x, top, x + width, top + height);
  gradient.addColorStop(0, "rgba(255, 128, 0, 0.26)");
  gradient.addColorStop(0.55, "rgba(34, 21, 12, 0.97)");
  gradient.addColorStop(1, "rgba(14, 14, 18, 0.98)");
  roundRectPath(ctx, x, top, width, height, 28);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 140, 26, 0.56)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  setFont(ctx, 17, 800);
  const badgeWidth = ctx.measureText("橙装寄语").width + 24;
  roundRectPath(ctx, x + 32, top + 28, badgeWidth, 28, 7);
  ctx.fillStyle = "rgba(255, 128, 0, 0.2)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 140, 26, 0.62)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, "橙装寄语", x + 32 + badgeWidth / 2, top + 48, {
    size: 17,
    weight: 800,
    color: "#ffb35c",
    align: "center",
  });

  const relicX = x + 32 + badgeWidth + 14;
  drawText(ctx, `「${result.fortune.relic}」`, relicX, top + 50, {
    size: 23,
    weight: 700,
    color: "#ffd39a",
    maxWidth: x + width - 32 - relicX,
  });

  drawText(ctx, "——————————————————", x + 32, top + 88, {
    size: 16,
    color: "rgba(255, 190, 120, 0.22)",
  });

  const fortuneLines = wrapLines(ctx, `“${result.fortune.text}”`, width - 64, 27, 600, true, 3);
  fortuneLines.forEach((line, index) => {
    drawText(ctx, line, x + 32, top + 136 + index * 46, {
      size: 27,
      weight: 600,
      color: "#ffe3c2",
      serif: true,
    });
  });
}

function drawFooter(ctx: CanvasRenderingContext2D): void {
  const center = LUCKY_POSTER_WIDTH / 2;
  drawText(ctx, "时光手帐 · 魔兽世界时光服打团记账", center, FOOTER_TOP, {
    size: 21,
    weight: 700,
    color: "#b9a97f",
    align: "center",
  });
  drawText(ctx, "抽一签，看看 2027 年的游戏运", center, FOOTER_TOP + 30, {
    size: 16,
    color: "#77705f",
    align: "center",
  });
}

export function drawLuckyPoster(
  ctx: CanvasRenderingContext2D,
  input: LuckyPosterInput,
  assets: LuckyPosterAssets,
): void {
  drawBackground(ctx);
  drawHeader(ctx);
  drawTitleArea(ctx, input, assets);
  drawGearPanel(ctx, input, assets);
  drawFortunePanel(ctx, input.result);
  drawFooter(ctx);
}

const imagePathCache = new Map<string, string>();

function hashString(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

async function resolveImagePath(url: string): Promise<string> {
  const cached = imagePathCache.get(url);
  if (cached) return cached;
  try {
    const result = await Taro.downloadFile({ url });
    if (result.statusCode === 200 && result.tempFilePath) {
      imagePathCache.set(url, result.tempFilePath);
      return result.tempFilePath;
    }
  } catch {
    // 下载域名未配置时改用请求域名拉取并写入用户目录
  }
  const response = await Taro.request<ArrayBuffer>({ url, responseType: "arraybuffer" });
  if (response.statusCode !== 200 || !(response.data instanceof ArrayBuffer)) {
    throw new Error("分享图素材加载失败");
  }
  const wxApi = (
    globalThis as {
      wx?: { env?: { USER_DATA_PATH?: string }; getFileSystemManager?: () => any };
    }
  ).wx;
  const dir = wxApi?.env?.USER_DATA_PATH;
  const fs = wxApi?.getFileSystemManager?.();
  if (!dir || !fs) {
    throw new Error("分享图素材加载失败");
  }
  const extMatch = /\.(png|jpe?g|webp|gif)(?:$|\?)/i.exec(url);
  const ext = extMatch ? extMatch[1].toLowerCase() : "png";
  const filePath = `${dir}/cb_lucky_${hashString(url)}.${ext}`;
  await new Promise<void>((resolve, reject) => {
    fs.writeFile({
      filePath,
      data: response.data,
      success: () => resolve(),
      fail: reject,
    });
  });
  imagePathCache.set(url, filePath);
  return filePath;
}

async function loadCanvasImage(canvas: any, url: string): Promise<any | null> {
  try {
    const localPath = await resolveImagePath(url);
    return await new Promise((resolve) => {
      const image = canvas.createImage();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = localPath;
    });
  } catch {
    return null;
  }
}

export async function loadLuckyPosterAssets(
  canvas: any,
  input: LuckyPosterInput,
): Promise<LuckyPosterAssets> {
  const slug = CLASS_ICON_SLUGS[input.character.class_name];
  const [gear, panda, classIcon] = await Promise.all([
    loadCanvasImage(canvas, webAssetUrl(`lucky/icons/${input.result.gear.icon}.jpg`)),
    loadCanvasImage(canvas, webAssetUrl("lucky/panda-incense.jpg")),
    slug ? loadCanvasImage(canvas, webAssetUrl(`classes/${slug}.png`)) : Promise.resolve(null),
  ]);
  return { gear, panda, classIcon };
}
