-- ============================================================
-- 增量脚本：为已创建的 chronobook 数据库补充成就称号表与预置称号
-- 执行方式（需要 root 或具备 CREATE 权限的账号）：
--   mysql -u root -p --default-character-set=utf8mb4 chronobook < sql/04_achievements.sql
-- ============================================================

USE `chronobook`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS achievements (
  id                BIGINT       NOT NULL AUTO_INCREMENT COMMENT '成就标识',
  code              VARCHAR(32)  NOT NULL COMMENT '成就编码',
  title             VARCHAR(32)  NOT NULL COMMENT '称号名称',
  description       VARCHAR(200) DEFAULT NULL COMMENT '称号说明',
  metric            TINYINT      NOT NULL COMMENT '统计口径：1 累计收入，2 累计支出',
  threshold_copper  BIGINT       NOT NULL COMMENT '达成门槛，单位铜',
  sort_order        INT          NOT NULL DEFAULT 0 COMMENT '排序号',
  enabled           TINYINT      NOT NULL DEFAULT 1 COMMENT '是否启用：1 启用，0 停用',
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_achievements_code (code),
  KEY idx_achievements_metric_enabled (metric, enabled, threshold_copper),
  CONSTRAINT chk_achievements_metric CHECK (metric IN (1, 2)),
  CONSTRAINT chk_achievements_threshold CHECK (threshold_copper > 0),
  CONSTRAINT chk_achievements_enabled CHECK (enabled IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='成就称号字典表';

INSERT INTO achievements (code, title, description, metric, threshold_copper, sort_order) VALUES
  ('income_novice', '刚来的', '累计收入达到 100 金，刚刚加入打团大军', 1, 1000000, 1),
  ('income_saver', '能混点饭吃', '累计收入达到 1000 金，勉强能混口饭吃', 1, 10000000, 2),
  ('income_breadwinner', '勉强能养家', '累计收入达到 5000 金，勉强能养活一家老小', 1, 50000000, 3),
  ('income_rich', '团本小老板', '累计收入达到 20000 金，团本里的小老板', 1, 200000000, 4),
  ('income_tycoon', '金币收割机', '累计收入达到 100000 金，名副其实的金币收割机', 1, 1000000000, 5),
  ('income_legend', '行走的金库', '累计收入达到 500000 金，走到哪都是行走的金库', 1, 5000000000, 6),
  ('income_landlord', '艾泽拉斯包租公', '累计收入达到 100 万金，坐地收金的艾泽拉斯包租公', 1, 10000000000, 7),
  ('income_richest', '时光服首富替代品', '累计收入达到 500 万金，时光服首富的接班人', 1, 50000000000, 8),
  ('income_endless', '金币多到没地方花', '累计收入达到 1000 万金，金币多到没地方花', 1, 100000000000, 9),
  ('expense_rookie', '小小试手', '累计支出达到 100 金，小小试个手', 2, 1000000, 11),
  ('expense_spender', '开始上头', '累计支出达到 1000 金，消费开始上头', 2, 10000000, 12),
  ('expense_squanderer', '有点败家', '累计支出达到 5000 金，有一点点败家', 2, 50000000, 13),
  ('expense_bigspender', '不把金币当钱', '累计支出达到 20000 金，已经不把金币当钱', 2, 200000000, 14),
  ('expense_scatter', '纯纯消费冠军', '累计支出达到 100000 金，纯纯的消费冠军', 2, 1000000000, 15),
  ('expense_king', '团队 ATM', '累计支出达到 500000 金，团队里最可靠的 ATM', 2, 5000000000, 16),
  ('expense_crusher', '装备粉碎机', '累计支出达到 100 万金，装备到他手里都得粉碎', 2, 10000000000, 17),
  ('expense_sucker', '艾泽拉斯第一冤大头', '累计支出达到 500 万金，艾泽拉斯第一冤大头', 2, 50000000000, 18),
  ('expense_destroyer', '金币销毁大师', '累计支出达到 1000 万金，金币销毁大师', 2, 100000000000, 19)
ON DUPLICATE KEY UPDATE
  title = VALUES(title),
  description = VALUES(description),
  metric = VALUES(metric),
  threshold_copper = VALUES(threshold_copper),
  sort_order = VALUES(sort_order),
  enabled = 1;
