package pl.degenerat.viewer;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.LruCache;
import android.util.Rational;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Window policy shared by the real viewer and the local playback tests. */
@SuppressWarnings("deprecation")
public abstract class ViewerActivity extends Activity {
    protected FrameLayout root;
    private JavaScriptReplyProxy page;
    private boolean inRoom, customVideo;
    private boolean possibleTap;
    private float downX, downY;
    private int touchSlop;
    private int cutLeft, cutTop, cutRight, cutBottom;
    private String previous;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        touchSlop = ViewConfiguration.get(this).getScaledTouchSlop();
        root = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets cut = insets.getInsets(WindowInsets.Type.displayCutout());
                cutLeft = cut.left;
                cutRight = cut.right;
                cutTop = cut.top;
                cutBottom = cut.bottom;
                // Transient system bars overlay the movie. Only the keyboard may resize it.
                view.setPadding(0, 0, 0, insets.getInsets(WindowInsets.Type.ime()).bottom);
                publish();
                return WindowInsets.CONSUMED;
            });
        } else if (Build.VERSION.SDK_INT >= 28) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.view.DisplayCutout cut = insets.getDisplayCutout();
                cutTop = cut == null ? 0 : cut.getSafeInsetTop();
                publish();
                return insets;
            });
        }
        setContentView(root);
        applyWindow();
    }

    private final LruCache<String, ChatPreview> previews = new LruCache<>(6 * 1024 * 1024) {
        @Override protected int sizeOf(String key, ChatPreview value) { return value.bytes.length; }
    };

    private void openBrowser(Uri uri) {
        if (uri.getHost() == null || uri.getUserInfo() != null) return;
        Intent link = new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
        // Resolve a generic address first so verified app links also go to the browser.
        Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.invalid/"))
                .addCategory(Intent.CATEGORY_BROWSABLE);
        ResolveInfo browser = getPackageManager().resolveActivity(probe, PackageManager.MATCH_DEFAULT_ONLY);
        if (browser != null && browser.activityInfo != null && !"android".equals(browser.activityInfo.packageName)) {
            link.setPackage(browser.activityInfo.packageName);
        }
        try { startActivity(link); }
        catch (android.content.ActivityNotFoundException e) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_SHORT).show();
        }
    }

    private WebResourceResponse preview(String path) {
        ChatPreview image = previews.get(path);
        if (image == null) {
            try {
                image = ChatPreview.fetch(path);
                if (image != null) previews.put(path, image);
            } catch (IOException ignored) { }
        }
        if (image == null) return new WebResourceResponse("text/plain", "UTF-8", 404,
                "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        return new WebResourceResponse(image.type, null, new ByteArrayInputStream(image.bytes));
    }

    protected class ViewerClient extends WebViewClient {
        private final String origin;
        protected ViewerClient(String origin) { this.origin = origin; }

        @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
            Uri url = req.getUrl();
            if (!req.isForMainFrame() && "GET".equals(req.getMethod()) && "https".equals(url.getScheme())
                    && ChatPreview.HOST.equals(url.getAuthority())) return preview(url.getEncodedPath());
            return null;
        }

        @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!req.isForMainFrame()) return !"https".equals(u.getScheme()) && !"about".equals(u.getScheme());
            if (!req.hasGesture() && origin.equals(u.getScheme() + "://" + u.getAuthority()) && "/".equals(u.getPath())) return false;
            if (req.hasGesture() && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))) openBrowser(u);
            return true;
        }
    }

    protected final void bindViewer(WebView browser, String origin) {
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(browser, "dgWindow", Collections.singleton(origin),
                    (view, message, source, mainFrame, reply) -> {
                        if (!mainFrame || !origin.equals(source.toString())) return;
                        String value = message.getData();
                        if ("ready".equals(value)) {
                            page = reply;
                            previous = null;
                            publish();
                        } else if ("room".equals(value)) {
                            inRoom = true;
                            applyWindow();
                        } else if (value != null && value.startsWith("pip:") && value.length() < 96
                                && inRoom && !customVideo && hasWindowFocus() && !isInPictureInPictureMode()) {
                            movieWindow(value.substring(4), false);
                        } else if (value != null && value.startsWith("pipAuto:") && value.length() < 96
                                && Build.VERSION.SDK_INT >= 31 && !isInPictureInPictureMode()) {
                            movieWindow(value.substring(8), true);
                        }
                    });
        }
    }

    private boolean pipAvailable() {
        return getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    private void movieWindow(String bounds, boolean automatic) {
        if (!pipAvailable()) return;
        try {
            PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder();
            if (Build.VERSION.SDK_INT >= 31 && automatic && bounds.isEmpty()) {
                setPictureInPictureParams(builder.setAutoEnterEnabled(false).build());
                return;
            }
            JSONArray a = new JSONArray(bounds);
            Rect rect = new Rect(a.getInt(0), a.getInt(1), a.getInt(2), a.getInt(3));
            if (!rect.intersect(0, 0, root.getWidth(), root.getHeight())) return;
            float ratio = (float) rect.width() / rect.height();
            Rational aspect = ratio >= .43f && ratio <= 2.38f
                    ? new Rational(rect.width(), rect.height()) : new Rational(16, 9);
            builder.setSourceRectHint(rect).setAspectRatio(aspect);
            if (Build.VERSION.SDK_INT >= 31 && automatic) {
                setPictureInPictureParams(builder.setAutoEnterEnabled(true).build());
                return;
            }
            if (enterPictureInPictureMode(builder.build())) return;
        } catch (org.json.JSONException | IllegalArgumentException | IllegalStateException |
                 UnsupportedOperationException | SecurityException ignored) { }
        if (!automatic) Toast.makeText(this, R.string.pip_failed, Toast.LENGTH_SHORT).show();
    }

    @Override public void onPictureInPictureModeChanged(boolean active, Configuration config) {
        super.onPictureInPictureModeChanged(active, config);
        if (!active) applyWindow();
        publish();
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        // A media iframe doesn't bubble events into the page. Only send completed taps.
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            possibleTap = inRoom && !customVideo && page != null;
            downX = event.getX();
            downY = event.getY();
        } else if (action == MotionEvent.ACTION_CANCEL || event.getPointerCount() > 1
                || Math.hypot(event.getX() - downX, event.getY() - downY) > touchSlop) {
            possibleTap = false;
        } else if (action == MotionEvent.ACTION_UP && possibleTap && inRoom && !customVideo
                && page != null && event.getEventTime() - event.getDownTime() < ViewConfiguration.getLongPressTimeout()) {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                page.postMessage("{\"tap\":[" + (int) downX + "," + (int) downY + "," + event.getEventTime() + "]}");
            }
        }
        return super.dispatchTouchEvent(event);
    }

    protected final void resetViewer() {
        if (Build.VERSION.SDK_INT >= 31 && !isInPictureInPictureMode()) movieWindow("", true);
        page = null;
        inRoom = false;
        applyWindow();
    }

    protected final void customVideo(boolean active) {
        customVideo = active;
        applyWindow();
    }

    private boolean light() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                != Configuration.UI_MODE_NIGHT_YES;
    }

    private void applyWindow() {
        if (isInPictureInPictureMode()) return;
        root.setBackgroundColor(0xff000000);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
            root.requestApplyInsets();
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(0);
            getWindow().setNavigationBarColor(0);
        }
    }

    protected final int surface() {
        if (Build.VERSION.SDK_INT < 31) return light() ? 0xfff8f6ff : 0xff15131c;
        return getColor(light() ? android.R.color.system_neutral1_10 : android.R.color.system_neutral1_900);
    }

    private String hex(int color) {
        return String.format(Locale.ROOT, "#%06x", color & 0x00ffffff);
    }

    private void publish() {
        if (page == null) return;
        Map<String, Object> values = new HashMap<>();
        boolean day = light();
        values.put("light", day);
        values.put("pipAvailable", pipAvailable());
        values.put("pipAuto", Build.VERSION.SDK_INT >= 31 && pipAvailable());
        values.put("pip", isInPictureInPictureMode());
        values.put("wide", getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE);
        values.put("left", cutLeft);
        values.put("top", cutTop);
        values.put("right", cutRight);
        values.put("bottom", cutBottom);
        Map<String, String> colors = new HashMap<>();
        colors.put("base", hex(surface()));
        if (Build.VERSION.SDK_INT >= 31) {
            colors.put("accent", hex(getColor(day ? android.R.color.system_accent1_600 : android.R.color.system_accent1_200)));
            colors.put("on-accent", hex(getColor(day ? android.R.color.system_accent1_0 : android.R.color.system_accent1_800)));
            colors.put("tint", hex(getColor(day ? android.R.color.system_accent2_100 : android.R.color.system_accent2_700)));
            colors.put("on-tint", hex(getColor(day ? android.R.color.system_accent2_900 : android.R.color.system_accent2_100)));
            colors.put("text", hex(getColor(day ? android.R.color.system_neutral1_900 : android.R.color.system_neutral1_50)));
            colors.put("muted", hex(getColor(day ? android.R.color.system_neutral2_700 : android.R.color.system_neutral2_200)));
            colors.put("line", hex(getColor(day ? android.R.color.system_neutral2_200 : android.R.color.system_neutral2_700)));
        }
        values.put("colors", colors);
        String payload = new JSONObject(values).toString();
        if (!payload.equals(previous) && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            previous = payload;
            page.postMessage(payload);
        }
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        applyWindow();
        publish();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && root != null) applyWindow();
    }
}
