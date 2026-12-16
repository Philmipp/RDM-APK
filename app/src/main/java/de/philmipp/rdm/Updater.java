package de.philmipp.rdm;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Selbst-Update aus den GitHub-Releases (öffentliches Repo).
 * Prüft/lädt über ein Netz MIT Internet (Mobilnetz), auch wenn die App ans Show-WLAN ohne Internet gebunden ist.
 * Installiert per PackageInstaller: beim ersten Mal mit Bestätigung, ab Android 12 danach ohne Tippen.
 */
public class Updater {
    static final String REPO = "Philmipp/RDM-APK";
    static WeakReference<Updater> current = new WeakReference<>(null);

    private final Activity act;
    private final WebView web;
    private final ConnectivityManager cm;
    private volatile boolean busy = false;

    Updater(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        this.cm = (ConnectivityManager) act.getSystemService(Activity.CONNECTIVITY_SERVICE);
        current = new WeakReference<>(this);
    }

    private void js(JSONObject o) {
        final String s = o.toString();
        act.runOnUiThread(() -> web.evaluateJavascript("window.__update && window.__update(" + s + ")", null));
    }

    private static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try {
            for (int i = 0; i + 1 < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]);
        } catch (Exception ignored) {
        }
        return o;
    }

    static void report(String state, String msg) {
        Updater u = current.get();
        if (u != null) u.js(obj("state", state, "message", msg));
    }

    private int versionCode() {
        try {
            PackageInfo pi = act.getPackageManager().getPackageInfo(act.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    @JavascriptInterface
    public String info() {
        String name = "?";
        try {
            name = act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName;
        } catch (Exception ignored) {
        }
        boolean can = Build.VERSION.SDK_INT < 26 || act.getPackageManager().canRequestPackageInstalls();
        return obj("version", name, "code", versionCode(), "canInstall", can, "silent", Build.VERSION.SDK_INT >= 31).toString();
    }

    /** Netz mit funktionierendem Internet (bevorzugt Mobilnetz/geprüftes WLAN) – sonst null = Standard. */
    private Network internetNetwork() {
        try {
            Network best = null;
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities c = cm.getNetworkCapabilities(n);
                if (c == null || !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) || !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) continue;
                if (best == null || c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) best = n;
            }
            return best;
        } catch (Exception e) {
            return null;
        }
    }

    private HttpURLConnection open(String url) throws Exception {
        Network n = internetNetwork();
        for (int hop = 0; hop < 6; hop++) {
            URL u = new URL(url);
            HttpURLConnection c = (HttpURLConnection) (n != null ? n.openConnection(u) : u.openConnection());
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "RDM-Tool-Updater");
            c.setRequestProperty("Accept", url.contains("api.github.com") ? "application/vnd.github+json" : "application/octet-stream");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                url = new URL(u, c.getHeaderField("Location")).toString();
                c.disconnect();
                continue;
            }
            if (code != 200) throw new Exception("HTTP " + code + (code == 404 ? " – Repo nicht öffentlich oder noch kein Release" : ""));
            return c;
        }
        throw new Exception("zu viele Weiterleitungen");
    }

    @JavascriptInterface
    public void check() {
        if (busy) {
            js(obj("state", "downloading", "pct", -1));
            return;
        }
        new Thread(() -> {
            try {
                HttpURLConnection c = open("https://api.github.com/repos/" + REPO + "/releases/latest");
                InputStream in = c.getInputStream();
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] b = new byte[8192];
                int r;
                while ((r = in.read(b)) > 0) bo.write(b, 0, r);
                c.disconnect();
                JSONObject rel = new JSONObject(bo.toString("UTF-8"));
                String tag = rel.optString("tag_name", "");
                int code = 0;
                try {
                    code = Integer.parseInt(tag.replaceAll("^.*\\.", ""));
                } catch (Exception ignored) {
                }
                String apkUrl = null;
                long size = 0;
                JSONArray as = rel.optJSONArray("assets");
                for (int i = 0; as != null && i < as.length(); i++) {
                    JSONObject a = as.getJSONObject(i);
                    if (a.optString("name").endsWith(".apk")) {
                        apkUrl = a.optString("browser_download_url");
                        size = a.optLong("size");
                    }
                }
                boolean newer = code > versionCode() && apkUrl != null;
                js(obj("state", newer ? "available" : "current", "latest", tag.replaceFirst("^v", ""), "code", code, "url", apkUrl == null ? "" : apkUrl,
                        "size", size, "notes", rel.optString("body", "")));
            } catch (Exception e) {
                js(obj("state", "error", "message", "Update-Prüfung: " + e.getMessage()));
            }
        }).start();
    }

    private File apkFile() {
        return new File(act.getCacheDir(), "update.apk");
    }

    @JavascriptInterface
    public void download(String url) {
        if (busy) return;
        busy = true;
        new Thread(() -> {
            File f = apkFile();
            try {
                HttpURLConnection c = open(url);
                long total = c.getContentLengthLong();
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                    byte[] b = new byte[65536];
                    long got = 0;
                    int r, last = -1;
                    while ((r = in.read(b)) > 0) {
                        out.write(b, 0, r);
                        got += r;
                        int pct = total > 0 ? (int) (got * 100 / total) : -1;
                        if (pct != last && pct % 5 == 0) {
                            last = pct;
                            js(obj("state", "downloading", "pct", pct));
                        }
                    }
                }
                c.disconnect();
                js(obj("state", "ready"));
            } catch (Exception e) {
                f.delete();
                js(obj("state", "error", "message", "Download: " + e.getMessage()));
            } finally {
                busy = false;
            }
        }).start();
    }

    /** Installiert die geladene APK. Gibt "permission" zurück, wenn erst „Unbekannte Apps installieren“ erlaubt werden muss. */
    @JavascriptInterface
    public String install() {
        if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
            act.runOnUiThread(() -> {
                try {
                    act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName())));
                } catch (Exception ignored) {
                }
            });
            return "permission";
        }
        File f = apkFile();
        if (!f.exists()) return "missing";
        new Thread(() -> {
            try {
                PackageInstaller pi = act.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                p.setAppPackageName(act.getPackageName());
                if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                int id = pi.createSession(p);
                try (PackageInstaller.Session s = pi.openSession(id)) {
                    try (InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("app.apk", 0, f.length())) {
                        byte[] b = new byte[65536];
                        int r;
                        while ((r = in.read(b)) > 0) out.write(b, 0, r);
                        s.fsync(out);
                    }
                    Intent i = new Intent(act, InstallReceiver.class);
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    PendingIntent pend = PendingIntent.getBroadcast(act, id, i, flags);
                    js(obj("state", "installing"));
                    s.commit(pend.getIntentSender());
                }
            } catch (Exception e) {
                js(obj("state", "error", "message", "Installation: " + e.getMessage()));
            }
        }).start();
        return "ok";
    }
}
