import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  achievementsApi,
  ApiError,
  categoriesApi,
  charactersApi,
  dashboardApi,
  newsApi,
  raidInstancesApi,
  transactionsApi,
} from "../api";
import { useAuth, useToast } from "../auth";
import {
  AchievementBadge,
  getCurrentAchievementCode,
} from "../components/AchievementBadge";
import { DesktopShell } from "../components/Shell";
import { TransactionForm } from "../components/TransactionForm";
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  LoadingBlock,
  Modal,
  MultiSelect,
} from "../components/ui";
import type {
  AchievementSummary,
  Category,
  Character,
  DashboardOverview,
  NewsItem,
  RaidInstance,
  Transaction,
  TransactionList,
} from "../types";
import {
  RANGE_PRESET_LABELS,
  SOURCE_LABELS,
  formatDateTime,
  formatMoney,
  formatGold,
  formatSignedGold,
  formatSignedMoney,
  makeRangeValue,
  rangeToQuery,
  type RangePreset,
  type RangeValue,
} from "../utils";

const RANGE_PRESETS: RangePreset[] = ["all", "week", "month", "last_month", "last30", "custom"];

export function HomePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [meta, setMeta] = useState<{
    categories: Category[];
    characters: Character[];
    instances: RaidInstance[];
  }>({ categories: [], characters: [], instances: [] });
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [achievements, setAchievements] = useState<AchievementSummary | null>(null);
  const [banners, setBanners] = useState<NewsItem[]>([]);
  const [metaKey, setMetaKey] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  const [range, setRange] = useState<RangeValue>(makeRangeValue("all"));
  const [typeFilter, setTypeFilter] = useState<"" | "1" | "2">("");
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [characterIds, setCharacterIds] = useState<number[]>([]);
  const [instanceIds, setInstanceIds] = useState<number[]>([]);
  const [sources, setSources] = useState<number[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [includeHidden, setIncludeHidden] = useState(false);
  const [page, setPage] = useState(1);
  const [jumpPage, setJumpPage] = useState("1");

  const [list, setList] = useState<TransactionList | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");

  const [drawer, setDrawer] = useState<{ mode: "edit"; tx: Transaction } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      dashboardApi.overview(),
      categoriesApi.list(),
      charactersApi.list(),
      raidInstancesApi.list(),
    ])
      .then(([overviewData, categories, characters, instances]) => {
        if (!active) return;
        setOverview(overviewData);
        setMeta({ categories, characters, instances });
      })
      .catch((error) => {
        if (active) {
          showToast(error instanceof ApiError ? error.message : "基础数据加载失败", "error");
        }
      });
    return () => {
      active = false;
    };
  }, [metaKey, showToast]);

  useEffect(() => {
    let active = true;
    achievementsApi
      .me()
      .then((data) => {
        if (active) setAchievements(data);
      })
      .catch(() => {
        // 成就信息加载失败时不影响账本主流程
      });
    return () => {
      active = false;
    };
  }, [metaKey]);

  useEffect(() => {
    let active = true;
    newsApi
      .banners()
      .then((data) => {
        if (active) setBanners(data);
      })
      .catch(() => {
        // 首页 Banner 加载失败时不影响账本主流程
      });
    return () => {
      active = false;
    };
  }, [metaKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim());
      setPage(1);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  const rangeQuery = useMemo(() => rangeToQuery(range), [range]);

  const query = useMemo(
    () => ({
      ...rangeQuery,
      type: typeFilter ? Number(typeFilter) : undefined,
      category_ids: categoryIds,
      character_ids: characterIds,
      raid_instance_ids: instanceIds,
      sources,
      keyword: keyword || undefined,
      include_hidden: includeHidden,
    }),
    [
      rangeQuery,
      typeFilter,
      categoryIds,
      characterIds,
      instanceIds,
      sources,
      keyword,
      includeHidden,
    ],
  );

  useEffect(() => {
    let active = true;
    setListLoading(true);
    setListError("");
    transactionsApi
      .list({ ...query, page, page_size: 10 })
      .then((data) => {
        if (!active) return;
        setList(data);
        if (data.page !== page) setPage(data.page);
      })
      .catch((error) => {
        if (!active) return;
        setListError(error instanceof ApiError ? error.message : "流水加载失败");
      })
      .finally(() => {
        if (active) setListLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, page, refreshKey]);

  const refreshAll = useCallback(() => {
    setRefreshKey((value) => value + 1);
    setMetaKey((value) => value + 1);
  }, []);

  const resetFilters = () => {
    setRange(makeRangeValue("all"));
    setTypeFilter("");
    setCategoryIds([]);
    setCharacterIds([]);
    setInstanceIds([]);
    setSources([]);
    setKeywordInput("");
    setKeyword("");
    setIncludeHidden(false);
    setPage(1);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await transactionsApi.remove(deleteTarget.id);
      showToast("流水已删除", "success");
      setDeleteTarget(null);
      refreshAll();
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleHiddenToggle = async (tx: Transaction) => {
    try {
      await transactionsApi.setHidden(tx.id, tx.hidden === 1 ? 0 : 1);
      showToast(tx.hidden === 1 ? "已取消隐藏" : "已隐藏该流水", "success");
      refreshAll();
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "操作失败", "error");
    }
  };

  const categoryOptions = meta.categories.map((item) => ({
    value: item.id,
    label: `${item.type === 1 ? "收" : "支"} · ${item.name}`,
  }));
  const characterOptions = meta.characters.map((item) => ({
    value: item.id,
    label: `${item.name}${item.is_default ? "（默认）" : ""}`,
  }));
  const instanceOptions = meta.instances.map((item) => ({
    value: item.id,
    label: item.name,
  }));
  const sourceOptions = Object.entries(SOURCE_LABELS)
    .filter(([key]) => key !== "0")
    .map(([value, label]) => ({ value: Number(value), label }));

  const totalPages = list?.total_pages ?? 0;
  const currentPage = list?.page ?? page;
  const items = list?.items ?? [];

  const displayName = user?.nickname || user?.username || "冒险者";
  const unlockedCount = achievements?.unlocked_count ?? 0;
  const totalCount = achievements?.total_count ?? 0;
  const achievementPercent = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  return (
    <DesktopShell>
      <div className="home-layout">
        <aside className="home-side">
          <div className="side-profile">
            <span className="side-avatar">{displayName.slice(0, 1).toUpperCase()}</span>
            <div>
              <div className="side-name">{displayName}</div>
              <div className="side-role">
                @{user?.username} · {user?.role === 1 ? "系统管理员" : "冒险者"}
              </div>
            </div>
          </div>

          <div className="side-label">当前称号</div>
          <div className="side-title-card income">
            <AchievementBadge
              code={getCurrentAchievementCode(achievements, 1) ?? "income_novice"}
              unlocked={Boolean(achievements?.income_title)}
              size={36}
              metric={1}
            />
            <div className="side-title-info">
              <span>收入称号</span>
              <strong>{achievements?.income_title ?? "尚未解锁"}</strong>
              <em>累计收入 {formatMoney(achievements?.total_income_copper ?? 0)}</em>
            </div>
          </div>
          <div className="side-title-card expense">
            <AchievementBadge
              code={getCurrentAchievementCode(achievements, 2) ?? "expense_rookie"}
              unlocked={Boolean(achievements?.expense_title)}
              size={36}
              metric={2}
            />
            <div className="side-title-info">
              <span>支出称号</span>
              <strong>{achievements?.expense_title ?? "尚未解锁"}</strong>
              <em>累计支出 {formatMoney(achievements?.total_expense_copper ?? 0)}</em>
            </div>
          </div>

          <div className="side-stats-row">
            <div>
              <span>已解锁称号</span>
              <strong>
                {unlockedCount} / {totalCount}
              </strong>
            </div>
            <div>
              <span>角色数量</span>
              <strong>{meta.characters.length}</strong>
            </div>
          </div>

          <div className="side-label">快捷入口</div>
          <div className="side-chips">
            <Link to="/new" className="side-chip active">
              记一笔
            </Link>
            <Link to="/stats" className="side-chip">
              统计
            </Link>
            <Link to="/achievements" className="side-chip">
              成就
            </Link>
            <Link to="/news" className="side-chip">
              资讯
            </Link>
            <Link to="/characters" className="side-chip">
              角色
            </Link>
            <Link to="/import" className="side-chip">
              插件同步
            </Link>
          </div>

          <div className="side-gauge">
            <div className="side-gauge-head">
              <span>成就解锁进度</span>
              <strong>{achievementPercent}%</strong>
            </div>
            <div className="side-gauge-bar">
              <span style={{ width: `${achievementPercent}%` }} />
            </div>
            <div className="side-gauge-foot">
              已解锁 {unlockedCount} / {totalCount} 个称号
            </div>
          </div>
        </aside>

        <div className="home-main">
          <section className="home-hero">
            <div className="hero-left">
              <div className="hero-kicker">TOTAL OVERVIEW · 累计收支总览</div>
              <div className="hero-metric">
                <span
                  className={`hero-net ${
                    (overview?.total_net_copper ?? 0) < 0 ? "negative" : ""
                  }`}
                >
                  {formatSignedGold(
                    Math.abs(overview?.total_net_copper ?? 0),
                    (overview?.total_net_copper ?? 0) >= 0 ? 1 : 2,
                  )}
                </span>
                <span className="hero-net-label">累计净收益</span>
              </div>
            </div>
            <div className="hero-divider" />
            <div className="hero-stat">
              <span>累计收入</span>
              <strong className="income">
                {formatGold(overview?.total_income_copper ?? 0)}
              </strong>
            </div>
            <div className="hero-stat">
              <span>累计支出</span>
              <strong className="expense">
                {formatGold(overview?.total_expense_copper ?? 0)}
              </strong>
            </div>
            <div className="hero-right">
              <Link to="/stats" className="hero-icon-btn" title="查看统计">
                <Icon name="chart" size={16} />
              </Link>
              <Link to="/new" className="hero-primary-btn">
                <Icon name="plus" size={15} />
                记一笔
              </Link>
            </div>
          </section>

          <section className="overview-grid">
            <div className="overview-card income">
              <div className="overview-label">
                <span className="overview-icon">
                  <Icon name="trendUp" size={14} />
                </span>
                本CD收入
              </div>
              <div className="overview-value">{formatGold(overview?.week_income_copper ?? 0)}</div>
              <div className="overview-foot">周一至周日累计</div>
            </div>
            <div className="overview-card expense">
              <div className="overview-label">
                <span className="overview-icon">
                  <Icon name="trendDown" size={14} />
                </span>
                本CD支出
              </div>
              <div className="overview-value">{formatGold(overview?.week_expense_copper ?? 0)}</div>
              <div className="overview-foot">拍装备、药水与修理等</div>
            </div>
            <div className="overview-card net">
              <div className="overview-label">
                <span className="overview-icon">
                  <Icon name="chart" size={14} />
                </span>
                本CD净收益
              </div>
              <div
                className={`overview-value ${
                  (overview?.week_net_copper ?? 0) < 0 ? "negative" : ""
                }`}
              >
                {formatSignedGold(
                  Math.abs(overview?.week_net_copper ?? 0),
                  (overview?.week_net_copper ?? 0) >= 0 ? 1 : 2,
                )}
              </div>
              <div className="overview-foot">收入减去支出</div>
            </div>
            <div className="overview-card character-card">
              <div className="overview-label">
                <span className="overview-icon">
                  <Icon name="user" size={14} />
                </span>
                当前默认角色
              </div>
              {overview?.default_character ? (
                <>
                  <div className="overview-value character-name">
                    {overview.default_character.name}
                  </div>
                  <div className="overview-foot">
                    {overview.default_character.class_name}
                    {overview.default_character.spec
                      ? ` · ${overview.default_character.spec}`
                      : ""}{" "}
                    · {overview.default_character.server}
                  </div>
                </>
              ) : (
                <>
                  <div className="overview-value character-name muted">尚未设置</div>
                  <div className="overview-foot">创建角色后自动设为默认</div>
                </>
              )}
              <Link to="/characters" className="card-link">
                管理角色 →
              </Link>
            </div>
          </section>

          {!meta.characters.length && !overview?.default_character && (
            <div className="notice-banner">
              <span>你还没有游戏角色，创建角色后可以按角色统计每一场团的盈亏。</span>
              <Link to="/characters" className="btn btn-sm btn-primary">
                去创建角色
              </Link>
            </div>
          )}

          {banners.length > 0 && (
            <section className="home-news-banner">
              <div className="home-news-banner-head">
                <div>
                  <div className="ledger-achievement-eyebrow">LATEST NEWS · 首页推荐</div>
                  <h2>艾泽拉斯资讯速递</h2>
                </div>
                <Link to="/news" className="btn btn-sm btn-ghost">
                  查看全部资讯 →
                </Link>
              </div>
              <div className="home-news-banner-grid">
                {banners.map((item) => {
                  const content = (
                    <>
                      <div className="home-news-banner-top">
                        <span
                          className={`badge ${item.kind === 1 ? "badge-system" : "badge-gold"}`}
                        >
                          {item.kind_name}
                        </span>
                        <span className="home-news-banner-source">{item.source_name}</span>
                      </div>
                      <div className="home-news-banner-title">{item.title}</div>
                      {item.summary && (
                        <div className="home-news-banner-summary">{item.summary}</div>
                      )}
                      <div className="home-news-banner-foot">
                        {item.kind === 2
                          ? "实时行情 · 点击查看详情"
                          : item.kind === 3
                            ? "装备参考价 · 点击查看详情"
                            : item.published_at
                              ? item.published_at.slice(0, 10)
                              : "查看详情"}
                        <span className="home-news-banner-arrow">→</span>
                      </div>
                    </>
                  );
                  return item.kind === 1 && item.url ? (
                    <a
                      key={item.id}
                      className="home-news-banner-card"
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {content}
                    </a>
                  ) : (
                    <Link key={item.id} className="home-news-banner-card" to="/news">
                      {content}
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

      <section className="panel filter-panel">
        <div className="filter-row">
          <span className="filter-label">时间范围</span>
          <div className="preset-group">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`preset-chip ${range.preset === preset ? "active" : ""}`}
                onClick={() => {
                  setRange({ ...range, preset });
                  setPage(1);
                }}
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
                onChange={(event) => {
                  setRange({ ...range, startDate: event.target.value });
                  setPage(1);
                }}
              />
              <span className="date-sep">至</span>
              <input
                className="input date-input"
                type="date"
                value={range.endDate}
                onChange={(event) => {
                  setRange({ ...range, endDate: event.target.value });
                  setPage(1);
                }}
              />
            </div>
          )}
          <div className="search-box">
            <Icon name="search" size={16} />
            <input
              className="search-input"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="搜索备注或分类名称（最多 50 字）"
              maxLength={50}
            />
          </div>
        </div>
        <div className="filter-row second">
          <select
            className="input select-type"
            value={typeFilter}
            onChange={(event) => {
              setTypeFilter(event.target.value as "" | "1" | "2");
              setPage(1);
            }}
          >
            <option value="">全部类型</option>
            <option value="1">收入</option>
            <option value="2">支出</option>
          </select>
          <MultiSelect
            options={categoryOptions}
            value={categoryIds}
            onChange={(next) => {
              setCategoryIds(next);
              setPage(1);
            }}
            placeholder="全部分类"
            width={190}
          />
          <MultiSelect
            options={characterOptions}
            value={characterIds}
            onChange={(next) => {
              setCharacterIds(next);
              setPage(1);
            }}
            placeholder="全部角色"
            width={180}
          />
          <MultiSelect
            options={instanceOptions}
            value={instanceIds}
            onChange={(next) => {
              setInstanceIds(next);
              setPage(1);
            }}
            placeholder="全部副本"
            width={170}
          />
          <MultiSelect
            options={sourceOptions}
            value={sources}
            onChange={(next) => {
              setSources(next);
              setPage(1);
            }}
            placeholder="全部来源"
            width={160}
          />
          <label className="checkbox-row compact">
            <input
              type="checkbox"
              checked={includeHidden}
              onChange={(event) => {
                setIncludeHidden(event.target.checked);
                setPage(1);
              }}
            />
            <span>包含已隐藏</span>
          </label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
            重置
          </button>
        </div>
      </section>

      <section className="panel table-panel">
        {listError && <div className="form-error table-error">{listError}</div>}
        {listLoading && !list ? (
          <LoadingBlock />
        ) : items.length === 0 ? (
          <EmptyState
            title="还没有符合条件的流水"
            description="换个筛选条件，或者现在记下第一笔打团收支。"
            action={
              <Link to="/new" className="btn btn-primary">
                记一笔
              </Link>
            }
          />
        ) : (
          <>
            <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 132 }}>发生时间</th>
                  <th style={{ width: 58 }}>类型</th>
                  <th style={{ width: 112 }}>分类</th>
                  <th style={{ width: 138 }}>角色</th>
                  <th style={{ width: 132 }}>副本</th>
                  <th style={{ width: 146 }}>金额</th>
                  <th style={{ width: 86 }}>来源</th>
                  <th style={{ width: 140 }}>物品</th>
                  <th>备注</th>
                  <th style={{ width: 132 }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((tx) => (
                  <tr key={tx.id} className={tx.hidden === 1 ? "row-hidden" : ""}>
                    <td className="mono">{formatDateTime(tx.occurred_at)}</td>
                    <td>
                      <span className={`badge ${tx.type === 1 ? "badge-income" : "badge-expense"}`}>
                        {tx.type === 1 ? "收入" : "支出"}
                      </span>
                    </td>
                    <td>{tx.category_name}</td>
                    <td>
                      {tx.character_name ? (
                        <span>
                          {tx.character_name}
                          {tx.character_deleted && <em className="deleted-tag">已删除</em>}
                        </span>
                      ) : (
                        <span className="muted">未指定</span>
                      )}
                    </td>
                    <td>{tx.raid_instance_name ?? <span className="muted">—</span>}</td>
                    <td className={`money-cell ${tx.type === 1 ? "income" : "expense"}`}>
                      {formatSignedMoney(tx.amount_copper, tx.type)}
                    </td>
                    <td>
                      <span className={`source-tag source-${tx.source}`}>
                        {SOURCE_LABELS[tx.source] ?? "未知"}
                      </span>
                      {tx.hidden === 1 && <span className="hidden-tag">已隐藏</span>}
                    </td>
                    <td className="item-cell" title={tx.item_name ?? ""}>
                      {tx.item_name || <span className="muted">—</span>}
                    </td>
                    <td className="note-cell" title={tx.note ?? ""}>
                      {tx.note || <span className="muted">—</span>}
                    </td>
                    <td>
                      <div className="row-actions">
                        {tx.source === 4 ? (
                          <button
                            type="button"
                            className="link-action"
                            onClick={() => void handleHiddenToggle(tx)}
                          >
                            {tx.hidden === 1 ? "取消隐藏" : "隐藏"}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="link-action"
                              onClick={() => setDrawer({ mode: "edit", tx })}
                            >
                              编辑
                            </button>
                            <button
                              type="button"
                              className="link-action danger"
                              onClick={() => setDeleteTarget(tx)}
                            >
                              删除
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <div className="table-footer">
              <div className="totals-group">
                <span>
                  收入合计 <strong className="income">{formatMoney(list?.income_total_copper ?? 0)}</strong>
                </span>
                <span>
                  支出合计 <strong className="expense">{formatMoney(list?.expense_total_copper ?? 0)}</strong>
                </span>
                <span>
                  净额{" "}
                  <strong className={(list?.net_total_copper ?? 0) >= 0 ? "income" : "expense"}>
                    {formatSignedMoney(
                      Math.abs(list?.net_total_copper ?? 0),
                      (list?.net_total_copper ?? 0) >= 0 ? 1 : 2,
                    )}
                  </strong>
                </span>
              </div>
              <div className="pagination">
                <span className="page-info">
                  共 {list?.total ?? 0} 条 · 第 {currentPage} / {Math.max(totalPages, 1)} 页
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage <= 1 || listLoading}
                  onClick={() => setPage(currentPage - 1)}
                >
                  上一页
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage >= totalPages || totalPages === 0 || listLoading}
                  onClick={() => setPage(currentPage + 1)}
                >
                  下一页
                </button>
                <input
                  className="input jump-input"
                  value={jumpPage}
                  onChange={(event) => setJumpPage(event.target.value.replace(/[^\d]/g, ""))}
                  placeholder="页码"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    const target = Number(jumpPage);
                    if (Number.isFinite(target) && target >= 1) {
                      setPage(target);
                    }
                  }}
                >
                  跳转
                </button>
              </div>
            </div>
          </>
        )}
      </section>
        </div>
      </div>

      <Modal
        open={drawer !== null}
        title="编辑流水"
        onClose={() => setDrawer(null)}
        variant="drawer"
      >
        {drawer && (
          <TransactionForm
            key={`edit-${drawer.tx.id}`}
            categories={meta.categories}
            characters={meta.characters}
            instances={meta.instances}
            initial={drawer.tx}
            mode="edit"
            onSaved={() => {
              setDrawer(null);
              refreshAll();
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除流水"
        message={
          <>
            确定删除
            <strong>
              {deleteTarget ? `「${deleteTarget.category_name} ${formatMoney(deleteTarget.amount_copper)}」` : ""}
            </strong>
            这条流水吗？删除后将从列表中移除并更新合计，历史记录仍保留在数据库中。
          </>
        }
        confirmLabel="确认删除"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </DesktopShell>
  );
}
