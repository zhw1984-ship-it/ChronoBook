-- 资讯中心：为资讯增加正文内容字段
ALTER TABLE news_items
  ADD COLUMN content LONGTEXT NULL COMMENT '正文内容（纯文本，段落以空行分隔）' AFTER summary;
