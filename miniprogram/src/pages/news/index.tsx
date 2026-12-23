import { useCallback, useEffect, useMemo, useState } from "react";
import { Canvas, ScrollView, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { ApiError, newsApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { MobileShell } from "../../components/Shell";
import { EmptyState, LoadingBlock } from "../../components/ui";
import type {
  GearPricePayload,
  GoldHistoryPoint,
  GoldHistoryResponse,
  GoldMarketPayload,
  NewsItem,
  NewsListResponse,
} from "../../types";
import { formatDateTime } from "../../utils";

function formatNewsDate(value: string | null): string {
  if (!value) return "—";
  return value.slice(0, 10);
}

function formatGoldPerRmb(value: number): string {
  return value >= 10 ? value.toFixed(2) : value.toFixed(4);
}

function formatGearGold(value: number | null): string {
  if (value === null || value === undefined) return "—";
  const rounded = String(Math.round(value));
  return `${rounded.replace(/\B(?=(\d{3})+(?!\d))/g, ",")} 金`;
}

function campClass(camp: string): string {
  if (camp.includes("联盟")) return "ally";
  if (camp.includes("部落")) return "horde";
  return "all";
}

function sortNewsItems(items: NewsItem[]): NewsItem[] {
  const timeOf = (item: NewsItem) => (item.published_at ? Date.parse(item.published_at) : 0);
  return [...items].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return b.is_pinned - a.is_pinned;
    const diff = timeOf(b) - timeOf(a);
    if (diff !== 0) return diff;
    return b.id - a.id;
  });
}

function GoldCard({
  payload,
  updatedAt,
  onViewTrend,
}: {
  payload: GoldMarketPayload;
  updatedAt?: string | null;
  onViewTrend: () => void;
}) {
  const dataUpdatedAt = payload.updated_at ?? updatedAt ?? null;
  return (
    <View
      className={`m-gold-card clickable ${payload.market === "infinite" ? "infinite" : "time"}`}
      onClick={onViewTrend}
    >
      <View className="m-gold-head">
        <View>
          <View className="m-gold-market">
            <View className="m-gold-dot" />
            <Text>{payload.market_name}金价</Text>
          </View>
          <View className="m-gold-meta">
            <Text>
              {payload.price_basis} · 数据日期 {payload.updated_date ?? "—"}
            </Text>
          </View>
        </View>
        <Text className="m-gold-badge">金价行情</Text>
      </View>

      <View className="m-gold-main">
        <View className="m-gold-price">
          <Text className="m-gold-currency">¥</Text>
          <Text>{payload.average_price.toFixed(2)}</Text>
          <Text className="m-gold-unit">/ 万金</Text>
        </View>
        <View className="m-gold-sub">
          <Text>1 元 ≈ {formatGoldPerRmb(payload.average_gold_per_rmb)} 金</Text>
          <Text>样本 {payload.sample_count} 条</Text>
          {payload.listing_diff_percent !== null && (
            <Text
              className={`m-gold-diff ${payload.listing_diff_percent >= 0 ? "up" : "down"}`}
            >
              较挂牌 {payload.listing_diff_percent >= 0 ? "+" : ""}
              {payload.listing_diff_percent.toFixed(2)}%
            </Text>
          )}
        </View>
      </View>

      {payload.quotes.length > 0 && (
        <View className="m-gold-quotes">
          {payload.quotes.map((quote) => (
            <View key={`${quote.server}-${quote.camp}`} className="m-gold-quote">
              <View className="m-gold-quote-head">
                <Text className="m-gold-quote-server">{quote.server}</Text>
                <Text className={`m-gold-camp ${campClass(quote.camp)}`}>{quote.camp}</Text>
              </View>
              <View className="m-gold-quote-price">
                <Text>¥</Text>
                <Text>{(quote.deal_price_per_10000 ?? quote.price_per_10000).toFixed(2)}</Text>
                <Text className="m-gold-quote-unit">/万金</Text>
              </View>
            </View>
          ))}
        </View>
      )}
      <View className="m-gold-trend-entry">
        <Text>数据更新时间：{dataUpdatedAt ? formatDateTime(dataUpdatedAt) : "—"}</Text>
        <Text className="m-gold-trend-link">查看近30天走势 ›</Text>
      </View>
    </View>
  );
}

