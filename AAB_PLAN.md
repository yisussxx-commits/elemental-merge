# Elemental Merge: Kế hoạch build AAB và đăng Google Play

Cập nhật 27/11/2026. Bản phát hành đầu tiên dự kiến: **1.0.0 (versionCode 100)**, AAB đã ký, đăng như **app mới** trên tài khoản Play Console của bạn (đã có).
Đã chốt: **Pure IAP, 0% SDK quảng cáo** (không AdMob, không UMP, không Advertising ID). Mẫu cấu trúc lấy từ `AAB_PLAN.md` của Nova Vanguard; mọi con số ở đây là của Elemental Merge.

> Đây là tài liệu dùng lại nhiều lần. Chỗ nào đánh dấu **[CHƯA]** là việc chưa làm, **[NHÁP]** là phải đối chiếu lại ở bước gửi duyệt.

## 1. Trạng thái

| Việc | Trạng thái |
|---|---|
| Target SDK 36, minSdk 24, Capacitor 6 | Xong |
| Phiên bản hiện tại | `0.5.3` (versionCode 1). **[CHƯA]** đổi thành `1.0.0` / versionCode `100` trong `android/app/build.gradle` và `CONFIG.VERSION` (`www/js/game/app.js`) khi chốt phát hành |
| Bản RELEASE: ẩn Debug Menu, `window.__app`, IAP giả lập (cờ `build-flags.json` theo biến thể Gradle); `webContentsDebuggingEnabled` tắt | Xong, đã test headless (`scripts/ui-release.mjs`). **[CHƯA] build release thật trên máy** |
| R8 + shrinkResources + ProGuard rules (`OrientationBridge`, `BillingBridge`) | Đã bật. **[CHƯA] chưa biên dịch/chơi thử bản release** (cloud không có Android SDK) |
| Quyền manifest | `VIBRATE`, `com.android.vending.BILLING`. Không `INTERNET`, không `AD_ID`. Khai `appCategory="game"` để được miễn quy định bỏ qua khóa hướng màn hình trên máy lớn (Android 16) |
| Quảng cáo / theo dõi bên thứ 3 | Không có |
| Google Play Billing 8.3.0 | Code đã viết (`BillingBridge.java`, `billing.js`); luồng JS có test giả lập (`ui-billing.mjs`). **[CHƯA] Java chưa biên dịch, chưa mua thử trên máy thật** |
| Tỉ lệ rơi vật phẩm ngẫu nhiên | Không cần: không có rương/vòng quay ngẫu nhiên, mọi gói là nội dung cố định hoặc tự chọn hệ |
| Khóa tải lên `upload-keystore.jks` + `android/keystore.properties` | **[CHƯA]** tạo theo `RELEASE_CHECKLIST.md` mục 1–2. **Sao lưu 2 file ra 2 nơi** |
| Trang web: giới thiệu, `/privacy`, `/terms` (VI + EN) | Bản nháp HTML ở `store/legal/` (còn trống email, tên nhà phát triển, ngày). **[CHƯA]** host.  Đề xuất Firebase Hosting, site `elemental-merge-app` như các game khác |
| `app-ads.txt` | Không cần (không có quảng cáo) |
| Ảnh Store: `store/icon-512.png`, `store/feature-1024x500.png`, 7 ảnh chụp 1080×2160 có chú thích `store/screenshots/{vi-VN,en-US}/01–07.png` | Có nhưng CŨ (chụp từ bản 0.4, chưa có Lightning/Daily/Boss Rush). Nên chụp lại từ máy thật hoặc bản mới trước khi gửi |
| Chữ trang Store `store/listing/{vi-VN,en-US}/` (title, short, full, notes) | Xong, đã cập nhật cho 5 hệ/30 sinh vật, Daily, Boss Rush, Bestiary. Bản nháp để bạn duyệt |
| Cân bằng | Bot mô phỏng lần đầu qua ải: Easy 99% · Medium 62% · Hard 36%. Endless có "bức tường" boss ~wave 39/48 (nhiều khả năng do bot, chưa xác nhận bằng người). Cần người chơi thật xác nhận |
| UI/UX còn lại (hint Medium/Hard, cảnh báo Hard, nút merge nhanh, chữ nhỏ, Collection cho 6 quái đặc biệt) | **[CHƯA]** |

## 2. Sản phẩm cần tạo trên Play Console (Monetize → In-app products)

Mã sản phẩm phải đúng y hệt (`data/products.json`), **không sửa/xóa được sau khi tạo**. Loại "Tiêu hao" = ứng dụng gọi consume; "Mua 1 lần" = không tiêu hao.

| Mã sản phẩm | Tên | Giá | Loại |
|---|---|---|---|
| `gems_s` | Small Gem Pack (100 Gems) | 0,99 $ | Tiêu hao |
| `starter` | Starter Pack | 1,99 $ | Mua 1 lần |
| `piggy` | Piggy Bank | 4,99 $ | Tiêu hao |
| `card30` | 30-Day Monthly Card | 4,99 $ | Tiêu hao (cộng dồn tối đa 60 ngày) |
| `vip` | Permanent VIP | 9,99 $ | Mua 1 lần |
| `pass` | Elemental Pass | 9,99 $ | Mua 1 lần |
| `mastery` | Element Mastery | 19,99 $ | Tiêu hao |
| `whale_max` | Grandmaster Chest | 99,99 $ | Tiêu hao |

Gói `whale` (49,99 $) đã bỏ; `whale_max` (99,99 $) thay thế trong danh sách 8 SKU: cần tạo trên Play Console. Game sẽ lấy giá thật từ Google Play sau khi tích hợp Billing. Chỉ tạo được sản phẩm **sau khi** tải 1 AAB có quyền BILLING lên một track bất kỳ (Internal testing); AAB của bạn đã có quyền này.

