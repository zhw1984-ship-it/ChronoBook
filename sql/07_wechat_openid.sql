-- 小程序微信登录：users 表增加微信 openid 绑定字段
ALTER TABLE users
    ADD COLUMN wechat_openid VARCHAR(64) NULL AFTER password_hash,
    ADD UNIQUE KEY uk_users_wechat_openid (wechat_openid);
