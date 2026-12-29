package pl.degenerat.viewer;

import android.app.Activity;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;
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
                        }
                    });
        }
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
