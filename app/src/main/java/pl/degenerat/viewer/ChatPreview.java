package pl.degenerat.viewer;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** Resolve only known public image pages. No cookies, JS, arbitrary destinations or redirect chains. */
final class ChatPreview {
    static final String HOST = "dg-preview.invalid";
    private static final Pattern ROUTE = Pattern.compile("/(imgur/(?:a/|gallery/)?|lightshot/)([a-zA-Z0-9_-]{1,48})");
    private static final Pattern TAG = Pattern.compile("<(?:meta|img)\\s[^>]{1,2048}>", Pattern.CASE_INSENSITIVE);
    private static final Pattern FIELD = Pattern.compile("\\s(property|name|content|src|id)\\s*=\\s*([\"'])(.*?)\\2",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Set<String> IMAGES = new java.util.HashSet<>(java.util.Arrays.asList(
            "i.imgur.com", "image.prntscr.com", "images.prntscr.com", "i.prntscr.com", "img.prntscr.com"));
    final String type;
    final byte[] bytes;

    private ChatPreview(String type, byte[] bytes) {
        this.type = type;
        this.bytes = bytes;
    }

    static String page(String path) {
        Matcher match = ROUTE.matcher(path);
        if (!match.matches()) return null;
        return match.group(1).equals("lightshot/") ? "https://prnt.sc/" + match.group(2)
                : "https://imgur.com/" + path.substring("/imgur/".length());
    }

    static String cover(String html) {
        Matcher tag = TAG.matcher(html);
        String fallback = null;
        while (tag.find()) {
            String name = "", value = "";
            Matcher field = FIELD.matcher(tag.group());
            while (field.find()) {
                switch (field.group(1).toLowerCase(Locale.ROOT)) {
                    case "name", "property", "id" -> name = field.group(3);
                    case "content", "src" -> value = field.group(3);
                }
            }
            if (value.startsWith("//")) value = "https:" + value;
            if (value.startsWith("http://")) value = "https://" + value.substring(7);
            try {
                URI uri = URI.create(value.replace("&amp;", "&"));
                if (!"https".equals(uri.getScheme()) || !IMAGES.contains(uri.getRawAuthority())) continue;
                if ("og:image".equals(name) || "screenshot-image".equals(name)) return uri.toASCIIString();
                if ("twitter:image".equals(name)) fallback = uri.toASCIIString();
            } catch (IllegalArgumentException ignored) { }
        }
        return fallback;
    }

    static ChatPreview fetch(String path) throws IOException {
        String page = page(path);
        if (page == null) return null;
        ChatPreview metadata = get(page, true);
        if (metadata == null) return null;
        String image = cover(new String(metadata.bytes, StandardCharsets.UTF_8));
        return image == null ? null : get(image, false);
    }

    private static ChatPreview get(String url, boolean html) throws IOException {
        HttpsURLConnection http = (HttpsURLConnection) URI.create(url).toURL().openConnection();
        try {
            http.setConnectTimeout(5000);
            http.setReadTimeout(6000);
            http.setInstanceFollowRedirects(false);
            http.setRequestProperty("Accept", html ? "text/html" : "image/webp,image/jpeg,image/png,image/gif");
            if (http.getResponseCode() != 200) return null;
            String mime = http.getContentType();
            if (mime == null) return null;
            mime = mime.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
            if (html ? !mime.equals("text/html") : !mime.matches("image/(jpeg|png|gif|webp|avif)")) return null;
            int limit = html ? 192 * 1024 : 6 * 1024 * 1024;
            if (!html && http.getContentLengthLong() > limit) return null;
            try (InputStream stream = http.getInputStream()) {
                ByteArrayOutputStream data = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int n;
                while ((n = stream.read(chunk)) != -1) {
                    if (data.size() + n > limit) {
                        if (html) break;
                        return null;
                    }
                    data.write(chunk, 0, n);
                }
                return new ChatPreview(mime, data.toByteArray());
            }
        } finally { http.disconnect(); }
    }
}
