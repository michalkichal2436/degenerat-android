package pl.degenerat.viewer;

import android.content.res.AssetManager;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

final class ViewerScript {
    static final String KICK_CHAT = "https://chat.kick.cx";
    static final String TWITCH_PLAYER = "https://player.twitch.tv";
    static final String KICK_PLAYER = "https://player.kick.com";

    static String camera(AssetManager assets, String parentOrigin) throws IOException {
        return "(() => { if (window === top || location.hash !== '#dg-cam' || "
                + "location.ancestorOrigins[0] !== "
                + JSONObject.quote(parentOrigin) + ") return;\n"
                + read(assets, "camera.js") + "\n})();";
    }

    static String kick(AssetManager assets, String parentOrigin) throws IOException {
        return "(() => { if (window === top || location.hash !== '#dg-chat' || "
                + "!location.pathname.startsWith('/embed/') || location.ancestorOrigins[0] !== "
                + JSONObject.quote(parentOrigin) + ") return;\n"
                + read(assets, "emotes.js") + "\n" + read(assets, "kick-embed.js") + "\n})();";
    }

    static String read(AssetManager assets, String name) throws IOException {
        try (InputStream input = assets.open(name);
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = input.read(buf)) != -1) bytes.write(buf, 0, len);
            return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    static String make(android.content.Context context) throws IOException {
        AssetManager assets = context.getAssets();
        String icon;
        try (InputStream stream = assets.open("avatar.png");
             ByteArrayOutputStream data = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = stream.read(buffer)) != -1) data.write(buffer, 0, count);
            icon = android.util.Base64.encodeToString(data.toByteArray(), android.util.Base64.NO_WRAP);
        }
        return "(() => { if (window !== top || location.pathname !== '/') return;\n"
                + "const layout = " + JSONObject.quote(read(assets, "viewer.html").replace("APP_ICON_DATA", icon)) + ";\n"
                + "const theme = " + JSONObject.quote(read(assets, "viewer.css")) + ";\n"
                + "const siteStyle = " + JSONObject.quote(read(assets, "site.css")) + ";\n"
                + read(assets, "emotes.js") + "\n" + read(assets, "chat.js") + "\n"
                + read(assets, "stats.js") + "\n" + read(assets, "settings.js") + "\n"
                + read(assets, "viewer.js") + "\n})();";
    }
}
