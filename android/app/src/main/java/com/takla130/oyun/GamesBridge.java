package com.takla130.oyun;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.google.android.gms.common.images.ImageManager;
import com.google.android.gms.games.AnnotatedData;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.LeaderboardsClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;
import com.google.android.gms.games.leaderboard.LeaderboardScore;
import com.google.android.gms.games.leaderboard.LeaderboardScoreBuffer;
import com.google.android.gms.games.leaderboard.LeaderboardVariant;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.HashSet;
import java.util.Set;

/**
 * Google Play Oyun Hizmetleri: giriş ve sıralama tabloları.
 * Puanların hesabı ve dönem (gün / hafta / ay) mantığı JavaScript'tedir (js/score.js); burası yalnızca
 * puanı gönderir ve tabloları okur.
 * JavaScript arayüzü "TaklaGames":
 *   available() -> bool, signIn(), refresh(), submit(json {key: score}), load(key, reqId, force), playerScore(key, reqId), showAll()
 * Geri çağrılar: window.onGamesState({signedIn, name, id}), window.onGamesBoard(reqId, {rows, err}),
 *   window.onGamesMe(reqId, {raw, rank} | null), window.onGamesAvatar(uri, dataUrl)
 */
public class GamesBridge {
    private final Activity act;
    private final WebView web;
    private final boolean enabled;
    private volatile boolean signedIn = false;
    private volatile String playerName = "", playerId = "";
    private final Set<String> avatarsAsked = new HashSet<>();
    private ImageManager images;

    public GamesBridge(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        this.enabled = BuildConfig.PGS_ENABLED;
        if (enabled) {
            try { PlayGamesSdk.initialize(act); } catch (Throwable t) { /* SDK yoksa sıralama kapalı */ }
        }
    }

    private String lbId(String key) {
        switch (key) {
            case "day": return BuildConfig.LB_DAY;
            case "week": return BuildConfig.LB_WEEK;
            case "month": return BuildConfig.LB_MONTH;
            case "total": return BuildConfig.LB_TOTAL;
            default: return "";
        }
    }

    /** açılışta: oyuncu daha önce izin verdiyse Play Oyunlar kendiliğinden giriş yapar */
    public void start() {
        if (!enabled) return;
        act.runOnUiThread(() -> {
            try {
                GamesSignInClient c = PlayGames.getGamesSignInClient(act);
                c.isAuthenticated().addOnCompleteListener(t -> onAuth(t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated()));
            } catch (Throwable e) { onAuth(false); }
        });
    }

    private void onAuth(boolean ok) {
        signedIn = ok;
        if (!ok) { pushState(); return; }
        try {
            PlayGames.getPlayersClient(act).getCurrentPlayer().addOnCompleteListener(t -> {
                if (t.isSuccessful() && t.getResult() != null) {
                    playerName = t.getResult().getDisplayName();
                    playerId = t.getResult().getPlayerId();
                }
                pushState();
            });
        } catch (Throwable e) { pushState(); }
    }

    private void pushState() {
        try {
            JSONObject o = new JSONObject();
            o.put("available", enabled);
            o.put("signedIn", signedIn);
            o.put("name", playerName == null ? "" : playerName);
            o.put("id", playerId == null ? "" : playerId);
            js("window.onGamesState&&window.onGamesState(" + o + ")");
        } catch (Exception ignored) { }
    }

    @JavascriptInterface
    public boolean available() { return enabled; }

    @JavascriptInterface
    public void refresh() { if (enabled) start(); else pushState(); }

    @JavascriptInterface
    public void signIn() {
        if (!enabled) { pushState(); return; }
        act.runOnUiThread(() -> {
            try {
                PlayGames.getGamesSignInClient(act).signIn().addOnCompleteListener(t ->
                        onAuth(t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated()));
            } catch (Throwable e) { onAuth(false); }
        });
    }

    /** {"day": 3560000340, "week": ..., "month": ..., "total": 6200} — Play Oyunlar en iyisini tutar, çevrimdışıysa sonra gönderir */
    @JavascriptInterface
    public void submit(String json) {
        if (!enabled || !signedIn) return;
        act.runOnUiThread(() -> {
            try {
                JSONObject o = new JSONObject(json);
                LeaderboardsClient lc = PlayGames.getLeaderboardsClient(act);
                for (java.util.Iterator<String> it = o.keys(); it.hasNext(); ) {
                    String k = it.next(), id = lbId(k);
                    long v = o.optLong(k, 0);
                    if (!id.isEmpty() && v > 0) lc.submitScore(id, v);
                }
            } catch (Throwable ignored) { }
        });
    }

