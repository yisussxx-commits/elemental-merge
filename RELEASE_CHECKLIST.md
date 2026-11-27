# RELEASE_CHECKLIST — Elemental Merge → Google Play (Production)

Cập nhật theo bản 0.4.2. Làm lần lượt từ trên xuống. Mọi lệnh chạy trong Command Prompt trên PC Windows (JDK 17 hoặc 21, Android SDK Platform 36 + Build-Tools 36.0.0, Node.js LTS).

## 0. Tình trạng hiện tại (đọc trước)

| Hạng mục | Trạng thái |
|---|---|
| `targetSdk 36`, `minSdk 24`, `compileSdk 36` | Đúng (`android/variables.gradle`) |
| `versionCode 1`, `versionName 0.4.1` | Hợp lệ. **Phải tăng `versionCode` mỗi lần tải lên Play** |
| R8 + shrinkResources cho release | Đã bật. **Chưa chạy được trong môi trường cloud (không có Android SDK) — bạn phải build thử release và chơi thử bản đó** |
| Serialization save game / JSON | Không bị R8 ảnh hưởng: dữ liệu nằm trong JavaScript/WebView (`localStorage`), không phải lớp Java. Lớp Java duy nhất cần giữ tên là `OrientationBridge` (đã có rule) |
| SDK quảng cáo / theo dõi bên thứ 3 | Không có. Dependencies chỉ gồm AndroidX, Capacitor core và `@capacitor/app`. Không có URL ngoài trong `www/` |
| Quyền trong manifest | `VIBRATE` và `com.android.vending.BILLING`. Không có `INTERNET` |
| Debug Menu + IAP giả lập | Khóa khi không phải bản debug (xem mục 2). Đã có test `scripts/ui-release.mjs` |
| **Google Play Billing** | **CHƯA TÍCH HỢP.** Bản release hiện chặn mọi lần mua ("Store is not available right now"). Nên bản release hiện tại chưa thu được tiền. Đây là việc chặn trước khi publish Production |
| Khớp Product ID với spec | Khớp bảng ở mục 5 (8 SKU từ `data/products.json`). Tệp `FINAL_SPEC.md` không có trong môi trường nên chưa đối chiếu được từng chữ — bạn đối chiếu bảng này với spec |

## 1. Tạo keystore upload (một lần duy nhất)

