import { useEffect, useState } from "react";
import { Button, Swiper, SwiperItem, Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import {
  ApiError,
  apiAssetUrl,
  dashboardApi,
  newsApi,
  transactionsApi,
} from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { ClassEmblem } from "../../components/ClassEmblem";
import { MobileShell } from "../../components/Shell";
import { EmptyState, LoadingBlock, RemoteImage, Segmented } from "../../components/ui";
import type {
  DailyLedgerGroupList,
  DashboardOverview,
  NewsItem,
  RaidLedgerGroupList,
} from "../../types";
import {
  formatGold,
  formatRaidDate,
  formatSignedGold,
  getCurrentCdRange,
} from "../../utils";

function HomeContent() {
  const { showToast } = useToast();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [raidGroups, setRaidGroups] = useState<RaidLedgerGroupList | null>(null);
  const [dailyGroups, setDailyGroups] = useState<DailyLedgerGroupList | null>(null);
  const [raidTab, setRaidTab] = useState<"all" | "cd">("all");
  const [dailyTab, setDailyTab] = useState<"all" | "cd">("all");
  const [banners, setBanners] = useState<NewsItem[]>([]);
  const [bannerIndex, setBannerIndex] = useState(0);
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

  useDidShow(() => {
    dashboardApi
      .overview()
      .then(setOverview)
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "概览加载失败", "error");
      });
  });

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

  const goNews = () => {
    void Taro.reLaunch({ url: "/pages/news/index" });
  };

  const handleBannerOpen = (item: NewsItem) => {
    if (item.kind === 1) {
      void Taro.navigateTo({ url: `/pages/news-detail/index?id=${item.id}` });
      return;
    }
    goNews();
  };

  return (
    <MobileShell>
      <View className="m-home-head">
        <View className="m-page-head">
          <Text className="t-h1">我的时光手帐</Text>
          <Text className="t-p">记录每一场团的荣耀与收获</Text>
        </View>
        <View
          className="m-home-char"
          onClick={() => void Taro.navigateTo({ url: "/pages/characters/index" })}
        >
          {overview?.default_character ? (
            <>
              <ClassEmblem className={overview.default_character.class_name} small />
              <View className="m-home-char-meta">
                <Text className="m-home-char-name">{overview.default_character.name}</Text>
                <Text className="m-home-char-sub">
                  {overview.default_character.class_name} · {overview.default_character.server}
                </Text>
              </View>
              <Text className="m-home-char-arrow">›</Text>
            </>
          ) : (
            <>
              <View className="m-home-char-meta">
                <Text className="m-home-char-name">我的角色</Text>
                <Text className="m-home-char-sub">点此管理角色</Text>
              </View>
              <Text className="m-home-char-arrow">›</Text>
            </>
          )}
        </View>
      </View>

      {banners.length > 0 && (
        <View className="m-home-news">
          <View className="m-home-news-stage">
            <View className="m-home-news-viewport">
              <Swiper
                className="m-home-news-swiper"
                current={bannerIndex}
                onChange={(event) => setBannerIndex(event.detail.current)}
              >
                {banners.map((item) => (
                  <SwiperItem key={item.id} className="m-home-news-swiper-item">
                    <View className="m-home-news-slide">
                      <View
                        className="m-home-news-main"
                        onClick={() => handleBannerOpen(item)}
                      >
                        <View className="m-home-news-top">
                          <Text
                            className={`m-home-news-kind ${item.kind === 1 ? "news" : "gold"}`}
                          >
                            {item.kind_name}
                          </Text>
                          <Text className="m-home-news-source">{item.source_name}</Text>
                        </View>
                        <View className="m-home-news-title">
                          <Text>{item.title}</Text>
                        </View>
                        {item.summary && (
                          <View className="m-home-news-summary">
                            <Text>{item.summary}</Text>
                          </View>
                        )}
                      </View>
                      <View className="m-home-news-foot">
                        <Text className="m-home-news-date">
                          {item.kind === 2
                            ? "实时行情"
                            : item.published_at
                              ? item.published_at.slice(0, 10)
                              : "查看详情"}
                        </Text>
                        <View
                          className="m-home-news-all"
                          onClick={(event) => {
                            event.stopPropagation();
                            goNews();
                          }}
                        >
                          <Text>全部资讯 ›</Text>
                        </View>
                      </View>
                    </View>
                  </SwiperItem>
                ))}
              </Swiper>
              {banners.length > 1 && (
                <View className="m-home-news-dots">
                  {banners.map((item, index) => (
                    <View
                      key={item.id}
                      className={`m-home-news-dot ${index === bannerIndex ? "active" : ""}`}
                      onClick={() => setBannerIndex(index)}
                    />
                  ))}
                </View>
              )}
            </View>
          </View>
        </View>
      )}

      <View className="m-overview-grid">
        <View className="m-overview-card income">
          <View className="m-overview-label">
            <View className="m-overview-dot" />
            <Text>全部收入</Text>
          </View>
          <Text className="t-strong">{formatGold(overview?.total_income_copper ?? 0)}</Text>
        </View>
        <View className="m-overview-card expense">
          <View className="m-overview-label">
            <View className="m-overview-dot" />
            <Text>全部支出</Text>
          </View>
          <Text className="t-strong">{formatGold(overview?.total_expense_copper ?? 0)}</Text>
        </View>
        <View className="m-overview-card net">
          <View className="m-overview-label">
            <View className="m-overview-dot" />
            <Text>全部净收益</Text>
          </View>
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

      <View className="m-section m-home-section">
        <View className="m-section-head m-home-section-head">
          <View className="m-home-section-title">
            <Text className="t-h2">打团收支</Text>
            <Text className="m-sub">共 {raidGroups?.total ?? 0} 场</Text>
          </View>
          <Segmented
            className="m-home-segmented"
            options={[
              { value: "all", label: "全部" },
              { value: "cd", label: "本 CD" },
            ]}
            value={raidTab}
            onChange={(value) => setRaidTab(value)}
          />
        </View>

        {loading && !raidGroups ? (
          <LoadingBlock />
        ) : raidItems.length === 0 ? (
          <View className="panel m-home-empty">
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
          <View className="m-raid-ledger-list m-home-raid-list">
            {raidItems.map((group) => {
              const bg = apiAssetUrl(group.raid_instance_image_url);
              const instanceKey =
                group.raid_instance_id === null ? "none" : String(group.raid_instance_id);
              const characterKey =
                group.character_id === null ? "" : String(group.character_id);
              return (
                <View
                  key={`${instanceKey}-${characterKey || "none"}`}
                  className="m-raid-ledger-card m-home-raid-card"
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
                  <View className="m-home-raid-body">
                    <Text className="m-home-raid-name">{group.raid_instance_name}</Text>
                    <View className="m-home-raid-meta">
                      <Text className="m-home-raid-char">
                        {group.character_name ?? "未指定角色"}
                      </Text>
                      <Text className="m-home-raid-date">{formatRaidDate(group.date)}</Text>
                    </View>
                    <View className="m-home-raid-money">
                      <View className="income">
                        <Text>收入</Text>
                        <Text className="m-home-raid-value">
                          {formatGold(group.income_total_copper)}
                        </Text>
                      </View>
                      <View className="expense">
                        <Text>支出</Text>
                        <Text className="m-home-raid-value">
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

      <View className="m-section m-home-section">
        <View className="m-section-head m-home-section-head">
          <View className="m-home-section-title">
            <Text className="t-h2">日常收支</Text>
            <Text className="m-sub">共 {dailyGroups?.total ?? 0} 天</Text>
          </View>
          <Segmented
            className="m-home-segmented"
            options={[
              { value: "all", label: "全部" },
              { value: "cd", label: "本 CD" },
            ]}
            value={dailyTab}
            onChange={(value) => setDailyTab(value)}
          />
        </View>

        {loading && !dailyGroups ? (
          <LoadingBlock />
        ) : dailyItems.length === 0 ? (
          <View className="panel m-home-empty">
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
          <View className="m-daily-list">
            {dailyItems.map((item) => (
              <View
                key={item.date}
                className="m-daily-card"
                onClick={() =>
                  void Taro.navigateTo({
                    url: `/pages/daily-ledger/index?date=${item.date}`,
                  })
                }
              >
                <View className="m-daily-date">
                  <Text className="m-daily-date-main">{formatRaidDate(item.date)}</Text>
                  <Text className="m-daily-date-sub">
                    日常收支 · 共 {item.transaction_count} 笔
                  </Text>
                </View>
                <View className="m-daily-money">
                  <View className="income">
                    <Text>收入</Text>
                    <Text className="m-daily-value">{formatGold(item.income_total_copper)}</Text>
                  </View>
                  <View className="expense">
                    <Text>支出</Text>
                    <Text className="m-daily-value">{formatGold(item.expense_total_copper)}</Text>
                  </View>
                  <Text className="m-daily-arrow">›</Text>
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
