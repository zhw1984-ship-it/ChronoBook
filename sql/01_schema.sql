-- ============================================================
-- 时光手帐 数据库建表脚本
-- 目标数据库：MySQL 8.0.16 及以上（依赖 CHECK 约束与生成列）
-- 字符集：utf8mb4，排序规则：utf8mb4_0900_ai_ci
-- 时间约定：DATETIME 统一存储 UTC；应用连接需设置 time_zone = '+00:00'
-- 金额约定：BIGINT 存储整数铜（1 金 = 100 银 = 10000 铜），禁止浮点金额
-- 执行方式：mysql -u root -p --default-character-set=utf8mb4 < sql/01_schema.sql
-- 说明：
--   1. 表结构依据 docs/PRD.md 第 5 章设计。
--   2. game_classes 与 system_configs 为支撑 F24 职业字典与系统配置的补充表。
--   3. 关键业务数据不做物理删除，使用 deleted_at 或状态字段软删除。
-- ============================================================

CREATE DATABASE IF NOT EXISTS `chronobook`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE `chronobook`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ------------------------------------------------------------
-- 1. users 用户表
-- ------------------------------------------------------------
CREATE TABLE users (
  id                    BIGINT       NOT NULL AUTO_INCREMENT COMMENT '用户标识',
  username              VARCHAR(32)  NOT NULL COMMENT '登录用户名，存储统一小写',
  email                 VARCHAR(128) NOT NULL COMMENT '登录与通知邮箱，存储统一小写',
  password_hash         VARCHAR(255) NOT NULL COMMENT '密码哈希',
  nickname              VARCHAR(32)  DEFAULT NULL COMMENT '昵称',
  role                  TINYINT      NOT NULL DEFAULT 0 COMMENT '0 普通用户，1 系统管理员',
  status                TINYINT      NOT NULL DEFAULT 1 COMMENT '1 正常，0 禁用',
  must_change_password  TINYINT      NOT NULL DEFAULT 0 COMMENT '管理员重置后为 1，首次登录强制改密',
  failed_login_count    INT          NOT NULL DEFAULT 0 COMMENT '连续登录失败次数',
  locked_until          DATETIME     DEFAULT NULL COMMENT '登录锁定截止时间',
  last_login_at         DATETIME     DEFAULT NULL COMMENT '最近登录时间',
  created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted_at            DATETIME     DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_username (username),
  UNIQUE KEY uk_users_email (email),
  KEY idx_users_role_status (role, status),
  CONSTRAINT chk_users_role CHECK (role IN (0, 1)),
  CONSTRAINT chk_users_status CHECK (status IN (0, 1)),
  CONSTRAINT chk_users_must_change_password CHECK (must_change_password IN (0, 1)),
  CONSTRAINT chk_users_failed_login_count CHECK (failed_login_count >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户表';

-- ------------------------------------------------------------
-- 1.1 user_sessions 用户会话表
-- 数据库仅保存会话令牌的 SHA-256 哈希，Cookie 中保存随机令牌原文
-- ------------------------------------------------------------
CREATE TABLE user_sessions (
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

-- ------------------------------------------------------------
-- 2. game_classes 职业字典表（支撑 F24 职业字典维护）
-- ------------------------------------------------------------
CREATE TABLE game_classes (
  id          BIGINT      NOT NULL AUTO_INCREMENT COMMENT '职业标识',
  name        VARCHAR(32) NOT NULL COMMENT '职业名称',
  sort_order  INT         NOT NULL DEFAULT 0 COMMENT '排序号',
  enabled     TINYINT     NOT NULL DEFAULT 1 COMMENT '是否启用：1 启用，0 停用',
  created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_game_classes_name (name),
  CONSTRAINT chk_game_classes_enabled CHECK (enabled IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='职业字典表';

-- ------------------------------------------------------------
-- 3. raid_instances 副本字典表
-- ------------------------------------------------------------
CREATE TABLE raid_instances (
  id          BIGINT      NOT NULL AUTO_INCREMENT COMMENT '副本标识',
  name        VARCHAR(64) NOT NULL COMMENT '副本名称',
  type        TINYINT     NOT NULL COMMENT '1 团本，2 五人本，3 其他',
  expansion   VARCHAR(32) DEFAULT NULL COMMENT '所属版本',
  image_url   VARCHAR(255) DEFAULT NULL COMMENT '副本贴图访问地址',
  is_current  TINYINT     NOT NULL DEFAULT 0 COMMENT '是否属于当前阶段：1 是，0 否',
  sort_order  INT         NOT NULL DEFAULT 0 COMMENT '排序号',
  enabled     TINYINT     NOT NULL DEFAULT 1 COMMENT '是否启用：1 启用，0 停用',
  created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_raid_instances_name (name),
  KEY idx_raid_instances_type_enabled (type, enabled, sort_order),
  CONSTRAINT chk_raid_instances_type CHECK (type IN (1, 2, 3)),
  CONSTRAINT chk_raid_instances_enabled CHECK (enabled IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='副本字典表';

-- ------------------------------------------------------------
-- 4. categories 收支分类表
-- owner_user_id = 0 表示系统预设分类；其余为用户自定义分类
-- ------------------------------------------------------------
CREATE TABLE categories (
  id             BIGINT      NOT NULL AUTO_INCREMENT COMMENT '分类标识',
  owner_user_id  BIGINT      NOT NULL DEFAULT 0 COMMENT '所属用户：0 表示系统预设',
  type           TINYINT     NOT NULL COMMENT '1 收入，2 支出',
  name           VARCHAR(32) NOT NULL COMMENT '分类名称，最长 10 字符由应用校验',
  sort_order     INT         NOT NULL DEFAULT 0 COMMENT '排序号',
  enabled        TINYINT     NOT NULL DEFAULT 1 COMMENT '是否启用：1 启用，0 停用',
  created_at     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_categories_owner_type_name (owner_user_id, type, name),
  KEY idx_categories_owner_type_enabled (owner_user_id, type, enabled, sort_order),
  CONSTRAINT chk_categories_type CHECK (type IN (1, 2)),
  CONSTRAINT chk_categories_enabled CHECK (enabled IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='收支分类表';

-- ------------------------------------------------------------
-- 5. game_characters 游戏角色表
-- active_guard 与 default_guard 用于在数据库层保证：
--   a) 同一用户同一服务器下未删除角色不重名；
--   b) 同一用户仅有一个未删除的默认角色。
-- ------------------------------------------------------------
CREATE TABLE game_characters (
  id             BIGINT       NOT NULL AUTO_INCREMENT COMMENT '角色标识',
  user_id        BIGINT       NOT NULL COMMENT '所属用户',
  name           VARCHAR(32)  NOT NULL COMMENT '角色名',
  server         VARCHAR(64)  NOT NULL COMMENT '服务器',
  faction        TINYINT      NOT NULL COMMENT '1 联盟，2 部落',
  class_name     VARCHAR(32)  NOT NULL COMMENT '职业名称，来自职业字典',
  spec           VARCHAR(32)  DEFAULT NULL COMMENT '专精',
  note           VARCHAR(200) DEFAULT NULL COMMENT '备注',
  is_default     TINYINT      NOT NULL DEFAULT 0 COMMENT '是否默认角色：1 是，0 否',
  active_guard   TINYINT      GENERATED ALWAYS AS (CASE WHEN deleted_at IS NULL THEN 1 ELSE NULL END) STORED COMMENT '未删除角色唯一约束辅助列',
  default_guard  TINYINT      GENERATED ALWAYS AS (CASE WHEN is_default = 1 AND deleted_at IS NULL THEN 1 ELSE NULL END) STORED COMMENT '唯一默认角色约束辅助列',
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted_at     DATETIME     DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (id),
  KEY idx_game_characters_user (user_id),
  UNIQUE KEY uk_game_characters_active_name (user_id, server, name, active_guard),
  UNIQUE KEY uk_game_characters_one_default (user_id, default_guard),
  CONSTRAINT fk_game_characters_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT chk_game_characters_faction CHECK (faction IN (1, 2)),
  CONSTRAINT chk_game_characters_is_default CHECK (is_default IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='游戏角色表';

-- ------------------------------------------------------------
-- 6. teams 团队表
-- ------------------------------------------------------------
CREATE TABLE teams (
  id             BIGINT       NOT NULL AUTO_INCREMENT COMMENT '团队标识',
  name           VARCHAR(64)  NOT NULL COMMENT '团队名称',
  server         VARCHAR(64)  NOT NULL COMMENT '服务器',
  faction        TINYINT      NOT NULL COMMENT '1 联盟，2 部落',
  description    VARCHAR(200) DEFAULT NULL COMMENT '简介',
  owner_user_id  BIGINT       NOT NULL COMMENT '团长用户标识',
  invite_code    VARCHAR(16)  NOT NULL COMMENT '邀请码',
  status         TINYINT      NOT NULL DEFAULT 1 COMMENT '1 正常，0 已解散',
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted_at     DATETIME     DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_teams_invite_code (invite_code),
  KEY idx_teams_owner (owner_user_id),
  KEY idx_teams_status (status),
  CONSTRAINT fk_teams_owner FOREIGN KEY (owner_user_id) REFERENCES users (id),
  CONSTRAINT chk_teams_faction CHECK (faction IN (1, 2)),
  CONSTRAINT chk_teams_status CHECK (status IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='团队表';

-- ------------------------------------------------------------
-- 7. team_members 团队成员表
-- ------------------------------------------------------------
CREATE TABLE team_members (
  id         BIGINT   NOT NULL AUTO_INCREMENT COMMENT '记录标识',
  team_id    BIGINT   NOT NULL COMMENT '团队标识',
  user_id    BIGINT   NOT NULL COMMENT '用户标识',
  role       TINYINT  NOT NULL DEFAULT 3 COMMENT '1 团长，2 记账员，3 成员',
  joined_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '加入时间',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_team_members_team_user (team_id, user_id),
  KEY idx_team_members_user (user_id),
  CONSTRAINT fk_team_members_team FOREIGN KEY (team_id) REFERENCES teams (id),
  CONSTRAINT fk_team_members_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT chk_team_members_role CHECK (role IN (1, 2, 3))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='团队成员表';

-- ------------------------------------------------------------
-- 8. team_member_characters 团内角色绑定表
-- ------------------------------------------------------------
CREATE TABLE team_member_characters (
  id                 BIGINT      NOT NULL AUTO_INCREMENT COMMENT '记录标识',
  team_id            BIGINT      NOT NULL COMMENT '团队标识',
  member_user_id     BIGINT      NOT NULL COMMENT '成员用户标识',
  character_name     VARCHAR(32) NOT NULL COMMENT '角色名',
  server             VARCHAR(64) NOT NULL COMMENT '服务器',
  game_character_id  BIGINT      DEFAULT NULL COMMENT '关联用户游戏角色标识，用于结算同步个人账本',
  created_at         DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at         DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_tmc_member_character (team_id, member_user_id, server, character_name),
  KEY idx_tmc_team_character (team_id, server, character_name),
  KEY idx_tmc_member_user (member_user_id),
  KEY idx_tmc_game_character (game_character_id),
  CONSTRAINT fk_tmc_team FOREIGN KEY (team_id) REFERENCES teams (id),
  CONSTRAINT fk_tmc_member_user FOREIGN KEY (member_user_id) REFERENCES users (id),
  CONSTRAINT fk_tmc_game_character FOREIGN KEY (game_character_id) REFERENCES game_characters (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='团内角色绑定表';

-- ------------------------------------------------------------
-- 9. import_batches 导入批次表
-- ------------------------------------------------------------
CREATE TABLE import_batches (
  id                 BIGINT       NOT NULL AUTO_INCREMENT COMMENT '批次标识',
  user_id            BIGINT       NOT NULL COMMENT '操作用户',
  team_id            BIGINT       DEFAULT NULL COMMENT '团队模式所属团队，个人模式为空',
  source_type        TINYINT      NOT NULL COMMENT '1 插件 JSON，2 战斗日志',
  mode               TINYINT      NOT NULL COMMENT '1 个人，2 团队',
  file_name          VARCHAR(255) NOT NULL COMMENT '原始文件名',
  file_size          INT          NOT NULL COMMENT '文件字节数',
  status             TINYINT      NOT NULL DEFAULT 1 COMMENT '1 解析中，2 待确认，3 已入库，4 部分入库，5 失败，6 已回滚',
  total_rows         INT          NOT NULL DEFAULT 0 COMMENT '总记录数',
  valid_rows         INT          NOT NULL DEFAULT 0 COMMENT '有效记录数',
  skipped_rows       INT          NOT NULL DEFAULT 0 COMMENT '跳过数',
  error_rows         INT          NOT NULL DEFAULT 0 COMMENT '错误数',
  duplicate_rows     INT          NOT NULL DEFAULT 0 COMMENT '重复数',
  error_detail_json  JSON         DEFAULT NULL COMMENT '错误明细摘要',
  parse_summary_json JSON         DEFAULT NULL COMMENT '战斗日志解析摘要',
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  confirmed_at       DATETIME     DEFAULT NULL COMMENT '确认导入时间',
  rolled_back_at     DATETIME     DEFAULT NULL COMMENT '回滚时间',
  PRIMARY KEY (id),
  KEY idx_import_batches_user_created (user_id, created_at),
  KEY idx_import_batches_team_created (team_id, created_at),
  KEY idx_import_batches_status (status),
  CONSTRAINT fk_import_batches_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_import_batches_team FOREIGN KEY (team_id) REFERENCES teams (id),
  CONSTRAINT chk_import_batches_source_type CHECK (source_type IN (1, 2)),
  CONSTRAINT chk_import_batches_mode CHECK (mode IN (1, 2)),
  CONSTRAINT chk_import_batches_status CHECK (status IN (1, 2, 3, 4, 5, 6)),
  CONSTRAINT chk_import_batches_file_size CHECK (file_size >= 0),
  CONSTRAINT chk_import_batches_counts CHECK (
    total_rows >= 0 AND valid_rows >= 0 AND skipped_rows >= 0 AND error_rows >= 0 AND duplicate_rows >= 0
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='导入批次表';

-- ------------------------------------------------------------
-- 10. raid_sessions 团次表
-- latest_settlement_id 的外键在 session_settlements 建表后通过 ALTER 添加
-- ------------------------------------------------------------
CREATE TABLE raid_sessions (
  id                       BIGINT       NOT NULL AUTO_INCREMENT COMMENT '团次标识',
  team_id                  BIGINT       NOT NULL COMMENT '所属团队',
  raid_instance_id         BIGINT       NOT NULL COMMENT '副本',
  title                    VARCHAR(64)  NOT NULL COMMENT '团次标题',
  started_at               DATETIME     NOT NULL COMMENT '开始时间',
  status                   TINYINT      NOT NULL DEFAULT 0 COMMENT '0 草稿，1 进行中，2 待结算，3 已结算，4 已取消',
  remark                   VARCHAR(200) DEFAULT NULL COMMENT '备注',
  cancel_reason            VARCHAR(200) DEFAULT NULL COMMENT '取消原因，取消时必填',
  created_by               BIGINT       NOT NULL COMMENT '创建人',
  latest_settlement_id     BIGINT       DEFAULT NULL COMMENT '当前有效结算版本',
  source_import_batch_id   BIGINT       DEFAULT NULL COMMENT '来源导入批次',
  version                  INT          NOT NULL DEFAULT 1 COMMENT '乐观锁版本号',
  created_at               DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at               DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted_at               DATETIME     DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (id),
  KEY idx_rs_team_started (team_id, started_at),
  KEY idx_rs_team_status (team_id, status),
  KEY idx_rs_raid_instance (raid_instance_id),
  KEY idx_rs_created_by (created_by),
  KEY idx_rs_latest_settlement (latest_settlement_id),
  KEY idx_rs_source_batch (source_import_batch_id),
  CONSTRAINT fk_rs_team FOREIGN KEY (team_id) REFERENCES teams (id),
  CONSTRAINT fk_rs_raid_instance FOREIGN KEY (raid_instance_id) REFERENCES raid_instances (id),
  CONSTRAINT fk_rs_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT fk_rs_source_batch FOREIGN KEY (source_import_batch_id) REFERENCES import_batches (id),
  CONSTRAINT chk_raid_sessions_status CHECK (status IN (0, 1, 2, 3, 4)),
  CONSTRAINT chk_raid_sessions_version CHECK (version >= 1),
  CONSTRAINT chk_raid_sessions_cancel_reason CHECK (
    status <> 4 OR (cancel_reason IS NOT NULL AND cancel_reason <> '')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='团次表';

-- ------------------------------------------------------------
-- 11. session_participants 参团角色表
-- ------------------------------------------------------------
CREATE TABLE session_participants (
  id                   BIGINT       NOT NULL AUTO_INCREMENT COMMENT '记录标识',
  session_id           BIGINT       NOT NULL COMMENT '团次标识',
  member_user_id       BIGINT       DEFAULT NULL COMMENT '绑定的团队成员用户，散人为空',
  bound_character_id   BIGINT       DEFAULT NULL COMMENT '绑定的用户游戏角色，用于同步个人账本',
  character_name       VARCHAR(32)  NOT NULL COMMENT '角色名',
  server               VARCHAR(64)  NOT NULL COMMENT '服务器',
  game_class           VARCHAR(32)  DEFAULT NULL COMMENT '职业',
  identity_tags        VARCHAR(128) DEFAULT NULL COMMENT '身份标签，逗号分隔或 JSON 数组',
  participation_status TINYINT      NOT NULL DEFAULT 1 COMMENT '1 参团，2 替补，3 未到',
  share_enabled        TINYINT      NOT NULL DEFAULT 1 COMMENT '是否参与分金：1 是，0 否',
  share_weight         DECIMAL(4,2) NOT NULL DEFAULT 1.00 COMMENT '分金权重，0.00 至 9.99',
  note                 VARCHAR(100) DEFAULT NULL COMMENT '备注',
  pending_confirm      TINYINT      NOT NULL DEFAULT 0 COMMENT '是否导入待确认：1 是，0 否',
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_participants_session_character (session_id, server, character_name),
  KEY idx_participants_session_member (session_id, member_user_id),
  KEY idx_participants_member_user (member_user_id),
  KEY idx_participants_bound_character (bound_character_id),
  CONSTRAINT fk_participants_session FOREIGN KEY (session_id) REFERENCES raid_sessions (id),
  CONSTRAINT fk_participants_member_user FOREIGN KEY (member_user_id) REFERENCES users (id),
  CONSTRAINT fk_participants_bound_character FOREIGN KEY (bound_character_id) REFERENCES game_characters (id),
  CONSTRAINT chk_participants_status CHECK (participation_status IN (1, 2, 3)),
  CONSTRAINT chk_participants_share_enabled CHECK (share_enabled IN (0, 1)),
  CONSTRAINT chk_participants_share_weight CHECK (share_weight >= 0.00 AND share_weight <= 9.99),
  CONSTRAINT chk_participants_share_weight_positive CHECK (share_enabled = 0 OR share_weight > 0),
  CONSTRAINT chk_participants_absent_no_share CHECK (participation_status <> 3 OR share_enabled = 0),
  CONSTRAINT chk_participants_pending_confirm CHECK (pending_confirm IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='参团角色表';

-- ------------------------------------------------------------
-- 12. session_loot_sales 拍品成交表
-- ------------------------------------------------------------
CREATE TABLE session_loot_sales (
  id                    BIGINT       NOT NULL AUTO_INCREMENT COMMENT '记录标识',
  session_id            BIGINT       NOT NULL COMMENT '团次标识',
  item_name             VARCHAR(64)  NOT NULL COMMENT '物品名称',
  quality               TINYINT      NOT NULL DEFAULT 2 COMMENT '品质：0 普通，1 优秀，2 精良，3 史诗，4 传说，5 神器',
  price_copper          BIGINT       NOT NULL COMMENT '成交价，单位铜',
  buyer_participant_id  BIGINT       NOT NULL COMMENT '买家参团角色标识',
  note                  VARCHAR(100) DEFAULT NULL COMMENT '备注',
  created_by            BIGINT       NOT NULL COMMENT '录入人',
  created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  KEY idx_loot_session (session_id),
  KEY idx_loot_buyer (buyer_participant_id),
  KEY idx_loot_created_by (created_by),
  CONSTRAINT fk_loot_session FOREIGN KEY (session_id) REFERENCES raid_sessions (id),
  CONSTRAINT fk_loot_buyer FOREIGN KEY (buyer_participant_id) REFERENCES session_participants (id),
  CONSTRAINT fk_loot_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT chk_loot_quality CHECK (quality BETWEEN 0 AND 5),
  CONSTRAINT chk_loot_price CHECK (price_copper > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='拍品成交表';

-- ------------------------------------------------------------
-- 13. session_adjustments 补贴罚款与其他收支表
-- kind 为 1 或 2 时 participant_id 必填；kind 为 3 或 4 时 participant_id 必须为空
-- ------------------------------------------------------------
CREATE TABLE session_adjustments (
  id              BIGINT       NOT NULL AUTO_INCREMENT COMMENT '记录标识',
  session_id      BIGINT       NOT NULL COMMENT '团次标识',
  kind            TINYINT      NOT NULL COMMENT '1 补贴，2 罚款，3 其他收入，4 其他支出',
  participant_id  BIGINT       DEFAULT NULL COMMENT '补贴与罚款必填，其他收支为空',
  amount_copper   BIGINT       NOT NULL COMMENT '金额，单位铜',
  reason          VARCHAR(100) NOT NULL COMMENT '原因或说明',
  created_by      BIGINT       NOT NULL COMMENT '录入人',
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  KEY idx_adjustments_session (session_id),
  KEY idx_adjustments_participant (participant_id),
  KEY idx_adjustments_created_by (created_by),
  CONSTRAINT fk_adjustments_session FOREIGN KEY (session_id) REFERENCES raid_sessions (id),
  CONSTRAINT fk_adjustments_participant FOREIGN KEY (participant_id) REFERENCES session_participants (id),
  CONSTRAINT fk_adjustments_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT chk_adjustments_kind CHECK (kind IN (1, 2, 3, 4)),
  CONSTRAINT chk_adjustments_amount CHECK (amount_copper > 0),
  CONSTRAINT chk_adjustments_reason CHECK (reason <> ''),
  CONSTRAINT chk_adjustments_participant CHECK (
    (kind IN (1, 2) AND participant_id IS NOT NULL)
    OR (kind IN (3, 4) AND participant_id IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='补贴罚款与其他收支表';

-- ------------------------------------------------------------
-- 14. session_settlements 结算版本表
-- published_guard 用于保证同一团次最多只有一条已发布记录
-- 资金口径：pool = loot_total + external_income + fine_total - subsidy_total - other_expense
-- ------------------------------------------------------------
CREATE TABLE session_settlements (
  id                      BIGINT       NOT NULL AUTO_INCREMENT COMMENT '结算标识',
  session_id              BIGINT       NOT NULL COMMENT '团次标识',
  version                 INT          NOT NULL COMMENT '版本号，从 1 递增',
  status                  TINYINT      NOT NULL COMMENT '1 已发布，2 已作废',
  rounding_mode           TINYINT      NOT NULL COMMENT '1 取整到金，2 取整到铜',
  loot_total_copper       BIGINT       NOT NULL COMMENT '拍品成交合计',
  external_income_copper  BIGINT       NOT NULL COMMENT '外部收入合计：地板金、物资售卖、团费与其他收入',
  fine_total_copper       BIGINT       NOT NULL COMMENT '罚款合计',
  subsidy_total_copper    BIGINT       NOT NULL COMMENT '补贴合计',
  other_expense_copper    BIGINT       NOT NULL COMMENT '其他支出合计',
  pool_copper             BIGINT       NOT NULL COMMENT '可分配池',
  remainder_copper        BIGINT       NOT NULL COMMENT '取整余数，归入公共结余',
  participant_count       INT          NOT NULL COMMENT '参与分金人数',
  total_weight            DECIMAL(8,2) NOT NULL COMMENT '参与分金权重合计',
  snapshot_json           JSON         NOT NULL COMMENT '发布时完整账单快照',
  published_by            BIGINT       NOT NULL COMMENT '发布人',
  published_at            DATETIME     NOT NULL COMMENT '发布时间',
  void_reason             VARCHAR(200) DEFAULT NULL COMMENT '作废原因',
  voided_by               BIGINT       DEFAULT NULL COMMENT '作废人',
  voided_at               DATETIME     DEFAULT NULL COMMENT '作废时间',
  published_guard         TINYINT      GENERATED ALWAYS AS (CASE WHEN status = 1 THEN 1 ELSE NULL END) STORED COMMENT '有效发布版本唯一约束辅助列',
  created_at              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at              DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_settlements_session_version (session_id, version),
  UNIQUE KEY uk_settlements_session_published (session_id, published_guard),
  KEY idx_settlements_published_by (published_by),
  KEY idx_settlements_voided_by (voided_by),
  CONSTRAINT fk_settlements_session FOREIGN KEY (session_id) REFERENCES raid_sessions (id),
  CONSTRAINT fk_settlements_published_by FOREIGN KEY (published_by) REFERENCES users (id),
  CONSTRAINT fk_settlements_voided_by FOREIGN KEY (voided_by) REFERENCES users (id),
  CONSTRAINT chk_settlements_version CHECK (version >= 1),
  CONSTRAINT chk_settlements_status CHECK (status IN (1, 2)),
  CONSTRAINT chk_settlements_rounding_mode CHECK (rounding_mode IN (1, 2)),
  CONSTRAINT chk_settlements_amounts CHECK (
    loot_total_copper >= 0
    AND external_income_copper >= 0
    AND fine_total_copper >= 0
    AND subsidy_total_copper >= 0
    AND other_expense_copper >= 0
    AND pool_copper >= 0
    AND remainder_copper >= 0
    AND participant_count >= 0
    AND total_weight >= 0
  ),
  CONSTRAINT chk_settlements_pool_formula CHECK (
    pool_copper = loot_total_copper + external_income_copper + fine_total_copper - subsidy_total_copper - other_expense_copper
  ),
  CONSTRAINT chk_settlements_void_fields CHECK (
    (status = 1 AND void_reason IS NULL AND voided_by IS NULL AND voided_at IS NULL)
    OR (status = 2 AND void_reason IS NOT NULL AND void_reason <> '' AND voided_by IS NOT NULL AND voided_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='结算版本表';

-- ------------------------------------------------------------
-- 15. session_settlement_items 结算逐人明细表
-- net_copper = base_share_copper + subsidy_copper - fine_copper - consumption_copper
-- direction：1 团队应付（net > 0），2 成员应付（net < 0），3 已两清（net = 0）
-- ------------------------------------------------------------
CREATE TABLE session_settlement_items (
  id                  BIGINT   NOT NULL AUTO_INCREMENT COMMENT '记录标识',
  settlement_id       BIGINT   NOT NULL COMMENT '结算标识',
  participant_id      BIGINT   NOT NULL COMMENT '参团角色标识',
  base_share_copper   BIGINT   NOT NULL COMMENT '基础分金',
  subsidy_copper      BIGINT   NOT NULL COMMENT '补贴',
  fine_copper         BIGINT   NOT NULL COMMENT '罚款',
  consumption_copper  BIGINT   NOT NULL COMMENT '消费',
  net_copper          BIGINT   NOT NULL COMMENT '净结算金额，可为负',
  direction           TINYINT  NOT NULL COMMENT '1 团队应付成员，2 成员应付团队，3 已两清',
  bound_user_id       BIGINT   DEFAULT NULL COMMENT '绑定用户',
  synced              TINYINT  NOT NULL DEFAULT 0 COMMENT '是否已同步个人流水：1 是，0 否',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_ssi_settlement_participant (settlement_id, participant_id),
  KEY idx_ssi_participant (participant_id),
  KEY idx_ssi_bound_user (bound_user_id),
  CONSTRAINT fk_ssi_settlement FOREIGN KEY (settlement_id) REFERENCES session_settlements (id),
  CONSTRAINT fk_ssi_participant FOREIGN KEY (participant_id) REFERENCES session_participants (id),
  CONSTRAINT fk_ssi_bound_user FOREIGN KEY (bound_user_id) REFERENCES users (id),
  CONSTRAINT chk_ssi_amounts CHECK (
    base_share_copper >= 0 AND subsidy_copper >= 0 AND fine_copper >= 0 AND consumption_copper >= 0
  ),
  CONSTRAINT chk_ssi_net_formula CHECK (
    net_copper = base_share_copper + subsidy_copper - fine_copper - consumption_copper
  ),
  CONSTRAINT chk_ssi_direction CHECK (
    (net_copper > 0 AND direction = 1)
    OR (net_copper < 0 AND direction = 2)
    OR (net_copper = 0 AND direction = 3)
  ),
  CONSTRAINT chk_ssi_synced CHECK (synced IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='结算逐人明细表';

-- ------------------------------------------------------------
-- 16. ledger_transactions 个人流水表
-- 唯一约束说明：
--   uk_lt_user_source_external 仅对 external_id 非空记录生效，用于插件导入去重；
--   uk_lt_user_source_fingerprint 仅对 fingerprint 非空记录生效，用于无外部标识去重；
--   uk_lt_settlement_item 按结算明细与组成部分防止同一项重复同步个人流水。
-- ------------------------------------------------------------
CREATE TABLE ledger_transactions (
  id                    BIGINT       NOT NULL AUTO_INCREMENT COMMENT '流水标识',
  user_id               BIGINT       NOT NULL COMMENT '所属用户',
  character_id          BIGINT       DEFAULT NULL COMMENT '关联角色，角色删除后仍保留标识',
  type                  TINYINT      NOT NULL COMMENT '1 收入，2 支出',
  category_id           BIGINT       NOT NULL COMMENT '关联分类',
  amount_copper         BIGINT       NOT NULL COMMENT '金额，单位铜，大于 0',
  raid_instance_id      BIGINT       DEFAULT NULL COMMENT '关联副本',
  raid_session_id       BIGINT       DEFAULT NULL COMMENT '关联团次',
  occurred_at           DATETIME     NOT NULL COMMENT '发生时间，UTC',
  note                  VARCHAR(200) DEFAULT NULL COMMENT '备注',
  source                TINYINT      NOT NULL DEFAULT 1 COMMENT '1 手动，2 插件导入，3 日志导入，4 团队结算',
  import_batch_id       BIGINT       DEFAULT NULL COMMENT '导入批次',
  external_id           VARCHAR(128) DEFAULT NULL COMMENT '导入外部唯一标识',
  external_fingerprint  CHAR(64)     DEFAULT NULL COMMENT '无外部标识时的去重指纹',
  settlement_item_id    BIGINT       DEFAULT NULL COMMENT '团队结算同步来源明细',
  settlement_component  TINYINT      DEFAULT NULL COMMENT '团队结算同步组成部分：1 基础分金，2 补贴，3 消费，4 罚款',
  hidden                TINYINT      NOT NULL DEFAULT 0 COMMENT '团队结算流水是否隐藏：1 隐藏，0 否',
  invalidated_at        DATETIME     DEFAULT NULL COMMENT '结算作废导致失效的时间',
  created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted_at            DATETIME     DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (id),
  KEY idx_lt_user_occurred (user_id, occurred_at),
  KEY idx_lt_user_character_occurred (user_id, character_id, occurred_at),
  KEY idx_lt_user_category_occurred (user_id, category_id, occurred_at),
  KEY idx_lt_user_session (user_id, raid_session_id),
  KEY idx_lt_user_import_batch (user_id, import_batch_id),
  KEY idx_lt_character (character_id),
  KEY idx_lt_category (category_id),
  KEY idx_lt_raid_instance (raid_instance_id),
  KEY idx_lt_raid_session (raid_session_id),
  KEY idx_lt_import_batch (import_batch_id),
  UNIQUE KEY uk_lt_user_source_external (user_id, source, external_id),
  UNIQUE KEY uk_lt_user_source_fingerprint (user_id, source, external_fingerprint),
  UNIQUE KEY uk_lt_settlement_item (settlement_item_id, source, settlement_component),
  CONSTRAINT fk_lt_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_lt_character FOREIGN KEY (character_id) REFERENCES game_characters (id),
  CONSTRAINT fk_lt_category FOREIGN KEY (category_id) REFERENCES categories (id),
  CONSTRAINT fk_lt_raid_instance FOREIGN KEY (raid_instance_id) REFERENCES raid_instances (id),
  CONSTRAINT fk_lt_raid_session FOREIGN KEY (raid_session_id) REFERENCES raid_sessions (id),
  CONSTRAINT fk_lt_import_batch FOREIGN KEY (import_batch_id) REFERENCES import_batches (id),
  CONSTRAINT fk_lt_settlement_item FOREIGN KEY (settlement_item_id) REFERENCES session_settlement_items (id),
  CONSTRAINT chk_lt_type CHECK (type IN (1, 2)),
  CONSTRAINT chk_lt_amount CHECK (amount_copper > 0),
  CONSTRAINT chk_lt_source CHECK (source IN (1, 2, 3, 4)),
  CONSTRAINT chk_lt_settlement_sync CHECK (
    (source = 4 AND settlement_item_id IS NOT NULL AND settlement_component IN (1, 2, 3, 4))
    OR (source <> 4 AND settlement_item_id IS NULL AND settlement_component IS NULL)
  ),
  CONSTRAINT chk_lt_hidden CHECK (hidden IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='个人流水表';

-- ------------------------------------------------------------
-- 17. share_links 账单分享链接表
-- ------------------------------------------------------------
CREATE TABLE share_links (
  id             BIGINT      NOT NULL AUTO_INCREMENT COMMENT '记录标识',
  settlement_id  BIGINT      NOT NULL COMMENT '结算版本',
  token          VARCHAR(64) NOT NULL COMMENT '随机令牌',
  expires_at     DATETIME    DEFAULT NULL COMMENT '过期时间，空表示永久',
  status         TINYINT     NOT NULL DEFAULT 1 COMMENT '1 有效，0 已撤销',
  created_by     BIGINT      NOT NULL COMMENT '创建人',
  created_at     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_share_links_token (token),
  KEY idx_share_links_settlement_status (settlement_id, status),
  KEY idx_share_links_created_by (created_by),
  CONSTRAINT fk_share_links_settlement FOREIGN KEY (settlement_id) REFERENCES session_settlements (id),
  CONSTRAINT fk_share_links_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT chk_share_links_status CHECK (status IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='账单分享链接表';

-- ------------------------------------------------------------
-- 18. admin_audit_logs 审计日志表
-- 日志只增不改；不设置 updated_at 与删除入口
-- ------------------------------------------------------------
CREATE TABLE admin_audit_logs (
  id                BIGINT      NOT NULL AUTO_INCREMENT COMMENT '日志标识',
  operator_user_id  BIGINT      DEFAULT NULL COMMENT '操作者用户，系统任务为空',
  action            VARCHAR(64) NOT NULL COMMENT '动作编码',
  target_type       VARCHAR(32) DEFAULT NULL COMMENT '对象类型',
  target_id         BIGINT      DEFAULT NULL COMMENT '对象标识',
  result            TINYINT     NOT NULL COMMENT '1 成功，0 失败',
  detail_json       JSON        DEFAULT NULL COMMENT '补充信息，不含敏感明文',
  ip                VARCHAR(45) DEFAULT NULL COMMENT '来源 IP',
  created_at        DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '操作时间',
  PRIMARY KEY (id),
  KEY idx_audit_created_at (created_at),
  KEY idx_audit_operator (operator_user_id),
  KEY idx_audit_target (target_type, target_id),
  CONSTRAINT fk_audit_operator FOREIGN KEY (operator_user_id) REFERENCES users (id),
  CONSTRAINT chk_audit_result CHECK (result IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='审计日志表';

-- ------------------------------------------------------------
-- 19. system_configs 系统配置表（支撑 F24 系统配置）
-- ------------------------------------------------------------
CREATE TABLE system_configs (
  id            BIGINT       NOT NULL AUTO_INCREMENT COMMENT '配置标识',
  config_key    VARCHAR(64)  NOT NULL COMMENT '配置键',
  config_value  VARCHAR(255) NOT NULL COMMENT '配置值，统一以字符串存储',
  description   VARCHAR(200) DEFAULT NULL COMMENT '配置说明',
  updated_by    BIGINT       DEFAULT NULL COMMENT '最后修改人',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_system_configs_key (config_key),
  KEY idx_system_configs_updated_by (updated_by),
  CONSTRAINT fk_system_configs_updated_by FOREIGN KEY (updated_by) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='系统配置表';

-- ------------------------------------------------------------
-- 20. 补充外键：raid_sessions.latest_settlement_id -> session_settlements.id
-- ------------------------------------------------------------
ALTER TABLE raid_sessions
  ADD CONSTRAINT fk_rs_latest_settlement
  FOREIGN KEY (latest_settlement_id) REFERENCES session_settlements (id);

-- ------------------------------------------------------------
-- 21. achievements 成就称号字典表
-- metric：1 累计收入，2 累计支出；门槛单位为整数铜
-- ------------------------------------------------------------
CREATE TABLE achievements (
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