function GoldTrendCanvas({ points }: { points: GoldHistoryPoint[] }) {
  useEffect(() => {
    if (points.length === 0) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const draw = (node: any, width: number, height: number) => {
      const dpr = Taro.getSystemInfoSync().pixelRatio || 2;
      node.width = Math.round(width * dpr);
      node.height = Math.round(height * dpr);
      const ctx = node.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const padding = { top: 16, right: 12, bottom: 24, left: 48 };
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
      const coords = points.map((point, index) => ({
        x: xOf(index),
        y: yOf(point.price),
      }));

      ctx.font = "9px sans-serif";
      ctx.textBaseline = "middle";
      ctx.textAlign = "right";
      for (let index = 0; index < 4; index += 1) {
        const tick = minPrice + ((maxPrice - minPrice) * index) / 3;
        const y = yOf(tick);
        ctx.beginPath();
        ctx.setLineDash(index === 0 ? [] : [3, 4]);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
        ctx.lineWidth = 1;
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#7f838b";
        ctx.fillText(`¥${tick.toFixed(2)}`, padding.left - 6, y);
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      const tickCount = points.length <= 1 ? 1 : Math.min(3, points.length);
      for (let index = 0; index < tickCount; index += 1) {
        const pointIndex =
          tickCount === 1 ? 0 : Math.round((index * (points.length - 1)) / (tickCount - 1));
        ctx.fillStyle = "#7f838b";
        ctx.fillText(points[pointIndex].date.slice(5), xOf(pointIndex), height - 6);
      }

      if (points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(coords[0].x, coords[0].y);
        for (let index = 1; index < coords.length; index += 1) {
          ctx.lineTo(coords[index].x, coords[index].y);
        }
        ctx.lineTo(coords[coords.length - 1].x, padding.top + plotHeight);
        ctx.lineTo(coords[0].x, padding.top + plotHeight);
        ctx.closePath();
        const gradient = ctx.createLinearGradient(
          0,
          padding.top,
          0,
          padding.top + plotHeight,
        );
        gradient.addColorStop(0, "rgba(240, 178, 58, 0.32)");
        gradient.addColorStop(1, "rgba(240, 178, 58, 0.02)");
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      if (points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(coords[0].x, coords[0].y);
        for (let index = 1; index < coords.length; index += 1) {
          ctx.lineTo(coords[index].x, coords[index].y);
        }
        ctx.strokeStyle = "#f0b23a";
        ctx.lineWidth = 2.2;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();
      }

      coords.forEach((coord, index) => {
        const isLast = index === coords.length - 1;
        ctx.beginPath();
        ctx.arc(coord.x, coord.y, isLast ? 3.6 : 2.4, 0, Math.PI * 2);
        ctx.fillStyle = isLast ? "#ffe3a3" : "#f0b23a";
        ctx.fill();
        ctx.strokeStyle = "#111214";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });
    };

    const attempt = (remaining: number) => {
      if (cancelled) return;
      const query = Taro.createSelectorQuery();
      query
        .select("#gold-trend-canvas")
        .fields({ node: true, size: true })
        .exec((result) => {
          if (cancelled) return;
          const item = result?.[0] as
            | { node?: any; width?: number; height?: number }
            | undefined;
          if (!item?.node || !item.width || !item.height) {
            if (remaining > 0) {
              timer = setTimeout(() => attempt(remaining - 1), 60);
            }
            return;
          }
          draw(item.node, item.width, item.height);
        });
    };

    timer = setTimeout(() => attempt(10), 50);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [points]);

  return <Canvas type="2d" id="gold-trend-canvas" className="m-trend-canvas" />;
}

function TrendModal({ market, onClose }: { market: string; onClose: () => void }) {
  const [data, setData] = useState<GoldHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await newsApi.goldHistory(market, 30));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "金价走势加载失败");
    } finally {
      setLoading(false);
    }
  }, [market]);

  useEffect(() => {
    void load();
  }, [load]);

  const points = data?.points ?? [];
  const latest = data?.latest ?? null;
  const first = points[0] ?? null;
  const maxPrice = points.length ? Math.max(...points.map((point) => point.price)) : null;
  const minPrice = points.length ? Math.min(...points.map((point) => point.price)) : null;
  const changePercent =
    first && latest && first.price > 0
      ? ((latest.price - first.price) / first.price) * 100
      : null;
  const reversed = [...points].reverse();

  return (
    <View className="m-trend-overlay" onClick={onClose}>
      <View className="m-trend-modal" onClick={(event) => event.stopPropagation()}>
        <View className="m-trend-head">
          <View>
            <View className="m-trend-title">
              <Text>{data?.market_name ?? "金价"}金价走势</Text>
            </View>
            <View className="m-trend-meta">
              <Text>
                近 {data?.days ?? 30} 天 · 共 {points.length} 个数据点
              </Text>
            </View>
            <View className="m-trend-updated">
              <Text>
                数据更新时间：{data?.updated_at ? formatDateTime(data.updated_at) : "—"}
              </Text>
            </View>
          </View>
          <View className="m-trend-close" onClick={onClose}>
            <Text>×</Text>
          </View>
        </View>

        {loading ? (
          <LoadingBlock text="正在加载历史走势…" />
        ) : error ? (
          <View className="m-trend-error">
            <Text>{error}</Text>
            <Text className="m-trend-retry" onClick={() => void load()}>
              重试
            </Text>
          </View>
        ) : points.length === 0 || !latest ? (
          <View className="m-trend-empty">
            <Text>暂无历史金价记录。每日刷新后会自动保存当日最新金价，走势将逐步累计。</Text>
          </View>
        ) : (
          <>
            <View className="m-trend-stats">
              <View className="m-trend-stat">
                <Text>最新价</Text>
                <Text className="m-trend-stat-value">¥{latest.price.toFixed(2)}</Text>
                <Text className="m-trend-stat-unit">/ 万金</Text>
              </View>
              <View className="m-trend-stat">
                <Text>1 元 ≈</Text>
                <Text className="m-trend-stat-value">
                  {formatGoldPerRmb(latest.gold_per_rmb)}
                </Text>
                <Text className="m-trend-stat-unit">金</Text>
              </View>
              <View className="m-trend-stat">
                <Text>区间最高</Text>
                <Text className="m-trend-stat-value">¥{maxPrice!.toFixed(2)}</Text>
              </View>
              <View className="m-trend-stat">
                <Text>区间最低</Text>
                <Text className="m-trend-stat-value">¥{minPrice!.toFixed(2)}</Text>
              </View>
              {changePercent !== null && (
                <View className="m-trend-stat">
                  <Text>区间涨跌</Text>
                  <Text
                    className={`m-trend-stat-value ${
                      changePercent >= 0 ? "is-up" : "is-down"
                    }`}
                  >
                    {changePercent >= 0 ? "+" : ""}
                    {changePercent.toFixed(2)}%
                  </Text>
                </View>
              )}
            </View>

            <View className="m-trend-chart-wrap">
              <GoldTrendCanvas points={points} />
            </View>
            {data?.note && (
              <View className="m-trend-note">
                <Text>{data.note}</Text>
              </View>
            )}
            <View className="m-trend-disclaimer">
              <Text>{data?.disclaimer}</Text>
            </View>
            <ScrollView scrollY className="m-trend-list">
              {reversed.map((point) => (
                <View key={point.date} className="m-trend-row">
                  <Text className="m-trend-row-date">{point.date}</Text>
                  <Text className="m-trend-row-price">¥{point.price.toFixed(2)}</Text>
                  <Text className="m-trend-row-gold">
                    1元≈{formatGoldPerRmb(point.gold_per_rmb)}金
                  </Text>
                </View>
              ))}
            </ScrollView>
          </>
        )}
      </View>
    </View>
  );
}

