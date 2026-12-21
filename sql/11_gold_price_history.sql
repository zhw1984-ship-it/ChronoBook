-- 金币汇率历史日线（每日最新金价快照）
CREATE TABLE IF NOT EXISTS gold_price_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  market VARCHAR(16) NOT NULL COMMENT 'time=时光服, infinite=无限服',
  price_date DATE NOT NULL COMMENT '行情日期（北京时间）',
  price DECIMAL(12,2) NOT NULL COMMENT '元 / 万金',
  gold_per_rmb DECIMAL(12,4) NOT NULL COMMENT '1 元可兑换金币',
  sample_count INT NOT NULL DEFAULT 0 COMMENT '样本数量',
  source_name VARCHAR(100) NOT NULL COMMENT '数据来源',
  source_updated_at DATETIME NULL COMMENT '来源数据时间（UTC）',
  captured_at DATETIME NOT NULL COMMENT '采集入库时间（UTC）',
  detail JSON NULL COMMENT '报价明细等原始信息',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_gold_history_market_date (market, price_date),
  KEY idx_gold_history_market_date (market, price_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='金币汇率历史日线';
