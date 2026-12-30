package pl.degenerat.viewer;

import android.os.Bundle;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import androidx.webkit.WebViewCompat;
import java.io.ByteArrayInputStream;
import java.util.Collections;
import java.nio.charset.StandardCharsets;

/** Separate local test page. This activity and all fixtures are excluded from release. */
public final class PreviewActivity extends ViewerActivity {
    private WebView testBrowser;
    @Override public void onBackPressed() {
        testBrowser.evaluateJavascript("window.degeneratBack?.() === true", result -> {
            if (!"true".equals(result)) finish();
        });
    }
    private static final String ORIGIN = "https://viewer.invalid";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WebView browser = new WebView(this);
        root.addView(browser);
        bindViewer(browser, ORIGIN);
        testBrowser = browser;
        browser.getSettings().setJavaScriptEnabled(true);
        browser.getSettings().setDomStorageEnabled(true);
        browser.getSettings().setMediaPlaybackRequiresUserGesture(false);
        android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(browser, true);
        browser.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                if (message.sourceId().startsWith(ORIGIN) || message.message().startsWith("TEST:")) {
                    Log.i("ViewerTest", message.lineNumber() + " " + message.message());
                }
                return true;
            }
        });
        try {
            String html = ViewerScript.read(getAssets(), "fixture.html");
            String test = ViewerScript.read(getAssets(), "fixture.js");
            for (String size : new String[]{"1080","720"}) {
                try (java.io.InputStream stream = getAssets().open("test" + size + ".mp4")) {
                    byte[] data = new byte[stream.available()];
                    new java.io.DataInputStream(stream).readFully(data);
                    test = test.replace("VIDEO_" + size, "data:video/mp4;base64," +
                            android.util.Base64.encodeToString(data, android.util.Base64.NO_WRAP));
                }
            }
            String shim = ViewerScript.read(getAssets(), "socket.js");
            boolean auto = getIntent().getBooleanExtra("test", false);
            boolean movie = getIntent().getBooleanExtra("movie", false);
            String provider = getIntent().getStringExtra("provider");
            if ("youtube".equals(provider) || "streamable".equals(provider)) {
                html += "<script src='https://cdn.jsdelivr.net/npm/react-player@2.16.0/dist/ReactPlayer.standalone.js'></script>";
                test = "const provider='" + provider + "';\n" + ViewerScript.read(getAssets(), "providers.js");
                WebViewCompat.addDocumentStartJavaScript(browser, ViewerScript.read(getAssets(), "media-probe.js"),
                    new java.util.HashSet<>(java.util.Arrays.asList("https://www.youtube.com","https://streamable.com","https://www.youtube-nocookie.com")));
            }
            String twitch = getIntent().getStringExtra("twitch");
            if (twitch != null && twitch.matches("[a-zA-Z0-9_]{1,25}")) {
                test = test.replace("kick.com/demonzz1", "twitch.tv/" + twitch);
            }
            WebViewCompat.addDocumentStartJavaScript(browser, ViewerScript.camera(getAssets(), ORIGIN)
                    + "\n" + ViewerScript.read(getAssets(), "twitch-test.js"),
                    new java.util.HashSet<>(java.util.Arrays.asList(ViewerScript.TWITCH_PLAYER, ViewerScript.KICK_PLAYER)));
            WebViewCompat.addDocumentStartJavaScript(browser, shim + "\n" + ViewerScript.make(this),
                    Collections.singleton(ORIGIN));
            String checkKick = auto ? ViewerScript.read(getAssets(), "kick-test.js") : "";
            WebViewCompat.addDocumentStartJavaScript(browser, ViewerScript.kick(getAssets(), ORIGIN) + "\n" + checkKick,
                    Collections.singleton(ViewerScript.KICK_CHAT));
            byte[] page = (html + "<script>const runTests=" + auto + ",showMovie=" + movie + ";\n" + test + "</script>")
                    .getBytes(StandardCharsets.UTF_8);
            browser.setWebViewClient(new ViewerClient(ORIGIN) {
                @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    if ((ORIGIN + "/").equals(request.getUrl().toString()))
                        return new WebResourceResponse("text/html", "UTF-8", new ByteArrayInputStream(page));
                    return super.shouldInterceptRequest(view, request);
                }
            });
            browser.loadUrl(ORIGIN + "/");
        } catch (Exception e) { throw new RuntimeException(e); }
    }
}
