package pl.degenerat.viewer;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends ViewerActivity {
    private static final String SITE = "https://degenerat.pl";
    private WebView web;
    private View overlay, fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private boolean failed;
    private final Runnable timeout = () -> {
        if (overlay != null && !failed) error("Serwis nie odpowiada. Sprawdź połączenie z internetem.");
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        createBrowser();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createBrowser() {
        web = new WebView(this);
        web.setBackgroundColor(surface());
        web.setKeepScreenOn(true);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        bindViewer(web, SITE);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        root.addView(web);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreen != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                fullscreen = view;
                fullscreenCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                customVideo(true);
            }
            @Override public void onHideCustomView() { exitVideo(); }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!req.isForMainFrame()) return !"https".equals(u.getScheme()) && !"about".equals(u.getScheme());
                if (SITE.equals(u.getScheme() + "://" + u.getAuthority()) && "/".equals(u.getPath())) return false;
                if ("https".equals(u.getScheme()) && req.hasGesture()) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
                    catch (android.content.ActivityNotFoundException ignored) { }
                }
                return true;
            }
            @Override public void onPageStarted(WebView w, String url, android.graphics.Bitmap icon) {
                resetViewer();
            }
            @Override public void onPageCommitVisible(WebView w, String url) {
                if (!failed) dismissOverlay();
            }
            @Override public void onReceivedError(WebView w, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) error("Nie udało się połączyć z degenerat.pl. Sprawdź dostęp do internetu.");
            }
            @Override public void onReceivedHttpError(WebView w, WebResourceRequest req, WebResourceResponse r) {
                if (req.isForMainFrame() && r.getStatusCode() >= 500) error("Serwis jest chwilowo niedostępny.");
            }
            @Override public boolean onRenderProcessGone(WebView w, android.webkit.RenderProcessGoneDetail d) {
                exitVideo();
                resetViewer();
                root.removeView(w);
                w.destroy();
                web = null;
                error("Odtwarzacz przestał odpowiadać.");
                return true;
            }
        });
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(web, ViewerScript.make(this), Collections.singleton(SITE));
                WebViewCompat.addDocumentStartJavaScript(web, ViewerScript.camera(getAssets(), SITE),
                        new java.util.HashSet<>(java.util.Arrays.asList(ViewerScript.TWITCH_PLAYER, ViewerScript.KICK_PLAYER)));
                WebViewCompat.addDocumentStartJavaScript(web, ViewerScript.kick(getAssets(), SITE),
                        Collections.singleton(ViewerScript.KICK_CHAT));
            } else {
                error("Zaktualizuj Android System WebView lub Chrome w Sklepie Play i otwórz aplikację ponownie.");
                return;
            }
        } catch (IOException e) {
            error("Brakuje plików aplikacji. Zainstaluj ją ponownie.");
            return;
        }
        load();
    }

    private void load() {
        failed = false;
        dismissOverlay();
        LinearLayout box = panel();
        box.addView(new ProgressBar(this));
        root.postDelayed(timeout, 30000);
        web.loadUrl(SITE + "/");
    }

    private void dismissOverlay() {
        root.removeCallbacks(timeout);
        if (overlay != null) root.removeView(overlay);
        overlay = null;
    }

    private LinearLayout panel() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(48, 36, 48, 36);
        box.setBackgroundColor(surface());
        root.addView(box, new FrameLayout.LayoutParams(-1, -1));
        overlay = box;
        return box;
    }

    private void error(String message) {
        resetViewer();
        failed = true;
        dismissOverlay();
        LinearLayout box = panel();
        TextView info = new TextView(this);
        info.setText(message);
        info.setGravity(Gravity.CENTER);
        info.setTextSize(17);
        info.setTextColor(Color.valueOf(surface()).luminance() > .5f ? 0xff1d192b : Color.WHITE);
        info.setPadding(0, 0, 0, 36);
        box.addView(info);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setTextColor(0xff29164c);
        retry.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xffd0bcff));
        retry.setOnClickListener(v -> {
            dismissOverlay();
            if (web != null) {
                root.removeView(web);
                web.destroy();
            }
            createBrowser();
        });
        box.addView(retry, ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private void exitVideo() {
        if (fullscreen == null) return;
        root.removeView(fullscreen);
        fullscreen = null;
        customVideo(false);
        fullscreenCallback.onCustomViewHidden();
        fullscreenCallback = null;
    }

    @Override public void onBackPressed() {
        if (fullscreen != null) exitVideo();
        else if (web == null || failed) finish();
        else web.evaluateJavascript("window.degeneratBack?.() === true", result -> {
            if (!"true".equals(result)) finish();
        });
    }

    @Override protected void onStop() {
        if (web != null) {
            web.evaluateJavascript("window.degeneratVisible?.(false)", null);
            web.onPause();
        }
        super.onStop();
    }

    @Override protected void onStart() {
        super.onStart();
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.degeneratVisible?.(true)", null);
        }
    }

    @Override protected void onDestroy() {
        root.removeCallbacks(timeout);
        exitVideo();
        if (web != null) {
            root.removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
