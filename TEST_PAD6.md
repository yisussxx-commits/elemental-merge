# Test Elemental Merge trên Xiaomi Pad 6 (16:10 và 16:9)

Xiaomi Pad 6 có màn 11", 2880×1800, tỉ lệ **16:10**. Cách test **16:9** trên cùng máy là đổi kích thước hiển thị bằng `adb shell wm size` (script `PAD_TEST.bat` tự làm). Hai tỉ lệ × hai hướng = 4 tổ hợp.

## 1. Chuẩn bị (một lần)
1. Trên Pad 6: Cài đặt → Giới thiệu máy → bấm vào **Phiên bản** 7 lần để bật chế độ nhà phát triển.
2. Cài đặt → Cài đặt bổ sung → Tùy chọn nhà phát triển, bật:
   - **Gỡ lỗi USB**
   - **Cài đặt qua USB** (hoặc "Install via USB") và **Gỡ lỗi USB (Cài đặt bảo mật)** nếu có. Xiaomi cần cái này để lệnh `settings put` hoạt động, và máy có thể đòi đăng nhập tài khoản Mi.
3. Cắm cáp USB vào PC, trên máy bấm **Cho phép** khi hiện hộp thoại gỡ lỗi.
4. Trên PC cần có `adb` (có sẵn trong `%LOCALAPPDATA%\Android\Sdk\platform-tools` nếu bạn đã cài Android Studio).
5. Build APK debug bằng `BUILD_WINDOWS.bat` (ra `build\ElementalMerge-debug.apk`).

## 2. Chạy test
Double-click **`PAD_TEST.bat`** (hoặc kéo file `.apk` khác thả lên nó). Script làm theo thứ tự:
1. Ghi thông tin máy (Android, HyperOS, kích thước, mật độ) vào `build\padtest\info.txt`.
2. Cài APK, rồi dừng để bạn **vào game → Settings → Orientation = Auto** (bước thủ công duy nhất; game mặc định khóa Portrait nên cần bước này để script xoay được).
3. Với mỗi tổ hợp **16:10 Portrait → 16:10 Landscape → 16:9 Portrait → 16:9 Landscape**: ép hướng, mở lại game, chụp màn hình Home, rồi chờ bạn vào một trận (Campaign → Stage 1 → mua quân → FIGHT). Khi đang đánh, nhấn phím bất kỳ ở cửa sổ script để chụp trận và đo khung hình.
4. Trả màn hình và hướng về bình thường, lưu `logcat` và bộ nhớ.

Kết quả nằm trong `build\padtest\`: các ảnh `*_1_home.png`, `*_2_play.png`, `*_gfxinfo.txt` (số khung hình giật), `logcat_errors.txt`, `meminfo.txt`.

**Nếu script dừng giữa chừng** và màn hình bị lệch kích thước, chạy: `adb shell wm size reset`, rồi `adb shell settings put system accelerometer_rotation 1`.

**Lưu ý:** khi đổi `wm size` sang 16:9, hình có thể bị kéo giãn trên mặt vật lý của máy, nhưng ảnh chụp bằng `screencap` vẫn là khung 16:9 đúng tỉ lệ. Ta test bố cục, không test độ đẹp của mặt panel.

## 3. Cách khác, không cần máy thật: máy ảo Android Studio
Device Manager → Create Device → **New Hardware Profile**:
- 16:9: Tablet, 1920×1080, 10", Landscape
- 16:10: Tablet, 2560×1600, 11", Landscape
Tạo bản Android 16 (API 36) để thấy đúng hành vi mới của hệ thống. Kéo APK vào cửa sổ máy ảo là cài được.

## 4. Cần để ý
| Mục | Đúng là |
|---|---|
| 16:10 Landscape | Game căn giữa, 2 dải đen đồng màu nhỏ ở trên và dưới, không bị cắt chữ |
| 16:10 Portrait | Hai dải bên rộng hơn (khung dọc 9:16 giữa màn hình), không méo |
| 16:9 Landscape | Gần như lấp đầy màn hình |
| Xoay giữa trận | Trận không reload, số wave và quân không đổi |
| Android 16 trên Pad 6 | Orientation Portrait/Landscape trong Settings vẫn hoạt động (manifest đã khai `appCategory="game"` để game được miễn quy định bỏ qua khóa hướng trên màn hình lớn) |
| 144 Hz | Tốc độ trận không nhanh hơn bình thường; `gfxinfo` không có nhiều khung giật |
| Back / cử chỉ vuốt | Back đóng hộp thoại, không thoát đột ngột |
| Thoát hẳn rồi mở lại | Tiến trình còn nguyên |
| Bản debug | Có Debug Menu trong Settings. **Bản release (`assembleRelease`) thì không có**: hãy test cả hai |

## 5. Gửi kết quả cho Claude
Phiên chat đang liên kết với thư mục dự án trên PC, nên chỉ cần để nguyên `build\padtest\` rồi nhắn "test xong". Nếu không đọc được, nén thư mục đó gửi lên chat.

## 6. Kiểm thử tự động đã có (chạy trên cloud, không cần máy)
`node scripts/ui-aspect.mjs` kiểm tra khung game căn giữa, nằm gọn và không lỗi ở 9 tỉ lệ (9:16, 5:8, 3:4, 9:20, 16:9, 16:10, 4:3, 20:9, 21:9). Test này không thay được test trên máy thật.
