package com.elementalmerge.game;

import android.content.pm.ActivityInfo;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * Elemental Merge: mặc định dọc, toàn màn hình (immersive); người chơi có thể chọn Ngang/Tự động trong Cài đặt (cầu nối EMNative). Chỉ chừa lề cho tai thỏ/camera đục lỗ.
 * Không có SDK quảng cáo hay phân tích nào trong dự án này.
 */
public class MainActivity extends BridgeActivity {

    private BillingBridge billing;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        View root = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
            v.setPadding(cutout.left, cutout.top, cutout.right, cutout.bottom);
            return insets;
        });

        hideSystemBars();
        try {
            getBridge().getWebView().addJavascriptInterface(new OrientationBridge(), "EMNative");
        } catch (Exception ignored) {
            // không có cầu nối: web vẫn tự đổi bố cục theo kích thước cửa sổ
        }
        try {
            billing = new BillingBridge(this, getBridge().getWebView());
            getBridge().getWebView().addJavascriptInterface(billing, "EMBilling");
        } catch (Exception ignored) {
            // không có Billing: JS thấy window.EMBilling undefined => cửa hàng báo "không khả dụng"
        }
    }

    /** JS gọi window.EMNative.setOrientation('portrait' | 'landscape' | 'auto'). configChanges trong manifest nên xoay không tạo lại Activity → trận đang đánh không bị nạp lại. */
    private class OrientationBridge {
        @JavascriptInterface
        public void setOrientation(final String mode) {
            runOnUiThread(() -> {
                int o = "landscape".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                        : "auto".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER
                        : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                setRequestedOrientation(o);
            });
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
}