## 3. Quảng cáo
Không dùng AdMob, UMP hay interstitial. Không cần App ID, mã đơn vị quảng cáo hay `app-ads.txt`. Khi tích hợp Play Billing, kiểm tra **merged manifest** (`android\app\build\intermediates\merged_manifests\release\...`) không có `com.google.android.gms.permission.AD_ID`; nếu có, thêm `<uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove"/>`.

## 4. Lệnh build
```
node scripts\sync-web.mjs
npx cap sync android
cd android
gradlew.bat --no-daemon bundleRelease
```
Kết quả: `android\app\build\outputs\bundle\release\app-release.aab` → chép ra `build\ElementalMerge-1.0.0-vc100.aab`.
Tệp `mapping.txt` (R8): `android\app\build\outputs\mapping\release\mapping.txt` — tải lên cùng bản phát hành.
Bản debug để thử: `gradlew.bat --no-daemon assembleDebug` → `app-debug.apk`. Chi tiết và cách tạo keystore: `RELEASE_CHECKLIST.md`.

## 5. Thông tin trang Store (bản nháp)

| Mục | Nội dung |
|---|---|
| Tên app (≤ 30) | **Elemental Merge: Alchemy Wars** (29 ký tự) |
| Mô tả ngắn EN (≤ 80) | Merge elemental creatures, counter your foes and win auto-battles. No ads! |
| Mô tả ngắn VI (≤ 80) | Ghép sinh vật nguyên tố, khắc chế kẻ địch, thắng trận tự động. Không quảng cáo! |
| Danh mục | Game → **Strategy** (phương án khác: Puzzle) |
| Website | **[CHƯA]** (xem mục 1) |
| Chính sách quyền riêng tư | **[CHƯA]** `https://<site>/privacy` |

Hình ảnh: icon 512×512 (`store/icon-512.png`), ảnh bìa 1024×500 (`store/feature-1024x500.png`), 7 ảnh chụp 1080×2160 (Chiến dịch, trận đánh, boss, khắc chế, nâng cấp, Collection, nhiệm vụ), ảnh gốc 1080×1920 và bản ngang 1920×1080 trong `store/raw/`. Nội dung chữ: `store/listing/{vi-VN,en-US}/`.

## 6. App content (Play Console → Policy and programs → App content) [NHÁP]

| Mục | Trả lời |
|---|---|
| Privacy policy | URL ở mục 5 |
| App access | All functionality is available without special access |
| Ads | **No, my app does not contain ads** |
| Target audience | **13–15, 16–17, 18+**. "Could unintentionally appeal to children?" → No |
| Advertising ID | **No** |
| Government / Financial / Health / News | No / No financial features / No / No |

**Data safety**

| Câu hỏi | Trả lời |
|---|---|
| Collect or share required user data? | **No** (game offline, không tài khoản, không máy chủ, không SDK phân tích). Dữ liệu lưu cục bộ trên máy. Giao dịch do Google Play xử lý |
| Way to request deletion? | Không áp dụng (người chơi xóa dữ liệu trong Settings → Delete data hoặc gỡ cài đặt) |
| Ghi chú | Đối chiếu lại khi tích hợp Billing: nếu sau này lưu hay gửi lịch sử mua ra ngoài máy thì đổi sang khai báo "Purchase history" |

**Content rating (IARC), category Game**

| Nhóm câu hỏi | Trả lời |
|---|---|
| Violence | **Yes: fantasy violence** (sinh vật pixel giao chiến, không máu, không người) |
| Blood / Fear / Sexuality / Language / Drugs | No |
| Gambling | No |
| Random items purchasable (loot box) | **No** (mọi gói là nội dung cố định hoặc tự chọn hệ). Kiểm tra lại nếu thêm rương ngẫu nhiên |
| Users interact / share location / unrestricted web | No |
| Digital purchases | **Yes** |

Dự kiến: PEGI 7 / ESRB Everyone 10+, nhãn "In-app purchases".

## 7. Các bước còn lại

| Bước | Việc | Ai |
|---|---|---|
| 1 | Build `assembleRelease` trên máy và chơi thử (R8, xoay màn hình, lưu/mở lại), gửi lỗi nếu có | Bạn → Claude |
| 2 | Google Play Billing 8: code xong; cần Actions biên dịch + test mua thật trên máy (license tester) | Claude + Bạn |
| 3 | Chỉnh cân bằng (Lửa/Nước, Medium/Hard) và UI/UX còn lại | Claude |
| 4 | Điền email/tên/ngày vào `store/legal/*.html` rồi host, dán URL vào Play Console | Bạn |
| 5 | Tạo keystore, đổi phiên bản 1.0.0 / vc100, build AAB đã ký | Bạn (Claude hướng dẫn) |
| 6 | Tạo app trên Play Console, tải AAB lên **Internal testing**, bật Play App Signing | Bạn |
| 7 | Tạo 8 sản phẩm ở mục 2, test mua thử bằng tài khoản license tester | Bạn |
| 8 | Dán nội dung Store (mục 5) và App content (mục 6), tải ảnh | Bạn (Claude soạn sẵn) |
| 9 | Thử nghiệm kín (kiểm tra yêu cầu hiện hành: tài khoản cá nhân mới có thể cần 12 người × 14 ngày) | Bạn + nhóm test |
| 10 | Gửi duyệt Production, phát hành theo tỉ lệ 20% → 100% | Bạn |
