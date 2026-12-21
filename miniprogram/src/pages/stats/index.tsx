import { useEffect, useMemo, useState } from "react";
import { View, Text, Picker, Button } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import {
  ApiError,
  achievementsApi,
  charactersApi,
  raidInstancesApi,
  statsApi,
} from "../../api";
import { RequireAuth } from "../../auth";
import {
  AchievementBadge,
  getCurrentAchievementCode,
} from "../../components/AchievementBadge";
import { PosterModal } from "../../components/PosterModal";
import { MobileShell } from "../../components/Shell";
import { EmptyState, LoadingBlock, MobileSelect } from "../../components/ui";
import { buildStatsPosterData, formatPosterDateRange } from "../../poster";
import { consumePickedStatsDraft, setRaidPickerState } from "../../store";
import type {
  AchievementSummary,
  Character,
  PersonalStats,
  RaidInstance,
  RangeValue,
  TrendPoint,
} from "../../types";
import {
  RANGE_PRESET_LABELS,
  formatDate,
  formatMoney,
  formatSignedMoney,
  makeRangeValue,
  rangeToQuery,
  type RangePreset,
} from "../../utils";

const MOBILE_STATS_PRESETS: RangePreset[] = ["week", "month", "last_month", "last30", "custom"];

function TrendChart({ trend }: { trend: TrendPoint[] }) {
  const maxValue = Math.max(
    1,
    ...trend.flatMap((item) => [item.income_copper, item.expense_copper]),
  );
  const labelIndexes = new Set<number>();
  if (trend.length > 0) {
    labelIndexes.add(0);
    if (trend.length > 2) labelIndexes.add(Math.floor((trend.length - 1) / 2));
    labelIndexes.add(trend.length - 1);
  }
  const fmt = (value: number) => {
    if (value <= 0) return "0";
    const gold = value / 10000;
    return gold >= 100 ? `${Math.round(gold)}金` : `${Math.round(gold * 100) / 100}金`;
  };
  return (
    <View className="m-chart-wrap">
      <View className="m-chart-bars">
        <View className="m-chart-axis">
          <Text>{fmt(maxValue)}</Text>
          <Text>{fmt(maxValue / 2)}</Text>
          <Text>0</Text>
        </View>
        {trend.map((item, index) => (
          <View key={item.bucket_start} className="m-chart-col">
            {item.income_copper > 0 && (
              <View
                className="m-chart-bar income"
                style={{ height: `${Math.max((item.income_copper / maxValue) * 100, 2)}%` }}
              />
            )}
            {item.expense_copper > 0 && (
              <View
                className="m-chart-bar expense"
                style={{ height: `${Math.max((item.expense_copper / maxValue) * 100, 2)}%` }}
              />
            )}
            {labelIndexes.has(index) && (
              <Text className="m-chart-label">{item.bucket_start.slice(5, 10)}</Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

function StatsContent() {
  const [range, setRange] = useState<RangeValue>(() => makeRangeValue("week"));
  const [characterId, setCharacterId] = useState("");
  const [instanceId, setInstanceId] = useState("");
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

  useDidShow(() => {
    const picked = consumePickedStatsDraft();
    if (picked) {
      setRange({ ...picked.range });
      setCharacterId(picked.characterId);
      setInstanceId(picked.instanceId);
    }
  });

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
  const today = new Date();
  const todayText = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate(),
  ).padStart(2, "0")}`;

  const incomeBadgeCode = getCurrentAchievementCode(achievements, 1) ?? "income_novice";
  const expenseBadgeCode = getCurrentAchievementCode(achievements, 2) ?? "expense_rookie";

  return (
    <MobileShell>
      <View className="m-page-head">
        <Text className="t-h1">打团收支报表</Text>
        <Text className="t-p">默认统计本月，隐藏流水不计入任何指标</Text>
      </View>

      <View
        className="m-achievement-hero"
        onClick={() => void Taro.navigateTo({ url: "/pages/achievements/index" })}
      >
        <View className="m-achievement-hero-head">
          <Text>我的当前称号</Text>
          <Text className="m-achievement-hero-count">
            已解锁 {achievements?.unlocked_count ?? 0}/{achievements?.total_count ?? 0} ›
          </Text>
        </View>
        <View className="m-achievement-hero-titles">
          <View className="m-achievement-hero-title income">
            <AchievementBadge
              code={incomeBadgeCode}
              unlocked={Boolean(achievements?.income_title)}
              size={42}
              metric={1}
            />
            <Text>收入称号</Text>
            <Text className="t-strong">{achievements?.income_title ?? "尚未解锁"}</Text>
          </View>
          <View className="m-achievement-hero-title expense">
            <AchievementBadge
              code={expenseBadgeCode}
              unlocked={Boolean(achievements?.expense_title)}
              size={42}
              metric={2}
            />
            <Text>支出称号</Text>
            <Text className="t-strong">{achievements?.expense_title ?? "尚未解锁"}</Text>
          </View>
        </View>
      </View>

      <View className="m-preset-scroll">
        {MOBILE_STATS_PRESETS.map((preset) => (
          <View
            key={preset}
            className={`preset-chip ${range.preset === preset ? "active" : ""}`}
            onClick={() => setRange({ ...range, preset })}
          >
            <Text>{RANGE_PRESET_LABELS[preset]}</Text>
          </View>
        ))}
      </View>
      {range.preset === "custom" && (
        <View className="custom-date-group m-date-group m-date-picker-row">
          <Picker
            mode="date"
            value={range.startDate}
            start="2004-01-01"
            end={todayText}
            onChange={(event) => setRange({ ...range, startDate: event.detail.value })}
          >
            <View className="input date-input picker-value">
              <Text>{range.startDate || "开始日期"}</Text>
            </View>
          </Picker>
          <Text className="date-sep">至</Text>
          <Picker
            mode="date"
            value={range.endDate}
            start="2004-01-01"
            end={todayText}
            onChange={(event) => setRange({ ...range, endDate: event.detail.value })}
          >
            <View className="input date-input picker-value">
              <Text>{range.endDate || "结束日期"}</Text>
            </View>
          </Picker>
        </View>
      )}
      <View className="form-row-2 m-filter-row">
        <MobileSelect<string>
          value={characterId}
          onChange={(value) => setCharacterId(value)}
          options={[
            { value: "", label: "全部角色" },
            ...characters.map((item) => ({ value: String(item.id), label: item.name })),
          ]}
        />
        <View
          className={`m-select-trigger m-raid-trigger ${selectedInstance ? "" : "is-empty"}`}
          onClick={() => {
            setRaidPickerState({
              mode: "stats",
              statsDraft: { range, characterId, instanceId },
            });
            void Taro.navigateTo({ url: "/pages/raids/index" });
          }}
        >
          <Text>{selectedInstance ? selectedInstance.name : "全部副本"}</Text>
          <Text className="m-select-caret">›</Text>
        </View>
      </View>

      {error && <View className="form-error">{error}</View>}
      {loading && !stats ? (
        <View className="panel">
          <LoadingBlock text="正在计算统计…" />
        </View>
      ) : stats ? (
        stats.transaction_count === 0 ? (
          <View className="panel">
            <EmptyState
              title="这个范围内还没有流水"
              description="记一笔收支后再来查看统计吧。"
              action={
                <Button
                  className="btn btn-primary btn-sm"
                  onClick={() => void Taro.navigateTo({ url: "/pages/new-mode/index" })}
                >
                  去记一笔
                </Button>
              }
            />
          </View>
        ) : (
          <>
            <View className="m-metric-grid">
              <View className="panel m-metric-card">
                <Text>总收入</Text>
                <Text className="t-strong income">{formatMoney(stats.total_income_copper)}</Text>
              </View>
              <View className="panel m-metric-card">
                <Text>总支出</Text>
                <Text className="t-strong expense">{formatMoney(stats.total_expense_copper)}</Text>
              </View>
              <View className="panel m-metric-card">
                <Text>净收益</Text>
                <Text className={`t-strong ${net >= 0 ? "income" : "expense"}`}>
                  {formatSignedMoney(Math.abs(net), net >= 0 ? 1 : 2)}
                </Text>
              </View>
              <View className="panel m-metric-card">
                <Text>记账笔数</Text>
                <Text className="t-strong">{stats.transaction_count}</Text>
              </View>
            </View>

            <Button
              className="btn btn-ghost m-raid-add-btn poster-trigger-btn"
              onClick={() => setPosterOpen(true)}
            >
              生成统计海报
            </Button>

            {stats.granularity === "week" && (
              <View className="m-granularity-note">时间跨度超过 62 天，趋势已按周聚合</View>
            )}
            <View className="panel m-chart-card">
              <View className="m-section-head">
                <Text className="t-h3">收支趋势</Text>
                <Text className="m-sub">
                  {formatDate(stats.start_at)} 至 {formatDate(stats.end_at)}
                </Text>
              </View>
              <TrendChart trend={stats.trend} />
              <View className="chart-legend">
                <Text>
                  <Text className="t-i" style={{ background: "#5fd6a0" }} />
                  收入
                </Text>
                <Text>
                  <Text className="t-i" style={{ background: "#f08a7e" }} />
                  支出
                </Text>
              </View>
            </View>

            <View className="panel m-chart-card">
              <View className="m-section-head">
                <Text className="t-h3">支出分类占比</Text>
                <Text className="m-sub">合计 {formatMoney(stats.total_expense_copper)}</Text>
              </View>
              {stats.expense_category_share.length === 0 ? (
                <View className="chart-empty">本期暂无支出</View>
              ) : (
                <View className="m-share-list">
                  {stats.expense_category_share.map((item) => (
                    <View
                      key={`${item.category_name}-${item.category_id ?? "other"}`}
                      className="m-share-item"
                    >
                      <View className="m-share-head">
                        <Text>{item.category_name}</Text>
                        <Text>
                          {formatMoney(item.amount_copper)} · {item.percentage.toFixed(1)}%
                        </Text>
                      </View>
                      <View className="m-share-bar">
                        <View style={{ width: `${Math.min(item.percentage, 100)}%` }} />
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View className="panel m-chart-card">
              <View className="m-section-head">
                <Text className="t-h3">角色净收益排行</Text>
              </View>
              <View className="m-rank-list">
                {stats.character_ranking.map((item) => (
                  <View key={item.character_id ?? "none"} className="m-rank-row">
                    <Text>
                      {item.character_name}
                      {item.character_deleted && <Text className="t-em deleted-tag">已删除</Text>}
                    </Text>
                    <Text className={`t-strong ${item.net_copper >= 0 ? "income" : "expense"}`}>
                      {formatSignedMoney(
                        Math.abs(item.net_copper),
                        item.net_copper >= 0 ? 1 : 2,
                      )}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            <View className="panel m-chart-card">
              <View className="m-section-head">
                <Text className="t-h3">副本净收益排行</Text>
              </View>
              {stats.raid_instance_ranking.length === 0 ? (
                <View className="chart-empty">暂无关联副本的流水</View>
              ) : (
                <View className="m-rank-list">
                  {stats.raid_instance_ranking.map((item) => (
                    <View key={item.raid_instance_id} className="m-rank-row">
                      <Text>{item.raid_instance_name}</Text>
                      <Text className={`t-strong ${item.net_copper >= 0 ? "income" : "expense"}`}>
                        {formatSignedMoney(
                          Math.abs(item.net_copper),
                          item.net_copper >= 0 ? 1 : 2,
                        )}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View className="panel m-chart-card">
              <View className="m-section-head">
                <Text className="t-h3">购买装备分析</Text>
                <Text className="m-sub">
                  共 {stats.item_trade_stats.purchased_count} 笔 · 合计{" "}
                  {formatMoney(stats.item_trade_stats.purchased_total_copper)}
                </Text>
              </View>
              {stats.item_trade_stats.purchased_items.length === 0 ? (
                <View className="chart-empty">当前范围内没有带物品名称的购买支出</View>
              ) : (
                <View className="m-rank-list">
                  {stats.item_trade_stats.purchased_items.map((item) => (
                    <View key={item.item_name} className="m-rank-row">
                      <Text>
                        {item.item_name} ×{item.transaction_count}
                      </Text>
                      <Text className="t-strong expense">{formatMoney(item.total_copper)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View className="panel m-chart-card">
              <View className="m-section-head">
                <Text className="t-h3">出售装备分析</Text>
                <Text className="m-sub">
                  共 {stats.item_trade_stats.sold_count} 笔 · 合计{" "}
                  {formatMoney(stats.item_trade_stats.sold_total_copper)}
                </Text>
              </View>
              {stats.item_trade_stats.sold_items.length === 0 ? (
                <View className="chart-empty">当前范围内没有带物品名称的出售收入</View>
              ) : (
                <View className="m-rank-list">
                  {stats.item_trade_stats.sold_items.map((item) => (
                    <View key={item.item_name} className="m-rank-row">
                      <Text>
                        {item.item_name} ×{item.transaction_count}
                      </Text>
                      <Text className="t-strong income">{formatMoney(item.total_copper)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )
      ) : !error ? (
        <View className="panel">
          <EmptyState title="暂无统计数据" />
        </View>
      ) : null}

      <PosterModal
        open={posterOpen}
        data={posterData}
        onClose={() => setPosterOpen(false)}
      />
    </MobileShell>
  );
}

export default function StatsPage() {
  return (
    <RequireAuth>
      <StatsContent />
    </RequireAuth>
  );
}
