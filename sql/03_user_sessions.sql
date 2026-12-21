-- ============================================================
-- 增量脚本：为已创建的 chronobook 数据库补充用户会话表
-- 执行方式（需要 root 或具备 CREATE 权限的账号）：
--   mysql -u root -p --default-character-set=utf8mb4 chronobook < sql/03_user_sessions.sql
-- ============================================================

USE `chronobook`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS user_sessions (
  id          BIGINT      NOT NULL AUTO_INCREMENT COMMENT '会话标识',
  user_id     BIGINT      NOT NULL COMMENT '所属用户',
  token_hash  CHAR(64)    NOT NULL COMMENT '会话令牌的 SHA-256 十六进制哈希',
  expires_at  DATETIME    NOT NULL COMMENT '过期时间，UTC',
  revoked_at  DATETIME    DEFAULT NULL COMMENT '退出登录或主动作废时间，UTC',
  ip          VARCHAR(45) DEFAULT NULL COMMENT '创建会话时的来源 IP',
  user_agent  VARCHAR(255) DEFAULT NULL COMMENT '创建会话时的 User-Agent',
  created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_sessions_token_hash (token_hash),
  KEY idx_user_sessions_user_expires (user_id, expires_at),
  KEY idx_user_sessions_expires (expires_at),
  CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户会话表';
