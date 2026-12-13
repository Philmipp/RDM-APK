package de.philmipp.rdm;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Hülle: WebView mit der Oberfläche (assets/www) + UdpBridge für Art-Net.
 * Bindet die App ans WLAN, auch wenn es kein Internet hat (sonst schickt Android ggf. übers Mobilnetz).
 */
public class MainActivity extends Activity {
    private static final int FILE_REQ = 41;
    private WebView web;
    private UdpBridge udp;
    private AppBridge app;
    private ValueCallback<Uri[]> fileCallback;
    private ConnectivityManager cm;
    private ConnectivityManager.NetworkCallback netCb;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, "Datei wählen"), FILE_REQ);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        udp = new UdpBridge(this, web);
        web.addJavascriptInterface(udp, "NativeUdp");
        web.addJavascriptInterface(new Updater(this, web), "NativeUpdate");
        app = new AppBridge(this);
        web.addJavascriptInterface(app, "NativeApp");
        setContentView(web);
        bindToWifi();
        web.loadUrl("file:///android_asset/www/index.html");
    }

    private void bindToWifi() {
        cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        NetworkRequest req = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build();
        netCb = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                cm.bindProcessToNetwork(network);
                udp.setNetwork(network, cm.getLinkProperties(network));
            }

            @Override
            public void onLinkPropertiesChanged(Network network, LinkProperties lp) {
                udp.setNetwork(network, lp);
            }

            @Override
            public void onLost(Network network) {
                cm.bindProcessToNetwork(null);
                udp.setNetwork(null, null);
            }
        };
        try {
            cm.registerNetworkCallback(req, netCb);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] res = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                res = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(res);
            fileCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /** Lautstärketasten schalten Lampen weiter, solange die Oberfläche das will */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (app != null && app.volumeKeys && (k == KeyEvent.KEYCODE_VOLUME_UP || k == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0)
                web.evaluateJavascript("window.__volKey && window.__volKey(" + (k == KeyEvent.KEYCODE_VOLUME_UP ? 1 : -1) + ")", null);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (web != null) web.evaluateJavascript("window.__themeChanged && window.__themeChanged()", null);
    }

    @Override
    public void onBackPressed() {
        // Zurück-Taste schließt zuerst offene Dialoge in der Oberfläche
        web.evaluateJavascript("(window.__back && window.__back()) ? 1 : 0", v -> {
            if (!"1".equals(v)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        try {
            if (netCb != null) cm.unregisterNetworkCallback(netCb);
        } catch (Exception ignored) {
        }
        udp.close();
        web.destroy();
        super.onDestroy();
    }
}
