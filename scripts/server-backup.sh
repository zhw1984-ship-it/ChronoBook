#!/usr/bin/env bash
# ============================================================
# 时光手帐生产环境每日备份脚本
# 备份内容：MySQL 数据库全量导出 + uploads 上传资源
# 备份目录：/opt/chronobook/backups/daily/<时间戳>/
# 保留策略：默认保留 14 天，超期自动清理
# 说明：使用本机 MySQL root 账号 socket 认证执行 mysqldump
# ============================================================
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/opt/chronobook/backups/daily}"
UPLOAD_DIR="${UPLOAD_DIR:-/opt/chronobook/uploads}"
DB_NAME="${DB_NAME:-chronobook}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
LOG_FILE="${LOG_FILE:-/var/log/chronobook-backup.log}"

STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/${STAMP}"
TMP_DIR="${TARGET_DIR}.tmp"

log() {
  printf '%s [backup] %s\n' "$(date '+%F %T')" "$*" | tee -a "$LOG_FILE"
}

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

mkdir -p "$BACKUP_ROOT" "$TMP_DIR"
log "开始备份 -> ${TARGET_DIR}"

# 1. 数据库全量备份（单事务保证一致性）
mysqldump -u root --single-transaction --quick --routines --triggers \
  --default-character-set=utf8mb4 "$DB_NAME" | gzip -9 > "${TMP_DIR}/${DB_NAME}.sql.gz"
gzip -t "${TMP_DIR}/${DB_NAME}.sql.gz"

# 2. 上传资源打包（副本贴图等）
if [ -d "$UPLOAD_DIR" ]; then
  tar czf "${TMP_DIR}/uploads.tar.gz" -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
  tar tzf "${TMP_DIR}/uploads.tar.gz" >/dev/null
fi

# 3. 原子落盘并收紧权限
mv "$TMP_DIR" "$TARGET_DIR"
chmod -R go-rwx "$TARGET_DIR"

# 4. 清理超过保留天数的每日备份（仅清理 daily 目录下的子目录）
find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime +"$RETENTION_DAYS" -exec rm -rf {} +

log "备份完成：$(du -sh "$TARGET_DIR" | cut -f1) -> ${TARGET_DIR}"
