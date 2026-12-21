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
USE `chronobook`;
SET NAMES utf8mb4;

UPDATE raid_instances SET name='熔火之心', expansion='经典旧世', image_url='/api/v1/uploads/raids/raid_1_7901e15b0d36339d.png', is_current=0, sort_order=1, enabled=1 WHERE id=1;
UPDATE raid_instances SET name='黑翼之巢', expansion='经典旧世', image_url=NULL, is_current=0, sort_order=2, enabled=1 WHERE id=2;
UPDATE raid_instances SET name='祖尔格拉布', expansion='经典旧世', image_url=NULL, is_current=0, sort_order=3, enabled=1 WHERE id=3;
UPDATE raid_instances SET name='安其拉废墟', expansion='经典旧世', image_url=NULL, is_current=0, sort_order=4, enabled=1 WHERE id=4;
UPDATE raid_instances SET name='安其拉神殿', expansion='经典旧世', image_url=NULL, is_current=0, sort_order=5, enabled=1 WHERE id=5;
UPDATE raid_instances SET name='纳克萨玛斯', expansion='经典旧世', image_url=NULL, is_current=0, sort_order=6, enabled=1 WHERE id=6;
UPDATE raid_instances SET name='卡拉赞', expansion='燃烧的远征', image_url=NULL, is_current=1, sort_order=11, enabled=1 WHERE id=7;
UPDATE raid_instances SET name='格鲁尔的巢穴', expansion='燃烧的远征', image_url=NULL, is_current=1, sort_order=12, enabled=1 WHERE id=8;
UPDATE raid_instances SET name='玛瑟里顿的巢穴', expansion='燃烧的远征', image_url=NULL, is_current=1, sort_order=13, enabled=1 WHERE id=9;
UPDATE raid_instances SET name='风暴要塞', expansion='燃烧的远征', image_url=NULL, is_current=0, sort_order=14, enabled=1 WHERE id=10;
UPDATE raid_instances SET name='毒蛇神殿', expansion='燃烧的远征', image_url=NULL, is_current=0, sort_order=15, enabled=1 WHERE id=11;
UPDATE raid_instances SET name='海加尔山之战', expansion='燃烧的远征', image_url=NULL, is_current=0, sort_order=16, enabled=1 WHERE id=12;
UPDATE raid_instances SET name='黑暗神殿', expansion='燃烧的远征', image_url=NULL, is_current=0, sort_order=17, enabled=1 WHERE id=13;
UPDATE raid_instances SET name='太阳之井高地', expansion='燃烧的远征', image_url=NULL, is_current=0, sort_order=18, enabled=1 WHERE id=14;
UPDATE raid_instances SET name='纳克萨玛斯（巫妖王之怒）', expansion='巫妖王之怒', image_url=NULL, is_current=0, sort_order=21, enabled=1 WHERE id=15;
UPDATE raid_instances SET name='黑曜石圣殿', expansion='巫妖王之怒', image_url=NULL, is_current=0, sort_order=22, enabled=1 WHERE id=16;
UPDATE raid_instances SET name='永恒之眼', expansion='巫妖王之怒', image_url=NULL, is_current=0, sort_order=23, enabled=1 WHERE id=17;
UPDATE raid_instances SET name='阿尔卡冯的宝库', expansion='巫妖王之怒', image_url=NULL, is_current=0, sort_order=24, enabled=1 WHERE id=18;
UPDATE raid_instances SET name='奥杜尔', expansion='巫妖王之怒', image_url=NULL, is_current=0, sort_order=25, enabled=1 WHERE id=19;
UPDATE raid_instances SET name='十字军的试炼', expansion='巫妖王之怒', image_url=NULL, is_current=0, sort_order=26, enabled=1 WHERE id=20;
UPDATE raid_instances SET name='冰冠堡垒', expansion='巫妖王之怒', image_url=NULL, is_current=0, sort_order=27, enabled=1 WHERE id=21;
