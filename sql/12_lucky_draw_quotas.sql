-- 每日抽签次数使用记录（每日基础 3 次 + 当日每记一笔账 +1 次，按北京时间自然日重置）
CREATE TABLE IF NOT EXISTS lucky_draw_quotas (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL COMMENT '用户 ID',
  quota_date DATE NOT NULL COMMENT '抽签日期（北京时间）',
  used_count INT NOT NULL DEFAULT 0 COMMENT '当日已使用次数',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_lucky_quota_user_date (user_id, quota_date),
  KEY idx_lucky_quota_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='每日抽签次数使用记录';
