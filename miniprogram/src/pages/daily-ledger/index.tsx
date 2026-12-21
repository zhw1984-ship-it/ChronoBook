import { useEffect, useMemo, useState } from "react";
import { Button, Text, View } from "@tarojs/components";
import Taro, { useRouter } from "@tarojs/taro";
import { ApiError, transactionsApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { PosterModal } from "../../components/PosterModal";
import { MobileShell } from "../../components/Shell";
import { buildLedgerPosterData } from "../../poster";
import { EmptyState, LoadingBlock } from "../../components/ui";
import type { DailyLedgerGroup, Transaction } from "../../types";
import {
  formatDateTime,
  formatMoney,
  formatRaidDate,
  formatSignedMoney,
  localDayRangeIso,
} from "../../utils";

function DailyLedgerContent() {
  const router = useRouter();
  const { showToast } = useToast();
  const date = router.params.date ?? "";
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
    <MobileShell showNav={false}>
      <View className="m-raid-ledger-card m-raid-detail-hero">
        <View className="m-raid-ledger-bg m-raid-ledger-placeholder" />
        <View className="m-raid-ledger-shade" />
        <View className="m-raid-ledger-body">
          <View className="m-raid-ledger-head">
            <View className="m-raid-ledger-title">
              <Text className="m-raid-ledger-name">{formatRaidDate(date)}</Text>
              <Text className="m-raid-ledger-char">日常收支</Text>
            </View>
            <Text className="m-raid-ledger-time">
              共 {group?.transaction_count ?? items.length} 笔
            </Text>
          </View>
          <View className="m-raid-ledger-money">
            <View className="income">
              <Text className="m-raid-ledger-label">收入</Text>
              <Text className="m-raid-ledger-value">{formatMoney(income)}</Text>
            </View>
            <View className="expense">
              <Text className="m-raid-ledger-label">支出</Text>
              <Text className="m-raid-ledger-value">{formatMoney(expense)}</Text>
            </View>
          </View>
        </View>
      </View>

      <Button
        className="btn btn-ghost m-raid-add-btn poster-trigger-btn"
        disabled={loading || items.length === 0}
        onClick={() => setPosterOpen(true)}
      >
        生成海报
      </Button>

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
            <EmptyState title="暂无日常收支" description="这一天没有可展示的日常收支记录。" />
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

      <PosterModal
        open={posterOpen}
        data={posterData}
        onClose={() => setPosterOpen(false)}
      />
    </MobileShell>
  );
}

export default function DailyLedgerPage() {
  return (
    <RequireAuth>
      <DailyLedgerContent />
    </RequireAuth>
  );
}