```
keytool -genkeypair -v -keystore E:\keys\upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

- Nếu báo không có `keytool`, chạy từ thư mục `bin` của JDK, ví dụ `"C:\Program Files\Eclipse Adoptium\jdk-21...\bin\keytool.exe"`.
- Đặt file **ngoài thư mục dự án** (ví dụ `E:\keys\`). Ghi lại mật khẩu keystore, alias (`upload`), mật khẩu key.
- **Sao lưu file `.jks` và mật khẩu ở ít nhất 2 nơi.** Không gửi, không đưa vào ZIP, không đưa lên GitHub.
- Dùng **Play App Signing** (mặc định khi tạo app mới). Khóa này chỉ là *upload key*; nếu mất, bạn xin Google đặt lại upload key.

## 2. Cấu hình `keystore.properties`

1. Sao chép `android\keystore.properties.example` thành `android\keystore.properties`.
2. Điền đường dẫn thật (dùng dấu `/` hoặc `\\` trong đường dẫn):
   ```
   storeFile=E:/keys/upload-keystore.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```
3. `.gitignore` đã chặn `keystore.properties`, `*.jks`, `*.keystore`, `upload-keystore*`, `*.aab`. Nếu bạn tạo git repo, kiểm tra bằng `git status` rằng các file này không nằm trong danh sách.
4. Nếu **thiếu** `keystore.properties`, bản release vẫn build nhưng **không được ký** (Gradle không tự dùng khóa debug). Play Console sẽ từ chối bản không ký.

**Cách khóa debug hoạt động:** Gradle đóng gói `build-flags.json` theo loại build (`android/app/src/debug/assets/public/` có `{"debug": true}`, `src/release/assets/public/` có `{"debug": false}`). Game đọc file này lúc khởi động. Trên app gốc, nếu không đọc được file hoặc file hỏng thì coi là release (an toàn). Bản release: không có Debug Menu, `window.__app` không tồn tại, IAP giả lập bị chặn, `webContentsDebuggingEnabled` theo cờ debuggable của APK (release = tắt).

## 3. Build

Từ thư mục dự án:

```
npm ci --no-audit --no-fund
node scripts\sync-web.mjs
npx cap sync android
cd android
```

**Bản debug (APK để thử trên máy):**
```
gradlew.bat --no-daemon assembleDebug
```
Kết quả: `android\app\build\outputs\apk\debug\app-debug.apk`

**Bản release (AAB để tải lên Play):**
```
gradlew.bat --no-daemon bundleRelease
```
Kết quả: `android\app\build\outputs\bundle\release\app-release.aab`
File mapping để Play Console đọc báo lỗi: `android\app\build\outputs\mapping\release\mapping.txt` (tải lên cùng bản phát hành).

**Tùy chọn — APK release để tự chơi thử R8 trên máy (cài trực tiếp):**
```
gradlew.bat --no-daemon assembleRelease
```
Kết quả: `android\app\build\outputs\apk\release\app-release.apk` (đã ký nếu có `keystore.properties`).

**Kiểm tra trước khi tải lên:**
- `keytool -printcert -jarfile android\app\build\outputs\apk\release\app-release.apk` → phải hiện chủ sở hữu của upload keystore (không phải "Android Debug").
- Cài `app-release.apk`, mở Settings: **không** có nút Debug Menu, phiên bản không có đuôi `-debug`, xoay màn hình/Portrait/Landscape vẫn hoạt động (kiểm tra cầu nối `OrientationBridge` sau R8), lưu rồi thoát và mở lại vẫn còn tiến trình.
- Nếu `bundleRelease` hoặc bản release lỗi, chụp màn hình phần lỗi gửi lại.

## 4. Tăng phiên bản mỗi lần phát hành

Trong `android\app\build.gradle`: tăng `versionCode` (số nguyên, mỗi lần tải lên phải lớn hơn lần trước) và cập nhật `versionName`. Đồng bộ `CONFIG.VERSION` trong `www/js/game/app.js` (chuỗi hiện trong Settings).

## 5. Sản phẩm trong ứng dụng (tạo trên Play Console)

ID trên Play phải **trùng đúng** ID dưới đây và **không sửa/xóa được** sau khi tạo. Chỉ tạo được sau khi đã tải lên một bản có quyền `BILLING` (bản AAB của bạn đã có).

| Product ID | Loại trên Play | Giá USD |
|---|---|---|
| `gems_s` | Tiêu hao (consumable) | 0.99 |
| `starter` | Không tiêu hao (mua một lần) | 1.99 |
| `piggy` | Tiêu hao | 4.99 |
| `card30` | Tiêu hao (mua cộng dồn tối đa 60 ngày) | 4.99 |
| `vip` | Không tiêu hao | 9.99 |
| `pass` | Không tiêu hao | 9.99 |
| `mastery` | Tiêu hao | 19.99 |
| `whale_max` | Tiêu hao | 99.99 |

Gói `whale` ($49.99) đã bỏ; `whale_max` ($99.99) thay thế, vẫn trong danh sách 8 SKU. Cần tạo SKU này trên Play Console (chưa tích hợp Play Billing).

## 6. Hồ sơ Store (Play Console)

- Tài khoản Play Console: đã có.
- Chính sách quyền riêng tư (URL công khai): bắt buộc. Nội dung: không thu thập dữ liệu cá nhân, không quảng cáo, không SDK bên thứ 3; dữ liệu game lưu cục bộ trên máy.
- Data safety: khai báo không thu thập, không chia sẻ dữ liệu.
- Khai báo quảng cáo: **không có quảng cáo**.
- Phân loại nội dung, đối tượng người dùng, ảnh chụp màn hình (Portrait và Landscape), icon 512 (`store/icon-512.png`), feature graphic 1024×500 (chưa có), mô tả ngắn/dài.
- Bắt buộc với tài khoản cá nhân mới: **closed testing với ít nhất 12 người trong 14 ngày** trước khi xin Production (kiểm tra lại yêu cầu hiện hành của Google trong Play Console).
- Thứ tự an toàn: Internal testing → Closed testing → Production.

## 7. Việc chặn Production còn lại

1. Tích hợp Google Play Billing (plugin Capacitor hoặc cầu nối Java), xác minh giao dịch, khôi phục mua hàng (`vip`, `pass`, `starter`), xác nhận (acknowledge) trong 3 ngày.
2. Build release thật và chơi thử trên máy (R8 chưa được kiểm chứng).
3. Chốt cân bằng (Medium/Hard) và các việc UI/UX còn lại.
4. Hồ sơ Store ở mục 6.
