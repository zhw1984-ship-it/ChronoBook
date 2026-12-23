import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, newsApi } from "../api";
import { useAuth, useToast } from "../auth";
import { GearIcon } from "../components/GearIcon";
import { GoldTrendChart } from "../components/GoldTrendChart";
import { DesktopShell } from "../components/Shell";
import { EmptyState, Icon, LoadingBlock } from "../components/ui";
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

function sortNewsItems(items: NewsItem[]): NewsItem[] {
  const timeOf = (item: NewsItem) => (item.published_at ? Date.parse(item.published_at) : 0);
  return [...items].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return b.is_pinned - a.is_pinned;
    const diff = timeOf(b) - timeOf(a);
    if (diff !== 0) return diff;
    return b.id - a.id;
  });
}

function GoldMarketCard({
  payload,
  updatedAt,
  onViewTrend,
}: {
  payload: GoldMarketPayload;
  updatedAt?: string | null;
  onViewTrend: () => void;
}) {
  const isTime = payload.market === "time";
  const dataUpdatedAt = payload.updated_at ?? updatedAt ?? null;
  return (
    <div
      className="panel news-gold-card clickable"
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
      <div className="news-gold-head">
        <div>
          <div className="news-gold-market">{payload.market_name}金价</div>
          <div className="news-gold-meta">
            {payload.price_basis} · 数据日期 {payload.updated_date ?? "—"}
          </div>
          <div className="news-gold-updated">
            数据更新时间：{dataUpdatedAt ? formatDateTime(dataUpdatedAt) : "—"}
          </div>
        </div>
        <span className="badge badge-gold">金价行情</span>
      </div>
      <div className="news-gold-main">
        <div className="news-gold-price">
          <span className="news-gold-currency">¥</span>
          {payload.average_price.toFixed(2)}
          <span className="news-gold-unit"> / 万金</span>
        </div>
        <div className="news-gold-sub">
          1 元 ≈ {formatGoldPerRmb(payload.average_gold_per_rmb)} 金 · 样本{" "}
          {payload.sample_count} 条
          {payload.listing_diff_percent !== null && (
            <span
              className={
                payload.listing_diff_percent >= 0 ? "news-diff-up" : "news-diff-down"
              }
            >
              较挂牌 {payload.listing_diff_percent >= 0 ? "+" : ""}
              {payload.listing_diff_percent.toFixed(2)}%
            </span>
          )}
        </div>
      </div>
      <table className="data-table news-gold-table">
        <thead>
          <tr>
            <th>区服</th>
            <th>阵营</th>
            <th className="num">元 / 万金</th>
            {isTime && <th className="num">挂牌价</th>}
            <th className="num">1 元 ≈ 金币</th>
          </tr>
        </thead>
        <tbody>
          {payload.quotes.map((quote) => (
            <tr key={`${quote.server}-${quote.camp}`}>
              <td>{quote.server}</td>
              <td>{quote.camp}</td>
              <td className="num">
                {quote.deal_price_per_10000 !== null
                  ? quote.deal_price_per_10000.toFixed(2)
                  : quote.price_per_10000.toFixed(2)}
              </td>
              {isTime && (
                <td className="num">
                  {quote.listing_price_per_10000 !== null
                    ? quote.listing_price_per_10000.toFixed(2)
                    : "—"}
                </td>
              )}
              <td className="num">
                {quote.gold_per_rmb !== null ? formatGoldPerRmb(quote.gold_per_rmb) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="news-gold-foot">
        <span>来源：{payload.source} · 第三方市场样本，非暴雪官方汇率</span>
        <button
          type="button"
          className="news-gold-trend-btn"
          onClick={(event) => {
            event.stopPropagation();
            onViewTrend();
          }}
        >
          查看近30天走势 ›
        </button>
      </div>
    </div>
  );
}

function GoldTrendModal({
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

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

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
    <div className="news-trend-overlay" onClick={onClose}>
      <div
        className="news-trend-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${data?.market_name ?? "金价"}历史走势`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="news-trend-head">
          <div>
            <div className="news-gold-market">{data?.market_name ?? "金价"}金价走势</div>
            <div className="news-trend-meta">
              近 {data?.days ?? 30} 天 · 数据更新时间：
              {data?.updated_at ? formatDateTime(data.updated_at) : "—"} · 共 {points.length}{" "}
              个数据点
            </div>
          </div>
          <button type="button" className="news-trend-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        {loading ? (
          <LoadingBlock text="正在加载历史走势…" />
        ) : error ? (
          <div className="news-trend-error">
            <span>{error}</span>
            <button type="button" className="btn" onClick={() => void load()}>
              重试
            </button>
          </div>
        ) : points.length === 0 ? (
          <div className="news-trend-empty">
            暂无历史金价记录。每日刷新后会自动保存当日最新金价，走势将逐步累计。
          </div>
        ) : (
          <>
            <div className="news-trend-stats">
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
            <div className="news-trend-chart-wrap">
              <GoldTrendChart points={points} width={760} height={290} />
            </div>
            {data?.note && <div className="news-trend-note">{data.note}</div>}
            <div className="news-trend-disclaimer">{data?.disclaimer}</div>
            <div className="news-trend-table-wrap">
              <table className="data-table news-trend-table">
                <thead>
                  <tr>
                    <th>日期</th>
                    <th className="num">元 / 万金</th>
                    <th className="num">1 元 ≈ 金币</th>
                    <th className="num">样本</th>
                    <th>来源</th>
                  </tr>
                </thead>
                <tbody>
                  {[...points].reverse().map((point) => (
                    <tr key={point.date}>
                      <td className="mono">{point.date}</td>
                      <td className="num">{point.price.toFixed(2)}</td>
                      <td className="num">{formatGoldPerRmb(point.gold_per_rmb)}</td>
                      <td className="num">{point.sample_count}</td>
                      <td>{point.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function GearPriceCard({ payload }: { payload: GearPricePayload }) {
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
    "P7 阶段（卡拉赞 / 格鲁尔 / 玛瑟里顿）暂未检测到公开 G 团成交样本，当前展示历史阶段公开预览样本。";
  return (
    <div className="panel news-gear-card">
      <div className="news-gold-head">
        <div>
          <div className="news-gold-market">时光服装备参考价</div>
          <div className="news-gold-meta">
            {payload.price_basis} · 数据时间 {payload.source_updated_at ?? "—"} ·{" "}
            {isArticleRanking
              ? `收录 ${displayItems.length} 件`
              : `公开预览 ${payload.items.length} / ${payload.sample_total} 件`}
          </div>
        </div>
        <span className="badge badge-gold">装备行情</span>
      </div>
      <div className={`news-p7-status ${p7Status}`}>
        <span className="news-p7-badge">{p7Badge}</span>
        <span>{p7Note}</span>
      </div>
      <div className="news-gear-disclaimer">
        <strong>仅供参考</strong>
        <span>
          {payload.disclaimer}
          {isArticleRanking ? "" : "公开接口仅展示部分样本，完整榜单以来源页面为准。"}
        </span>
      </div>
      {isArticleRanking ? (
        <table className="data-table news-gear-table news-gear-ranking-table">
          <thead>
            <tr>
              <th style={{ width: 82 }}>排名</th>
              <th>装备</th>
              <th>团本</th>
              <th className="num">最新参考价</th>
            </tr>
          </thead>
          <tbody>
            {displayItems.map((item, index) => (
              <tr key={item.item_id}>
                <td>
                  <span className={`news-gear-rank-badge rank-${index + 1}`}>
                    No.{index + 1}
                  </span>
                </td>
                <td>
                  <div className="news-gear-item-cell">
                    <GearIcon
                      iconUrl={item.icon_url}
                      name={item.name}
                      quality={item.quality}
                      size={28}
                    />
                    <span className={`news-gear-quality ${item.quality}`}>{item.name}</span>
                  </div>
                </td>
                <td>{item.raid_name}</td>
                <td className="num">
                  <strong>{formatGearGold(item.median)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="data-table news-gear-table">
          <thead>
            <tr>
              <th>装备</th>
              <th>团本 / 难度</th>
              <th className="num">建议起拍</th>
              <th className="num">成交中位</th>
              <th className="num">P75</th>
              <th className="num">样本团数</th>
            </tr>
          </thead>
          <tbody>
            {displayItems.map((item) => (
              <tr key={item.item_id}>
                <td>
                  <div className="news-gear-item-cell">
                    <GearIcon
                      iconUrl={item.icon_url}
                      name={item.name}
                      quality={item.quality}
                      size={28}
                    />
                    <span className={`news-gear-quality ${item.quality}`}>{item.name}</span>
                    {item.is_p7 && <span className="news-p7-tag">P7</span>}
                  </div>
                </td>
                <td>
                  {item.raid_name}
                  {item.difficulty ? ` · ${item.difficulty}` : ""}
                </td>
                <td className="num">{formatGearGold(item.bid)}</td>
                <td className="num">
                  <strong>{formatGearGold(item.median)}</strong>
                </td>
                <td className="num">{formatGearGold(item.p75)}</td>
                <td className="num">{item.n_raids}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="news-gold-foot">
        {isArticleRanking
          ? `当前展示 P7 阶段社区物价排行 · 共 ${displayItems.length} 件 · `
          : showP7
            ? "当前展示 P7 阶段检测到的公开样本 · "
            : "当前展示历史阶段公开预览样本 · "}
        来源：{payload.source} · 仅供参考，非官方价格
      </div>
    </div>
  );
}

export function NewsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = user?.role === 1;

  const [data, setData] = useState<NewsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [trendMarket, setTrendMarket] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setData(await newsApi.list());
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : "资讯列表加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const items = data?.items ?? [];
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

  const handleRefresh = async () => {
    if (!canManage || refreshing) return;
    setRefreshing(true);
    try {
      const result = await newsApi.refresh();
      setData({ items: sortNewsItems(result.items), last_refreshed_at: result.last_refreshed_at });
      showToast(result.message, result.errors.length ? "error" : "success");
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "拉取更新失败", "error");
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggle = async (item: NewsItem, field: "is_pinned" | "is_banner") => {
    if (!canManage || updatingId !== null) return;
    setUpdatingId(item.id);
    const nextValue = item[field] === 1 ? 0 : 1;
    try {
      const updated = await newsApi.updateDisplay(item.id, { [field]: nextValue });
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: sortNewsItems(
                prev.items.map((entry) => (entry.id === updated.id ? updated : entry)),
              ),
            }
          : prev,
      );
      if (field === "is_pinned") {
        showToast(nextValue === 1 ? "已置顶该资讯" : "已取消置顶", "success");
      } else {
        showToast(
          nextValue === 1 ? "已设为首页 Banner" : "已取消首页 Banner 展示",
          "success",
        );
      }
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "配置保存失败", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">NEWS · 暴雪资讯、金价与装备行情</div>
          <h1>艾泽拉斯资讯中心</h1>
          <p>汇总魔兽世界国服官网资讯、时光服与无限服金币行情及装备参考价，可手动拉取更新并配置置顶与首页 Banner。</p>
        </div>
        <div className="heading-actions">
          {canManage ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
            >
              <Icon name="switch" size={15} />
              {refreshing ? "正在拉取…" : "手动拉取更新"}
            </button>
          ) : (
            <span className="news-readonly-tip">当前为只读视图，仅管理员可拉取与配置</span>
          )}
        </div>
      </div>

      <div className="notice-banner news-refresh-bar">
        <span>
          最近拉取时间：
          <strong>
            {data?.last_refreshed_at ? formatDateTime(data.last_refreshed_at) : "尚未拉取"}
          </strong>
          {" · "}共 {items.length} 条资讯，其中 {goldPayloads.length} 条金价行情
          {gearPayload ? "、1 条装备行情" : ""}
        </span>
        <span className="news-source-note">
          资讯来源：魔兽世界国服官网 · 金价来源：7881 公开报价 · 装备参考价来源：GearInsight / 社区物价排行（第三方数据，仅供参考）
        </span>
      </div>

      {loadError && <div className="form-error">{loadError}</div>}

      {loading && !data ? (
        <div className="panel">
          <LoadingBlock text="正在加载资讯与金价行情…" />
        </div>
      ) : (
        <>
          <section className="news-gold-section">
            <div className="news-section-head">
              <div>
                <h2>金币价格行情</h2>
                <p>点击金价卡片查看近 30 天走势；每日拉取会保存当天最新金价并标注数据更新时间。</p>
              </div>
            </div>
            {goldPayloads.length === 0 ? (
              <div className="panel news-empty-gold">
                <span>暂无金价数据{canManage ? "，点击右上角「手动拉取更新」获取最新行情。" : "。"}</span>
              </div>
            ) : (
              <div className={`news-gold-grid ${goldPayloads.length === 1 ? "single" : ""}`}>
                {goldPayloads.map((payload) => (
                  <GoldMarketCard
                    key={payload.market}
                    payload={payload}
                    updatedAt={data?.last_refreshed_at}
                    onViewTrend={() => setTrendMarket(payload.market)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="news-gear-section">
            <div className="news-section-head">
              <div>
                <h2>
                  装备价格参考
                  <span className="news-gear-warn">仅供参考</span>
                </h2>
                <p>整理 P7 阶段（卡拉赞 / 格鲁尔 / 玛瑟里顿）装备参考价，来源为公开 G 团成交样本与社区物价排行，非官方价格。</p>
              </div>
            </div>
            {gearPayload ? (
              <GearPriceCard payload={gearPayload} />
            ) : (
              <div className="panel news-empty-gold">
                <span>
                  暂无装备参考价数据
                  {canManage ? "，点击右上角「手动拉取更新」获取。" : "。"}
                </span>
              </div>
            )}
          </section>

          <section className="panel news-list-panel">
            <div className="panel-title-row">
              <h3>资讯列表</h3>
              <span className="count-pill">共 {items.length} 条</span>
            </div>
            {items.length === 0 ? (
              <EmptyState
                title="暂无资讯"
                description={
                  canManage
                    ? "点击右上角「手动拉取更新」，即可从暴雪官网、7881 与 GearInsight 获取最新资讯、金价和装备参考价。"
                    : "管理员尚未拉取资讯，请稍后再来看看。"
                }
              />
            ) : (
              <table className="data-table news-table">
                <thead>
                  <tr>
                    <th style={{ width: 78 }}>置顶</th>
                    <th style={{ width: 104 }}>类型</th>
                    <th>标题与摘要</th>
                    <th style={{ width: 112 }}>发布时间</th>
                    <th style={{ width: 112 }}>首页 Banner</th>
                    <th style={{ width: 236 }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className={item.is_pinned === 1 ? "news-row-pinned" : ""}>
                      <td>
                        {item.is_pinned === 1 ? (
                          <span className="badge badge-gold">置顶</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${item.kind === 1 ? "badge-system" : "badge-gold"}`}
                        >
                          {item.kind_name}
                        </span>
                      </td>
                      <td>
                        <div className="news-row-title">
                          {item.url ? (
                            <a href={item.url} target="_blank" rel="noreferrer">
                              {item.title}
                            </a>
                          ) : (
                            item.title
                          )}
                        </div>
                        {item.summary && <div className="news-row-summary">{item.summary}</div>}
                        <div className="news-row-meta">{item.source_name}</div>
                      </td>
                      <td className="mono">
                        {item.kind === 2
                          ? "实时行情"
                          : item.kind === 3
                            ? "装备参考价"
                            : formatNewsDate(item.published_at)}
                      </td>
                      <td>
                        {item.is_banner === 1 ? (
                          <span className="badge badge-income">Banner 展示中</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        {canManage ? (
                          <div className="news-row-actions">
                            <button
                              type="button"
                              className={`news-toggle-btn ${item.is_pinned === 1 ? "active" : ""}`}
                              disabled={updatingId === item.id}
                              onClick={() => void handleToggle(item, "is_pinned")}
                            >
                              {item.is_pinned === 1 ? "取消置顶" : "置顶"}
                            </button>
                            <button
                              type="button"
                              className={`news-toggle-btn ${item.is_banner === 1 ? "active" : ""}`}
                              disabled={updatingId === item.id}
                              onClick={() => void handleToggle(item, "is_banner")}
                            >
                              {item.is_banner === 1 ? "取消 Banner" : "设为 Banner"}
                            </button>
                            {item.url && (
                              <a
                                className="link-action"
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                原文
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="muted">仅管理员可配置</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
      {trendMarket && (
        <GoldTrendModal market={trendMarket} onClose={() => setTrendMarket(null)} />
      )}
    </DesktopShell>
  );
}
