import type { LuckyDrawResult } from "./luckyDraw";
import type { Character } from "./types";
import { CLASS_ICON_SLUGS, assetUrl } from "./utils";

export const LUCKY_POSTER_WIDTH = 750;
export const LUCKY_POSTER_EXPORT_SCALE = 2;

const FONT_FAMILY =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const SERIF_FAMILY = '"Songti SC", "STSong", "Noto Serif SC", serif';

const CONTENT_X = 44;
const CONTENT_WIDTH = LUCKY_POSTER_WIDTH - CONTENT_X * 2;
const GEAR_TOP = 340;

export interface LuckyPosterInput {
  character: Character;
  result: LuckyDrawResult;
}

export interface LuckyPosterOutput {
  dataUrl: string;
  blob: Blob;
  fileName: string;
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
  ctx.fillText(
    options.maxWidth ? fitText(ctx, text, options.maxWidth) : text,
    x,
    y,
  );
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
  serif = false,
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
  return lines.length > 0 ? lines : [""];
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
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

function drawBackground(ctx: CanvasRenderingContext2D, totalHeight: number): void {
  const w = LUCKY_POSTER_WIDTH;
  const h = totalHeight;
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
  drawText(ctx, "时", 68, 84, {
    size: 28,
    weight: 700,
    color: "#17120a",
    align: "center",
  });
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
  pandaImage: HTMLImageElement | null,
  classImage: HTMLImageElement | null,
): void {
  const { character, result } = input;

  if (pandaImage) {
    drawImageCover(ctx, pandaImage, 566, 144, 140, 140, 22);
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

  if (classImage) {
    drawImageCover(ctx, classImage, 44, 296, 36, 36, 9);
    ctx.save();
    roundRectPath(ctx, 44, 296, 36, 36, 9);
    ctx.strokeStyle = "rgba(245, 196, 81, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  const charText = `${character.name} · ${character.class_name} · ${character.server}`;
  drawText(ctx, charText, classImage ? 92 : 44, 322, {
    size: 21,
    weight: 600,
    color: "#e8d8b0",
    maxWidth: 500,
  });
}

function drawGearPanel(
  ctx: CanvasRenderingContext2D,
  input: LuckyPosterInput,
  gearImage: HTMLImageElement | null,
  blurbLines: string[],
): number {
  const { result } = input;
  const gear = result.gear;
  const legendary = gear.quality === "传说";
  const x = CONTENT_X;
  const y = GEAR_TOP;
  const width = CONTENT_WIDTH;
  const height = 212 + blurbLines.length * 38 + 28;

  const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(
    0,
    legendary ? "rgba(255, 128, 0, 0.22)" : "rgba(163, 53, 238, 0.18)",
  );
  gradient.addColorStop(0.62, "rgba(20, 18, 24, 0.97)");
  gradient.addColorStop(1, "rgba(13, 14, 18, 0.98)");
  roundRectPath(ctx, x, y, width, height, 28);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = legendary ? "rgba(255, 128, 0, 0.58)" : "rgba(163, 53, 238, 0.46)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawText(ctx, "本命装备", x + 32, y + 46, {
    size: 20,
    weight: 600,
    color: "#a9adb5",
  });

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
  if (gearImage) {
    drawImageCover(ctx, gearImage, iconX + 4, iconY + 4, iconSize - 8, iconSize - 8, 14);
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

  blurbLines.forEach((line, index) => {
    drawText(ctx, line, x + 32, y + 236 + index * 38, {
      size: 23,
      color: "#c9ccd2",
    });
  });

  return height;
}

function drawFortunePanel(
  ctx: CanvasRenderingContext2D,
  result: LuckyDrawResult,
  fortuneLines: string[],
  top: number,
): number {
  const x = CONTENT_X;
  const width = CONTENT_WIDTH;
  const height = 130 + fortuneLines.length * 46 + 24;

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

  fortuneLines.forEach((line, index) => {
    drawText(ctx, line, x + 32, top + 136 + index * 46, {
      size: 27,
      weight: 600,
      color: "#ffe3c2",
      serif: true,
    });
  });

  return height;
}

function drawFooter(ctx: CanvasRenderingContext2D, top: number): void {
  const center = LUCKY_POSTER_WIDTH / 2;
  drawText(ctx, "时光手帐 · 魔兽世界时光服打团记账", center, top, {
    size: 21,
    weight: 700,
    color: "#b9a97f",
    align: "center",
  });
  drawText(ctx, "抽一签，看看 2027 年的游戏运", center, top + 30, {
    size: 16,
    color: "#77705f",
    align: "center",
  });
}

export async function renderLuckyPoster(input: LuckyPosterInput): Promise<LuckyPosterOutput> {
  const { character, result } = input;
  const slug = CLASS_ICON_SLUGS[character.class_name];
  const [gearImage, pandaImage, classImage] = await Promise.all([
    loadImage(assetUrl(`lucky/icons/${result.gear.icon}.jpg`)),
    loadImage(assetUrl("lucky/panda-incense.jpg")),
    slug ? loadImage(assetUrl(`classes/${slug}.png`)) : Promise.resolve(null),
  ]);

  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");
  if (!measureCtx) {
    throw new Error("当前环境不支持生成分享图");
  }
  const blurbLines = wrapLines(
    measureCtx,
    result.gear.blurb,
    CONTENT_WIDTH - 64,
    23,
    400,
  );
  const fortuneLines = wrapLines(
    measureCtx,
    `“${result.fortune.text}”`,
    CONTENT_WIDTH - 64,
    27,
    600,
    true,
  );

  const gearHeight = 212 + blurbLines.length * 38 + 28;
  const fortuneTop = GEAR_TOP + gearHeight + 24;
  const fortuneHeight = 130 + fortuneLines.length * 46 + 24;
  const footerTop = fortuneTop + fortuneHeight + 74;
  const totalHeight = footerTop + 50;

  const canvas = document.createElement("canvas");
  canvas.width = LUCKY_POSTER_WIDTH * LUCKY_POSTER_EXPORT_SCALE;
  canvas.height = totalHeight * LUCKY_POSTER_EXPORT_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("当前环境不支持生成分享图");
  }
  ctx.scale(LUCKY_POSTER_EXPORT_SCALE, LUCKY_POSTER_EXPORT_SCALE);

  drawBackground(ctx, totalHeight);
  drawHeader(ctx);
  drawTitleArea(ctx, input, pandaImage, classImage);
  drawGearPanel(ctx, input, gearImage, blurbLines);
  drawFortunePanel(ctx, result, fortuneLines, fortuneTop);
  drawFooter(ctx, footerTop);

  const dataUrl = canvas.toDataURL("image/png");
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => {
      if (value) resolve(value);
      else reject(new Error("分享图生成失败"));
    }, "image/png");
  });
  const safeName = character.name.replace(/[\\/:*?"<>|\s]+/g, "") || "player";
  return {
    dataUrl,
    blob,
    fileName: `chronobook-lucky-${safeName}.png`,
  };
}
