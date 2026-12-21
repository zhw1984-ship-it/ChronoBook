-- 为收支流水增加物品名称字段（插件导出的交易/购买/出售物品名称）
ALTER TABLE ledger_transactions
  ADD COLUMN item_name VARCHAR(100) NULL COMMENT '物品名称' AFTER note;
