import { useEffect, useState } from "react";
import { View, Text } from "@tarojs/components";
import { achievementsApi, ApiError } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { AchievementBadge, getCurrentAchievementCode } from "../../components/AchievementBadge";
import { MobileShell } from "../../components/Shell";
import { Icon, LoadingBlock } from "../../components/ui";
import type { AchievementItem, AchievementSummary } from "../../types";
import { formatMoney } from "../../utils";

function AchievementCard({ item }: { item: AchievementItem }) {
  return (
    <View className={`panel m-achievement-card ${item.unlocked ? "unlocked" : "locked"}`}>
      <AchievementBadge code={item.code} unlocked={item.unlocked} size={46} />
      <View className="m-achievement-body">
        <View className="m-achievement-top">
          <Text className="t-strong">{item.title}</Text>
          <Text>{formatMoney(item.threshold_copper)}</Text>
        </View>
        {item.description && <Text className="t-p m-achievement-desc">{item.description}</Text>}
        <View className="m-achievement-progress-row">
          <View className="m-achievement-progress">
            <View style={{ width: `${item.progress_percent}%` }} />
          </View>
          <Text className="m-achievement-progress-text">
            {item.unlocked ? "已解锁" : `还差 ${formatMoney(item.remaining_copper)}`}
          </Text>
        </View>
      </View>
    </View>
  );
}

function AchievementsContent() {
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
    <MobileShell showNav={false}>
      <View className="m-page-head">
        <Text className="t-h1">我的打团成就</Text>
        <Text className="t-p">累计收入与支出达标即可获得专属称号</Text>
      </View>

      {error && <View className="form-error">{error}</View>}

      {loading && !data ? (
        <View className="panel">
          <LoadingBlock text="正在翻看你的成就…" />
        </View>
      ) : data ? (
        <>
          <View className="m-achievement-summary">
            <View className="panel m-achievement-title-card income">
              <AchievementBadge
                code={incomeBadgeCode}
                unlocked={Boolean(data.income_title)}
                size={50}
                metric={1}
              />
              <View className="m-achievement-title-info">
                <Text>当前收入称号</Text>
                <Text className="t-strong">{data.income_title ?? "尚未解锁"}</Text>
                <Text className="t-em">累计收入 {formatMoney(data.total_income_copper)}</Text>
              </View>
            </View>
            <View className="panel m-achievement-title-card expense">
              <AchievementBadge
                code={expenseBadgeCode}
                unlocked={Boolean(data.expense_title)}
                size={50}
                metric={2}
              />
              <View className="m-achievement-title-info">
                <Text>当前支出称号</Text>
                <Text className="t-strong">{data.expense_title ?? "尚未解锁"}</Text>
                <Text className="t-em">累计支出 {formatMoney(data.total_expense_copper)}</Text>
              </View>
            </View>
          </View>

          <View className="panel m-achievement-count">
            <Icon name="trophy" size={18} />
            <Text>
              已解锁 <Text className="t-strong">{data.unlocked_count}</Text> / {data.total_count} 个称号
            </Text>
          </View>

          <View className="m-section">
            <View className="m-section-head">
              <Text className="t-h2">收入称号</Text>
              <Text className="m-sub">累计 {formatMoney(data.total_income_copper)}</Text>
            </View>
            <View className="m-achievement-list">
              {incomeItems.map((item) => (
                <AchievementCard key={item.code} item={item} />
              ))}
            </View>
          </View>

          <View className="m-section">
            <View className="m-section-head">
              <Text className="t-h2">支出称号</Text>
              <Text className="m-sub">累计 {formatMoney(data.total_expense_copper)}</Text>
            </View>
            <View className="m-achievement-list">
              {expenseItems.map((item) => (
                <AchievementCard key={item.code} item={item} />
              ))}
            </View>
          </View>
        </>
      ) : null}
    </MobileShell>
  );
}

export default function AchievementsPage() {
  return (
    <RequireAuth>
      <AchievementsContent />
    </RequireAuth>
  );
}
