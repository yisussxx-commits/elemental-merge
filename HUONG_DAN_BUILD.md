# Elemental Merge — hướng dẫn build & kiểm thử

> Phát hành lên Google Play: xem `RELEASE_CHECKLIST.md` (keystore, `.aab`, Product ID).

HTML5 (Canvas 2D + ES Modules, không bundler) + Capacitor 6 + Android Gradle. **Không có SDK quảng cáo nào**, manifest không khai báo quyền nào (INTERNET cũng đã bỏ), đã gỡ `google-services`.

## 0. Cách dễ nhất trên Windows (chưa cần biết lập trình)

1. Giải nén zip vào thư mục ngắn, không dấu, không khoảng trắng, ví dụ `C:\ElementalMerge`.
2. Cài một lần: **Node.js LTS** (nodejs.org) và **Android Studio** (developer.android.com/studio, đã kèm JDK).
3. Mở Android Studio → More Actions → SDK Manager → tab SDK Platforms: tick **Android 16 (API 36)**; tab SDK Tools: tick **Android SDK Build-Tools 36**; bấm Apply, đồng ý các điều khoản (license).
4. Nhấp đúp `BUILD_WINDOWS.bat`. Lần đầu mất 5–15 phút (tải Gradle và thư viện).
5. Xong, thư mục `build` tự mở, file là `ElementalMerge-debug.apk`. Gửi file sang điện thoại, bật "Cài ứng dụng không rõ nguồn", mở file để cài.

Nếu cửa sổ báo `BUILD THAT BAI`, chụp phần chữ đỏ phía trên gửi lại.

Lưu ý: file `.bat` này chưa được chạy thử trên Windows thật.

## 1. Build `.apk` bằng dòng lệnh (máy có Android SDK)

Yêu cầu: Node ≥ 20, JDK 17 hoặc 21, Android SDK có `platforms;android-36` và `build-tools;36.0.0`.

```bash
export ANDROID_HOME=$HOME/Android/Sdk
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"
bash scripts/build-apk.sh              # -> build/ElementalMerge-debug.apk
bash scripts/build-apk.sh --release    # -> build/ElementalMerge-release-debugsigned.apk (ký khóa debug, CHỈ để thử)
adb install -r build/ElementalMerge-debug.apk
```

Script làm đúng 5 việc: `npm ci` → sinh lại `data/*.json` + chạy kiểm tra popup → `sync-web` + `npx cap sync android` → `gradlew assembleDebug` → chép APK vào `build/` và in `targetSdk/minSdk/permissions` bằng `aapt2`.

Không có SDK trên máy? Dùng GitHub Actions: đẩy thư mục này lên một repo, workflow `.github/workflows/android.yml` tự build và đính kèm artifact `ElementalMerge-debug.apk`.

Thông số: minSdk 24 · compileSdk/targetSdk 36 · Capacitor 6.2.x · AGP 8.10.1 · Gradle 8.11.1 · khởi động dọc (đổi Ngang/Tự động trong Cài đặt) · immersive.

## 2. Chạy thử trên trình duyệt

```bash
npm install
npm run serve        # http://localhost:8765  (đổi cổng: node scripts/serve.mjs 9000)
```

Mở bằng Chrome, bật chế độ thiết bị di động nếu muốn. Debug Menu: Cài đặt → "Debug Menu" (chỉ có khi `CONFIG.DEBUG = true`): cộng Vàng/Gem/TC, nhảy ải, mở ô, bật popup T1–T8, bỏ qua luật popup, tua giờ.

## 3. Kiểm thử tự động

```bash
node scripts/sim.mjs --runs 60 --calibrate   # mô phỏng cân bằng Mục 10 -> build/SIM_REPORT.md
node scripts/test-popups.mjs                 # 47 kiểm tra luật Popup Manager + IAP giả lập
node scripts/ui-flow.mjs                     # click-through bằng Chrome headless (cần puppeteer-core + Chrome)
node scripts/sprite-sheet.mjs                # xuất ảnh xem trước sprite -> build/sprites_*.png
```

