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

export interface ItemTradeStatItem {
  item_name: string;
  transaction_count: number;
  total_copper: number;
  avg_copper: number;
}

export interface ItemTradeStats {
  purchased_total_copper: number;
  purchased_count: number;
  purchased_unique_count: number;
  sold_total_copper: number;
  sold_count: number;
  sold_unique_count: number;
  net_copper: number;
  purchased_items: ItemTradeStatItem[];
  sold_items: ItemTradeStatItem[];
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
  item_trade_stats: ItemTradeStats;
}

export interface PermissionDefinition {
  code: string;
  name: string;
  description: string;
  category: string;
}

export interface RolePermissionConfig {
  role: number;
  role_name: string;
  description: string;
  permissions: string[];
}

export interface RolePermissionMatrix {
  permissions: PermissionDefinition[];
  system_roles: RolePermissionConfig[];
  team_roles: RolePermissionConfig[];
}

export interface AdminSummary {
  total_users: number;
  active_users: number;
  disabled_users: number;
  admin_users: number;
}

export interface AdminUserItem {
  id: number;
  username: string;
  email: string;
  nickname: string | null;
  role: number;
  role_name: string;
  status: number;
  status_name: string;
  must_change_password: number;
  last_login_at: string | null;
  locked_until: string | null;
  created_at: string;
  character_count: number;
  transaction_count: number;
  created_team_count: number;
}

export interface TeamMembershipItem {
  team_id: number;
  team_name: string;
  team_role: number;
  team_role_name: string;
  joined_at: string;
  permissions: string[];
}

export interface AdminUserDetail extends AdminUserItem {
  permissions: string[];
  permission_config: RolePermissionConfig;
  team_memberships: TeamMembershipItem[];
}

export interface AdminUserList {
  items: AdminUserItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: AdminSummary;
}

export interface AdminResetPasswordResult {
  message: string;
  temporary_password: string;
  must_change_password: number;
}

export interface AdminLedgerUserItem {
  id: number;
  username: string;
  email: string;
  nickname: string | null;
  role: number;
  role_name: string;
  status: number;
  status_name: string;
  income_copper: number;
  expense_copper: number;
  net_copper: number;
  transaction_count: number;
  last_transaction_at: string | null;
  created_at: string;
}

export interface AdminLedgerUserList {
  items: AdminLedgerUserItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminLedgerTransaction {
  id: number;
  type: number;
  amount_copper: number;
  category_id: number;
  category_name: string;
  character_id: number | null;
  character_name: string | null;
  raid_instance_id: number | null;
  raid_instance_name: string | null;
  occurred_at: string;
  note: string | null;
  source: number;
  created_at: string;
}

export interface AdminLedgerDetail {
  user: AdminLedgerUserItem;
  items: AdminLedgerTransaction[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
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

export interface PluginCharacterPreview {
  source_key: string;
  name: string;
  server: string;
  faction: number | null;
  faction_name: string | null;
  class_name: string | null;
  level: number | null;
  matched_character_id: number | null;
  matched_character_name: string | null;
  matched_character_server: string | null;
  match_type: "matched" | "matched_by_name" | "to_create" | "cannot_create" | string;
  message: string | null;
}

export interface PluginRecordPreview {
  index: number;
  character_name: string;
  character_server: string;
  external_id: string | null;
  type: number;
  amount_copper: number;
  category_name: string | null;
  mapped_category_name: string | null;
  category_fallback: boolean;
  occurred_at: string | null;
  raid_instance_name: string | null;
  mapped_raid_instance_name: string | null;
  note: string | null;
  item_name: string | null;
  status: "valid" | "duplicate" | "error" | string;
  message: string | null;
}

export interface PluginImportPreview {
  exported_at: string | null;
  characters: PluginCharacterPreview[];
  records: PluginRecordPreview[];
  total_count: number;
  valid_count: number;
  duplicate_count: number;
  error_count: number;
  income_total_copper: number;
  expense_total_copper: number;
}

export interface PluginImportErrorItem {
  index: number;
  character_name: string | null;
  external_id: string | null;
  message: string;
}

export interface PluginImportCommitResult {
  imported_count: number;
  duplicate_count: number;
  error_count: number;
  created_character_count: number;
  created_characters: string[];
  income_total_copper: number;
  expense_total_copper: number;
  errors: PluginImportErrorItem[];
}

export interface GoldQuote {
  server: string;
  camp: string;
  price_per_10000: number;
  deal_price_per_10000: number | null;
  listing_price_per_10000: number | null;
  gold_per_rmb: number | null;
}

export interface GoldMarketPayload {
  market: string;
  market_name: string;
  unit: string;
  price_basis: string;
  average_price: number;
  average_listing_price: number | null;
  listing_diff_percent: number | null;
  average_gold_per_rmb: number;
  sample_count: number;
  updated_date: string | null;
  updated_at?: string | null;
  source: string;
  quotes: GoldQuote[];
  partial_errors?: string[];
}

export interface GoldHistoryPoint {
  date: string;
  price: number;
  gold_per_rmb: number;
  sample_count: number;
  source: string;
  source_updated_at: string | null;
}

export interface GoldHistoryResponse {
  market: string;
  market_name: string;
  unit: string;
  days: number;
  updated_at: string | null;
  latest: GoldHistoryPoint | null;
  points: GoldHistoryPoint[];
  note: string | null;
  disclaimer: string;
}

export interface GearPriceItem {
  item_id: number;
  name: string;
  icon?: string | null;
  icon_url?: string | null;
  raid: string;
  raid_name: string;
  difficulty: string;
  quality: string;
  bid: number | null;
  median: number | null;
  p75: number | null;
  n_raids: number;
  is_p7?: boolean;
}

export interface GearP7Status {
  status: "ready" | "pending" | "empty" | string;
  detected: boolean;
  available: boolean;
  sample_total: number;
  priced_count: number;
  raids: string[];
  note: string;
}

export interface GearPricePayload {
  category: string;
  data_mode?: "article_ranking" | "gearinsight" | string;
  source: string;
  source_url: string;
  price_basis: string;
  source_updated_at: string | null;
  history_days: number;
  servers: string[];
  sample_total: number;
  locked_count: number;
  preview_count: number;
  disclaimer: string;
  p7?: GearP7Status;
  items: GearPriceItem[];
}

export type NewsPayload = GoldMarketPayload | GearPricePayload | null;

export interface NewsItem {
  id: number;
  kind: number;
  kind_name: string;
  title: string;
  summary: string | null;
  url: string | null;
  source_name: string;
  payload: NewsPayload;
  published_at: string | null;
  fetched_at: string;
  is_pinned: number;
  is_banner: number;
  created_at: string;
  updated_at: string;
}

export interface NewsListResponse {
  items: NewsItem[];
  last_refreshed_at: string | null;
}

export interface NewsRefreshResponse {
  items: NewsItem[];
  last_refreshed_at: string | null;
  added: number;
  updated: number;
  errors: string[];
  message: string;
}

export interface LuckyQuota {
  date: string;
  base_chances: number;
  bonus_chances: number;
  total_chances: number;
  used_chances: number;
  remaining_chances: number;
}
