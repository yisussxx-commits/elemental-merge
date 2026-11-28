package com.elementalmerge.game;

import android.app.Activity;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Cầu nối Google Play Billing (Billing Library 8) cho game HTML5. Chỉ dùng cho 8 sản phẩm "một lần" (INAPP); không có subscription.
 * JS gọi window.EMBilling.init/buy/finish/restore; kết quả trả về qua window.__emBilling(event) (xem www/js/game/billing.js).
 * Quy tắc an toàn: Java KHÔNG tự consume/acknowledge. JS cộng quà và lưu token trước, rồi mới gọi finish(token, consume),
 * nên nếu app chết giữa chừng thì lần mở sau (restore) vẫn nhận được quà đúng một lần.
 */
public class BillingBridge implements PurchasesUpdatedListener {

    private final Activity activity;
    private final WebView web;
    private final BillingClient client;
    private final List<String> ids = new ArrayList<>();
    private final Map<String, ProductDetails> details = new HashMap<>();
    private final Map<String, Purchase> purchases = new HashMap<>();

    public BillingBridge(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        this.client = BillingClient.newBuilder(activity)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
    }

    // ------------------------------------------------------------------ JS -> Java

    /** idsJson: ["gems_s","starter",...]. Kết nối, nạp giá và hỏi các giao dịch chưa xử lý (khôi phục). */
    @JavascriptInterface
    public void init(final String idsJson) {
        try {
            JSONArray a = new JSONArray(idsJson);
            ids.clear();
            for (int i = 0; i < a.length(); i++) ids.add(a.getString(i));
        } catch (JSONException e) {
            emitError("bad_ids", "Invalid product list");
            return;
        }
        withClient(new Runnable() {
            @Override public void run() { loadProducts(); queryOwned(); }
        });
    }

    @JavascriptInterface
    public void buy(final String productId) {
        withClient(new Runnable() {
            @Override public void run() { launch(productId); }
        });
    }

    /** consume=true: sản phẩm tiêu hao (mua lại được). false: sản phẩm mua một lần => acknowledge. */
    @JavascriptInterface
    public void finish(final String token, final boolean consume) {
        withClient(new Runnable() {
            @Override public void run() { doFinish(token, consume); }
        });
    }

    @JavascriptInterface
    public void restore() {
        withClient(new Runnable() {
            @Override public void run() { queryOwned(); }
        });
    }

    // ------------------------------------------------------------------ kết nối

    private void withClient(final Runnable r) {
        if (client.isReady()) { r.run(); return; }
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) r.run();
                else emitUnavailable(result);
            }
            @Override public void onBillingServiceDisconnected() {
                // kết nối lại ở lần gọi kế tiếp (withClient)
            }
        });
    }

    // ------------------------------------------------------------------ nạp sản phẩm, giao dịch đang có

    private void loadProducts() {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        for (String id : ids) {
            list.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build());
        }
        if (list.isEmpty()) return;
        client.queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(list).build(),
                (result, queryResult) -> {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) { emitError("query_products", result.getDebugMessage()); return; }
                    JSONObject prices = new JSONObject();
                    for (ProductDetails d : queryResult.getProductDetailsList()) {
                        details.put(d.getProductId(), d);
                        ProductDetails.OneTimePurchaseOfferDetails o = d.getOneTimePurchaseOfferDetails();
                        if (o != null) put(prices, d.getProductId(), o.getFormattedPrice());
                    }
                    JSONObject ev = ev("ready");
                    put(ev, "prices", prices);
                    emit(ev);
                });
    }

    private void queryOwned() {
        client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, list) -> {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) { emitError("query_purchases", result.getDebugMessage()); return; }
                    for (Purchase p : list) handlePurchase(p);
                });
    }

    // ------------------------------------------------------------------ mua

    private void launch(String productId) {
        ProductDetails d = details.get(productId);
        if (d == null) { emitError("not_loaded", "Product not available: " + productId); return; }
        BillingFlowParams.ProductDetailsParams pdp = BillingFlowParams.ProductDetailsParams.newBuilder()
                .setProductDetails(d)
                .build();
        BillingFlowParams flow = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(pdp))
                .build();
        BillingResult r = client.launchBillingFlow(activity, flow);
        if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) emitError("launch_" + r.getResponseCode(), r.getDebugMessage());
    }

    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> list) {
        int code = result.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && list != null) {
            for (Purchase p : list) handlePurchase(p);
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            emit(ev("cancel"));
        } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            queryOwned();            // đã sở hữu: khôi phục lại để JS cộng quà (nếu chưa) rồi acknowledge/consume
            emitError("already_owned", result.getDebugMessage());
        } else {
            emitError("purchase_" + code, result.getDebugMessage());
        }
    }

    private void handlePurchase(Purchase p) {
        int state = p.getPurchaseState();
        if (state == Purchase.PurchaseState.PURCHASED) {
            purchases.put(p.getPurchaseToken(), p);
            JSONObject ev = ev("purchase");
            put(ev, "token", p.getPurchaseToken());
            put(ev, "orderId", p.getOrderId());
            put(ev, "acknowledged", p.isAcknowledged());
            JSONArray products = new JSONArray();
            for (String id : p.getProducts()) products.put(id);
            put(ev, "products", products);
            emit(ev);
        } else if (state == Purchase.PurchaseState.PENDING) {
            JSONObject ev = ev("pending");
            JSONArray products = new JSONArray();
            for (String id : p.getProducts()) products.put(id);
            put(ev, "products", products);
            emit(ev);
        }
    }

    private void doFinish(final String token, boolean consume) {
        if (consume) {
            client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(),
                    (result, t) -> emitFinished(token, result));
        } else {
            Purchase p = purchases.get(token);
            if (p != null && p.isAcknowledged()) {
                JSONObject ev = ev("finished");
                put(ev, "token", token);
                put(ev, "ok", true);
                emit(ev);
                return;
            }
            client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build(),
                    result -> emitFinished(token, result));
        }
    }

    // ------------------------------------------------------------------ Java -> JS

    private void emitFinished(String token, BillingResult result) {
        JSONObject ev = ev("finished");
        put(ev, "token", token);
        put(ev, "ok", result.getResponseCode() == BillingClient.BillingResponseCode.OK);
        emit(ev);
    }

    private void emitUnavailable(BillingResult result) {
        JSONObject ev = ev("unavailable");
        put(ev, "code", result.getResponseCode());
        put(ev, "message", result.getDebugMessage());
        emit(ev);
    }

    private void emitError(String code, String message) {
        JSONObject ev = ev("error");
        put(ev, "code", code);
        put(ev, "message", message == null ? "" : message);
        emit(ev);
    }

    private static JSONObject ev(String type) {
        JSONObject o = new JSONObject();
        put(o, "type", type);
        return o;
    }

    private static void put(JSONObject o, String key, Object value) {
        try { o.put(key, value); } catch (JSONException ignored) { /* khóa hợp lệ, không xảy ra */ }
    }

    private void emit(final JSONObject ev) {
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                web.evaluateJavascript("window.__emBilling && window.__emBilling(" + ev.toString() + ")", null);
            }
        });
    }
}
