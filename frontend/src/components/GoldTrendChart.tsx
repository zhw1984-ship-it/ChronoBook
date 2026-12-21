import { useId, useState } from "react";
import type { GoldHistoryPoint } from "../types";

interface GoldTrendChartProps {
  points: GoldHistoryPoint[];
  width: number;
  height: number;
}

export function GoldTrendChart({ points, width, height }: GoldTrendChartProps) {
  const gradientId = `gold-trend-area-${useId().replace(/:/g, "")}`;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  if (points.length === 0) return null;

  const padding = { top: 20, right: 14, bottom: 28, left: 60 };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);

  const prices = points.map((point) => point.price);
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  let minPrice = rawMin;
  let maxPrice = rawMax;
  if (rawMin === rawMax) {
    const delta = Math.max(0.01, Math.abs(rawMin) * 0.02);
    minPrice -= delta;
    maxPrice += delta;
  } else {
    const margin = (rawMax - rawMin) * 0.12;
    minPrice -= margin;
    maxPrice += margin;
  }

  const xOf = (index: number) =>
    points.length === 1
      ? padding.left + plotWidth / 2
      : padding.left + (index / (points.length - 1)) * plotWidth;
  const yOf = (price: number) =>
    padding.top + ((maxPrice - price) / (maxPrice - minPrice)) * plotHeight;

  const coordinates = points.map((point, index) => [xOf(index), yOf(point.price)] as const);
  const linePath = coordinates
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(" ");
  const bottomY = padding.top + plotHeight;
  const areaPath = `${linePath} L ${coordinates[coordinates.length - 1][0].toFixed(2)} ${bottomY.toFixed(
    2,
  )} L ${coordinates[0][0].toFixed(2)} ${bottomY.toFixed(2)} Z`;

  const yTicks = Array.from(
    { length: 4 },
    (_, index) => minPrice + ((maxPrice - minPrice) * index) / 3,
  );
  const xTickCount = points.length <= 1 ? 1 : Math.min(4, points.length);
  const xTickIndices = Array.from({ length: xTickCount }, (_, index) =>
    xTickCount === 1 ? 0 : Math.round((index * (points.length - 1)) / (xTickCount - 1)),
  );

  const validActive =
    activeIndex !== null && activeIndex >= 0 && activeIndex < points.length ? activeIndex : null;
  const activePoint = validActive !== null ? points[validActive] : null;
  const activeX = validActive !== null ? coordinates[validActive][0] : 0;
  const activeY = validActive !== null ? coordinates[validActive][1] : 0;
  const tooltipWidth = 132;
  const tooltipHeight = 42;
  const tooltipX = Math.min(
    width - padding.right - tooltipWidth,
    Math.max(padding.left, activeX - tooltipWidth / 2),
  );
  const tooltipY = Math.max(4, activeY - tooltipHeight - 10);
  const hitWidth = points.length > 1 ? plotWidth / (points.length - 1) : plotWidth;

  return (
    <svg
      className="gold-trend-svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="金价历史走势图"
      onMouseLeave={() => setActiveIndex(null)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f0b23a" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#f0b23a" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {yTicks.map((tick, index) => (
        <g key={`y-${index}`}>
          <line
            x1={padding.left}
            x2={width - padding.right}
            y1={yOf(tick)}
            y2={yOf(tick)}
            stroke="rgba(255,255,255,0.07)"
            strokeDasharray={index === 0 ? "0" : "3 4"}
          />
          <text x={padding.left - 8} y={yOf(tick) + 3.5} textAnchor="end" className="gold-trend-axis-text">
            ¥{tick.toFixed(2)}
          </text>
        </g>
      ))}
      {xTickIndices.map((index) => (
        <text
          key={`x-${index}`}
          x={xOf(index)}
          y={height - 8}
          textAnchor="middle"
          className="gold-trend-axis-text"
        >
          {points[index].date.slice(5)}
        </text>
      ))}
      {points.length > 1 && <path d={areaPath} fill={`url(#${gradientId})`} />}
      {points.length > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke="#f0b23a"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {coordinates.map(([x, y], index) => (
        <circle
          key={`dot-${index}`}
          cx={x}
          cy={y}
          r={validActive === index ? 4 : 2.6}
          fill={validActive === index ? "#ffe3a3" : "#f0b23a"}
          stroke="#111214"
          strokeWidth="1.5"
        />
      ))}
      {activePoint && (
        <g pointerEvents="none">
          <line
            x1={activeX}
            x2={activeX}
            y1={padding.top}
            y2={bottomY}
            stroke="rgba(240,178,58,0.45)"
            strokeDasharray="3 3"
          />
          <rect
            x={tooltipX}
            y={tooltipY}
            width={tooltipWidth}
            height={tooltipHeight}
            rx="8"
            fill="#15161a"
            stroke="rgba(240,178,58,0.45)"
          />
          <text x={tooltipX + 10} y={tooltipY + 17} className="gold-trend-tip-date">
            {activePoint.date}
          </text>
          <text x={tooltipX + 10} y={tooltipY + 33} className="gold-trend-tip-price">
            ¥{activePoint.price.toFixed(2)} / 万金
          </text>
        </g>
      )}
      {coordinates.map(([x], index) => (
        <rect
          key={`hit-${index}`}
          x={Math.max(padding.left, x - hitWidth / 2)}
          y={padding.top}
          width={hitWidth}
          height={plotHeight}
          fill="transparent"
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => setActiveIndex(index)}
          onTouchStart={() => setActiveIndex(index)}
        />
      ))}
    </svg>
  );
}
