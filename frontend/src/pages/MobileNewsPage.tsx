import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, newsApi } from "../api";
import { GearIcon } from "../components/GearIcon";
import { GoldTrendChart } from "../components/GoldTrendChart";
import { MobileShell } from "../components/Shell";
import { EmptyState, LoadingBlock } from "../components/ui";
import type {
  GearPricePayload,
  GoldHistoryResponse,
  GoldMarketPayload,
  NewsItem,
  NewsListResponse,
} from "../types";
import { formatDateTime } from "../utils";

function formatNewsDate(value: string | null): string {
  if (!value) return "—";
  return value.slice(0, 10);
}

function formatGoldPerRmb(value: number): string {
  return value >= 10 ? value.toFixed(2) : value.toFixed(4);
}

function formatGearGold(value: number | null): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value).toLocaleString("zh-CN")} 金`;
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

function MobileGoldCard({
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
    <div
      className={`m-gold-card clickable ${payload.market === "infinite" ? "infinite" : "time"}`}
      role="button"
      tabIndex={0}
      onClick={onViewTrend}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onViewTrend();
        }
      }}
    >
      <div className="m-gold-head">
        <div>
          <div className="m-gold-market">
            <span className="m-gold-dot" />
            {payload.market_name}金价
          </div>
          <div className="m-gold-meta">
            {payload.price_basis} · 数据日期 {payload.updated_date ?? "—"}
          </div>
        </div>
        <span className="m-gold-badge">金价行情</span>
      </div>

      <div className="m-gold-main">
        <div className="m-gold-price">
          <span className="m-gold-currency">¥</span>
          {payload.average_price.toFixed(2)}
          <span className="m-gold-unit">/ 万金</span>
        </div>
        <div className="m-gold-sub">
          <span>1 元 ≈ {formatGoldPerRmb(payload.average_gold_per_rmb)} 金</span>
          <span>样本 {payload.sample_count} 条</span>
          {payload.listing_diff_percent !== null && (
            <span
              className={`m-gold-diff ${
                payload.listing_diff_percent >= 0 ? "up" : "down"
              }`}
            >
              较挂牌 {payload.listing_diff_percent >= 0 ? "+" : ""}
              {payload.listing_diff_percent.toFixed(2)}%
            </span>
          )}
        </div>
      </div>

      {payload.quotes.length > 0 && (
        <div className="m-gold-quotes">
          {payload.quotes.map((quote) => (
            <div
              key={`${quote.server}-${quote.camp}`}
              className="m-gold-quote"
            >
              <div className="m-gold-quote-head">
                <span className="m-gold-quote-server">{quote.server}</span>
                <span className={`m-gold-camp ${campClass(quote.camp)}`}>{quote.camp}</span>
              </div>
              <div className="m-gold-quote-price">
                ¥
                {(quote.deal_price_per_10000 ?? quote.price_per_10000).toFixed(2)}
                <em>/万金</em>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="m-gold-trend-entry">
        <span>数据更新时间：{dataUpdatedAt ? formatDateTime(dataUpdatedAt) : "—"}</span>
        <span className="m-gold-trend-link">查看近30天走势 ›</span>
      </div>
    </div>
  );
}

function MobileTrendModal({
  market,
  onClose,
}: {
  market: string;
  onClose: () => void;
}) {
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

  return (
    <div className="m-trend-overlay" onClick={onClose}>
      <div
        className="m-trend-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${data?.market_name ?? "金价"}历史走势`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="m-trend-head">
          <div>
            <div className="m-trend-title">{data?.market_name ?? "金价"}金价走势</div>
            <div className="m-trend-meta">
              近 {data?.days ?? 30} 天 · 共 {points.length} 个数据点
            </div>
            <div className="m-trend-updated">
              数据更新时间：{data?.updated_at ? formatDateTime(data.updated_at) : "—"}
            </div>
          </div>
          <button type="button" className="m-trend-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        {loading ? (
          <LoadingBlock text="正在加载历史走势…" />
        ) : error ? (
          <div className="m-trend-error">
            <span>{error}</span>
            <button type="button" className="m-trend-retry" onClick={() => void load()}>
              重试
            </button>
          </div>
        ) : points.length === 0 ? (
          <div className="m-trend-empty">
            暂无历史金价记录。每日刷新后会自动保存当日最新金价，走势将逐步累计。
          </div>
        ) : (
          <>
            <div className="m-trend-stats">
              <div>
                <span>最新价</span>
                <strong>¥{latest!.price.toFixed(2)}</strong>
                <em>/ 万金</em>
              </div>
              <div>
                <span>1 元 ≈</span>
                <strong>{formatGoldPerRmb(latest!.gold_per_rmb)}</strong>
                <em>金</em>
              </div>
              <div>
                <span>区间最高</span>
                <strong>¥{maxPrice!.toFixed(2)}</strong>
              </div>
              <div>
                <span>区间最低</span>
                <strong>¥{minPrice!.toFixed(2)}</strong>
              </div>
              {changePercent !== null && (
                <div>
                  <span>区间涨跌</span>
                  <strong className={changePercent >= 0 ? "news-diff-up" : "news-diff-down"}>
                    {changePercent >= 0 ? "+" : ""}
                    {changePercent.toFixed(2)}%
                  </strong>
                </div>
              )}
            </div>
            <div className="m-trend-chart-wrap">
              <GoldTrendChart points={points} width={326} height={210} />
            </div>
            {data?.note && <div className="m-trend-note">{data.note}</div>}
            <div className="m-trend-disclaimer">{data?.disclaimer}</div>
            <div className="m-trend-list">
              {[...points].reverse().map((point) => (
                <div key={point.date} className="m-trend-row">
                  <span className="m-trend-row-date">{point.date}</span>
                  <span className="m-trend-row-price">¥{point.price.toFixed(2)}</span>
                  <span className="m-trend-row-gold">
                    1元≈{formatGoldPerRmb(point.gold_per_rmb)}金
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MobileGearCard({ payload }: { payload: GearPricePayload }) {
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
    <div className="m-gear-card">
      <div className="m-gear-head">
        <div>
          <div className="m-gear-title">时光服装备参考价</div>
          <div className="m-gear-meta">
            {payload.price_basis} · 数据时间 {payload.source_updated_at ?? "—"}
          </div>
        </div>
        <span className="m-gold-badge">装备行情</span>
      </div>
      <div className={`m-p7-status ${p7Status}`}>
        <strong>{p7Badge}</strong>
        <span>{p7Note}</span>
      </div>
      <div className="m-gear-disclaimer">
        <strong>仅供参考</strong>
        <span>{payload.disclaimer}</span>
      </div>
      <div className="m-gear-list">
        {displayItems.map((item, index) => (
          <div key={item.item_id} className="m-gear-item">
            <div className="m-gear-item-main">
              <div className="m-gear-item-title">
                <span className={`m-gear-rank ${item.quality}`}>{index + 1}</span>
                <GearIcon
                  iconUrl={item.icon_url}
                  name={item.name}
                  quality={item.quality}
                  size={24}
                />
                <span className="m-gear-name">{item.name}</span>
                {item.is_p7 && !isArticleRanking && <span className="m-p7-tag">P7</span>}
              </div>
              <div className="m-gear-item-meta">
                {item.raid_name}
                {item.difficulty ? ` · ${item.difficulty}` : ""}
                {isArticleRanking ? "" : ` · 样本 ${item.n_raids} 团`}
              </div>
            </div>
            <div className="m-gear-item-price">
              <strong>{formatGearGold(item.median)}</strong>
              <span>{isArticleRanking ? "参考价" : "成交中位"}</span>
            </div>
            {!isArticleRanking && (
              <div className="m-gear-item-sub">
                <span>建议起拍 {formatGearGold(item.bid)}</span>
                <span>P75 {formatGearGold(item.p75)}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="m-gear-foot">
        {isArticleRanking
          ? `当前展示 P7 阶段社区物价排行 · 共 ${displayItems.length} 件`
          : showP7
            ? "当前展示 P7 阶段检测到的公开样本"
            : "当前展示历史阶段公开预览样本"}
        · 完整数据以来源为准
      </div>
    </div>
  );
}

function MobileNewsCard({ item }: { item: NewsItem }) {
  const className = `m-news-card ${item.is_pinned === 1 ? "pinned" : ""}`;
  const content = (
    <>
      <div className="m-news-card-top">
        <div className="m-news-card-tags">
          {item.is_pinned === 1 && <span className="m-news-pin">置顶</span>}
          <span className="m-news-kind">{item.kind_name}</span>
        </div>
        <span className="m-news-date">{formatNewsDate(item.published_at)}</span>
      </div>
      <h3 className="m-news-title">{item.title}</h3>
      {item.summary && <p className="m-news-summary">{item.summary}</p>}
      <div className="m-news-card-foot">
        <span className="m-news-source">{item.source_name}</span>
        {item.url && <span className="m-news-read">阅读原文 ›</span>}
      </div>
    </>
  );

  if (!item.url) {
    return <div className={className}>{content}</div>;
  }
  return (
    <a className={className} href={item.url} target="_blank" rel="noreferrer">
      {content}
    </a>
  );
}

export function MobileNewsPage() {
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

  return (
    <MobileShell title="资讯">
      <div className="m-news-hero">
        <div className="m-news-hero-top">
          <span className="m-news-hero-eyebrow">NEWS · GOLD · GEAR</span>
          <span className="m-news-hero-tag">时光服 · 无限服</span>
        </div>
        <h1>艾泽拉斯资讯</h1>
        <p>暴雪国服官网要闻、金币行情与装备参考价，一页掌握</p>

        <div className="m-news-hero-meta">
          <span>
            更新于{" "}
            {data?.last_refreshed_at ? formatDateTime(data.last_refreshed_at) : "—"}
          </span>
          <span>共 {newsItems.length} 条资讯</span>
        </div>
      </div>

      {error && (
        <div className="form-error m-news-error">
          <span>{error}</span>
          <button type="button" onClick={() => void load()}>
            重试
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="panel">
          <LoadingBlock text="正在加载资讯、金价与装备行情…" />
        </div>
      ) : (
        <>
          <section className="m-section">
            <div className="m-section-head">
              <h2>金币行情</h2>
              <span className="m-sub">点击查看走势</span>
            </div>
            {goldPayloads.length === 0 ? (
              <div className="panel m-news-empty">暂无金价行情数据</div>
            ) : (
              <div className="m-gold-list">
                {goldPayloads.map((payload) => (
                  <MobileGoldCard
                    key={payload.market}
                    payload={payload}
                    updatedAt={data?.last_refreshed_at}
                    onViewTrend={() => setTrendMarket(payload.market)}
                  />
                ))}
              </div>
            )}
            <div className="m-gold-note">
              数据来源：7881 公开报价 · 第三方市场样本，非暴雪官方汇率
            </div>
          </section>

          <section className="m-section">
            <div className="m-section-head">
              <h2>装备参考价</h2>
              <span className="m-gear-warn">仅供参考</span>
            </div>
            {!gearPayload ? (
              <div className="panel m-news-empty">暂无装备参考价数据</div>
            ) : (
              <MobileGearCard payload={gearPayload} />
            )}
            <div className="m-gold-note">
              数据来源：GearInsight 公开预览 · 第三方社区样本，仅供参考，非官方价格
            </div>
          </section>

          <section className="m-section">
            <div className="m-section-head">
              <h2>暴雪资讯</h2>
              <span className="m-sub">共 {newsItems.length} 条</span>
            </div>
            {newsItems.length === 0 ? (
              <div className="panel">
                <EmptyState
                  title="暂无资讯"
                  description="管理员拉取更新后，这里会展示暴雪官网最新资讯。"
                />
              </div>
            ) : (
              <div className="m-news-list">
                {newsItems.map((item) => (
                  <MobileNewsCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {trendMarket && (
        <MobileTrendModal market={trendMarket} onClose={() => setTrendMarket(null)} />
      )}
    </MobileShell>
  );
}