## 3b. Bản Polish & Content (v0.2)

- **Hướng màn hình**: Cài đặt → Orientation = Portrait / Landscape / Auto. Ngang dùng khung logic 960×540: ta bên trái, địch bên phải, mỗi bên 3 cột × 4 hàng. Xoay máy không nạp lại trận (`configChanges` trong manifest + `BattleScreen.relayout()` giữ nguyên Run). Khoá hướng thật qua cầu nối `EMNative` trong `MainActivity.java` (không thêm quyền, không thêm plugin).
- **Tiếng Anh 100%**: mọi chữ nằm trong `data/lang_en.json` (khoá `nhóm.tên` và `<file>.<id>.<trường>`); mã gọi `t('khoá', {tham_số})`. Thêm ngôn ngữ = thêm file `lang_xx.json` rồi `setLang`. `node scripts/gen-data.mjs` chỉ thêm khoá thiếu, không ghi đè bản sửa tay.
- **Font**: Jersey 10 (pixel, SIL OFL) nhúng offline ở `www/fonts/` — không tải từ mạng. Giấy phép: `www/fonts/OFL-Jersey10.txt`.
- **Icon**: `node scripts/make-icons.mjs` sinh `store/icon-512.png` (512×512, 32-bit, vuông) và toàn bộ `mipmap-*` (legacy, round, foreground, background + `monochrome`).
- **6 quái đặc biệt** (`data/enemies.json`, sinh từ `scripts/gen-data.mjs`): Volatile Imp, Shadow Striker, Aegis Warder, Frost Hexer, Blight Spitter, Frenzy Brute. Xuất hiện từ ải 8 (cuối Chương 1) và từ wave 5 của Endless, xen kẽ giữa các wave. Chỉ số = quái gốc × hệ số; CR hiệu dụng = √(HP·ATK·AS)·(1+bonus) nên ngân sách CR mỗi wave giữ nguyên. Trần cứng trong `stage_rules.caps`: làm chậm ≤ 40%, giảm sát thương ≤ 40%, giảm hồi máu ≤ 40%, miễn nhiễm choáng 3 s.
- Kiểm thử mới: `node scripts/ui-orient.mjs` (Portrait + Landscape: chữ tràn, phần tử ra ngoài khung, khoá thiếu, xoay giữa trận), `node scripts/ui-specials.mjs` (chụp wave có quái mới), `node scripts/sim-specials.mjs` (A/B bật/tắt quái mới).

## 4. Việc còn lại trước khi phát hành

- **IAP đang là giả lập** (`www/js/game/iap.js`, `IAP.provider = 'mock'`). Cần thay bằng Google Play Billing (plugin Capacitor hoặc module native) và xác thực hoá đơn; 8 SKU và quy tắc popup giữ nguyên.
- `CONFIG.DEBUG` trong `www/js/game/app.js` phải đặt `false` ở bản phát hành (ẩn Debug Menu).
- Ký release bằng keystore riêng; bản `--release` trong script chỉ dùng khóa debug.
- Cloud Save: để v1.1 theo quyết định. MVP dùng `localStorage` + bản sao lưu `em_save_v1_bak`, có xuất/nhập file trong Cài đặt.

## 5. Cấu trúc

```
data/            JSON dữ liệu (đơn vị, nâng cấp, ải, SKU, popup...) — nguồn sinh: scripts/gen-data.mjs
www/js/core/     lõi trận đấu headless (bước 1/30 s, RNG có seed) — chạy được cả trong Node
www/js/game/     sprite, fx, audio, state, popups, iap, màn hình Home/Battle, Debug
android/         dự án Gradle do Capacitor sinh + chỉnh tay (variables.gradle, MainActivity, manifest)
scripts/         sim, test, build, tiện ích
build/           SIM_REPORT.md, ảnh sprite, ảnh chụp UI (APK sẽ nằm ở đây)
```
