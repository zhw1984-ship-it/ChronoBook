import { useEffect, useState } from "react";
import { Button, Image, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import {
  ApiError,
  apiAssetUrl,
  dashboardApi,
  transactionsApi,
} from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { MobileShell } from "../../components/Shell";
import { EmptyState, LoadingBlock, RemoteImage, Segmented } from "../../components/ui";
import type {
  DailyLedgerGroupList,
  DashboardOverview,
  RaidLedgerGroupList,
} from "../../types";
import {
  formatGold,
  formatRaidDate,
  formatSignedGold,
  formatTimeSpan,
  getCurrentCdRange,
} from "../../utils";
import homeBanner from "../../assets/home-banner.jpg";

function HomeContent() {
  const { showToast } = useToast();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [raidGroups, setRaidGroups] = useState<RaidLedgerGroupList | null>(null);
  const [dailyGroups, setDailyGroups] = useState<DailyLedgerGroupList | null>(null);
  const [raidTab, setRaidTab] = useState<"all" | "cd">("all");
  const [dailyTab, setDailyTab] = useState<"all" | "cd">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  return (
    <MobileShell>
      <View className="m-page-head">
        <Text className="t-h1">我的时光手帐</Text>
        <Text className="t-p">记录每一场团的荣耀与收获</Text>
      </View>

      <View className="m-home-banner">
        <Image className="m-home-banner-img" src={homeBanner} mode="aspectFill" />
      </View>

      <View className="m-overview-grid">
        <View className="m-overview-card income">
          <Text>全部收入</Text>
          <Text className="t-strong">{formatGold(overview?.total_income_copper ?? 0)}</Text>
        </View>
        <View className="m-overview-card expense">
          <Text>全部支出</Text>
          <Text className="t-strong">{formatGold(overview?.total_expense_copper ?? 0)}</Text>
        </View>
        <View className="m-overview-card net">
          <Text>全部净收益</Text>
          <Text
            className={`t-strong ${(overview?.total_net_copper ?? 0) < 0 ? "expense-text" : "income-text"}`}
          >
            {formatSignedGold(
              Math.abs(overview?.total_net_copper ?? 0),
              (overview?.total_net_copper ?? 0) >= 0 ? 1 : 2,
            )}
          </Text>
        </View>
      </View>

      {error && <View className="form-error">{error}</View>}

      <View className="m-section">
        <View className="m-section-head">
          <Text className="t-h2">打团收支</Text>
          <Text className="m-sub">共 {raidGroups?.total ?? 0} 场</Text>
        </View>
        <Segmented
          options={[
            { value: "all", label: "全部" },
            { value: "cd", label: "本 CD" },
          ]}
          value={raidTab}
          onChange={(value) => setRaidTab(value)}
        />

        {loading && !raidGroups ? (
          <LoadingBlock />
        ) : raidItems.length === 0 ? (
          <View className="panel">
            <EmptyState
              title="还没有打团收支"
              description={
                raidTab === "cd"
                  ? "本 CD 还没有打团收支记录。"
                  : "记一笔并选择副本后，这里会按副本展示。"
              }
              action={
                <Button
                  className="btn btn-primary btn-sm"
                  onClick={() => void Taro.navigateTo({ url: "/pages/new-mode/index" })}
                >
                  记一笔
                </Button>
              }
            />
          </View>
        ) : (
          <View className="m-raid-ledger-list">
            {raidItems.map((group) => {
              const bg = apiAssetUrl(group.raid_instance_image_url);
              const instanceKey =
                group.raid_instance_id === null ? "none" : String(group.raid_instance_id);
              const characterKey =
                group.character_id === null ? "" : String(group.character_id);
              return (
                <View
                  key={`${instanceKey}-${characterKey || "none"}`}
                  className="m-raid-ledger-card"
                  onClick={() =>
                    void Taro.navigateTo({
                      url: `/pages/ledger/index?id=${instanceKey}&character_id=${characterKey}${
                        raidTab === "cd" ? "&scope=cd" : ""
                      }`,
                    })
                  }
                >
                  {bg ? (
                    <RemoteImage className="m-raid-ledger-bg" src={bg} mode="aspectFill" />
                  ) : (
                    <View className="m-raid-ledger-bg m-raid-ledger-placeholder" />
                  )}
                  <View className="m-raid-ledger-shade" />
                  <View className="m-raid-ledger-body">
                    <View className="m-raid-ledger-head">
                      <View className="m-raid-ledger-title">
                        <Text className="m-raid-ledger-name">{group.raid_instance_name}</Text>
                        <Text className="m-raid-ledger-char">
                          {group.character_name ?? "未指定角色"}
                        </Text>
                      </View>
                      <Text className="m-raid-ledger-time">
                        {formatRaidDate(group.date)} ·{" "}
                        {formatTimeSpan(group.ended_at, group.ended_at)}
                      </Text>
                    </View>
                    <View className="m-raid-ledger-money">
                      <View className="income">
                        <Text className="m-raid-ledger-label">收入</Text>
                        <Text className="m-raid-ledger-value">
                          {formatGold(group.income_total_copper)}
                        </Text>
                      </View>
                      <View className="expense">
                        <Text className="m-raid-ledger-label">支出</Text>
                        <Text className="m-raid-ledger-value">
                          {formatGold(group.expense_total_copper)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View className="m-section">
        <View className="m-section-head">
          <Text className="t-h2">日常收支</Text>
          <Text className="m-sub">共 {dailyGroups?.total ?? 0} 天</Text>
        </View>
        <Segmented
          options={[
            { value: "all", label: "全部" },
            { value: "cd", label: "本 CD" },
          ]}
          value={dailyTab}
          onChange={(value) => setDailyTab(value)}
        />

        {loading && !dailyGroups ? (
          <LoadingBlock />
        ) : dailyItems.length === 0 ? (
          <View className="panel">
            <EmptyState
              title="还没有日常收支"
              description={
                dailyTab === "cd"
                  ? "本 CD 还没有日常收支记录。"
                  : "记一笔时选择「日常」即可记录日常收支。"
              }
              action={
                <Button
                  className="btn btn-primary btn-sm"
                  onClick={() => void Taro.navigateTo({ url: "/pages/new-mode/index" })}
                >
                  记一笔
                </Button>
              }
            />
          </View>
        ) : (
          <View className="m-raid-ledger-list">
            {dailyItems.map((item) => (
              <View
                key={item.date}
                className="m-raid-ledger-card"
                onClick={() =>
                  void Taro.navigateTo({
                    url: `/pages/daily-ledger/index?date=${item.date}`,
                  })
                }
              >
                <View className="m-raid-ledger-bg m-raid-ledger-placeholder" />
                <View className="m-raid-ledger-shade" />
                <View className="m-raid-ledger-body">
                  <View className="m-raid-ledger-head">
                    <View className="m-raid-ledger-title">
                      <Text className="m-raid-ledger-name">{formatRaidDate(item.date)}</Text>
                      <Text className="m-raid-ledger-char">日常收支</Text>
                    </View>
                    <Text className="m-raid-ledger-time">共 {item.transaction_count} 笔</Text>
                  </View>
                  <View className="m-raid-ledger-money">
                    <View className="income">
                      <Text className="m-raid-ledger-label">收入</Text>
                      <Text className="m-raid-ledger-value">
                        {formatGold(item.income_total_copper)}
                      </Text>
                    </View>
                    <View className="expense">
                      <Text className="m-raid-ledger-label">支出</Text>
                      <Text className="m-raid-ledger-value">
                        {formatGold(item.expense_total_copper)}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </MobileShell>
  );
}

export default function HomePage() {
  return (
    <RequireAuth>
      <HomeContent />
    </RequireAuth>
  );
}
