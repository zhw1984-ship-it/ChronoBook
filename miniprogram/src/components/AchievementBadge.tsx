import { Image, View } from "@tarojs/components";
import type { AchievementSummary } from "../types";

import incomeNovice from "../assets/achievements/income_novice.png";
import incomeSaver from "../assets/achievements/income_saver.png";
import incomeBreadwinner from "../assets/achievements/income_breadwinner.png";
import incomeRich from "../assets/achievements/income_rich.png";
import incomeTycoon from "../assets/achievements/income_tycoon.png";
import incomeLegend from "../assets/achievements/income_legend.png";
import incomeLandlord from "../assets/achievements/income_landlord.png";
import incomeRichest from "../assets/achievements/income_richest.png";
import incomeEndless from "../assets/achievements/income_endless.png";
import expenseRookie from "../assets/achievements/expense_rookie.png";
import expenseSpender from "../assets/achievements/expense_spender.png";
import expenseSquanderer from "../assets/achievements/expense_squanderer.png";
import expenseBigspender from "../assets/achievements/expense_bigspender.png";
import expenseScatter from "../assets/achievements/expense_scatter.png";
import expenseKing from "../assets/achievements/expense_king.png";
import expenseCrusher from "../assets/achievements/expense_crusher.png";
import expenseSucker from "../assets/achievements/expense_sucker.png";
import expenseDestroyer from "../assets/achievements/expense_destroyer.png";

const BADGE_IMAGES: Record<string, string> = {
  income_novice: incomeNovice,
  income_saver: incomeSaver,
  income_breadwinner: incomeBreadwinner,
  income_rich: incomeRich,
  income_tycoon: incomeTycoon,
  income_legend: incomeLegend,
  income_landlord: incomeLandlord,
  income_richest: incomeRichest,
  income_endless: incomeEndless,
  expense_rookie: expenseRookie,
  expense_spender: expenseSpender,
  expense_squanderer: expenseSquanderer,
  expense_bigspender: expenseBigspender,
  expense_scatter: expenseScatter,
  expense_king: expenseKing,
  expense_crusher: expenseCrusher,
  expense_sucker: expenseSucker,
  expense_destroyer: expenseDestroyer,
};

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
    code && BADGE_IMAGES[code]
      ? code
      : code?.startsWith("expense") || metric === 2
        ? "expense_rookie"
        : "income_novice";

  return (
    <View
      className={`ach-badge ${unlocked ? "unlocked" : "locked"}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <Image
        className="ach-badge-img"
        src={BADGE_IMAGES[resolvedCode]}
        mode="aspectFit"
        style={{ width: `${size}px`, height: `${size}px` }}
      />
    </View>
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
