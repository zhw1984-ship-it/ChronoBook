-- ============================================================
-- 增量脚本：副本字典增加贴图与“当前阶段”标记
-- 执行方式（需要 root 或具备 ALTER 权限的账号）：
--   mysql -u root -p --default-character-set=utf8mb4 chronobook < sql/05_raid_instances_media.sql
-- ============================================================

USE `chronobook`;

SET NAMES utf8mb4;

ALTER TABLE raid_instances
  ADD COLUMN image_url VARCHAR(255) DEFAULT NULL COMMENT '副本贴图访问地址' AFTER expansion,
  ADD COLUMN is_current TINYINT NOT NULL DEFAULT 0 COMMENT '是否属于当前阶段：1 是，0 否' AFTER image_url;
