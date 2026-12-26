package com.adshield.browser;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.ProgressBar;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends Activity {
    private static final String[][] TOGGLES = {
            {"enabled", "Ad blocking"}, {"youtube", "YouTube ads"}, {"popups", "Pop-up blocker"},
            {"hijack", "Click-hijack guard"}, {"cosmetic", "Page & player ads"},
            {"annoyances", "Cookie / newsletter walls"}, {"notices", "Pop-up notices"}};

    private SharedPreferences prefs;
    private AdBlocker blocker;
    private WebView web;
    private EditText urlBar;
    private Button shield;
    private ProgressBar progress;
    private FrameLayout root;
    private View customView;
    private WebChromeClient.CustomViewCallback customCb;
    private volatile String pageHost = "";
    private volatile boolean blockingReady = false;
    private int blocked, popups;
    private String prelude, ytCss;
    private final String[] scripts = new String[6];
    private JSONObject cosmeticData;
    private WebChromeClient chrome;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("adshield", MODE_PRIVATE);
        blocked = prefs.getInt("blocked", 0);
        popups = prefs.getInt("popups", 0);
        buildUi();
        // Heavy asset parsing off the UI thread; pages start loading after it is ready.
        new Thread(() -> {
            blocker = new AdBlocker(this);
            loadScripts();
            blockingReady = true;
            runOnUiThread(() -> {
                Uri data = getIntent() == null ? null : getIntent().getData();
                web.loadUrl(data != null ? data.toString() : "https://duckduckgo.com/");
            });
        }).start();
    }

    // ---------- UI ----------
    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private void buildUi() {
        root = new FrameLayout(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setBackgroundColor(Color.WHITE);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(6), dp(6), dp(6), dp(6));
        bar.setBackgroundColor(Color.parseColor("#F1F3F4"));

        Button back = new Button(this);
        back.setText("‹");
        back.setTextSize(22);
        back.setAllCaps(false);
        back.setMinWidth(dp(44)); back.setMinimumWidth(dp(44));
        back.setOnClickListener(v -> { if (web.canGoBack()) web.goBack(); });

        urlBar = new EditText(this);
        urlBar.setSingleLine(true);
        urlBar.setTextSize(14);
        urlBar.setHint("Search or type address");
        urlBar.setInputType(android.text.InputType.TYPE_TEXT_VARIATION_URI);
        urlBar.setImeOptions(EditorInfo.IME_ACTION_GO);
        urlBar.setSelectAllOnFocus(true);
        urlBar.setOnEditorActionListener((v, id, e) -> { go(urlBar.getText().toString()); return true; });

        shield = new Button(this);
        shield.setAllCaps(false);
        shield.setTextSize(13);
        shield.setTextColor(Color.parseColor("#1F6FEB"));
        shield.setOnClickListener(this::showMenu);
        updateShield();

        bar.addView(back, new LinearLayout.LayoutParams(dp(48), dp(44)));
        bar.addView(urlBar, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(shield, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);

        web = new WebView(this);
        setupWeb(web);

        col.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        col.addView(progress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));
        col.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
    }

    private void updateShield() {
        shield.setText("🛡 " + (blocked > 9999 ? (blocked / 1000) + "k" : String.valueOf(blocked)));
    }

    private void go(String in) {
        String s = in.trim();
        if (s.isEmpty()) return;
        String url;
        if (s.matches("(?i)^https?://.*")) url = s;
        else if (!s.contains(" ") && s.contains(".")) url = "https://" + s;
        else url = "https://duckduckgo.com/?q=" + Uri.encode(s);
        web.loadUrl(url);
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(urlBar.getWindowToken(), 0);
        web.requestFocus();
    }

    private void showMenu(View anchor) {
        PopupMenu m = new PopupMenu(this, anchor);
        String host = pageHost;
        m.getMenu().add(0, 100, 0, blocked + " requests blocked · " + popups + " pop-ups").setEnabled(false);
        for (int i = 0; i < TOGGLES.length; i++) {
            android.view.MenuItem it = m.getMenu().add(0, i, i + 1, TOGGLES[i][1]);
            it.setCheckable(true);
            it.setChecked(on(TOGGLES[i][0]));
        }
        if (!host.isEmpty()) {
            android.view.MenuItem p = m.getMenu().add(0, 101, 20, "Pause on " + host);
            p.setCheckable(true);
            p.setChecked(isPaused(host));
        }
        m.getMenu().add(0, 102, 21, "Reload");
        m.setOnMenuItemClickListener(it -> {
            int id = it.getItemId();
            if (id < TOGGLES.length) {
                prefs.edit().putBoolean(TOGGLES[id][0], !on(TOGGLES[id][0])).apply();
                web.reload();
            } else if (id == 101) {
                Set<String> s = new HashSet<>(prefs.getStringSet("paused", new HashSet<>()));
                if (!s.remove(host)) s.add(host);
                prefs.edit().putStringSet("paused", s).apply();
                web.reload();
            } else if (id == 102) web.reload();
            return true;
        });
        m.show();
    }

    private boolean on(String k) { return prefs.getBoolean(k, true); }
    private boolean isPaused(String host) {
        for (String h : prefs.getStringSet("paused", new HashSet<>())) if (host.equals(h) || host.endsWith("." + h)) return true;
        return false;
    }
    private boolean active() { return on("enabled") && !isPaused(pageHost); }

    // ---------- scripts ----------
    private String asset(String name) {
        try (InputStream in = getAssets().open(name)) {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384]; int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            return o.toString("UTF-8");
        } catch (Exception e) { return ""; }
    }

    private void loadScripts() {
        scripts[0] = asset("cosmetic.js");
        scripts[1] = asset("popup-guard.js");
        scripts[2] = asset("overlay-guard.js");
        scripts[3] = asset("player-ads.js");
        scripts[4] = asset("youtube-main.js");
        ytCss = asset("youtube.css");
        try { cosmeticData = new JSONObject(asset("cosmetic.json")); } catch (Exception e) { cosmeticData = new JSONObject(); }
        prelude = asset("prelude.js");
    }

    private String settingsJson() {
        JSONObject o = new JSONObject();
        try {
            for (String[] t : TOGGLES) o.put(t[0], on(t[0]));
            o.put("trackers", on("enabled")); o.put("notifs", true); o.put("cleanlinks", true);
        } catch (Exception ignored) { }
        return o.toString();
    }

    private String pausedJson() {
        JSONArray a = new JSONArray();
        for (String h : prefs.getStringSet("paused", new HashSet<>())) a.put(h);
        return a.toString();
    }

    private void inject(WebView v, String url) {
        if (!blockingReady || url == null || !url.startsWith("http")) return;
        String host = AdBlocker.hostOf(url);
        if (!on("enabled") || isPaused(host.startsWith("www.") ? host.substring(4) : host)) return;
        String head = "window.__ADSHIELD_SETTINGS=" + settingsJson() + ";window.__ADSHIELD_PAUSED=" + pausedJson() + ";";
        run(v, head + prelude);
        for (int i = 0; i < 4; i++) run(v, scripts[i]);
        if (host.equals("youtube.com") || host.endsWith(".youtube.com") || host.equals("youtube-nocookie.com") || host.endsWith(".youtube-nocookie.com")) {
            run(v, "(function(){if(document.getElementById('adshield-yt-css'))return;var s=document.createElement('style');s.id='adshield-yt-css';s.textContent="
                    + JSONObject.quote(ytCss) + ";(document.head||document.documentElement).appendChild(s);})();");
            run(v, scripts[4]);
        }
    }

    private void run(WebView v, String js) {
        if (js == null || js.isEmpty()) return;
        v.evaluateJavascript("(function(){try{" + js + "\n}catch(e){}})();", null);
    }

    // ---------- bridge (called from page JS) ----------
    private class Bridge {
        @JavascriptInterface public String cosmetics(String host) {
            try {
                host = host.toLowerCase(Locale.ROOT);
                Set<String> out = new HashSet<>(), unhide = new HashSet<>();
                JSONObject h = cosmeticData.optJSONObject("h"), u = cosmeticData.optJSONObject("u");
                String[] parts = host.split("\\.");
                for (int i = 0; i < parts.length - 1; i++) {
                    StringBuilder k = new StringBuilder();
                    for (int j = i; j < parts.length; j++) { if (k.length() > 0) k.append('.'); k.append(parts[j]); }
                    if (h != null) addAll(out, h.optJSONArray(k.toString()));
                    if (u != null) addAll(unhide, u.optJSONArray(k.toString()));
                }
                JSONArray x = cosmeticData.optJSONArray("x");
                if (x != null) for (int i = 0; i < x.length(); i++) {
                    JSONArray e = x.getJSONArray(i);
                    boolean skip = false;
                    JSONArray ex = e.getJSONArray(1);
                    for (int j = 0; j < ex.length(); j++) { String d = ex.getString(j); if (host.equals(d) || host.endsWith("." + d)) skip = true; }
                    if (!skip) out.add(e.getString(0));
                }
                out.removeAll(unhide);
                return new JSONArray(out).toString();
            } catch (Exception e) { return "[]"; }
        }
        private void addAll(Set<String> s, JSONArray a) throws Exception {
            if (a != null) for (int i = 0; i < a.length(); i++) s.add(a.getString(i));
        }
        @JavascriptInterface public void inc(String kind) { count(kind); }
        @JavascriptInterface public void popup() { count("popups"); }
    }

    private void count(String kind) {
        runOnUiThread(() -> {
            if ("popups".equals(kind)) popups++;
            blocked++;
            updateShield();
        });
    }

    // ---------- WebView ----------
    private void setupWeb(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, false);
        w.addJavascriptInterface(new Bridge(), "AdShieldBridge");

        w.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (!blockingReady || r.isForMainFrame() || !active()) return null;
                String url = r.getUrl().toString();
                if (!url.startsWith("http")) return null;
                if (!blocker.shouldBlock(url, pageHost)) return null;
                count("total");
                return stub(url);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                String sch = r.getUrl().getScheme() == null ? "" : r.getUrl().getScheme();
                if (sch.equals("http") || sch.equals("https")) {
                    if (blockingReady && active() && !r.hasGesture() && blocker.shouldBlock(u, pageHost) && r.isRedirect() == false) { count("popups"); return true; }
                    return false;
                }
                if (r.hasGesture() && (sch.equals("mailto") || sch.equals("tel"))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) { }
                }
                return true; // intent:, market:, custom schemes from ads are dropped
            }

            @Override public void onPageStarted(WebView v, String url, Bitmap f) {
                String h = AdBlocker.hostOf(url);
                pageHost = h;
                urlBar.setText(url);
                inject(v, url);
            }

            @Override public void onPageCommitVisible(WebView v, String url) { inject(v, url); }
            @Override public void onPageFinished(WebView v, String url) { progress.setProgress(0); inject(v, url); }
        });

        chrome = new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int p) { progress.setProgress(p == 100 ? 0 : p); }

            @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, Message msg) {
                if (!gesture) { count("popups"); return false; }
                WebView tmp = new WebView(MainActivity.this);
                tmp.getSettings().setJavaScriptEnabled(false);
                tmp.setWebViewClient(new WebViewClient() {
                    boolean done;
                    private void handle(WebView t, String u) {
                        if (done || u == null || u.equals("about:blank")) return;
                        done = true;
                        if (blockingReady && active() && blocker.shouldBlock(u, pageHost)) count("popups");
                        else web.loadUrl(u);
                        t.stopLoading();
                        t.destroy();
                    }
                    @Override public boolean shouldOverrideUrlLoading(WebView t, WebResourceRequest r) { handle(t, r.getUrl().toString()); return true; }
                    @Override public void onPageStarted(WebView t, String u, Bitmap f) { handle(t, u); }
                });
                ((WebView.WebViewTransport) msg.obj).setWebView(tmp);
                msg.sendToTarget();
                return true;
            }

            @Override public void onShowCustomView(View view, CustomViewCallback cb) {
                if (customView != null) { cb.onCustomViewHidden(); return; }
                customView = view; customCb = cb;
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }

            @Override public void onHideCustomView() {
                if (customView == null) return;
                root.removeView(customView);
                customView = null;
                if (customCb != null) customCb.onCustomViewHidden();
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            }
        };
        w.setWebChromeClient(chrome);
    }

    /** Blocked request: empty body, or a harmless stand-in script so pages that wait for ad libraries keep working. */
    private WebResourceResponse stub(String url) {
        String l = url.toLowerCase(Locale.ROOT);
        String res = null;
        if (l.contains("/ima3.js") || l.contains("/ima3_dai.js")) res = "google-ima.js";
        else if (l.contains("/gpt.js") || l.contains("pubads_impl")) res = "gpt.js";
        else if (l.contains("adsbygoogle.js")) res = "adsbygoogle.js";
        else if (l.contains("apstag.js")) res = "apstag.js";
        else if (l.contains("fuckadblock") || l.contains("blockadblock")) res = "fuckadblock.js";
        try {
            if (res != null) return new WebResourceResponse("text/javascript", "utf-8", getAssets().open("res/" + res));
        } catch (Exception ignored) { }
        String path = l.split("[?#]")[0];
        String mime = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : "text/plain";
        return new WebResourceResponse(mime, "utf-8", new ByteArrayInputStream(new byte[0]));
    }

    @Override public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_BACK) {
            if (customView != null) { chrome.onHideCustomView(); return true; }
            if (web.canGoBack()) { web.goBack(); return true; }
        }
        return super.onKeyDown(code, e);
    }

    @Override protected void onPause() {
        super.onPause();
        prefs.edit().putInt("blocked", blocked).putInt("popups", popups).apply();
        web.onPause();
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); }
}
