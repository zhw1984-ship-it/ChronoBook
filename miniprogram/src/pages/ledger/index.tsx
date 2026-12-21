import { useEffect, useMemo, useState } from "react";
import { Button, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useRouter } from "@tarojs/taro";
import { ApiError, apiAssetUrl, transactionsApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { PosterModal } from "../../components/PosterModal";
import { RaidPosterDialog } from "../../components/RaidPosterDialog";
import { MobileShell } from "../../components/Shell";
import { buildLedgerPosterData, type PosterRemark } from "../../poster";
import { EmptyState, LoadingBlock, RemoteImage } from "../../components/ui";
import type { RaidLedgerGroup, Transaction } from "../../types";
import {
  formatDateTime,
  formatMoney,
  formatRaidDate,
  formatSignedMoney,
  formatTimeSpan,
  getCurrentCdRange,
} from "../../utils";

function LedgerDetailContent() {
  const router = useRouter();
  const { showToast } = useToast();
  const instanceParam = router.params.id ?? "none";
  const instanceId = instanceParam === "none" ? null : Number(instanceParam);
  const characterParam = router.params.character_id ?? "";
  const characterId = characterParam === "" ? null : Number(characterParam);
  const scope = router.params.scope === "cd" ? "cd" : "all";
  const [group, setGroup] = useState<RaidLedgerGroup | null>(null);
  const [items, setItems] = useState<Transaction[]>([]);
  const [totals, setTotals] = useState({ income: 0, expense: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [posterOpen, setPosterOpen] = useState(false);
  const [posterDialogOpen, setPosterDialogOpen] = useState(false);
  const [posterRemark, setPosterRemark] = useState<PosterRemark | undefined>(undefined);

  useDidShow(() => {
    setRefreshTick((value) => value + 1);
  });

  useEffect(() => {
    if (
      (instanceParam !== "none" && !Number.isFinite(instanceId)) ||
      (characterParam !== "" && !Number.isFinite(characterId))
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
  }, [instanceId, instanceParam, characterId, characterParam, scope, refreshTick, showToast]);

  const bg = apiAssetUrl(group?.raid_instance_image_url);
  const characterLabel =
    group?.character_name ?? (characterId === null ? "未指定角色" : "未知角色");
  const scopeQuery = scope === "cd" ? "&scope=cd" : "";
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
    <MobileShell showNav={false}>
      <View className="m-raid-ledger-card m-raid-detail-hero">
        {bg ? (
          <RemoteImage className="m-raid-ledger-bg" src={bg} mode="aspectFill" />
        ) : (
          <View className="m-raid-ledger-bg m-raid-ledger-placeholder" />
        )}
        <View className="m-raid-ledger-shade" />
        <View className="m-raid-ledger-body">
          <View className="m-raid-ledger-head">
            <View className="m-raid-ledger-title">
              <Text className="m-raid-ledger-name">
                {group?.raid_instance_name ?? "打团及日常收支"}
              </Text>
              <Text className="m-raid-ledger-char">{characterLabel}</Text>
            </View>
            <Text className="m-raid-ledger-time">
              {group
                ? `${formatRaidDate(group.date)} · ${formatTimeSpan(group.ended_at, group.ended_at)}`
                : ""}
            </Text>
          </View>
          <View className="m-raid-ledger-money">
            <View className="income">
              <Text className="m-raid-ledger-label">收入</Text>
              <Text className="m-raid-ledger-value">{formatMoney(totals.income)}</Text>
            </View>
            <View className="expense">
              <Text className="m-raid-ledger-label">支出</Text>
              <Text className="m-raid-ledger-value">{formatMoney(totals.expense)}</Text>
            </View>
          </View>
        </View>
      </View>

      <View className="m-raid-actions">
        <Button
          className="btn btn-primary m-raid-add-btn"
          onClick={() =>
            void Taro.navigateTo({
              url: `/pages/ledger-add/index?id=${instanceParam}&character_id=${characterParam}${scopeQuery}`,
            })
          }
        >
          ＋ 补一笔
        </Button>
        <Button
          className="btn btn-ghost m-raid-add-btn poster-trigger-btn"
          disabled={loading || items.length === 0}
          onClick={() => setPosterDialogOpen(true)}
        >
          生成海报
        </Button>
      </View>

      <View className="m-section">
        <View className="m-section-head">
          <Text className="t-h2">收支明细</Text>
          <Text className="m-sub">共 {items.length} 条</Text>
        </View>

        {error && <View className="form-error">{error}</View>}
        {loading ? (
          <LoadingBlock />
        ) : items.length === 0 ? (
          <View className="panel">
            <EmptyState title="暂无收支明细" description="这场副本下没有可展示的流水。" />
          </View>
        ) : (
          <View className="m-tx-list">
            {items.map((tx) => (
              <View
                key={tx.id}
                className={`m-tx-card ${tx.hidden === 1 ? "row-hidden" : ""}`}
                onClick={() => void Taro.navigateTo({ url: `/pages/edit/index?id=${tx.id}` })}
              >
                <View className="m-tx-left">
                  <View className="m-tx-title">
                    <Text>{tx.category_name}</Text>
                    {tx.source === 4 && <Text className="m-tag">团队结算</Text>}
                    {tx.hidden === 1 && <Text className="m-tag">已隐藏</Text>}
                  </View>
                  {tx.item_name && <View className="m-tx-item">物品：{tx.item_name}</View>}
                  {tx.note && <View className="m-tx-note">{tx.note}</View>}
                  <View className="m-tx-meta">
                    {formatDateTime(tx.occurred_at)}
                    {tx.character_name ? ` · ${tx.character_name}` : ""}
                  </View>
                </View>
                <View className={`m-tx-amount ${tx.type === 1 ? "income" : "expense"}`}>
                  {formatSignedMoney(tx.amount_copper, tx.type)}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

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

export default function LedgerDetailPage() {
  return (
    <RequireAuth>
      <LedgerDetailContent />
    </RequireAuth>
  );
}
