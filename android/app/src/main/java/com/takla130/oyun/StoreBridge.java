package com.takla130.oyun;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;

import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * Google Play kolaylıkları (Play dışından kurulan APK'da sessizce hiçbir şey yapmaz):
 *  - uygulama içi değerlendirme penceresi (JavaScript "TaklaStore".review(); ne zaman isteneceği js/store.js'te)
 *  - esnek güncelleme: yeni sürüm arka planda iner, oyuncu oyundan çıkınca kurulur
 */
public class StoreBridge {
    private static final int REQ_UPDATE = 9005;
    private static final int MIN_STALE_DAYS = 2;      // yeni sürüm çıkar çıkmaz değil, birkaç gün sonra sor
    private final Activity act;
    private AppUpdateManager updates;

    public StoreBridge(Activity act) { this.act = act; }

    public void start() {
        try {
            updates = AppUpdateManagerFactory.create(act);
            updates.getAppUpdateInfo().addOnSuccessListener(i -> {
                Integer days = i.clientVersionStalenessDays();
                if (act.isFinishing() || i.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE
                        || days == null || days < MIN_STALE_DAYS || !i.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) return;
                try { updates.startUpdateFlowForResult(i, act, AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(), REQ_UPDATE); } catch (Exception ignored) { }
            });
        } catch (Throwable ignored) { updates = null; }
    }

    /** oyun arka plana geçti: inmiş güncelleme varsa oyuncuyu bölmeden kur */
    public void onStop() {
        if (updates == null) return;
        try {
            updates.getAppUpdateInfo().addOnSuccessListener(i -> { if (i.installStatus() == InstallStatus.DOWNLOADED) updates.completeUpdate(); });
        } catch (Throwable ignored) { }
    }

    @JavascriptInterface
    public void review() {
        act.runOnUiThread(() -> {
            try {
                ReviewManager m = ReviewManagerFactory.create(act);
                m.requestReviewFlow().addOnCompleteListener(t -> { if (t.isSuccessful() && !act.isFinishing()) m.launchReviewFlow(act, t.getResult()); });
            } catch (Throwable ignored) { }
        });
    }

    /** çok eski WebView'da oyun açılamazsa: Play'deki WebView sayfası */
    @JavascriptInterface
    public void updateWebView() {
        act.runOnUiThread(() -> {
            try { act.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview"))); } catch (Exception ignored) { }
        });
    }
}
