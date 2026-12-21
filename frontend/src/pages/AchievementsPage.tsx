import { useEffect, useState } from "react";
import { achievementsApi, ApiError } from "../api";
import {
  AchievementBadge,
  getCurrentAchievementCode,
} from "../components/AchievementBadge";
import { DesktopShell } from "../components/Shell";
import { LoadingBlock } from "../components/ui";
import type { AchievementItem, AchievementSummary } from "../types";
import { formatMoney } from "../utils";

function AchievementCard({ item }: { item: AchievementItem }) {
  return (
    <div className={`achievement-card ${item.unlocked ? "unlocked" : "locked"}`}>
      <AchievementBadge code={item.code} unlocked={item.unlocked} size={56} />
      <div className="achievement-body">
        <div className="achievement-top">
          <strong>{item.title}</strong>
          <span className="achievement-threshold">{formatMoney(item.threshold_copper)}</span>
        </div>
        {item.description && <p>{item.description}</p>}
        <div className="achievement-progress-row">
          <div className="achievement-progress">
            <span style={{ width: `${item.progress_percent}%` }} />
          </div>
          <span className="achievement-progress-text">
            {item.unlocked ? "已解锁" : `还差 ${formatMoney(item.remaining_copper)}`}
          </span>
        </div>
      </div>
    </div>
  );
}

export function AchievementsPage() {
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
        if (active) setError(err instanceof ApiError ? err.message : "成就加载失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const incomeItems = data?.items.filter((item) => item.metric === 1) ?? [];
  const expenseItems = data?.items.filter((item) => item.metric === 2) ?? [];
  const incomeCode = getCurrentAchievementCode(data, 1) ?? "income_novice";
  const expenseCode = getCurrentAchievementCode(data, 2) ?? "expense_rookie";

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ACHIEVEMENTS · 成就称号</div>
          <h1>我的打团成就</h1>
          <p>累计收入与支出达到门槛即可解锁专属称号，隐藏与已删除流水不计入统计。</p>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      {loading && !data ? (
        <div className="panel">
          <LoadingBlock text="正在翻看你的成就…" />
        </div>
      ) : data ? (
        <>
          <div className="achievement-summary-grid">
            <div className="panel achievement-summary-card has-badge income">
              <div className="achievement-summary-head">
                <AchievementBadge
                  code={incomeCode}
                  unlocked={Boolean(data.income_title)}
                  size={68}
                  metric={1}
                />
                <div className="achievement-summary-info">
                  <span>当前收入称号</span>
                  <strong>{data.income_title ?? "尚未解锁"}</strong>
                  <em>累计收入 {formatMoney(data.total_income_copper)}</em>
                </div>
              </div>
            </div>
            <div className="panel achievement-summary-card has-badge expense">
              <div className="achievement-summary-head">
                <AchievementBadge
                  code={expenseCode}
                  unlocked={Boolean(data.expense_title)}
                  size={68}
                  metric={2}
                />
                <div className="achievement-summary-info">
                  <span>当前支出称号</span>
                  <strong>{data.expense_title ?? "尚未解锁"}</strong>
                  <em>累计支出 {formatMoney(data.total_expense_copper)}</em>
                </div>
              </div>
            </div>
            <div className="panel achievement-summary-card progress">
              <span>已解锁称号</span>
              <strong>
                {data.unlocked_count} / {data.total_count}
              </strong>
              <em>继续打团，解锁更多称号</em>
            </div>
          </div>

          <div className="achievement-columns">
            <section className="panel achievement-panel">
              <div className="achievement-panel-head">
                <h3>收入称号</h3>
                <span>累计收入 {formatMoney(data.total_income_copper)}</span>
              </div>
              <div className="achievement-list">
                {incomeItems.map((item) => (
                  <AchievementCard key={item.code} item={item} />
                ))}
              </div>
            </section>

            <section className="panel achievement-panel">
              <div className="achievement-panel-head">
                <h3>支出称号</h3>
                <span>累计支出 {formatMoney(data.total_expense_copper)}</span>
              </div>
              <div className="achievement-list">
                {expenseItems.map((item) => (
                  <AchievementCard key={item.code} item={item} />
                ))}
              </div>
            </section>
          </div>
        </>
      ) : null}
    </DesktopShell>
  );
}
