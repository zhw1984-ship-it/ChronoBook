-- 资讯中心：暴雪资讯与时光服/无限服金价行情
CREATE TABLE IF NOT EXISTS news_items (
  id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
  kind TINYINT NOT NULL DEFAULT 1 COMMENT '类型：1=暴雪资讯，2=金价行情',
  external_key VARCHAR(191) NOT NULL COMMENT '外部唯一键，用于去重与增量更新',
  title VARCHAR(200) NOT NULL COMMENT '标题',
  summary TEXT NULL COMMENT '摘要',
  url VARCHAR(500) NULL COMMENT '原文链接',
  source_name VARCHAR(64) NOT NULL DEFAULT '魔兽世界国服官网' COMMENT '来源名称',
  payload JSON NULL COMMENT '结构化数据（金价报价明细等）',
  published_at DATETIME NULL COMMENT '发布时间',
  fetched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '最近拉取时间',
  is_pinned TINYINT NOT NULL DEFAULT 0 COMMENT '是否置顶：0=否，1=是',
  is_banner TINYINT NOT NULL DEFAULT 0 COMMENT '是否首页Banner展示：0=否，1=是',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_news_items_external_key (external_key),
  KEY idx_news_items_kind_pinned (kind, is_pinned),
  KEY idx_news_items_banner (is_banner),
  KEY idx_news_items_published_at (published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='资讯与金价行情列表';
