#!/usr/bin/env bash
# Build APK thử nghiệm cho Elemental Merge (HTML5 + Capacitor 6 + Gradle).
#   bash scripts/build-apk.sh            -> assembleDebug   -> build/ElementalMerge-debug.apk
#   bash scripts/build-apk.sh --release  -> assembleRelease (ký bằng khóa debug) -> build/ElementalMerge-release-debugsigned.apk
# Yêu cầu: Node ≥ 20, JDK 17+, Android SDK (ANDROID_HOME) có platform android-36 và build-tools 36.0.0.
set -euo pipefail
cd "$(dirname "$0")/.."
MODE=debug; [ "${1:-}" = "--release" ] && MODE=release

say() { printf '\n== %s\n' "$*"; }
need() { command -v "$1" >/dev/null 2>&1 || { echo "Thiếu lệnh '$1'. $2"; exit 2; }; }

need node "Cài Node.js ≥ 20."
need java "Cài JDK 17 hoặc 21."
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$SDK" ] || [ ! -d "$SDK" ]; then
  echo "Chưa có Android SDK. Đặt ANDROID_HOME (ví dụ \$HOME/Android/Sdk) rồi cài:"
  echo "  sdkmanager \"platform-tools\" \"platforms;android-36\" \"build-tools;36.0.0\""
  exit 2
fi
echo "sdk.dir=$SDK" > android/local.properties

say "1/5 Cài phụ thuộc npm"
if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

say "2/5 Sinh lại data JSON + kiểm tra nhanh lõi (headless)"
node scripts/gen-data.mjs >/dev/null
node scripts/test-popups.mjs | tail -1

say "3/5 Đồng bộ web -> Android (cap sync)"
node scripts/sync-web.mjs
npx cap sync android

say "4/5 Gradle ${MODE}"
cd android
chmod +x gradlew
if [ "$MODE" = release ]; then ./gradlew --no-daemon assembleRelease; else ./gradlew --no-daemon assembleDebug; fi
cd ..

say "5/5 Sao chép APK"
mkdir -p build
if [ "$MODE" = release ]; then
  SRC=$(ls android/app/build/outputs/apk/release/*.apk | head -n1); OUT=build/ElementalMerge-release-debugsigned.apk
else
  SRC=$(ls android/app/build/outputs/apk/debug/*.apk | head -n1); OUT=build/ElementalMerge-debug.apk
fi
cp "$SRC" "$OUT"
echo "APK: $OUT ($(du -h "$OUT" | cut -f1))"
BT=$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -n1 || true)
if [ -n "$BT" ] && [ -x "$BT/aapt2" ]; then "$BT/aapt2" dump badging "$OUT" | grep -E "^package|sdkVersion|targetSdkVersion|uses-permission" || true; fi