    /** tablonun ilk 25'i (tüm zamanlar, herkese açık); dönem süzmesini JavaScript yapar */
    @JavascriptInterface
    public void load(String key, String reqId, boolean force) {
        final String id = lbId(key);
        if (!enabled || !signedIn || id.isEmpty()) { board(reqId, null, signedIn ? "yok" : "giris"); return; }
        act.runOnUiThread(() -> {
            try {
                PlayGames.getLeaderboardsClient(act)
                        .loadTopScores(id, LeaderboardVariant.TIME_SPAN_ALL_TIME, LeaderboardVariant.COLLECTION_PUBLIC, 25, force)
                        .addOnCompleteListener(t -> {
                            if (!t.isSuccessful() || t.getResult() == null || t.getResult().get() == null) { board(reqId, null, "hata"); return; }
                            LeaderboardsClient.LeaderboardScores ls = t.getResult().get();
                            LeaderboardScoreBuffer buf = ls.getScores();
                            JSONArray rows = new JSONArray();
                            try {
                                for (LeaderboardScore s : buf) {
                                    JSONObject r = new JSONObject();
                                    r.put("rank", s.getRank());
                                    r.put("raw", s.getRawScore());
                                    r.put("name", s.getScoreHolderDisplayName());
                                    Uri u = s.getScoreHolderIconImageUri();
                                    r.put("icon", u == null ? "" : u.toString());
                                    String pid = s.getScoreHolder() != null ? s.getScoreHolder().getPlayerId() : "";
                                    r.put("me", pid != null && pid.equals(playerId));
                                    rows.put(r);
                                    if (u != null) avatar(u);
                                }
                            } catch (Exception ignored) {
                            } finally { buf.release(); ls.release(); }
                            board(reqId, rows, null);
                        });
            } catch (Throwable e) { board(reqId, null, "hata"); }
        });
    }

    /** oyuncunun bu tablodaki kendi puanı ve sırası */
    @JavascriptInterface
    public void playerScore(String key, String reqId) {
        final String id = lbId(key);
        if (!enabled || !signedIn || id.isEmpty()) { me(reqId, null); return; }
        act.runOnUiThread(() -> {
            try {
                PlayGames.getLeaderboardsClient(act)
                        .loadCurrentPlayerLeaderboardScore(id, LeaderboardVariant.TIME_SPAN_ALL_TIME, LeaderboardVariant.COLLECTION_PUBLIC)
                        .addOnCompleteListener(t -> {
                            AnnotatedData<LeaderboardScore> d = t.isSuccessful() ? t.getResult() : null;
                            LeaderboardScore s = d == null ? null : d.get();
                            if (s == null) { me(reqId, null); return; }
                            try {
                                JSONObject o = new JSONObject();
                                o.put("raw", s.getRawScore());
                                o.put("rank", s.getRank());
                                me(reqId, o);
                            } catch (Exception e) { me(reqId, null); }
                        });
            } catch (Throwable e) { me(reqId, null); }
        });
    }

    /** Play Oyunlar'ın kendi sıralama ekranı */
    @JavascriptInterface
    public void showAll() {
        if (!enabled || !signedIn) return;
        act.runOnUiThread(() -> {
            try {
                PlayGames.getLeaderboardsClient(act).getAllLeaderboardsIntent()
                        .addOnSuccessListener(i -> act.startActivityForResult(i, 9004));
            } catch (Throwable ignored) { }
        });
    }

    private void avatar(Uri u) {
        final String key = u.toString();
        synchronized (avatarsAsked) { if (!avatarsAsked.add(key)) return; }
        if (images == null) images = ImageManager.create(act);
        images.loadImage((uri, drawable, isRequested) -> {
            if (drawable == null) return;
            try {
                Bitmap b = toBitmap(drawable, 64);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                b.compress(Bitmap.CompressFormat.JPEG, 82, out);
                String data = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                js("window.onGamesAvatar&&window.onGamesAvatar(" + JSONObject.quote(key) + "," + JSONObject.quote(data) + ")");
            } catch (Exception ignored) { }
        }, u);
    }

    private static Bitmap toBitmap(Drawable d, int size) {
        if (d instanceof BitmapDrawable && ((BitmapDrawable) d).getBitmap() != null)
            return Bitmap.createScaledBitmap(((BitmapDrawable) d).getBitmap(), size, size, true);
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        d.setBounds(0, 0, size, size);
        d.draw(c);
        return b;
    }

    private void board(String reqId, JSONArray rows, String err) {
        try {
            JSONObject o = new JSONObject();
            o.put("rows", rows == null ? new JSONArray() : rows);
            if (err != null) o.put("err", err);
            js("window.onGamesBoard&&window.onGamesBoard(" + JSONObject.quote(reqId) + "," + o + ")");
        } catch (Exception ignored) { }
    }

    private void me(String reqId, JSONObject o) {
        js("window.onGamesMe&&window.onGamesMe(" + JSONObject.quote(reqId) + "," + (o == null ? "null" : o.toString()) + ")");
    }

    private void js(String code) {
        act.runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }
}
