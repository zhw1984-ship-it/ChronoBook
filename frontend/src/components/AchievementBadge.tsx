import type { AchievementSummary } from "../types";
import { assetUrl } from "../utils";

const BADGE_CODES = new Set([
  "income_novice",
  "income_saver",
  "income_breadwinner",
  "income_rich",
  "income_tycoon",
  "income_legend",
  "income_landlord",
  "income_richest",
  "income_endless",
  "expense_rookie",
  "expense_spender",
  "expense_squanderer",
  "expense_bigspender",
  "expense_scatter",
  "expense_king",
  "expense_crusher",
  "expense_sucker",
  "expense_destroyer",
]);

export function AchievementBadge({
  code,
  unlocked = true,
  size = 56,
  metric,
}: {
  code?: string | null;
  unlocked?: boolean;
  size?: number;
  metric?: 1 | 2;
}) {
  const resolvedCode =
    code && BADGE_CODES.has(code)
      ? code
      : code?.startsWith("expense") || metric === 2
        ? "expense_rookie"
        : "income_novice";

  return (
    <span
      className={`ach-badge ${unlocked ? "unlocked" : "locked"}`}
      style={{ width: size, height: size }}
    >
      <img
        className="ach-badge-img"
        src={assetUrl(`achievements/${resolvedCode}.png`)}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        draggable={false}
      />
    </span>
  );
}

export function getCurrentAchievementCode(
  summary: AchievementSummary | null | undefined,
  metric: 1 | 2,
): string | null {
  if (!summary) return null;
  const unlocked = summary.items
    .filter((item) => item.metric === metric && item.unlocked)
    .sort((a, b) => b.threshold_copper - a.threshold_copper);
  return unlocked[0]?.code ?? null;
}