function GearCard({ payload }: { payload: GearPricePayload }) {
  const p7Items = payload.items.filter((item) => item.is_p7);
  const p7Status = payload.p7?.status ?? "empty";
  const showP7 = Boolean(payload.p7?.available && p7Items.length > 0);
  const displayItems = showP7 ? p7Items : payload.items;
  const isArticleRanking = payload.data_mode === "article_ranking";
  const p7Badge = showP7
    ? isArticleRanking
      ? "P7 物价排行"
      : "P7 已检测到样本"
    : p7Status === "pending"
      ? "P7 样本积累中"
      : "暂无 P7 样本";
  const p7Note =
    payload.p7?.note ??
    "P7 阶段（卡拉赞 / 格鲁尔 / 玛瑟里顿）暂未检测到公开 G 团成交样本，以下展示历史阶段公开预览样本。";
  return (
    <View className="m-gear-card">
      <View className="m-gear-head">
        <View>
          <View className="m-gear-title">
            <Text>时光服装备参考价</Text>
          </View>
          <View className="m-gear-meta">
            <Text>
              {payload.price_basis} · 数据时间 {payload.source_updated_at ?? "—"}
            </Text>
          </View>
        </View>
        <Text className="m-gold-badge">装备行情</Text>
      </View>
      <View className={`m-p7-status ${p7Status}`}>
        <Text className="m-p7-status-badge">{p7Badge}</Text>
        <Text>{p7Note}</Text>
      </View>
      <View className="m-gear-disclaimer">
        <Text className="m-gear-disclaimer-badge">仅供参考</Text>
        <Text>{payload.disclaimer}</Text>
      </View>
      <View className="m-gear-list">
        {displayItems.map((item, index) => (
          <View key={item.item_id} className="m-gear-item">
            <View className="m-gear-item-main">
              <View className="m-gear-item-title">
                <View className={`m-gear-rank ${item.quality}`}>
                  <Text>{index + 1}</Text>
                </View>
                <Text className="m-gear-name">{item.name}</Text>
                {item.is_p7 && !isArticleRanking && (
                  <View className="m-p7-tag">
                    <Text>P7</Text>
                  </View>
                )}
              </View>
              <View className="m-gear-item-meta">
                <Text>
                  {item.raid_name}
                  {item.difficulty ? ` · ${item.difficulty}` : ""}
                  {isArticleRanking ? "" : ` · 样本 ${item.n_raids} 团`}
                </Text>
              </View>
            </View>
            <View className="m-gear-item-price">
              <Text className="m-gear-price-value">{formatGearGold(item.median)}</Text>
              <Text>{isArticleRanking ? "参考价" : "成交中位"}</Text>
            </View>
            {!isArticleRanking && (
              <View className="m-gear-item-sub">
                <Text>建议起拍 {formatGearGold(item.bid)}</Text>
                <Text>P75 {formatGearGold(item.p75)}</Text>
              </View>
            )}
          </View>
        ))}
      </View>
      <View className="m-gear-foot">
        <Text>
          {isArticleRanking
            ? `当前展示 P7 阶段社区物价排行 · 共 ${displayItems.length} 件`
            : showP7
              ? "当前展示 P7 阶段检测到的公开样本"
              : "当前展示历史阶段公开预览样本"}
          · 完整数据以来源为准
        </Text>
      </View>
    </View>
  );
}

