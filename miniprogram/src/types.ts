export interface User {
  id: number;
  username: string;
  email: string;
  nickname: string | null;
  role: number;
  status: number;
  must_change_password: number;
  created_at: string;
}

export interface AuthResponse {
  user: User;
  expires_at: string;
  token?: string | null;
}

export interface Character {
  id: number;
  name: string;
  server: string;
  faction: number;
  class_name: string;
  spec: string | null;
  note: string | null;
  is_default: number;
  transaction_count: number;
  created_at: string;
  updated_at: string;
}

export interface CharacterDeleteResult {
  message: string;
  transaction_count: number;
  new_default_character_id: number | null;
}

export interface Category {
  id: number;
  type: number;
  name: string;
  sort_order: number;
  enabled: number;
  is_system: boolean;
  transaction_count: number;
  created_at: string;
  updated_at: string;
}

export interface RaidInstance {
  id: number;
  name: string;
  type: number;
  type_name: string;
  expansion: string | null;
  image_url: string | null;
  is_current: number;
  sort_order: number;
  enabled: number;
}

export interface Transaction {
  id: number;
  type: number;
  amount_copper: number;
  category_id: number;
  category_name: string;
  character_id: number | null;
  character_name: string | null;
  character_deleted: boolean;
  raid_instance_id: number | null;
  raid_instance_name: string | null;
  raid_session_id: number | null;
  occurred_at: string;
  note: string | null;
  item_name: string | null;
  source: number;
  hidden: number;
  created_at: string;
  updated_at: string;
}

export interface TransactionBatchResponse {
  items: Transaction[];
  count: number;
}

export interface RaidLedgerGroup {
  raid_instance_id: number | null;
  raid_instance_name: string;
  raid_instance_image_url: string | null;
  character_id: number | null;
  character_name: string | null;
  date: string;
  started_at: string;
  ended_at: string;
  income_total_copper: number;
  expense_total_copper: number;
  transaction_count: number;
}

export interface DailyLedgerGroup {
  date: string;
  income_total_copper: number;
  expense_total_copper: number;
  transaction_count: number;
}

export interface DailyLedgerGroupList {
  items: DailyLedgerGroup[];
  total: number;
  income_total_copper: number;
  expense_total_copper: number;
}

export interface BatchLockedContext {
  instanceId: number | null;
  instanceName: string;
  characterId: number | null;
  characterName: string | null;
}

export interface RaidLedgerGroupList {
  items: RaidLedgerGroup[];
  total: number;
  income_total_copper: number;
  expense_total_copper: number;
}

export interface BatchDraftRow {
  categoryId: number | "";
  gold: string;
}

export interface BatchDraft {
  characterId: number | "";
  instanceId: number | "";
  daily?: boolean;
  occurredLocal: string;
  note: string;
  rows: {
    1: BatchDraftRow[];
    2: BatchDraftRow[];
  };
}

export interface TransactionList {
  items: Transaction[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  income_total_copper: number;
  expense_total_copper: number;
  net_total_copper: number;
}

export interface DefaultCharacterInfo {
  id: number;
  name: string;
  server: string;
  faction: number;
  class_name: string;
  spec: string | null;
}

export interface DashboardOverview {
  week_start: string;
  week_end: string;
  week_income_copper: number;
  week_expense_copper: number;
  week_net_copper: number;
  total_income_copper: number;
  total_expense_copper: number;
  total_net_copper: number;
  default_character: DefaultCharacterInfo | null;
}

export interface TrendPoint {
  bucket_start: string;
  income_copper: number;
  expense_copper: number;
  net_copper: number;
}

export interface ExpenseCategoryShare {
  category_id: number | null;
  category_name: string;
  amount_copper: number;
  percentage: number;
}

export interface CategoryBreakdown {
  category_id: number;
  category_name: string;
  type: number;
  income_copper: number;
  expense_copper: number;
  net_copper: number;
  transaction_count: number;
}

export interface CharacterRanking {
  character_id: number | null;
  character_name: string;
  character_deleted: boolean;
  income_copper: number;
  expense_copper: number;
  net_copper: number;
  transaction_count: number;
}

export interface RaidInstanceRanking {
  raid_instance_id: number;
  raid_instance_name: string;
  income_copper: number;
  expense_copper: number;
  net_copper: number;
  transaction_count: number;
}

export interface PersonalStats {
  start_at: string;
  end_at: string;
  granularity: "day" | "week";
  total_income_copper: number;
  total_expense_copper: number;
  net_income_copper: number;
  transaction_count: number;
  raid_session_count: number;
  trend: TrendPoint[];
  expense_category_share: ExpenseCategoryShare[];
  category_breakdown: CategoryBreakdown[];
  character_ranking: CharacterRanking[];
  raid_instance_ranking: RaidInstanceRanking[];
}

export interface AchievementItem {
  id: number;
  code: string;
  title: string;
  description: string | null;
  metric: number;
  metric_name: string;
  threshold_copper: number;
  sort_order: number;
  unlocked: boolean;
  progress_percent: number;
  remaining_copper: number;
}

export interface AchievementSummary {
  total_income_copper: number;
  total_expense_copper: number;
  unlocked_count: number;
  total_count: number;
  income_title: string | null;
  expense_title: string | null;
  items: AchievementItem[];
}

export interface TransactionDraft {
  type: number;
  gold: string;
  silver: string;
  copper: string;
  categoryId: number | "";
  characterId: number | "";
  instanceId: number | "";
  occurredLocal: string;
  note: string;
  itemName?: string;
}

export interface RangeValue {
  preset: "week" | "month" | "last_month" | "last30" | "all" | "custom";
  startDate: string;
  endDate: string;
}

export interface StatsFilterDraft {
  range: RangeValue;
  characterId: string;
  instanceId: string;
}
