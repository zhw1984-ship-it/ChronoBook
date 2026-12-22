#!/bin/bash
# 将 ChronoBook 编译并安装到已连接的 iPhone
# 用法：
#   ./install-to-iphone.sh <TEAM_ID> [设备UDID]
# TEAM_ID 可在 Xcode 中打开工程后，在 Signing & Capabilities 里登录 Apple ID 后查看
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT="$SCRIPT_DIR/ChronoBook.xcodeproj"
SCHEME="ChronoBook"
BUILD_DIR="$SCRIPT_DIR/build"

if ! xcode-select -p 2>/dev/null | grep -q "Xcode.app"; then
  echo "未检测到 Xcode，请先在 App Store 安装 Xcode 并打开一次完成初始化。"
  exit 1
fi

TEAM_ID="${1:-${DEVELOPMENT_TEAM:-}}"
if [ -z "$TEAM_ID" ]; then
  echo "用法: $0 <TEAM_ID> [设备UDID]"
  echo "TEAM_ID 可在 Xcode 的 Signing & Capabilities 中查看（Apple ID 个人团队也可用）。"
  exit 1
fi

DEVICE_UDID="${2:-}"

echo "==> 编译 (team: $TEAM_ID)"
xcodebuild \
  -project "$PROJECT" \
  -scheme "$SCHEME" \
  -configuration Debug \
  -destination "generic/platform=iOS" \
  -derivedDataPath "$BUILD_DIR" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates \
  build

APP_PATH="$BUILD_DIR/Build/Products/Debug-iphoneos/ChronoBook.app"

if [ -z "$DEVICE_UDID" ]; then
  echo "==> 未指定设备，下面是当前可见设备，请把目标的 UDID 作为第二个参数传入"
  xcrun devicectl list devices
  exit 0
fi

echo "==> 安装到设备 $DEVICE_UDID"
xcrun devicectl device install app --device "$DEVICE_UDID" "$APP_PATH"
echo "安装完成。首次运行需在 iPhone 上：设置 → 通用 → VPN与设备管理 → 信任开发者证书。"
