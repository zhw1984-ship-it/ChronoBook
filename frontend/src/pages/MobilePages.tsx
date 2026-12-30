import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  achievementsApi,
  ApiError,
  authApi,
  categoriesApi,
  charactersApi,
  dashboardApi,
  newsApi,
  raidInstancesApi,
  statsApi,
  transactionsApi,
} from "../api";
import { useAuth, useToast } from "../auth";
import {
  AchievementBadge,
  getCurrentAchievementCode,
} from "../components/AchievementBadge";
import { ClassEmblem } from "../components/ClassEmblem";
import { BatchTransactionForm } from "../components/BatchTransactionForm";
import { MobileShell } from "../components/Shell";
import { PosterModal } from "../components/PosterModal";
import { RaidPosterDialog } from "../components/RaidPosterDialog";
import { TransactionForm, type TransactionDraft } from "../components/TransactionForm";
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  LoadingBlock,
  MobileSelect,
  Modal,
  Segmented,
} from "../components/ui";
import type {
  AchievementItem,
  AchievementSummary,
  BatchDraft,
  BatchLockedContext,
  Category,
  Character,
  DashboardOverview,
  DailyLedgerGroup,
  DailyLedgerGroupList,
  NewsItem,
  PersonalStats,
  RaidInstance,
  RaidLedgerGroup,
  RaidLedgerGroupList,
  Transaction,
  TrendPoint,
} from "../types";
import type { StatsFilterDraft } from "./MobileRaidPickerPage";
import {
  buildLedgerPosterData,
  buildStatsPosterData,
  formatPosterDateRange,
  type PosterRemark,
} from "../poster";
import {
  FACTIONS,
  GAME_CLASSES,
  RANGE_PRESET_LABELS,
  apiAssetUrl,
  assetUrl,
  factionLabel,
  formatDate,
  formatDateTime,
  formatGold,
  formatMoney,
  formatRaidDate,
  formatSignedGold,
  formatSignedMoney,
  formatTimeSpan,
  getCurrentCdRange,
  localDayRangeIso,
  makeRangeValue,
  rangeToQuery,
  type RangePreset,
  type RangeValue,
} from "../utils";

const MOBILE_STATS_PRESETS: RangePreset[] = ["week", "month", "last_month", "last30", "custom"];

