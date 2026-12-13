package de.philmipp.rdm;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;

import java.io.OutputStream;

/**
 * Handy-Funktionen für die Oberfläche (window.NativeApp):
 * Vibration, Lautstärketasten zum Weiterschalten, Dateien teilen, WLAN-Einstellungen, helles/dunkles Design.
 */
public class AppBridge {
    private final Activity act;
    volatile boolean volumeKeys = false;

    AppBridge(Activity act) {
        this.act = act;
    }

    /** Muster in Millisekunden, z. B. "40" oder "90,70,90" (an, aus, an …) */
    @JavascriptInterface
    public void vibrate(String pattern) {
        try {
            String[] p = pattern.split(",");
            long[] t = new long[p.length + 1];
            for (int i = 0; i < p.length; i++) t[i + 1] = Math.max(0, Math.min(2000, Long.parseLong(p[i].trim())));
            Vibrator v = (Vibrator) act.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createWaveform(t, -1));
        } catch (Exception ignored) {
        }
    }

    /** Solange an: Lautstärke + / − gehen an die Oberfläche (window.__volKey) statt an die Lautstärke. */
    @JavascriptInterface
    public void volumeKeys(boolean on) {
        volumeKeys = on;
    }

    @JavascriptInterface
    public boolean systemDark() {
        return (act.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Status- und Navigationsleiste passend zum Design der Oberfläche */
    @JavascriptInterface
    public void setBars(boolean dark) {
        act.runOnUiThread(() -> {
            Window w = act.getWindow();
            int c = dark ? 0xFF0E1012 : 0xFFF2F3F5;
            w.setStatusBarColor(c);
            w.setNavigationBarColor(c);
            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController ic = w.getInsetsController();
                if (ic != null) {
                    int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    ic.setSystemBarsAppearance(dark ? 0 : m, m);
                }
            } else {
                View d = w.getDecorView();
                int f = d.getSystemUiVisibility();
                int m = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                d.setSystemUiVisibility(dark ? (f & ~m) : (f | m));
            }
        });
    }

    /** Datei in Downloads/RDM-Tool speichern; Rückgabe: content://-Adresse oder "Fehler: …" */
    @JavascriptInterface
    public String saveFileB64(String name, String b64, String mime) {
        try {
            byte[] data = Base64.decode(b64, Base64.DEFAULT);
            ContentResolver cr = act.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, mime);
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/RDM-Tool");
            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) return "Fehler: kein Speicherort";
            try (OutputStream os = cr.openOutputStream(uri)) {
                os.write(data);
            }
            return uri.toString();
        } catch (Exception e) {
            return "Fehler: " + e.getMessage();
        }
    }

    /** Gespeicherte Datei über das Teilen-Menü weitergeben (Mail, Messenger, Drive …) */
    @JavascriptInterface
    public void shareUri(String uri, String mime, String title) {
        act.runOnUiThread(() -> {
            try {
                Uri u = Uri.parse(uri);
                Intent s = new Intent(Intent.ACTION_SEND);
                s.setType(mime);
                s.putExtra(Intent.EXTRA_STREAM, u);
                s.putExtra(Intent.EXTRA_SUBJECT, title);
                s.setClipData(ClipData.newRawUri(title, u));
                s.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                act.startActivity(Intent.createChooser(s, title));
            } catch (Exception ignored) {
            }
        });
    }

    @JavascriptInterface
    public void shareText(String text, String title) {
        act.runOnUiThread(() -> {
            try {
                Intent s = new Intent(Intent.ACTION_SEND);
                s.setType("text/plain");
                s.putExtra(Intent.EXTRA_TEXT, text);
                s.putExtra(Intent.EXTRA_SUBJECT, title);
                act.startActivity(Intent.createChooser(s, title));
            } catch (Exception ignored) {
            }
        });
    }

    @JavascriptInterface
    public void openWifiSettings() {
        act.runOnUiThread(() -> {
            try {
                act.startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS));
            } catch (Exception ignored) {
            }
        });
    }
}
