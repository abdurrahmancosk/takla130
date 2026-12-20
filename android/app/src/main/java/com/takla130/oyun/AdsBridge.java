package com.takla130.oyun;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.ump.ConsentDebugSettings;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Reklamlar (Google AdMob) ve AB/Birleşik Krallık kullanıcıları için onay formu (Google UMP).
 * Yerleşim kuralları: banner yalnızca menü ekranlarında (sürüş sırasında asla), geçiş reklamı yalnızca
 * yarış sonrasında ve sıklık sınırıyla. Yerleşimin zamanlamasına JavaScript karar verir (js/ads.js).
 * JavaScript arayüzü "TaklaAds": setBanner(bool), showInterstitial(cb) -> bool, privacyRequired(), privacyOptions(), openPrivacyPolicy().
 */
public class AdsBridge {
    private final Activity act;
    private final WebView web;
    private final FrameLayout root;
    private final ConsentInformation consent;
    private final AtomicBoolean started = new AtomicBoolean(false);

    private AdView banner;
    private boolean bannerWanted;
    private boolean bannerLoaded;
    private volatile InterstitialAd inter;
    private boolean interLoading;
    private float bottomInset;            // gezinme çubuğu / çentik (dp)

    AdsBridge(Activity act, WebView web, FrameLayout root) {
        this.act = act;
        this.web = web;
        this.root = root;
        this.consent = UserMessagingPlatform.getConsentInformation(act);
    }

    /** Uygulama açılırken: önce onay bilgisini güncelle, gerekiyorsa formu göster, sonra reklamları başlat. */
    void start() {
        ConsentRequestParameters.Builder pb = new ConsentRequestParameters.Builder();
        if (BuildConfig.DEBUG) {
            // hata ayıklama derlemesinde formu AB'deymiş gibi dene
            pb.setConsentDebugSettings(new ConsentDebugSettings.Builder(act)
                    .setDebugGeography(ConsentDebugSettings.DebugGeography.DEBUG_GEOGRAPHY_EEA).build());
        }
        consent.requestConsentInfoUpdate(act, pb.build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(act, err -> {
                    initAds();
                    notifyJs();
                }),
                err -> initAds());
        // önceki açılıştan geçerli onay varsa beklemeden başla
        if (consent.canRequestAds()) initAds();
    }

    private void initAds() {
        if (!consent.canRequestAds() || started.getAndSet(true)) return;
        // oyuncak araba oyunu: genel kitleye uygun reklam içeriği
        MobileAds.setRequestConfiguration(new RequestConfiguration.Builder()
                .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_PG).build());
        new Thread(() -> {
            MobileAds.initialize(act, status -> act.runOnUiThread(() -> {
                loadInterstitial();
                if (bannerWanted) ensureBanner();
            }));
        }, "ads-init").start();
    }

    private void notifyJs() {
        act.runOnUiThread(() -> web.evaluateJavascript("window.onAdsState&&window.onAdsState()", null));
    }

    // ------------------------------------------------------------------ banner (menü ekranları)
    private void ensureBanner() {
        if (banner != null || !started.get()) return;
        DisplayMetrics dm = act.getResources().getDisplayMetrics();
        int widthDp = (int) Math.min(dm.widthPixels / dm.density, 468);
        banner = new AdView(act);
        banner.setAdUnitId(BuildConfig.ADMOB_BANNER_ID);
        banner.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(act, widthDp));
        banner.setVisibility(View.GONE);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        lp.bottomMargin = (int) (bottomInset * dm.density);
        root.addView(banner, lp);
        banner.setAdListener(new AdListener() {
            @Override public void onAdLoaded() { bannerLoaded = true; applyBanner(); }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { bannerLoaded = false; applyBanner(); }
        });
        banner.loadAd(new AdRequest.Builder().build());
    }

    private void applyBanner() {
        if (banner == null) return;
        boolean vis = bannerWanted && bannerLoaded;
        banner.setVisibility(vis ? View.VISIBLE : View.GONE);
        if (vis) banner.resume(); else banner.pause();
        float h = vis ? banner.getAdSize().getHeight() + 4 : 0;      // dp = CSS px
        web.evaluateJavascript("window.setAdInset&&window.setAdInset(" + h + ")", null);
    }

    void setBottomInset(float dp) {
        bottomInset = dp;
        if (banner != null) {
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) banner.getLayoutParams();
            lp.bottomMargin = (int) (dp * act.getResources().getDisplayMetrics().density);
            banner.setLayoutParams(lp);
        }
    }

    @JavascriptInterface
    public void setBanner(boolean on) {
        act.runOnUiThread(() -> {
            bannerWanted = on;
            if (on) ensureBanner();
            applyBanner();
        });
    }

    // ------------------------------------------------------------------ geçiş reklamı (yarış sonrası)
    private void loadInterstitial() {
        if (inter != null || interLoading || !started.get()) return;
        interLoading = true;
        InterstitialAd.load(act, BuildConfig.ADMOB_INTERSTITIAL_ID, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(@NonNull InterstitialAd ad) { inter = ad; interLoading = false; }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError e) { inter = null; interLoading = false; }
        });
    }

    /** Hazırsa gösterir ve true döner; reklam kapanınca window[cb]() çağrılır. Hazır değilse false (oyun hemen devam eder). */
    @JavascriptInterface
    public boolean showInterstitial(String cb) {
        final String fn = cb == null ? "" : cb.replaceAll("[^A-Za-z0-9_]", "");
        if (inter == null) {
            act.runOnUiThread(this::loadInterstitial);
            return false;
        }
        act.runOnUiThread(() -> {
            InterstitialAd ad = inter;
            inter = null;
            if (ad == null) { callJs(fn); return; }
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override public void onAdDismissedFullScreenContent() { callJs(fn); loadInterstitial(); }
                @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError e) { callJs(fn); loadInterstitial(); }
            });
            ad.show(act);
        });
        return true;
    }

    private void callJs(String fn) {
        if (fn.isEmpty()) return;
        web.evaluateJavascript("window." + fn + "&&window." + fn + "()", null);
    }

    // ------------------------------------------------------------------ gizlilik
    @JavascriptInterface
    public boolean privacyRequired() {
        return consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    @JavascriptInterface
    public void privacyOptions() {
        act.runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(act, err -> { initAds(); notifyJs(); }));
    }

    @JavascriptInterface
    public void openPrivacyPolicy() {
        act.runOnUiThread(() -> {
            try {
                act.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.PRIVACY_URL)));
            } catch (Exception ignored) {
            }
        });
    }

    void onPause() { if (banner != null) banner.pause(); }

    void onResume() { if (banner != null && bannerWanted && bannerLoaded) banner.resume(); }

    void destroy() { if (banner != null) { banner.destroy(); banner = null; } }
}