export function MobileHomePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [raidGroups, setRaidGroups] = useState<RaidLedgerGroupList | null>(null);
  const [dailyGroups, setDailyGroups] = useState<DailyLedgerGroupList | null>(null);
  const [raidTab, setRaidTab] = useState<"all" | "cd">("all");
  const [dailyTab, setDailyTab] = useState<"all" | "cd">("all");
  const [banners, setBanners] = useState<NewsItem[]>([]);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [bannerDrag, setBannerDrag] = useState(0);
  const [bannerDragging, setBannerDragging] = useState(false);
  const bannerGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);
  const bannerDragRef = useRef(0);
  const bannerClickLockRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
  }, []);

  useEffect(() => {
    setBannerIndex((current) => {
      if (banners.length === 0) return 0;
      return Math.min(current, banners.length - 1);
    });
  }, [banners.length]);

  useEffect(() => {
    dashboardApi
      .overview()
      .then(setOverview)
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "概览加载失败", "error");
      });
  }, [showToast]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const tzOffset = -new Date().getTimezoneOffset();
    const raidRange = raidTab === "cd" ? getCurrentCdRange() : {};
    const dailyRange = dailyTab === "cd" ? getCurrentCdRange() : {};
    Promise.all([
      transactionsApi.raidGroups({ ...raidRange, tz_offset_minutes: tzOffset }),
      transactionsApi.dailyGroups({ ...dailyRange, tz_offset_minutes: tzOffset }),
    ])
      .then(([raidData, dailyData]) => {
        if (!active) return;
        setRaidGroups(raidData);
        setDailyGroups(dailyData);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "打团及日常收支加载失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [raidTab, dailyTab]);

  const raidItems = raidGroups?.items ?? [];
  const dailyItems = dailyGroups?.items ?? [];

  const handleBannerPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (banners.length <= 1) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    bannerGestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
    };
    bannerDragRef.current = 0;
    bannerClickLockRef.current = false;
  };

  const handleBannerPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = bannerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId || banners.length <= 1) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.dragging) {
      if (Math.abs(dx) < 8 || Math.abs(dy) > Math.abs(dx)) return;
      gesture.dragging = true;
      setBannerDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const atStart = bannerIndex === 0 && dx > 0;
    const atEnd = bannerIndex === banners.length - 1 && dx < 0;
    const offset = atStart || atEnd ? dx * 0.25 : dx;
    bannerDragRef.current = offset;
    setBannerDrag(offset);
  };

  const finishBannerDrag = () => {
    const gesture = bannerGestureRef.current;
    bannerGestureRef.current = null;
    if (!gesture || gesture.dragging === false || banners.length <= 1) return;
    bannerClickLockRef.current = true;
    window.setTimeout(() => {
      bannerClickLockRef.current = false;
    }, 320);
    const offset = bannerDragRef.current;
    const threshold = 40;
    if (offset <= -threshold && bannerIndex < banners.length - 1) {
      setBannerIndex(bannerIndex + 1);
    } else if (offset >= threshold && bannerIndex > 0) {
      setBannerIndex(bannerIndex - 1);
    }
    bannerDragRef.current = 0;
    setBannerDrag(0);
    setBannerDragging(false);
  };

  const handleBannerPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = bannerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    finishBannerDrag();
  };

  const handleBannerClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!bannerClickLockRef.current) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <MobileShell>
      <div className="m-home-head">
        <div className="m-page-head">
          <h1>我的时光手帐</h1>
          <p>记录每一场团的荣耀与收获</p>
        </div>
        <button
          type="button"
          className="m-home-char"
          onClick={() => navigate("/m/characters")}
        >
          {overview?.default_character ? (
            <>
              <ClassEmblem className={overview.default_character.class_name} small />
              <div className="m-home-char-meta">
                <div className="m-home-char-name">{overview.default_character.name}</div>
                <div className="m-home-char-sub">
                  {overview.default_character.class_name} · {overview.default_character.server}
                </div>
              </div>
              <span className="m-home-char-arrow">›</span>
            </>
          ) : (
            <>
              <div className="m-home-char-meta">
                <div className="m-home-char-name">我的角色</div>
                <div className="m-home-char-sub">点此管理角色</div>
              </div>
              <span className="m-home-char-arrow">›</span>
            </>
          )}
        </button>
      </div>

      <button
        type="button"
        className="m-lucky-banner"
        onClick={() => navigate("/m/lucky")}
      >
        <span className="m-lucky-banner-glow" aria-hidden="true" />
        <span className="m-lucky-banner-text">
          <span className="m-lucky-banner-tag">2027 · 游戏运抽签</span>
          <strong className="m-lucky-banner-title">抽一签看看 2027 年的游戏运</strong>
          <span className="m-lucky-banner-sub">选角色上香 · 领本职业欧皇装备 + 橙装寄语</span>
        </span>
        <span className="m-lucky-banner-side">
          <img
            className="m-lucky-banner-img"
            src={assetUrl("lucky/panda-incense.jpg")}
            alt="熊猫烧香"
            draggable={false}
          />
          <span className="m-lucky-banner-go">去抽签 ›</span>
        </span>
      </button>

      {banners.length > 0 && (
        <section className="m-home-news">
          <div className="m-home-news-stage">
            <div
              className="m-home-news-viewport"
              onPointerDown={handleBannerPointerDown}
              onPointerMove={handleBannerPointerMove}
              onPointerUp={handleBannerPointerUp}
              onPointerCancel={handleBannerPointerUp}
              onClickCapture={handleBannerClickCapture}
            >
              <div
                className="m-home-news-slider"
                style={{
                  transform: `translateX(calc(${-bannerIndex * 100}% + ${bannerDrag}px))`,
                  transition: bannerDragging
                    ? "none"
                    : "transform 0.28s cubic-bezier(0.22, 0.61, 0.36, 1)",
                }}
              >
                {banners.map((item) => {
                  const content = (
                    <>
                      <div className="m-home-news-top">
                        <span
                          className={`m-home-news-kind ${
                            item.kind === 1 ? "news" : "gold"
                          }`}
                        >
                          {item.kind_name}
                        </span>
                        <span className="m-home-news-source">{item.source_name}</span>
                      </div>
                      <div className="m-home-news-title">{item.title}</div>
                      {item.summary && (
                        <div className="m-home-news-summary">{item.summary}</div>
                      )}
                    </>
                  );
                  return (
                    <div key={item.id} className="m-home-news-slide">
                      {item.kind === 1 && item.url ? (
                        <a
                          className="m-home-news-main"
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          draggable={false}
                        >
                          {content}
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="m-home-news-main"
                          onClick={() => navigate("/m/news")}
                        >
                          {content}
                        </button>
                      )}
                      <div className="m-home-news-foot">
                        <span className="m-home-news-date">
                          {item.kind === 2
                            ? "实时行情"
                            : item.kind === 3
                              ? "装备参考价"
                              : item.published_at
                                ? item.published_at.slice(0, 10)
                                : "查看详情"}
                        </span>
                        <button
                          type="button"
                          className="m-home-news-all"
                          onClick={() => navigate("/m/news")}
                        >
                          全部资讯 ›
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {banners.length > 1 && (
                <div className="m-home-news-dots">
                  {banners.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`m-home-news-dot ${index === bannerIndex ? "active" : ""}`}
                      aria-label={`切换到第 ${index + 1} 条资讯`}
                      onClick={() => setBannerIndex(index)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="m-overview-grid">
        <div className="m-overview-card income">
          <span>全部收入</span>
          <strong>{formatGold(overview?.total_income_copper ?? 0)}</strong>
        </div>
        <div className="m-overview-card expense">
          <span>全部支出</span>
          <strong>{formatGold(overview?.total_expense_copper ?? 0)}</strong>
        </div>
        <div className="m-overview-card net">
          <span>全部净收益</span>
          <strong
            className={(overview?.total_net_copper ?? 0) < 0 ? "expense-text" : "income-text"}
          >
            {formatSignedGold(
              Math.abs(overview?.total_net_copper ?? 0),
              (overview?.total_net_copper ?? 0) >= 0 ? 1 : 2,
            )}
          </strong>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      <section className="m-section m-home-section">
        <div className="m-section-head m-home-section-head">
          <div className="m-home-section-title">
            <h2>打团收支</h2>
            <span className="m-sub">共 {raidGroups?.total ?? 0} 场</span>
          </div>
          <Segmented
            className="m-home-segmented"
            options={[
              { value: "all", label: "全部" },
              { value: "cd", label: "本 CD" },
            ]}
            value={raidTab}
            onChange={(value) => setRaidTab(value)}
          />
        </div>

        {loading && !raidGroups ? (
          <LoadingBlock />
        ) : raidItems.length === 0 ? (
          <div className="panel m-home-empty">
            <EmptyState
              title="还没有打团收支"
              description={
                raidTab === "cd"
                  ? "本 CD 还没有打团收支记录。"
                  : "记一笔并选择副本后，这里会按副本展示。"
              }
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate("/m/new")}
                >
                  记一笔
                </button>
              }
            />
          </div>
        ) : (
          <div className="m-raid-ledger-list m-home-raid-list">
            {raidItems.map((group) => {
              const bg = apiAssetUrl(group.raid_instance_image_url);
              const instanceKey =
                group.raid_instance_id === null ? "none" : String(group.raid_instance_id);
              const characterKey = group.character_id === null ? "none" : String(group.character_id);
              return (
                <button
                  key={`${instanceKey}-${characterKey}`}
                  type="button"
                  className="m-raid-ledger-card m-home-raid-card"
                  onClick={() =>
                    navigate(
                      `/m/raid-ledger/${instanceKey}/${characterKey}${
                        raidTab === "cd" ? "?scope=cd" : ""
                      }`,
                    )
                  }
                >
                  {bg ? (
                    <img
                      className="m-raid-ledger-bg"
                      src={bg}
                      alt={group.raid_instance_name}
                    />
                  ) : (
                    <div className="m-raid-ledger-bg m-raid-ledger-placeholder" />
                  )}
                  <div className="m-raid-ledger-shade" />
                  <div className="m-home-raid-body">
                    <strong className="m-home-raid-name">{group.raid_instance_name}</strong>
                    <div className="m-home-raid-meta">
                      <span className="m-home-raid-char">
                        {group.character_name ?? "未指定角色"}
                      </span>
                      <span className="m-home-raid-date">{formatRaidDate(group.date)}</span>
                    </div>
                    <div className="m-home-raid-money">
                      <div className="income">
                        <span>收入</span>
                        <strong>{formatGold(group.income_total_copper)}</strong>
                      </div>
                      <div className="expense">
                        <span>支出</span>
                        <strong>{formatGold(group.expense_total_copper)}</strong>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="m-section m-home-section">
        <div className="m-section-head m-home-section-head">
          <div className="m-home-section-title">
            <h2>日常收支</h2>
            <span className="m-sub">共 {dailyGroups?.total ?? 0} 天</span>
          </div>
          <Segmented
            className="m-home-segmented"
            options={[
              { value: "all", label: "全部" },
              { value: "cd", label: "本 CD" },
            ]}
            value={dailyTab}
            onChange={(value) => setDailyTab(value)}
          />
        </div>

        {loading && !dailyGroups ? (
          <LoadingBlock />
        ) : dailyItems.length === 0 ? (
          <div className="panel m-home-empty">
            <EmptyState
              title="还没有日常收支"
              description={
                dailyTab === "cd"
                  ? "本 CD 还没有日常收支记录。"
                  : "记一笔时选择「日常」即可记录日常收支。"
              }
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate("/m/new")}
                >
                  记一笔
                </button>
              }
            />
          </div>
        ) : (
          <div className="m-daily-list">
            {dailyItems.map((item) => (
              <button
                key={item.date}
                type="button"
                className="m-daily-card"
                onClick={() => navigate(`/m/daily-ledger/${item.date}`)}
              >
                <div className="m-daily-date">
                  <strong>{formatRaidDate(item.date)}</strong>
                  <span>日常收支 · 共 {item.transaction_count} 笔</span>
                </div>
                <div className="m-daily-money">
                  <div className="income">
                    <span>收入</span>
                    <strong>{formatGold(item.income_total_copper)}</strong>
                  </div>
                  <div className="expense">
                    <span>支出</span>
                    <strong>{formatGold(item.expense_total_copper)}</strong>
                  </div>
                  <span className="m-daily-arrow">›</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </MobileShell>
  );
}

export function MobileRaidLedgerDetailPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const instanceParam = params.id ?? "none";
  const instanceId = instanceParam === "none" ? null : Number(instanceParam);
  const characterParam = params.character ?? "none";
  const characterId = characterParam === "none" ? null : Number(characterParam);
  const scope = searchParams.get("scope") === "cd" ? "cd" : "all";
  const [group, setGroup] = useState<RaidLedgerGroup | null>(null);
  const [items, setItems] = useState<Transaction[]>([]);
  const [totals, setTotals] = useState({ income: 0, expense: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [posterOpen, setPosterOpen] = useState(false);
  const [posterDialogOpen, setPosterDialogOpen] = useState(false);
  const [posterRemark, setPosterRemark] = useState<PosterRemark | undefined>(undefined);

  useEffect(() => {
    if (
      (instanceParam !== "none" && !Number.isFinite(instanceId)) ||
      (characterParam !== "none" && !Number.isFinite(characterId))
    ) {
      setError("流水参数无效");
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    const range = scope === "cd" ? getCurrentCdRange() : {};
    const baseQuery = {
      ...(instanceId === null
        ? { raid_instance_none: true }
        : { raid_instance_ids: [instanceId] }),
      ...(characterId === null ? {} : { character_ids: [characterId] }),
      ...range,
    };
    Promise.all([
      transactionsApi.raidGroups({
        ...range,
        tz_offset_minutes: -new Date().getTimezoneOffset(),
      }),
      transactionsApi.list({ ...baseQuery, page: 1, page_size: 100 }),
    ])
      .then(async ([groupsData, listData]) => {
        if (!active) return;
        const matched =
          groupsData.items.find(
            (item) =>
              item.raid_instance_id === instanceId &&
              item.character_id === characterId,
          ) ?? null;
        setGroup(matched);
        let allItems = [...listData.items];
        for (let page = 2; page <= listData.total_pages; page += 1) {
          const next = await transactionsApi.list({ ...baseQuery, page, page_size: 100 });
          allItems = [...allItems, ...next.items];
        }
        const filtered = allItems.filter((tx) => tx.character_id === characterId);
        if (active) {
          setItems(filtered);
          setTotals({
            income: filtered
              .filter((tx) => tx.type === 1)
              .reduce((sum, tx) => sum + tx.amount_copper, 0),
            expense: filtered
              .filter((tx) => tx.type === 2)
              .reduce((sum, tx) => sum + tx.amount_copper, 0),
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "流水明细加载失败";
        setError(message);
        showToast(message, "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [instanceId, instanceParam, characterId, characterParam, scope, showToast]);

  const bg = apiAssetUrl(group?.raid_instance_image_url);
  const characterLabel =
    group?.character_name ?? (characterId === null ? "未指定角色" : "未知角色");
  const basePath = `/m/raid-ledger/${instanceParam}/${characterParam}`;
  const scopeQuery = scope === "cd" ? "?scope=cd" : "";
  const posterData = useMemo(
    () =>
      buildLedgerPosterData({
        eyebrow: "RAID LEDGER · 打团收支",
        title: group?.raid_instance_name ?? "打团收支",
        subtitle: `${characterLabel}${group ? ` · ${formatRaidDate(group.date)}` : ""}`,
        income: totals.income,
        expense: totals.expense,
        items,
        remark: posterRemark,
      }),
    [group, characterLabel, totals, items, posterRemark],
  );

  return (
    <MobileShell title="流水明细" backTo="/m" showNav={false}>
      <div className="m-raid-ledger-card m-raid-detail-hero">
        {bg ? (
          <img
            className="m-raid-ledger-bg"
            src={bg}
            alt={group?.raid_instance_name ?? "副本"}
          />
        ) : (
          <div className="m-raid-ledger-bg m-raid-ledger-placeholder" />
        )}
        <div className="m-raid-ledger-shade" />
        <div className="m-raid-ledger-body">
          <div className="m-raid-ledger-head">
            <div className="m-raid-ledger-title">
              <strong>{group?.raid_instance_name ?? "打团及日常收支"}</strong>
              <span className="m-raid-ledger-char">{characterLabel}</span>
            </div>
            <span className="m-raid-ledger-time">
              {group ? `${formatRaidDate(group.date)} · ${formatTimeSpan(group.ended_at, group.ended_at)}` : ""}
            </span>
          </div>
          <div className="m-raid-ledger-money">
            <div className="income">
              <span>收入</span>
              <strong>{formatMoney(totals.income)}</strong>
            </div>
            <div className="expense">
              <span>支出</span>
              <strong>{formatMoney(totals.expense)}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="m-raid-actions">
        <button
          type="button"
          className="btn btn-primary m-raid-add-btn"
          onClick={() => navigate(`${basePath}/add${scopeQuery}`)}
        >
          ＋ 补一笔
        </button>
        <button
          type="button"
          className="btn btn-ghost m-raid-add-btn poster-trigger-btn"
          disabled={loading || items.length === 0}
          onClick={() => setPosterDialogOpen(true)}
        >
          生成海报
        </button>
      </div>

      <section className="m-section">
        <div className="m-section-head">
          <h2>收支明细</h2>
          <span className="m-sub">共 {items.length} 条</span>
        </div>

        {error && <div className="form-error">{error}</div>}
        {loading ? (
          <LoadingBlock />
        ) : items.length === 0 ? (
          <div className="panel">
            <EmptyState title="暂无收支明细" description="这场副本下没有可展示的流水。" />
          </div>
        ) : (
          <div className="m-tx-list">
            {items.map((tx) => (
              <button
                key={tx.id}
                type="button"
                className={`m-tx-card ${tx.hidden === 1 ? "row-hidden" : ""}`}
                onClick={() => navigate(`/m/edit/${tx.id}`)}
              >
                <div className="m-tx-left">
                  <div className="m-tx-title">
                    <span>{tx.category_name}</span>
                    {tx.source === 4 && <span className="m-tag">团队结算</span>}
                    {tx.hidden === 1 && <span className="m-tag">已隐藏</span>}
                  </div>
                  {tx.item_name && <div className="m-tx-item">物品：{tx.item_name}</div>}
                  {tx.note && <div className="m-tx-note">{tx.note}</div>}
                  <div className="m-tx-meta">
                    {formatDateTime(tx.occurred_at)}
                    {tx.character_name ? ` · ${tx.character_name}` : ""}
                  </div>
                </div>
                <div className={`m-tx-amount ${tx.type === 1 ? "income" : "expense"}`}>
                  {formatSignedMoney(tx.amount_copper, tx.type)}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <RaidPosterDialog
        open={posterDialogOpen}
        onClose={() => setPosterDialogOpen(false)}
        onConfirm={(remark) => {
          setPosterRemark(remark);
          setPosterDialogOpen(false);
          setPosterOpen(true);
        }}
      />
      <PosterModal
        open={posterOpen}
        data={posterData}
        onClose={() => setPosterOpen(false)}
      />
    </MobileShell>
  );
}

export function MobileRaidLedgerAddPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const instanceParam = params.id ?? "none";
  const instanceId = instanceParam === "none" ? null : Number(instanceParam);
  const characterParam = params.character ?? "none";
  const characterId = characterParam === "none" ? null : Number(characterParam);
  const scope = searchParams.get("scope") === "cd" ? "cd" : "all";
  const valid =
    (instanceParam === "none" || Number.isFinite(instanceId)) &&
    (characterParam === "none" || Number.isFinite(characterId));
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!valid) {
      setLoading(false);
      return;
    }
    Promise.all([categoriesApi.list(), charactersApi.list(), raidInstancesApi.list()])
      .then(([categoryData, characterData, instanceData]) => {
        setCategories(categoryData);
        setCharacters(characterData);
        setInstances(instanceData);
      })
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "表单数据加载失败", "error");
      })
      .finally(() => setLoading(false));
  }, [valid, showToast]);

  const scopeQuery = scope === "cd" ? "?scope=cd" : "";
  const detailPath = `/m/raid-ledger/${instanceParam}/${characterParam}${scopeQuery}`;
  const lockedContext: BatchLockedContext | null = valid
    ? {
        instanceId,
        instanceName:
          instanceId === null
            ? "日常收支"
            : instances.find((item) => item.id === instanceId)?.name ?? "副本",
        characterId,
        characterName:
          characterId === null
            ? null
            : characters.find((item) => item.id === characterId)?.name ?? null,
      }
    : null;

  return (
    <MobileShell title="补一笔" backTo={detailPath} showNav={false}>
      {!valid ? (
        <div className="form-error">流水参数无效</div>
      ) : loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : lockedContext ? (
        <div className="batch-mobile-page">
          <BatchTransactionForm
            categories={categories}
            characters={characters}
            instances={instances}
            mobile
            lockedContext={lockedContext}
            onSaved={() => navigate(detailPath, { replace: true })}
            onCancel={() => navigate(-1)}
          />
        </div>
      ) : null}
    </MobileShell>
  );
}

function useRaidDraft(): TransactionDraft | null {
  const location = useLocation();
  const state = location.state as { txDraft?: TransactionDraft } | null;
  return state?.txDraft ?? null;
}

export function MobileNewModePage() {
  const navigate = useNavigate();
  return (
    <MobileShell title="记一笔" backTo="/m" showNav={false}>
      <div className="m-page-head">
        <h1>选择记账类型</h1>
        <p>打团收支选择副本，日常收支无需选择副本</p>
      </div>
      <div className="new-mode-list">
        <button
          type="button"
          className="new-mode-card raid"
          onClick={() => navigate("/m/new/raid")}
        >
          <span className="new-mode-icon">团</span>
          <span className="new-mode-text">
            <strong>副本</strong>
            <span>记录打团副本的收入与支出</span>
          </span>
          <span className="new-mode-arrow">›</span>
        </button>
        <button
          type="button"
          className="new-mode-card daily"
          onClick={() => navigate("/m/new/daily")}
        >
          <span className="new-mode-icon daily">日</span>
          <span className="new-mode-text">
            <strong>日常</strong>
            <span>记录日常收支，无需选择副本</span>
          </span>
          <span className="new-mode-arrow">›</span>
        </button>
      </div>
    </MobileShell>
  );
}

export function MobileNewPage() {
  const navigate = useNavigate();
  const params = useParams();
  const mode: "raid" | "daily" = params.mode === "daily" ? "daily" : "raid";
  const location = useLocation();
  const draft = (location.state as { batchDraft?: BatchDraft } | null)?.batchDraft ?? null;
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([categoriesApi.list(), charactersApi.list(), raidInstancesApi.list()])
      .then(([categoryData, characterData, instanceData]) => {
        setCategories(categoryData);
        setCharacters(characterData);
        setInstances(instanceData);
      })
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "表单数据加载失败", "error");
      })
      .finally(() => setLoading(false));
  }, [showToast]);

  return (
    <MobileShell
      title={mode === "daily" ? "记一笔 · 日常收支" : "记一笔 · 打团收支"}
      backTo="/m/new"
      showNav={false}
    >
      {loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : (
        <div className="batch-mobile-page">
          <BatchTransactionForm
            categories={categories}
            characters={characters}
            instances={instances}
            mobile
            fixedMode={mode}
            draft={draft}
            onPickRaid={(nextDraft) =>
              navigate("/m/raids", {
                state: {
                  batchDraft: nextDraft,
                  returnTo: `/m/new/${mode}`,
                },
              })
            }
            onSaved={() => navigate("/m", { replace: true })}
            onCancel={() => navigate("/m/new")}
          />
        </div>
      )}
    </MobileShell>
  );
}

export function MobileDailyLedgerPage() {
  const { date = "" } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [group, setGroup] = useState<DailyLedgerGroup | null>(null);
  const [items, setItems] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [posterOpen, setPosterOpen] = useState(false);

  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError("日期参数无效");
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    const dayRange = localDayRangeIso(date);
    const baseQuery = { raid_instance_none: true, ...dayRange };
    Promise.all([
      transactionsApi.dailyGroups({
        ...dayRange,
        tz_offset_minutes: -new Date().getTimezoneOffset(),
      }),
      transactionsApi.list({ ...baseQuery, page: 1, page_size: 100 }),
    ])
      .then(async ([groupsData, listData]) => {
        if (!active) return;
        setGroup(groupsData.items.find((item) => item.date === date) ?? null);
        let allItems = [...listData.items];
        for (let page = 2; page <= listData.total_pages; page += 1) {
          const next = await transactionsApi.list({ ...baseQuery, page, page_size: 100 });
          allItems = [...allItems, ...next.items];
        }
        if (active) setItems(allItems);
      })
      .catch((err) => {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "日常收支加载失败";
        setError(message);
        showToast(message, "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, showToast]);

  const income = group?.income_total_copper ?? 0;
  const expense = group?.expense_total_copper ?? 0;
  const posterData = useMemo(
    () =>
      buildLedgerPosterData({
        eyebrow: "DAILY LEDGER · 日常收支",
        title: formatRaidDate(date),
        subtitle: `${date} · 日常收支`,
        income,
        expense,
        items,
      }),
    [date, income, expense, items],
  );

  return (
    <MobileShell title="日常收支明细" backTo="/m" showNav={false}>
      <div className="m-raid-ledger-card m-raid-detail-hero">
        <div className="m-raid-ledger-bg m-raid-ledger-placeholder" />
        <div className="m-raid-ledger-shade" />
        <div className="m-raid-ledger-body">
          <div className="m-raid-ledger-head">
            <div className="m-raid-ledger-title">
              <strong>{formatRaidDate(date)}</strong>
              <span className="m-raid-ledger-char">日常收支</span>
            </div>
            <span className="m-raid-ledger-time">
              共 {group?.transaction_count ?? items.length} 笔
            </span>
          </div>
          <div className="m-raid-ledger-money">
            <div className="income">
              <span>收入</span>
              <strong>{formatMoney(income)}</strong>
            </div>
            <div className="expense">
              <span>支出</span>
              <strong>{formatMoney(expense)}</strong>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        className="btn btn-ghost m-raid-add-btn poster-trigger-btn"
        disabled={loading || items.length === 0}
        onClick={() => setPosterOpen(true)}
      >
        生成海报
      </button>

      <section className="m-section">
        <div className="m-section-head">
          <h2>收支明细</h2>
          <span className="m-sub">共 {items.length} 条</span>
        </div>
        {error && <div className="form-error">{error}</div>}
        {loading ? (
          <LoadingBlock />
        ) : items.length === 0 ? (
          <div className="panel">
            <EmptyState title="暂无日常收支" description="这一天没有可展示的日常收支记录。" />
          </div>
        ) : (
          <div className="m-tx-list">
            {items.map((tx) => (
              <button
                key={tx.id}
                type="button"
                className={`m-tx-card ${tx.hidden === 1 ? "row-hidden" : ""}`}
                onClick={() => navigate(`/m/edit/${tx.id}`)}
              >
                <div className="m-tx-left">
                  <div className="m-tx-title">
                    <span>{tx.category_name}</span>
                    {tx.source === 4 && <span className="m-tag">团队结算</span>}
                    {tx.hidden === 1 && <span className="m-tag">已隐藏</span>}
                  </div>
                  {tx.item_name && <div className="m-tx-item">物品：{tx.item_name}</div>}
                  {tx.note && <div className="m-tx-note">{tx.note}</div>}
                  <div className="m-tx-meta">
                    {formatDateTime(tx.occurred_at)}
                    {tx.character_name ? ` · ${tx.character_name}` : ""}
                  </div>
                </div>
                <div className={`m-tx-amount ${tx.type === 1 ? "income" : "expense"}`}>
                  {formatSignedMoney(tx.amount_copper, tx.type)}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <PosterModal
        open={posterOpen}
        data={posterData}
        onClose={() => setPosterOpen(false)}
      />
    </MobileShell>
  );
}

export function MobileEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const draft = useRaidDraft();
  const { showToast } = useToast();
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const numericId = Number(id);
    if (!numericId) {
      setError("流水不存在");
      setLoading(false);
      return;
    }
    Promise.all([
      transactionsApi.get(numericId),
      categoriesApi.list(),
      charactersApi.list(),
      raidInstancesApi.list(),
    ])
      .then(([tx, categoryData, characterData, instanceData]) => {
        setTransaction(tx);
        setCategories(categoryData);
        setCharacters(characterData);
        setInstances(instanceData);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "流水加载失败");
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleDelete = async () => {
    if (!transaction) return;
    setDeleting(true);
    try {
      await transactionsApi.remove(transaction.id);
      showToast("流水已删除", "success");
      navigate("/m", { replace: true });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  };

  const toggleHidden = async () => {
    if (!transaction) return;
    try {
      const updated = await transactionsApi.setHidden(
        transaction.id,
        transaction.hidden === 1 ? 0 : 1,
      );
      showToast(updated.hidden === 1 ? "已隐藏该流水" : "已取消隐藏", "success");
      navigate("/m", { replace: true });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "操作失败", "error");
    }
  };

  return (
    <MobileShell title="编辑流水" backTo="/m" showNav={false}>
      {loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : error || !transaction ? (
        <div className="panel">
          <EmptyState
            title={error || "流水不存在"}
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate("/m")}>
                返回账本
              </button>
            }
          />
        </div>
      ) : transaction.source === 4 ? (
        <div className="panel m-form-panel">
          <EmptyState
            title="团队结算流水"
            description="该流水由团队结算自动同步，仅支持隐藏或取消隐藏，不可编辑金额、分类与时间。"
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void toggleHidden()}>
                {transaction.hidden === 1 ? "取消隐藏" : "隐藏该流水"}
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="m-edit-lock-note">仅可修改当前已记录的这条流水，保存后只更新本条数据，不会新增记录。</div>
          <div className="panel m-form-panel">
            <TransactionForm
              categories={categories}
              characters={characters}
              instances={instances}
              initial={transaction}
              mode="edit"
              mobile
              draft={draft}
              onPickRaid={(nextDraft) =>
                navigate("/m/raids", {
                  state: {
                    txDraft: nextDraft,
                    returnTo: `/m/edit/${id}`,
                  },
                })
              }
              onSaved={() => navigate("/m", { replace: true })}
            />
          </div>
          <button
            type="button"
            className="btn btn-danger-outline btn-block m-delete-btn"
            onClick={() => setConfirmDelete(true)}
          >
            <Icon name="trash" size={15} />
            删除这条流水
          </button>
          <ConfirmDialog
            open={confirmDelete}
            title="删除流水"
            message={`确定删除「${transaction.category_name} ${formatMoney(transaction.amount_copper)}」吗？`}
            confirmLabel="确认删除"
            danger
            width={330}
            loading={deleting}
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => void handleDelete()}
          />
        </>
      )}
    </MobileShell>
  );
}

export function MobileCharactersPage() {
  const { showToast } = useToast();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ mode: "create" } | { mode: "edit"; character: Character } | null>(
    null,
  );
  const [form, setForm] = useState({
    name: "",
    server: "时光服",
    faction: 2,
    class_name: "法师",
    spec: "",
    note: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCharacters(await charactersApi.list());
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "角色加载失败", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setError("");
    setForm({ name: "", server: "时光服", faction: 2, class_name: "法师", spec: "", note: "" });
    setModal({ mode: "create" });
  };

  const openEdit = (character: Character) => {
    setError("");
    setForm({
      name: character.name,
      server: character.server,
      faction: character.faction,
      class_name: character.class_name,
      spec: character.spec ?? "",
      note: character.note ?? "",
    });
    setModal({ mode: "edit", character });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        server: form.server.trim(),
        faction: form.faction,
        class_name: form.class_name,
        spec: form.spec.trim() ? form.spec.trim() : null,
        note: form.note.trim() ? form.note.trim() : null,
      };
      if (modal?.mode === "edit") {
        await charactersApi.update(modal.character.id, payload);
        showToast("角色已更新", "success");
      } else {
        await charactersApi.create(payload);
        showToast("角色已创建", "success");
      }
      setModal(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (character: Character) => {
    try {
      await charactersApi.setDefault(character.id);
      showToast("已设为默认角色", "success");
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "设置失败", "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await charactersApi.remove(deleteTarget.id);
      showToast(result.message, "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <MobileShell title="角色管理" backTo="/m" showNav={false}>
      <div className="m-section-head">
        <div>
          <h2>我的冒险角色</h2>
          <span className="m-sub">已创建 {characters.length} / 30</span>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Icon name="plus" size={14} />
          新增
        </button>
      </div>

      {loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : characters.length === 0 ? (
        <div className="panel">
          <EmptyState
            title="还没有角色"
            description="创建角色后可自动关联记账并统计盈亏。"
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                创建角色
              </button>
            }
          />
        </div>
      ) : (
        <div className="m-char-list">
          {characters.map((character) => (
            <div key={character.id} className="panel m-char-card">
              <div className="m-char-head">
                <ClassEmblem className={character.class_name} small />
                <div className="m-char-info">
                  <div className="m-char-title-row">
                    <strong>{character.name}</strong>
                    {character.is_default === 1 && <span className="badge badge-gold">默认</span>}
                  </div>
                  <div className="m-sub">
                    {character.class_name}
                    {character.spec ? ` · ${character.spec}` : ""} · {factionLabel(character.faction)}
                  </div>
                  <div className="m-sub">
                    {character.server} · {character.transaction_count} 条流水
                  </div>
                </div>
              </div>
              {character.note && <div className="m-char-note">{character.note}</div>}
              <div className="m-card-actions">
                {character.is_default === 1 ? (
                  <span className="m-sub">当前默认角色</span>
                ) : (
                  <button
                    type="button"
                    className="link-action"
                    onClick={() => void handleSetDefault(character)}
                  >
                    设为默认
                  </button>
                )}
                <div className="row-actions">
                  <button type="button" className="link-action" onClick={() => openEdit(character)}>
                    编辑
                  </button>
                  <button
                    type="button"
                    className="link-action danger"
                    onClick={() => setDeleteTarget(character)}
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modal !== null}
        title={modal?.mode === "edit" ? "编辑角色" : "新增角色"}
        onClose={() => setModal(null)}
        width={342}
      >
        <form className="form-stack" onSubmit={handleSave}>
          <label className="field">
            <span>角色名</span>
            <input
              className="input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="2 至 20 位中文、字母或数字"
              maxLength={20}
            />
          </label>
          <label className="field">
            <span>服务器</span>
            <input
              className="input"
              value={form.server}
              onChange={(event) => setForm({ ...form, server: event.target.value })}
              maxLength={32}
            />
          </label>
          <div className="form-row-2">
            <div className="field">
              <span>阵营</span>
              <MobileSelect<number>
                value={form.faction}
                onChange={(value) => setForm({ ...form, faction: value })}
                options={Object.entries(FACTIONS).map(([value, label]) => ({
                  value: Number(value),
                  label,
                }))}
              />
            </div>
            <div className="field">
              <span>职业</span>
              <MobileSelect<string>
                value={form.class_name}
                onChange={(value) => setForm({ ...form, class_name: value })}
                options={GAME_CLASSES.map((item) => ({ value: item, label: item }))}
              />
            </div>
          </div>
          <label className="field">
            <span>专精（选填）</span>
            <input
              className="input"
              value={form.spec}
              onChange={(event) => setForm({ ...form, spec: event.target.value })}
              maxLength={20}
            />
          </label>
          <label className="field">
            <span>备注（选填）</span>
            <textarea
              className="input textarea"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              maxLength={100}
            />
          </label>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "保存中…" : "保存角色"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除角色"
        width={330}
        message={
          <>
            确定删除角色 <strong>{deleteTarget?.name}</strong> 吗？
            {deleteTarget && deleteTarget.transaction_count > 0
              ? `该角色关联 ${deleteTarget.transaction_count} 条流水，历史流水仍会保留。`
              : "删除后不可用于新记账。"}
          </>
        }
        confirmLabel="确认删除"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </MobileShell>
  );
}

function formatGoldAxis(copper: number): string {
  const gold = copper / 10000;
  if (gold >= 100) return `${Math.round(gold)}金`;
  return `${Math.round(gold * 100) / 100}金`;
}

function MobileTrendChart({ trend }: { trend: TrendPoint[] }) {
  const width = 320;
  const height = 170;
  const padL = 56;
  const padR = 8;
  const padT = 12;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxValue = Math.max(1, ...trend.flatMap((item) => [item.income_copper, item.expense_copper]));
  const slot = trend.length > 0 ? innerW / trend.length : innerW;
  const barWidth = Math.max(2, Math.min(10, slot * 0.3));
  const labelIndexes = new Set<number>();
  if (trend.length > 0) {
    labelIndexes.add(0);
    if (trend.length > 2) labelIndexes.add(Math.floor((trend.length - 1) / 2));
    labelIndexes.add(trend.length - 1);
  }
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="m-chart-svg" role="img" aria-label="收支趋势">
      {[0, 0.5, 1].map((ratio) => {
        const y = padT + innerH - innerH * ratio;
        return (
          <g key={ratio}>
            <line
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              stroke="rgba(148, 170, 200, 0.14)"
              strokeDasharray="3 4"
            />
            <text x={padL - 6} y={y + 4} textAnchor="end" className="chart-axis-text">
              {ratio === 0 ? "0" : formatGoldAxis(maxValue * ratio)}
            </text>
          </g>
        );
      })}
      {trend.map((item, index) => {
        const center = padL + index * slot + slot / 2;
        const incomeHeight = (item.income_copper / maxValue) * innerH;
        const expenseHeight = (item.expense_copper / maxValue) * innerH;
        return (
          <g key={item.bucket_start}>
            <title>{`${item.bucket_start} 收入 ${formatMoney(item.income_copper)} 支出 ${formatMoney(item.expense_copper)}`}</title>
            {item.income_copper > 0 && (
              <rect
                x={center - barWidth - 1}
                y={padT + innerH - incomeHeight}
                width={barWidth}
                height={Math.max(incomeHeight, 1.5)}
                rx={1}
                fill="#5fd6a0"
              />
            )}
            {item.expense_copper > 0 && (
              <rect
                x={center + 1}
                y={padT + innerH - expenseHeight}
                width={barWidth}
                height={Math.max(expenseHeight, 1.5)}
                rx={1}
                fill="#f08a7e"
              />
            )}
            {labelIndexes.has(index) && (
              <text x={center} y={height - 6} textAnchor="middle" className="chart-axis-text">
                {item.bucket_start.slice(5, 10)}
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
        stroke="rgba(148, 170, 200, 0.3)"
      />
    </svg>
  );
}

export function MobileStatsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const statsDraft = (location.state as { statsDraft?: StatsFilterDraft } | null)?.statsDraft;
  const [range, setRange] = useState<RangeValue>(
    () => statsDraft?.range ?? makeRangeValue("week"),
  );
  const [characterId, setCharacterId] = useState(statsDraft?.characterId ?? "");
  const [instanceId] = useState(statsDraft?.instanceId ?? "");
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [achievements, setAchievements] = useState<AchievementSummary | null>(null);
  const [stats, setStats] = useState<PersonalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [posterOpen, setPosterOpen] = useState(false);

  useEffect(() => {
    Promise.all([charactersApi.list(), raidInstancesApi.list()])
      .then(([characterData, instanceData]) => {
        setCharacters(characterData);
        setInstances(instanceData);
      })
      .catch(() => undefined);
    achievementsApi
      .me()
      .then(setAchievements)
      .catch(() => undefined);
  }, []);

  const rangeQuery = useMemo(() => rangeToQuery(range), [range]);
  const query = useMemo(
    () => ({
      ...rangeQuery,
      character_ids: characterId ? [Number(characterId)] : undefined,
      raid_instance_ids: instanceId ? [Number(instanceId)] : undefined,
    }),
    [rangeQuery, characterId, instanceId],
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

  const net = stats?.net_income_copper ?? 0;
  const selectedInstance = instances.find((item) => String(item.id) === instanceId);
  const selectedCharacter = characters.find((item) => String(item.id) === characterId);
  const incomeBadgeCode = getCurrentAchievementCode(achievements, 1) ?? "income_novice";
  const expenseBadgeCode = getCurrentAchievementCode(achievements, 2) ?? "expense_rookie";
  const rangeTitle = range.preset === "custom" ? "区间" : RANGE_PRESET_LABELS[range.preset];
  const posterData = useMemo(() => {
    if (!stats) return null;
    const filters = [
      selectedCharacter ? `角色：${selectedCharacter.name}` : "",
      selectedInstance ? `副本：${selectedInstance.name}` : "",
    ].filter(Boolean);
    return buildStatsPosterData(stats, {
      eyebrow: "STATS REPORT · 收支统计",
      title: `${rangeTitle}收支报告`,
      subtitle: `${formatPosterDateRange(stats.start_at, stats.end_at)} · 共 ${
        stats.transaction_count
      } 笔${filters.length > 0 ? ` · ${filters.join(" · ")}` : ""}`,
    });
  }, [stats, rangeTitle, selectedCharacter, selectedInstance]);

  return (
    <MobileShell title="统计">
      <div className="m-page-head">
        <h1>打团收支报表</h1>
        <p>默认统计本月，隐藏流水不计入任何指标</p>
      </div>

      <button
        type="button"
        className="m-achievement-hero"
        onClick={() => navigate("/m/achievements")}
      >
        <div className="m-achievement-hero-head">
          <span>我的当前称号</span>
          <span className="m-achievement-hero-count">
            已解锁 {achievements?.unlocked_count ?? 0}/{achievements?.total_count ?? 0} ›
          </span>
        </div>
        <div className="m-achievement-hero-titles">
          <div className="m-achievement-hero-title income">
            <AchievementBadge
              code={incomeBadgeCode}
              unlocked={Boolean(achievements?.income_title)}
              size={38}
              metric={1}
            />
            <div className="m-achievement-hero-title-info">
              <span>收入称号</span>
              <strong>{achievements?.income_title ?? "尚未解锁"}</strong>
            </div>
          </div>
          <div className="m-achievement-hero-title expense">
            <AchievementBadge
              code={expenseBadgeCode}
              unlocked={Boolean(achievements?.expense_title)}
              size={38}
              metric={2}
            />
            <div className="m-achievement-hero-title-info">
              <span>支出称号</span>
              <strong>{achievements?.expense_title ?? "尚未解锁"}</strong>
            </div>
          </div>
        </div>
      </button>

      <div className="m-preset-scroll">
        {MOBILE_STATS_PRESETS.map((preset) => (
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
        <div className="custom-date-group m-date-group">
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
      <div className="form-row-2 m-filter-row">
        <MobileSelect<string>
          value={characterId}
          onChange={(value) => setCharacterId(value)}
          options={[
            { value: "", label: "全部角色" },
            ...characters.map((item) => ({ value: String(item.id), label: item.name })),
          ]}
        />
        <button
          type="button"
          className={`m-select-trigger m-raid-trigger ${selectedInstance ? "" : "is-empty"}`}
          onClick={() =>
            navigate("/m/raids", {
              state: {
                returnTo: "/m/stats",
                statsDraft: { range, characterId, instanceId },
              },
            })
          }
        >
          <span>{selectedInstance ? selectedInstance.name : "全部副本"}</span>
          <span className="m-select-caret">›</span>
        </button>
      </div>

      {error && <div className="form-error">{error}</div>}
      {loading && !stats ? (
        <div className="panel">
          <LoadingBlock text="正在计算统计…" />
        </div>
      ) : stats ? (
        stats.transaction_count === 0 ? (
          <div className="panel">
            <EmptyState
              title="这个范围内还没有流水"
              description="记一笔收支后再来查看统计吧。"
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate("/m/new")}
                >
                  去记一笔
                </button>
              }
            />
          </div>
        ) : (
          <>
            <div className="m-metric-grid">
              <div className="panel m-metric-card">
                <span>总收入</span>
                <strong className="income">{formatMoney(stats.total_income_copper)}</strong>
              </div>
              <div className="panel m-metric-card">
                <span>总支出</span>
                <strong className="expense">{formatMoney(stats.total_expense_copper)}</strong>
              </div>
              <div className="panel m-metric-card">
                <span>净收益</span>
                <strong className={net >= 0 ? "income" : "expense"}>
                  {formatSignedMoney(Math.abs(net), net >= 0 ? 1 : 2)}
                </strong>
              </div>
              <div className="panel m-metric-card">
                <span>记账笔数</span>
                <strong>{stats.transaction_count}</strong>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-ghost m-raid-add-btn poster-trigger-btn"
              onClick={() => setPosterOpen(true)}
            >
              生成统计海报
            </button>

            {stats.granularity === "week" && (
              <div className="m-granularity-note">时间跨度超过 62 天，趋势已按周聚合</div>
            )}
            <div className="panel m-chart-card">
              <div className="m-section-head">
                <h3>收支趋势</h3>
                <span className="m-sub">
                  {formatDate(stats.start_at)} 至 {formatDate(stats.end_at)}
                </span>
              </div>
              <MobileTrendChart trend={stats.trend} />
              <div className="chart-legend">
                <span><i style={{ background: "#5fd6a0" }} />收入</span>
                <span><i style={{ background: "#f08a7e" }} />支出</span>
              </div>
            </div>

            <div className="panel m-chart-card">
              <div className="m-section-head">
                <h3>支出分类占比</h3>
                <span className="m-sub">合计 {formatMoney(stats.total_expense_copper)}</span>
              </div>
              {stats.expense_category_share.length === 0 ? (
                <div className="chart-empty">本期暂无支出</div>
              ) : (
                <div className="m-share-list">
                  {stats.expense_category_share.map((item) => (
                    <div key={`${item.category_name}-${item.category_id ?? "other"}`} className="m-share-item">
                      <div className="m-share-head">
                        <span>{item.category_name}</span>
                        <span>
                          {formatMoney(item.amount_copper)} · {item.percentage.toFixed(1)}%
                        </span>
                      </div>
                      <div className="m-share-bar">
                        <span style={{ width: `${Math.min(item.percentage, 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel m-chart-card">
              <div className="m-section-head">
                <h3>角色净收益排行</h3>
              </div>
              <div className="m-rank-list">
                {stats.character_ranking.map((item) => (
                  <div key={item.character_id ?? "none"} className="m-rank-row">
                    <span>
                      {item.character_name}
                      {item.character_deleted && <em className="deleted-tag">已删除</em>}
                    </span>
                    <strong className={item.net_copper >= 0 ? "income" : "expense"}>
                      {formatSignedMoney(
                        Math.abs(item.net_copper),
                        item.net_copper >= 0 ? 1 : 2,
                      )}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel m-chart-card">
              <div className="m-section-head">
                <h3>副本净收益排行</h3>
              </div>
              {stats.raid_instance_ranking.length === 0 ? (
                <div className="chart-empty">暂无关联副本的流水</div>
              ) : (
                <div className="m-rank-list">
                  {stats.raid_instance_ranking.map((item) => (
                    <div key={item.raid_instance_id} className="m-rank-row">
                      <span>{item.raid_instance_name}</span>
                      <strong className={item.net_copper >= 0 ? "income" : "expense"}>
                        {formatSignedMoney(
                          Math.abs(item.net_copper),
                          item.net_copper >= 0 ? 1 : 2,
                        )}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel m-chart-card">
              <div className="m-section-head">
                <h3>购买装备分析</h3>
                <span className="m-sub">
                  共 {stats.item_trade_stats.purchased_count} 笔 · 合计{" "}
                  {formatMoney(stats.item_trade_stats.purchased_total_copper)}
                </span>
              </div>
              {stats.item_trade_stats.purchased_items.length === 0 ? (
                <div className="chart-empty">当前范围内没有带物品名称的购买支出</div>
              ) : (
                <div className="m-rank-list">
                  {stats.item_trade_stats.purchased_items.map((item) => (
                    <div key={item.item_name} className="m-rank-row">
                      <span>
                        {item.item_name} ×{item.transaction_count}
                      </span>
                      <strong className="expense">
                        {formatMoney(item.total_copper)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel m-chart-card">
              <div className="m-section-head">
                <h3>出售装备分析</h3>
                <span className="m-sub">
                  共 {stats.item_trade_stats.sold_count} 笔 · 合计{" "}
                  {formatMoney(stats.item_trade_stats.sold_total_copper)}
                </span>
              </div>
              {stats.item_trade_stats.sold_items.length === 0 ? (
                <div className="chart-empty">当前范围内没有带物品名称的出售收入</div>
              ) : (
                <div className="m-rank-list">
                  {stats.item_trade_stats.sold_items.map((item) => (
                    <div key={item.item_name} className="m-rank-row">
                      <span>
                        {item.item_name} ×{item.transaction_count}
                      </span>
                      <strong className="income">
                        {formatMoney(item.total_copper)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )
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
    </MobileShell>
  );
}

export function MobileCategoriesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeTab, setTypeTab] = useState(1);
  const [modal, setModal] = useState<
    { mode: "create" } | { mode: "edit"; category: Category } | null
  >(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCategories(await categoriesApi.list());
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "分类加载失败", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const customCount = categories.filter((item) => !item.is_system).length;
  const visible = categories.filter((item) => item.type === typeTab);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("请输入分类名称");
      return;
    }
    setSaving(true);
    try {
      if (modal?.mode === "edit") {
        await categoriesApi.update(modal.category.id, { name: name.trim() });
        showToast("分类已更新", "success");
      } else {
        await categoriesApi.create({ type: typeTab, name: name.trim() });
        showToast("分类已创建", "success");
      }
      setModal(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (category: Category) => {
    try {
      await categoriesApi.update(category.id, { enabled: category.enabled ? 0 : 1 });
      showToast(category.enabled ? "已停用" : "已启用", "success");
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "操作失败", "error");
    }
  };

  const askDelete = (category: Category) => {
    if (category.transaction_count > 0) {
      showToast(`已被 ${category.transaction_count} 条流水引用，只能停用`, "error");
      return;
    }
    setDeleteTarget(category);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await categoriesApi.remove(deleteTarget.id);
      showToast("分类已删除", "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <MobileShell title="收支分类" backTo="/m/me" showNav={false}>
      <div className="m-section-head">
        <div>
          <h2>分类管理</h2>
          <span className="m-sub">自定义分类 {customCount} / 50</span>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={customCount >= 50}
          onClick={() => {
            setError("");
            setName("");
            setModal({ mode: "create" });
          }}
        >
          <Icon name="plus" size={14} />
          新增
        </button>
      </div>
      <Segmented
        className="m-full-seg"
        options={[
          { value: 1, label: "收入分类" },
          { value: 2, label: "支出分类" },
        ]}
        value={typeTab}
        onChange={setTypeTab}
      />
      {loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : (
        <div className="m-cat-list">
          {visible.map((category) => (
            <div
              key={category.id}
              className={`panel m-cat-row ${category.enabled === 0 ? "disabled" : ""}`}
            >
              <div className="m-cat-main">
                <span className={`category-dot ${category.type === 1 ? "income" : "expense"}`} />
                <span>{category.name}</span>
                {category.is_system && <span className="badge badge-system">系统</span>}
                {category.enabled === 0 && <span className="badge badge-muted">停用</span>}
              </div>
              <div className="m-cat-side">
                <span className="m-sub">{category.transaction_count} 条</span>
                {!category.is_system && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="link-action"
                      onClick={() => {
                        setError("");
                        setName(category.name);
                        setModal({ mode: "edit", category });
                      }}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="link-action"
                      onClick={() => void handleToggle(category)}
                    >
                      {category.enabled === 1 ? "停用" : "启用"}
                    </button>
                    <button
                      type="button"
                      className="link-action danger"
                      onClick={() => askDelete(category)}
                    >
                      删除
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modal !== null}
        title={modal?.mode === "edit" ? "编辑分类" : "新增自定义分类"}
        onClose={() => setModal(null)}
        width={330}
      >
        <form className="form-stack" onSubmit={handleSave}>
          <label className="field">
            <span>分类名称</span>
            <input
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={10}
              placeholder="1 至 10 个字符"
              autoFocus
            />
          </label>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "保存中…" : "保存"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除分类"
        width={330}
        message={`确定删除分类「${deleteTarget?.name ?? ""}」吗？`}
        confirmLabel="确认删除"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </MobileShell>
  );
}

export function MobileMePage() {
  const navigate = useNavigate();
  const { user, setUser, logoutUser, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [nickname, setNickname] = useState(user?.nickname ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    setNickname(user?.nickname ?? "");
    setEmail(user?.email ?? "");
  }, [user]);

  const handleProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileError("");
    if (!nickname.trim() && !email.trim()) {
      setProfileError("昵称与邮箱至少填写一项");
      return;
    }
    setProfileSaving(true);
    try {
      const payload: { nickname?: string; email?: string } = {};
      if (nickname.trim()) payload.nickname = nickname.trim();
      if (email.trim()) payload.email = email.trim();
      const updated = await authApi.updateProfile(payload);
      setUser(updated);
      showToast("个人资料已更新", "success");
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : "保存失败");
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError("");
    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError("请完整填写密码信息");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("两次输入的新密码不一致");
      return;
    }
    setPasswordSaving(true);
    try {
      await authApi.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refreshUser();
      showToast("密码修改成功", "success");
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : "修改失败");
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    showToast("已退出登录", "success");
    navigate("/m/login");
  };

  return (
    <MobileShell title="我的">
      {user?.must_change_password === 1 && (
        <div className="notice-banner m-notice">
          <span>当前使用的是管理员重置后的临时密码，请先在下方修改密码。</span>
        </div>
      )}
      <div className="panel m-profile-card">
        <div className="avatar large">
          {(user?.nickname || user?.username || "手").slice(0, 1).toUpperCase()}
        </div>
        <div>
          <h2>{user?.nickname || user?.username}</h2>
          <div className="m-sub">@{user?.username} · {user?.email}</div>
        </div>
      </div>

      <button
        type="button"
        className="panel m-menu-row"
        onClick={() => navigate("/m/achievements")}
      >
        <span className="m-menu-left">
          <Icon name="trophy" size={18} />
          成就称号
        </span>
        <span className="m-sub">查看我的称号 ›</span>
      </button>

      <button
        type="button"
        className="panel m-menu-row"
        onClick={() => navigate("/m/categories")}
      >
        <span className="m-menu-left">
          <Icon name="folder" size={18} />
          收支分类管理
        </span>
        <span className="m-sub">前往 ›</span>
      </button>

      <button
        type="button"
        className="panel m-menu-row"
        onClick={() => navigate("/m/import")}
      >
        <span className="m-menu-left">
          <Icon name="book" size={18} />
          插件同步
        </span>
        <span className="m-sub">从游戏插件导入 ›</span>
      </button>

      {user?.role === 1 && (
        <button
          type="button"
          className="panel m-menu-row"
          onClick={() => navigate("/admin/users")}
        >
          <span className="m-menu-left">
            <Icon name="users" size={18} />
            管理后台
          </span>
          <span className="m-sub">用户与权限配置 ›</span>
        </button>
      )}

      <div className="panel m-form-card">
        <div className="m-section-head">
          <h3>基础资料</h3>
        </div>
        <form className="form-stack" onSubmit={handleProfile}>
          <label className="field">
            <span>昵称</span>
            <input
              className="input"
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              maxLength={20}
              placeholder="2 至 20 位"
            />
          </label>
          <label className="field">
            <span>邮箱</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={128}
            />
          </label>
          {profileError && <div className="form-error">{profileError}</div>}
          <button type="submit" className="btn btn-primary btn-block" disabled={profileSaving}>
            {profileSaving ? "保存中…" : "保存资料"}
          </button>
        </form>
      </div>

      <div className="panel m-form-card">
        <div className="m-section-head">
          <h3>修改密码</h3>
        </div>
        <form className="form-stack" onSubmit={handlePassword}>
          <label className="field">
            <span>原密码</span>
            <input
              className="input"
              type="password"
              value={oldPassword}
              onChange={(event) => setOldPassword(event.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label className="field">
            <span>新密码</span>
            <input
              className="input"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="8 至 20 位，含字母与数字"
              autoComplete="new-password"
            />
          </label>
          <label className="field">
            <span>确认新密码</span>
            <input
              className="input"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
          </label>
          {passwordError && <div className="form-error">{passwordError}</div>}
          <button type="submit" className="btn btn-primary btn-block" disabled={passwordSaving}>
            {passwordSaving ? "修改中…" : "修改密码"}
          </button>
        </form>
      </div>

      <button
        type="button"
        className="btn btn-ghost btn-block"
        onClick={() => {
          sessionStorage.setItem("cb_manual_end", "desktop");
          navigate("/profile");
        }}
      >
        <Icon name="switch" size={16} />
        切换至桌面端页面
      </button>
      <button
        type="button"
        className="btn btn-danger-outline btn-block m-logout-btn"
        onClick={() => void handleLogout()}
      >
        <Icon name="logout" size={16} />
        退出登录
      </button>
    </MobileShell>
  );
}

function MobileAchievementCard({ item }: { item: AchievementItem }) {
  return (
    <div className={`panel m-achievement-card ${item.unlocked ? "unlocked" : "locked"}`}>
      <AchievementBadge code={item.code} unlocked={item.unlocked} size={46} />
      <div className="m-achievement-body">
        <div className="m-achievement-top">
          <strong>{item.title}</strong>
          <span>{formatMoney(item.threshold_copper)}</span>
        </div>
        {item.description && <p className="m-achievement-desc">{item.description}</p>}
        <div className="m-achievement-progress-row">
          <div className="m-achievement-progress">
            <span style={{ width: `${item.progress_percent}%` }} />
          </div>
          <span className="m-achievement-progress-text">
            {item.unlocked ? "已解锁" : `还差 ${formatMoney(item.remaining_copper)}`}
          </span>
        </div>
      </div>
    </div>
  );
}

export function MobileAchievementsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<AchievementSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    achievementsApi
      .me()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "成就加载失败";
        setError(message);
        showToast(message, "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const incomeItems = data?.items.filter((item) => item.metric === 1) ?? [];
  const expenseItems = data?.items.filter((item) => item.metric === 2) ?? [];
  const incomeBadgeCode = getCurrentAchievementCode(data, 1) ?? "income_novice";
  const expenseBadgeCode = getCurrentAchievementCode(data, 2) ?? "expense_rookie";

  return (
    <MobileShell title="成就称号" backTo="/m/me" showNav={false}>
      <div className="m-page-head">
        <h1>我的打团成就</h1>
        <p>累计收入与支出达标即可获得专属称号</p>
      </div>

      {error && <div className="form-error">{error}</div>}

      {loading && !data ? (
        <div className="panel">
          <LoadingBlock text="正在翻看你的成就…" />
        </div>
      ) : data ? (
        <>
          <div className="m-achievement-summary">
            <div className="panel m-achievement-title-card income">
              <AchievementBadge
                code={incomeBadgeCode}
                unlocked={Boolean(data.income_title)}
                size={50}
                metric={1}
              />
              <div className="m-achievement-title-info">
                <span>当前收入称号</span>
                <strong>{data.income_title ?? "尚未解锁"}</strong>
                <em>累计收入 {formatMoney(data.total_income_copper)}</em>
              </div>
            </div>
            <div className="panel m-achievement-title-card expense">
              <AchievementBadge
                code={expenseBadgeCode}
                unlocked={Boolean(data.expense_title)}
                size={50}
                metric={2}
              />
              <div className="m-achievement-title-info">
                <span>当前支出称号</span>
                <strong>{data.expense_title ?? "尚未解锁"}</strong>
                <em>累计支出 {formatMoney(data.total_expense_copper)}</em>
              </div>
            </div>
          </div>

          <div className="panel m-achievement-count">
            <Icon name="trophy" size={18} />
            <span>
              已解锁 <strong>{data.unlocked_count}</strong> / {data.total_count} 个称号
            </span>
          </div>

          <section className="m-section">
            <div className="m-section-head">
              <h2>收入称号</h2>
              <span className="m-sub">累计 {formatMoney(data.total_income_copper)}</span>
            </div>
            <div className="m-achievement-list">
              {incomeItems.map((item) => (
                <MobileAchievementCard key={item.code} item={item} />
              ))}
            </div>
          </section>

          <section className="m-section">
            <div className="m-section-head">
              <h2>支出称号</h2>
              <span className="m-sub">累计 {formatMoney(data.total_expense_copper)}</span>
            </div>
            <div className="m-achievement-list">
              {expenseItems.map((item) => (
                <MobileAchievementCard key={item.code} item={item} />
              ))}
            </div>
          </section>
        </>
      ) : null}
    </MobileShell>
  );
}
