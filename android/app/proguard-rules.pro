# R8/ProGuard cho bản release.
# Dữ liệu game (save, JSON) nằm hoàn toàn trong JavaScript/WebView (localStorage), không phải lớp Java,
# nên R8 không làm hỏng serialization. Chỉ cần giữ những gì WebView gọi bằng tên.

# Cầu nối JS -> Java (window.EMNative.setOrientation): R8 sẽ đổi tên/xóa phương thức nếu không giữ.
-keepattributes JavascriptInterface, *Annotation*, Signature, InnerClasses, EnclosingMethod
-keep class com.elementalmerge.game.MainActivity$OrientationBridge { *; }
-keep class com.elementalmerge.game.BillingBridge { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Giữ số dòng để đọc báo lỗi crash trên Play Console (cùng tệp mapping.txt do R8 sinh ra).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Capacitor và plugin tự mang quy tắc consumer (capacitor-android/proguard-rules.pro).