function NewsCard({ item, onOpen }: { item: NewsItem; onOpen: (item: NewsItem) => void }) {
  return (
    <View
      className={`m-news-card ${item.is_pinned === 1 ? "pinned" : ""}`}
      onClick={() => onOpen(item)}
    >
      <View className="m-news-card-top">
        <View className="m-news-card-tags">
          {item.is_pinned === 1 && <Text className="m-news-pin">置顶</Text>}
          <Text className="m-news-kind">{item.kind_name}</Text>
        </View>
        <Text className="m-news-date">{formatNewsDate(item.published_at)}</Text>
      </View>
      <View className="m-news-title">
        <Text>{item.title}</Text>
      </View>
      {item.summary && (
        <View className="m-news-summary">
          <Text>{item.summary}</Text>
        </View>
      )}
      <View className="m-news-card-foot">
        <Text className="m-news-source">{item.source_name}</Text>
        {(item.kind === 1 || item.url) && (
          <Text className="m-news-read">{item.kind === 1 ? "查看详情 ›" : "阅读原文 ›"}</Text>
        )}
      </View>
    </View>
  );
}

function NewsContent() {
  const { showToast } = useToast();
  const [data, setData] = useState<NewsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trendMarket, setTrendMarket] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await newsApi.list());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "资讯加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => sortNewsItems(data?.items ?? []), [data]);
  const goldPayloads = useMemo(() => {
    const map = new Map<string, GoldMarketPayload>();
    for (const item of items) {
      if (item.kind === 2 && item.payload && "market" in item.payload) {
        map.set(item.payload.market, item.payload);
      }
    }
    return ["time", "infinite"]
      .map((key) => map.get(key))
      .filter((value): value is GoldMarketPayload => Boolean(value));
  }, [items]);
  const gearPayload = useMemo(() => {
    const item = items.find((entry) => entry.kind === 3);
    if (!item?.payload || !("items" in item.payload)) return null;
    return item.payload;
  }, [items]);
  const newsItems = useMemo(() => items.filter((item) => item.kind === 1), [items]);

  const handleOpen = (item: NewsItem) => {
    if (item.kind === 1) {
      void Taro.navigateTo({ url: `/pages/news-detail/index?id=${item.id}` });
      return;
    }
    if (!item.url) return;
    Taro.setClipboardData({ data: item.url })
      .then(() => showToast("链接已复制，请在浏览器中打开", "success"))
      .catch(() => showToast("复制链接失败", "error"));
  };

  return (
    <MobileShell>
      <View className="m-news-hero">
        <View className="m-news-hero-top">
          <Text className="m-news-hero-eyebrow">NEWS · GOLD · GEAR</Text>
          <Text className="m-news-hero-tag">时光服 · 无限服</Text>
        </View>
        <View className="m-news-hero-title">
          <Text>艾泽拉斯资讯</Text>
        </View>
        <View className="m-news-hero-desc">
          <Text>暴雪国服官网要闻、金币行情与装备参考价，一页掌握</Text>
        </View>
        <View className="m-news-hero-meta">
          <Text>
            更新于 {data?.last_refreshed_at ? formatDateTime(data.last_refreshed_at) : "—"}
          </Text>
          <Text>共 {newsItems.length} 条资讯</Text>
        </View>
      </View>

      {error && (
        <View className="form-error m-news-error">
          <Text>{error}</Text>
          <Text className="m-news-retry" onClick={() => void load()}>
            重试
          </Text>
        </View>
      )}

      {loading && !data ? (
        <View className="panel">
          <LoadingBlock text="正在加载资讯、金价与装备行情…" />
        </View>
      ) : (
        <>
          <View className="m-section">
            <View className="m-section-head">
              <Text className="t-h2">金币行情</Text>
              <Text className="m-sub">点击查看走势</Text>
            </View>
            {goldPayloads.length === 0 ? (
              <View className="panel m-news-empty">
                <Text>暂无金价行情数据</Text>
              </View>
            ) : (
              <View className="m-gold-list">
                {goldPayloads.map((payload) => (
                  <GoldCard
                    key={payload.market}
                    payload={payload}
                    updatedAt={data?.last_refreshed_at}
                    onViewTrend={() => setTrendMarket(payload.market)}
                  />
                ))}
              </View>
            )}
            <View className="m-gold-note">
              <Text>数据来源：7881 公开报价 · 第三方市场样本，非暴雪官方汇率</Text>
            </View>
          </View>

          <View className="m-section">
            <View className="m-section-head">
              <Text className="t-h2">装备参考价</Text>
              <Text className="m-gear-warn">仅供参考</Text>
            </View>
            {!gearPayload ? (
              <View className="panel m-news-empty">
                <Text>暂无装备参考价数据</Text>
              </View>
            ) : (
              <GearCard payload={gearPayload} />
            )}
            <View className="m-gold-note">
              <Text>
                数据来源：GearInsight 公开预览 · 第三方社区样本，仅供参考，非官方价格
              </Text>
            </View>
          </View>

          <View className="m-section">
            <View className="m-section-head">
              <Text className="t-h2">暴雪资讯</Text>
              <Text className="m-sub">共 {newsItems.length} 条</Text>
            </View>
            {newsItems.length === 0 ? (
              <View className="panel">
                <EmptyState
                  title="暂无资讯"
                  description="管理员拉取更新后，这里会展示暴雪官网最新资讯。"
                />
              </View>
            ) : (
              <View className="m-news-list">
                {newsItems.map((item) => (
                  <NewsCard key={item.id} item={item} onOpen={handleOpen} />
                ))}
              </View>
            )}
          </View>
        </>
      )}

      {trendMarket && (
        <TrendModal market={trendMarket} onClose={() => setTrendMarket(null)} />
      )}
    </MobileShell>
  );
}

export default function NewsPage() {
  return (
    <RequireAuth>
      <NewsContent />
    </RequireAuth>
  );
}
