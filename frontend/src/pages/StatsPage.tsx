import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ApiError,
  categoriesApi,
  charactersApi,
  raidInstancesApi,
  statsApi,
} from "../api";
import { useToast } from "../auth";
import { DesktopShell } from "../components/Shell";
import { PosterModal } from "../components/PosterModal";
import { EmptyState, LoadingBlock, MultiSelect } from "../components/ui";
import { buildStatsPosterData, formatPosterDateRange } from "../poster";
import type {
  Category,
  Character,
  ExpenseCategoryShare,
  PersonalStats,
  RaidInstance,
  TrendPoint,
} from "../types";
import {
  RANGE_PRESET_LABELS,
  formatDate,
  formatDateTime,
  formatMoney,
  formatSignedMoney,
  makeRangeValue,
  rangeToQuery,
  type RangePreset,
  type RangeValue,
} from "../utils";

const STATS_PRESETS: RangePreset[] = ["week", "month", "last_month", "last30", "custom"];
const PALETTE = ["#e5c26b", "#6ea8ff", "#f08a7e", "#5fd6a0", "#b48cf2", "#e29a55", "#6ed0d8"];

function compactMoney(copper: number): string {
  if (copper <= 0) return "0";
  const gold = copper / 10000;
  if (gold >= 100) return `${Math.round(gold)}金`;
  return `${Math.round(gold * 100) / 100}金`;
}

function shortDate(value: string): string {
  return value.slice(5, 10);
}

function TrendChart({ trend, granularity }: { trend: TrendPoint[]; granularity: string }) {
  const width = 720;
  const height = 236;
  const padL = 58;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxValue = Math.max(
    1,
    ...trend.flatMap((item) => [item.income_copper, item.expense_copper]),
  );
  const slot = trend.length > 0 ? innerW / trend.length : innerW;
  const barWidth = Math.max(2, Math.min(22, slot * 0.3));
  const gridValues = [0, 0.25, 0.5, 0.75, 1];
  const labelIndexes = new Set<number>();
  if (trend.length <= 8) {
    trend.forEach((_, index) => labelIndexes.add(index));
  } else {
    labelIndexes.add(0);
    labelIndexes.add(Math.floor((trend.length - 1) / 2));
    labelIndexes.add(trend.length - 1);
  }

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="收支趋势">
        {gridValues.map((ratio) => {
          const y = padT + innerH - innerH * ratio;
          return (
            <g key={ratio}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="rgba(148, 170, 200, 0.14)"
                strokeDasharray="3 5"
              />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="chart-axis-text">
                {compactMoney(Math.round(maxValue * ratio))}
              </text>
            </g>
          );
        })}
        {trend.map((item, index) => {
          const center = padL + index * slot + slot / 2;
          const incomeHeight = (item.income_copper / maxValue) * innerH;
          const expenseHeight = (item.expense_copper / maxValue) * innerH;
          const label =
            granularity === "week" ? `${item.bucket_start} 起一周` : item.bucket_start;
          return (
            <g key={item.bucket_start}>
              <title>
                {`${label}｜收入 ${formatMoney(item.income_copper)}｜支出 ${formatMoney(
                  item.expense_copper,
                )}｜净额 ${item.net_copper >= 0 ? "+" : "-"}${formatMoney(Math.abs(item.net_copper))}`}
              </title>
              {item.income_copper > 0 && (
                <rect
                  x={center - barWidth - 1}
                  y={padT + innerH - incomeHeight}
                  width={barWidth}
                  height={Math.max(incomeHeight, 1.5)}
                  rx={1.5}
                  fill="#5fd6a0"
                  opacity={0.92}
                />
              )}
              {item.expense_copper > 0 && (
                <rect
                  x={center + 1}
                  y={padT + innerH - expenseHeight}
                  width={barWidth}
                  height={Math.max(expenseHeight, 1.5)}
                  rx={1.5}
                  fill="#f08a7e"
                  opacity={0.92}
                />
              )}
              {labelIndexes.has(index) && (
                <text
                  x={center}
                  y={height - 8}
                  textAnchor="middle"
                  className="chart-axis-text"
                >
                  {shortDate(item.bucket_start)}
                </text>
              )}
            </g>
          );
        })}
        <line
          x1={padL}
          x2={width - padR}
          y1={padT + innerH}
          y2={padT + innerH}
          stroke="rgba(148, 170, 200, 0.32)"
        />
      </svg>
      <div className="chart-legend">
        <span><i style={{ background: "#5fd6a0" }} />收入</span>
        <span><i style={{ background: "#f08a7e" }} />支出</span>
        <span className="muted">将鼠标悬停在柱形上查看具体金额</span>
      </div>
    </div>
  );
}

