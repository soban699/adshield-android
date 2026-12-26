package com.adshield.browser;

import android.content.Context;
import android.content.res.AssetManager;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Request blocker built from the same EasyList / EasyPrivacy / uBlock data as the extension. */
final class AdBlocker {
    private final Map<String, Boolean> hosts = new HashMap<>();              // host -> thirdPartyOnly
    private final Map<String, List<String[]>> hostPath = new HashMap<>();    // host -> [path, 3p]
    private final List<String> subs = new ArrayList<>();
    private final List<Boolean> subsTp = new ArrayList<>();
    private final Set<String> allowHosts = new HashSet<>();

    AdBlocker(Context ctx) {
        AssetManager am = ctx.getAssets();
        read(am, "hosts.txt", p -> { if (p.length > 1) hosts.put(p[1], "1".equals(p[0])); });
        read(am, "hostpath.txt", p -> {
            if (p.length > 2) hostPath.computeIfAbsent(p[1], k -> new ArrayList<>()).add(new String[]{p[2], p[0]});
        });
        read(am, "substr.txt", p -> { if (p.length > 1) { subs.add(p[1]); subsTp.add("1".equals(p[0])); } });
        // Never block the big platforms' own first-party pages by accident.
        for (String h : new String[]{"youtube.com", "google.com", "gstatic.com", "googlevideo.com"}) allowHosts.add(h);
    }

    private interface Row { void on(String[] parts); }

    private static void read(AssetManager am, String name, Row row) {
        try (InputStream in = am.open(name);
             BufferedReader br = new BufferedReader(new InputStreamReader(in, "UTF-8"), 1 << 16)) {
            String line;
            while ((line = br.readLine()) != null) if (!line.isEmpty()) row.on(line.split("\t"));
        } catch (Exception ignored) { }
    }

    static String hostOf(String url) {
        int s = url.indexOf("://");
        if (s < 0) return "";
        int e = url.length();
        for (int i = s + 3; i < url.length(); i++) {
            char c = url.charAt(i);
            if (c == '/' || c == '?' || c == '#' || c == ':') { e = i; break; }
        }
        return url.substring(s + 3, e).toLowerCase(Locale.ROOT);
    }

    /** Rough registrable domain (last two labels, three for common co.xx style suffixes). */
    static String base(String host) {
        String[] p = host.split("\\.");
        int n = p.length;
        if (n <= 2) return host;
        String sld = p[n - 2];
        boolean cc = p[n - 1].length() == 2 && (sld.equals("co") || sld.equals("com") || sld.equals("org") || sld.equals("net") || sld.equals("gov") || sld.equals("ac"));
        int k = cc ? 3 : 2;
        StringBuilder sb = new StringBuilder();
        for (int i = n - k; i < n; i++) { if (sb.length() > 0) sb.append('.'); sb.append(p[i]); }
        return sb.toString();
    }

    boolean shouldBlock(String url, String pageHost) {
        String host = hostOf(url);
        if (host.isEmpty()) return false;
        String lower = url.toLowerCase(Locale.ROOT);
        boolean third = pageHost == null || pageHost.isEmpty() || !base(host).equals(base(pageHost));
        if (allowHosts.contains(base(host)) && !host.startsWith("ad") && !lower.contains("/pagead/") && !lower.contains("/ptracking")
                && !lower.contains("doubleclick") && !lower.contains("/api/stats/ads")) return false;
        // 1) host + parents
        String h = host;
        while (true) {
            Boolean tp = hosts.get(h);
            if (tp != null && (!tp || third)) return true;
            List<String[]> paths = hostPath.get(h);
            if (paths != null) {
                int cut = lower.indexOf(host) + host.length();
                String rest = lower.substring(Math.min(cut, lower.length()));
                if (rest.startsWith(":")) { int sl = rest.indexOf('/'); rest = sl < 0 ? "" : rest.substring(sl); }
                for (String[] p : paths) if (rest.startsWith(p[0]) && (!"1".equals(p[1]) || third)) return true;
            }
            int dot = h.indexOf('.');
            if (dot < 0 || h.indexOf('.', dot + 1) < 0) break;
            h = h.substring(dot + 1);
        }
        // 2) plain substrings
        for (int i = 0, n = subs.size(); i < n; i++) {
            if (lower.contains(subs.get(i)) && (!subsTp.get(i) || third)) return true;
        }
        return false;
    }

    int size() { return hosts.size() + hostPath.size() + subs.size(); }
}
