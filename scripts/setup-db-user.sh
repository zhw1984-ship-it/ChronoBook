#!/usr/bin/env bash
# ============================================================
# 创建时光手帐专用 MySQL 账号，并生成本地 .env 环境变量文件
# 说明：
#   1. 运行过程中会由 mysql 客户端交互式提示输入本机 root 密码，
#      root 密码不会写入脚本、环境变量、命令参数或日志。
#   2. 应用账号密码由脚本随机生成，仅写入权限为 600 的 .env 文件。
#   3. 重复执行会重新生成应用账号密码并覆盖 .env。
# ============================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

MYSQL_BIN="${MYSQL_BIN:-/opt/homebrew/opt/mysql@8.4/bin/mysql}"
if [ ! -x "$MYSQL_BIN" ]; then
  MYSQL_BIN="$(command -v mysql || true)"
fi
if [ -z "$MYSQL_BIN" ]; then
  echo "未找到 mysql 客户端，请确认 MySQL 已安装并加入 PATH。" >&2
  exit 1
fi

DB_HOST="127.0.0.1"
DB_PORT="3306"
DB_NAME="chronobook"
DB_USER="chronobook_app"

APP_PASSWORD="$(python3 - <<'PY'
import secrets
import string

alphabet = string.ascii_letters + string.digits
print("".join(secrets.choice(alphabet) for _ in range(24)))
PY
)"

TMP_SQL="$(mktemp /tmp/chronobook-setup-sql.XXXXXX)"
TMP_CNF="$(mktemp /tmp/chronobook-setup-cnf.XXXXXX)"
chmod 600 "$TMP_SQL" "$TMP_CNF"
cleanup() {
  rm -f "$TMP_SQL" "$TMP_CNF"
}
trap cleanup EXIT

cat > "$TMP_SQL" <<SQL
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${APP_PASSWORD}';
ALTER USER '${DB_USER}'@'localhost' IDENTIFIED BY '${APP_PASSWORD}';
CREATE USER IF NOT EXISTS '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${APP_PASSWORD}';
ALTER USER '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${APP_PASSWORD}';
GRANT SELECT, INSERT, UPDATE, DELETE ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON \`${DB_NAME}\`.* TO '${DB_USER}'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

echo "接下来请输入本机 MySQL root 密码（输入时不显示）："
"$MYSQL_BIN" -u root -p --default-character-set=utf8mb4 < "$TMP_SQL"

cat > "$ROOT_DIR/.env" <<ENV
# 本地开发环境变量（由 scripts/setup-db-user.sh 生成，不要提交到版本库）
APP_ENV=development
APP_TIMEZONE=Asia/Shanghai

DB_HOST=${DB_HOST}
DB_PORT=${DB_PORT}
DB_NAME=${DB_NAME}
DB_USER=${DB_USER}
DB_PASSWORD=${APP_PASSWORD}
ENV
chmod 600 "$ROOT_DIR/.env"

cat > "$TMP_CNF" <<CNF
[client]
host=${DB_HOST}
port=${DB_PORT}
user=${DB_USER}
password=${APP_PASSWORD}
CNF

TABLE_COUNT="$("$MYSQL_BIN" --defaults-extra-file="$TMP_CNF" --default-character-set=utf8mb4 -N \
  -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '${DB_NAME}';")"

echo "已创建或更新账号 ${DB_USER}@localhost 与 ${DB_USER}@127.0.0.1。"
echo "已授予 ${DB_NAME} 库的 SELECT、INSERT、UPDATE、DELETE 权限。"
echo "已写入 ${ROOT_DIR}/.env（权限 600），验证连接成功，当前表数量：${TABLE_COUNT}。"