function ExpenseShareDonut({
  items,
  totalExpense,
}: {
  items: ExpenseCategoryShare[];
  totalExpense: number;
}) {
  if (items.length === 0) {
    return <div className="chart-empty">本期暂无支出记录</div>;
  }
  let cursor = 0;
  const segments = items.map((item, index) => {
    const start = cursor;
    cursor += item.percentage;
    return `${PALETTE[index % PALETTE.length]} ${start}% ${cursor}%`;
  });
  return (
    <div className="share-layout">
      <div
        className="donut"
        style={{ background: `conic-gradient(${segments.join(", ")})` }}
      >
        <div className="donut-hole">
          <span>支出合计</span>
          <strong>{formatMoney(totalExpense)}</strong>
        </div>
      </div>
      <div className="share-legend">
        {items.map((item, index) => (
          <div key={`${item.category_name}-${item.category_id ?? "other"}`} className="share-row">
            <span
              className="legend-dot"
              style={{ background: PALETTE[index % PALETTE.length] }}
            />
            <span className="share-name">{item.category_name}</span>
            <span className="share-amount">{formatMoney(item.amount_copper)}</span>
            <span className="share-percent">{item.percentage.toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StatsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [meta, setMeta] = useState<{
    categories: Category[];
    characters: Character[];
    instances: RaidInstance[];
  }>({ categories: [], characters: [], instances: [] });
  const [range, setRange] = useState<RangeValue>(makeRangeValue("week"));
  const [characterIds, setCharacterIds] = useState<number[]>([]);
  const [instanceIds, setInstanceIds] = useState<number[]>([]);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [stats, setStats] = useState<PersonalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [posterOpen, setPosterOpen] = useState(false);

  useEffect(() => {
    Promise.all([categoriesApi.list(), charactersApi.list(), raidInstancesApi.list()])
      .then(([categories, characters, instances]) => {
        setMeta({ categories, characters, instances });
      })
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "筛选项加载失败", "error");
      });
  }, [showToast]);

  const rangeQuery = useMemo(() => rangeToQuery(range), [range]);
  const query = useMemo(
    () => ({
      ...rangeQuery,
      character_ids: characterIds,
      raid_instance_ids: instanceIds,
      category_ids: categoryIds,
    }),
    [rangeQuery, characterIds, instanceIds, categoryIds],
  );

  useEffect(() => {
    if (range.preset === "custom" && (!range.startDate || !range.endDate)) {
      setError("请选择完整的开始与结束日期");
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    statsApi
      .personal(query)
      .then((data) => {
        if (active) setStats(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "统计加载失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, range.preset, range.startDate, range.endDate]);

  const categoryOptions = meta.categories.map((item) => ({
    value: item.id,
    label: `${item.type === 1 ? "收" : "支"} · ${item.name}`,
  }));
  const characterOptions = meta.characters.map((item) => ({
    value: item.id,
    label: item.name,
  }));
  const instanceOptions = meta.instances.map((item) => ({
    value: item.id,
    label: item.name,
  }));

  const net = stats?.net_income_copper ?? 0;
  const rangeTitle = range.preset === "custom" ? "区间" : RANGE_PRESET_LABELS[range.preset];
  const posterData = useMemo(() => {
    if (!stats) return null;
    const names = (items: Array<{ id: number; name: string }>, ids: number[]) =>
      items.filter((item) => ids.includes(item.id)).map((item) => item.name);
    const filters: string[] = [];
    const characterNames = names(meta.characters, characterIds);
    const instanceNames = names(meta.instances, instanceIds);
    const categoryNames = names(meta.categories, categoryIds);
    if (characterNames.length > 0) filters.push(`角色：${characterNames.join("、")}`);
    if (instanceNames.length > 0) filters.push(`副本：${instanceNames.join("、")}`);
    if (categoryNames.length > 0) filters.push(`分类：${categoryNames.join("、")}`);
    return buildStatsPosterData(stats, {
      eyebrow: "STATS REPORT · 收支统计",
      title: `${rangeTitle}收支报告`,
      subtitle: `${formatPosterDateRange(stats.start_at, stats.end_at)} · 共 ${
        stats.transaction_count
      } 笔${filters.length > 0 ? ` · ${filters.join(" · ")}` : ""}`,
    });
  }, [stats, meta, characterIds, instanceIds, categoryIds, rangeTitle]);

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">STATISTICS · 个人统计</div>
          <h1>打团收支报表</h1>
          <p>看清每一次冒险的收益与投入，所有统计均排除隐藏与已删除流水。</p>
        </div>
        {stats && (
          <div className="stats-heading-side">
            <div className="stats-period">
              {formatDate(stats.start_at)} 至 {formatDate(stats.end_at)} ·{" "}
              {stats.granularity === "week" ? "按周聚合" : "按日聚合"}
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm poster-trigger-btn"
              disabled={stats.transaction_count === 0}
              onClick={() => setPosterOpen(true)}
            >
              生成分享海报
            </button>
          </div>
        )}
      </div>

      <section className="panel filter-panel stats-filter">
        <div className="filter-row">
          <span className="filter-label">时间范围</span>
          <div className="preset-group">
            {STATS_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`preset-chip ${range.preset === preset ? "active" : ""}`}
                onClick={() => setRange({ ...range, preset })}
              >
                {RANGE_PRESET_LABELS[preset]}
              </button>
            ))}
          </div>
          {range.preset === "custom" && (
            <div className="custom-date-group">
              <input
                className="input date-input"
                type="date"
                value={range.startDate}
                onChange={(event) => setRange({ ...range, startDate: event.target.value })}
              />
              <span className="date-sep">至</span>
              <input
                className="input date-input"
                type="date"
                value={range.endDate}
                onChange={(event) => setRange({ ...range, endDate: event.target.value })}
              />
            </div>
          )}
        </div>
        <div className="filter-row second">
          <MultiSelect
            options={characterOptions}
            value={characterIds}
            onChange={setCharacterIds}
            placeholder="全部角色"
            width={200}
          />
          <MultiSelect
            options={instanceOptions}
            value={instanceIds}
            onChange={setInstanceIds}
            placeholder="全部副本"
            width={200}
          />
          <MultiSelect
            options={categoryOptions}
            value={categoryIds}
            onChange={setCategoryIds}
            placeholder="全部分类"
            width={220}
          />
          {(characterIds.length > 0 || instanceIds.length > 0 || categoryIds.length > 0) && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setCharacterIds([]);
                setInstanceIds([]);
                setCategoryIds([]);
              }}
            >
              清空筛选
            </button>
          )}
        </div>
      </section>

      {error && <div className="form-error stats-error">{error}</div>}

      {loading && !stats ? (
        <div className="panel">
          <LoadingBlock text="正在计算统计报表…" />
        </div>
      ) : stats ? (
        <>
          <section className="metric-grid">
            <div className="metric-card">
              <span className="metric-label">总收入</span>
              <strong className="metric-value income">{formatMoney(stats.total_income_copper)}</strong>
            </div>
            <div className="metric-card">
              <span className="metric-label">总支出</span>
              <strong className="metric-value expense">{formatMoney(stats.total_expense_copper)}</strong>
            </div>
            <div className="metric-card">
              <span className="metric-label">净收益</span>
              <strong className={`metric-value ${net >= 0 ? "income" : "expense"}`}>
                {formatSignedMoney(Math.abs(net), net >= 0 ? 1 : 2)}
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-label">记账笔数</span>
              <strong className="metric-value">{stats.transaction_count}</strong>
            </div>
            <div className="metric-card">
              <span className="metric-label">打团场次</span>
              <strong className="metric-value">{stats.raid_session_count}</strong>
            </div>
          </section>

          {stats.transaction_count === 0 ? (
            <div className="panel">
              <EmptyState
                title="这个时间范围内还没有流水"
                description="记下一笔打团收支，或者调整筛选条件后再看看。"
                action={
                  <button type="button" className="btn btn-primary" onClick={() => navigate("/")}>
                    去记一笔
                  </button>
                }
              />
            </div>
          ) : (
            <>
              <section className="stats-chart-grid">
                <div className="panel chart-panel trend-panel">
                  <div className="panel-title-row">
                    <h3>收支趋势</h3>
                    <span className="muted">
                      {stats.granularity === "week" ? "跨度超过 62 天，按周展示" : "按日展示"}
                    </span>
                  </div>
                  <TrendChart trend={stats.trend} granularity={stats.granularity} />
                </div>
                <div className="panel chart-panel share-panel">
                  <div className="panel-title-row">
                    <h3>支出分类占比</h3>
                    <span className="muted">最多展示 6 项</span>
                  </div>
                  <ExpenseShareDonut
                    items={stats.expense_category_share}
                    totalExpense={stats.total_expense_copper}
                  />
                </div>
              </section>

              <section className="stats-two-col">
                <div className="panel">
                  <div className="panel-title-row">
                    <h3>角色净收益排行</h3>
                    <span className="muted">按净收益从高到低</span>
                  </div>
                  <table className="data-table compact-table">
                    <thead>
                      <tr>
                        <th>角色</th>
                        <th className="num">收入</th>
                        <th className="num">支出</th>
                        <th className="num">净收益</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.character_ranking.map((item) => (
                        <tr key={item.character_id ?? "none"}>
                          <td>
                            {item.character_name}
                            {item.character_deleted && <em className="deleted-tag">已删除</em>}
                            {item.character_id === null && (
                              <span className="badge badge-muted" style={{ marginLeft: 8 }}>
                                未指定
                              </span>
                            )}
                          </td>
                          <td className="num income">{formatMoney(item.income_copper)}</td>
                          <td className="num expense">{formatMoney(item.expense_copper)}</td>
                          <td className={`num ${item.net_copper >= 0 ? "income" : "expense"}`}>
                            {formatSignedMoney(
                              Math.abs(item.net_copper),
                              item.net_copper >= 0 ? 1 : 2,
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="panel">
                  <div className="panel-title-row">
                    <h3>副本净收益排行</h3>
                    <span className="muted">未指定副本不参与排行</span>
                  </div>
                  {stats.raid_instance_ranking.length === 0 ? (
                    <div className="chart-empty">暂无关联副本的流水</div>
                  ) : (
                    <table className="data-table compact-table">
                      <thead>
                        <tr>
                          <th>副本</th>
                          <th className="num">笔数</th>
                          <th className="num">收入</th>
                          <th className="num">支出</th>
                          <th className="num">净收益</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.raid_instance_ranking.map((item) => (
                          <tr key={item.raid_instance_id}>
                            <td>{item.raid_instance_name}</td>
                            <td className="num">{item.transaction_count}</td>
                            <td className="num income">{formatMoney(item.income_copper)}</td>
                            <td className="num expense">{formatMoney(item.expense_copper)}</td>
                            <td className={`num ${item.net_copper >= 0 ? "income" : "expense"}`}>
                              {formatSignedMoney(
                                Math.abs(item.net_copper),
                                item.net_copper >= 0 ? 1 : 2,
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>

              <section className="stats-two-col">
                <div className="panel">
                  <div className="panel-title-row">
                    <h3>购买装备分析</h3>
                    <span className="muted">
                      共 {stats.item_trade_stats.purchased_count} 笔 · 合计{" "}
                      {formatMoney(stats.item_trade_stats.purchased_total_copper)}
                    </span>
                  </div>
                  {stats.item_trade_stats.purchased_items.length === 0 ? (
                    <div className="chart-empty">当前范围内没有带物品名称的购买支出</div>
                  ) : (
                    <table className="data-table compact-table">
                      <thead>
                        <tr>
                          <th>物品</th>
                          <th className="num">笔数</th>
                          <th className="num">总金额</th>
                          <th className="num">均价</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.item_trade_stats.purchased_items.map((item) => (
                          <tr key={item.item_name}>
                            <td>{item.item_name}</td>
                            <td className="num">{item.transaction_count}</td>
                            <td className="num expense">{formatMoney(item.total_copper)}</td>
                            <td className="num">{formatMoney(item.avg_copper)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="panel">
                  <div className="panel-title-row">
                    <h3>出售装备分析</h3>
                    <span className="muted">
                      共 {stats.item_trade_stats.sold_count} 笔 · 合计{" "}
                      {formatMoney(stats.item_trade_stats.sold_total_copper)}
                    </span>
                  </div>
                  {stats.item_trade_stats.sold_items.length === 0 ? (
                    <div className="chart-empty">当前范围内没有带物品名称的出售收入</div>
                  ) : (
                    <table className="data-table compact-table">
                      <thead>
                        <tr>
                          <th>物品</th>
                          <th className="num">笔数</th>
                          <th className="num">总金额</th>
                          <th className="num">均价</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.item_trade_stats.sold_items.map((item) => (
                          <tr key={item.item_name}>
                            <td>{item.item_name}</td>
                            <td className="num">{item.transaction_count}</td>
                            <td className="num income">{formatMoney(item.total_copper)}</td>
                            <td className="num">{formatMoney(item.avg_copper)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>

              <section className="panel">
                <div className="panel-title-row">
                  <h3>分类汇总明细</h3>
                  <span className="muted">共 {stats.category_breakdown.length} 个分类</span>
                </div>
                <table className="data-table compact-table">
                  <thead>
                    <tr>
                      <th>分类</th>
                      <th>类型</th>
                      <th className="num">笔数</th>
                      <th className="num">收入</th>
                      <th className="num">支出</th>
                      <th className="num">净额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.category_breakdown.map((item) => (
                      <tr key={`${item.category_id}-${item.type}`}>
                        <td>{item.category_name}</td>
                        <td>
                          <span
                            className={`badge ${
                              item.type === 1 ? "badge-income" : "badge-expense"
                            }`}
                          >
                            {item.type === 1 ? "收入" : "支出"}
                          </span>
                        </td>
                        <td className="num">{item.transaction_count}</td>
                        <td className="num income">{formatMoney(item.income_copper)}</td>
                        <td className="num expense">{formatMoney(item.expense_copper)}</td>
                        <td className={`num ${item.net_copper >= 0 ? "income" : "expense"}`}>
                          {formatSignedMoney(
                            Math.abs(item.net_copper),
                            item.net_copper >= 0 ? 1 : 2,
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="stats-footnote">
                  统计口径更新时间：{stats.end_at ? formatDateTime(stats.end_at) : "—"}
                </div>
              </section>
            </>
          )}
        </>
      ) : (
        !error && (
          <div className="panel">
            <EmptyState title="暂无统计数据" />
          </div>
        )
      )}

      <PosterModal
        open={posterOpen}
        data={posterData}
        onClose={() => setPosterOpen(false)}
      />
    </DesktopShell>
  );
}
