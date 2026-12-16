package de.philmipp.rdm;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.MulticastSocket;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Art-Net über UDP 6454 für die JavaScript-Engine.
 * JS ruft send(ip, base64); empfangene Pakete gehen gebündelt an window.__udpBatch([[ip, base64], ...]).
 * Dazu: Netzinfos, Dateien speichern (Downloads) und App-Daten lesen/schreiben.
 */
public class UdpBridge {
    private static final int PORT = 6454;
    private final Activity act;
    private final WebView web;
    private final WifiManager.MulticastLock mlock;
    private DatagramSocket sock;
    private MulticastSocket msock;
    private String mIface;
    private Thread rx;
    private volatile boolean closed = false;
    private volatile Network network;
    private volatile LinkProperties link;
    private volatile String ownIp = "";
    private final ConcurrentLinkedQueue<String[]> inbox = new ConcurrentLinkedQueue<>();
    private final AtomicBoolean flushPending = new AtomicBoolean(false);
    private final Map<String, Long> dmxSeen = new HashMap<>();

    public UdpBridge(Activity act, WebView web) {
        this.act = act;
        this.web = web;
        WifiManager wm = (WifiManager) act.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        mlock = wm.createMulticastLock("artnet");
        mlock.setReferenceCounted(false);
        mlock.acquire();
    }

    // ------------------------------------------------------------ Netz
    void setNetwork(Network n, LinkProperties lp) {
        network = n;
        link = lp;
        ownIp = "";
        if (lp != null) {
            for (LinkAddress la : lp.getLinkAddresses()) {
                if (la.getAddress() instanceof Inet4Address) ownIp = la.getAddress().getHostAddress();
            }
        }
        DatagramSocket s = sock;
        if (s != null && n != null) {
            try { n.bindSocket(s); } catch (Exception ignored) { }
        }
        act.runOnUiThread(() -> web.evaluateJavascript("window.__netChanged && window.__netChanged()", null));
    }

    @JavascriptInterface
    public String netInfo() {
        try {
            JSONObject o = new JSONObject();
            o.put("wifi", network != null);
            o.put("ip", ownIp);
            LinkProperties lp = link;
            if (lp != null) {
                for (LinkAddress la : lp.getLinkAddresses()) {
                    if (la.getAddress() instanceof Inet4Address) {
                        byte[] a = la.getAddress().getAddress();
                        int prefix = la.getPrefixLength();
                        int ip = ((a[0] & 255) << 24) | ((a[1] & 255) << 16) | ((a[2] & 255) << 8) | (a[3] & 255);
                        int mask = prefix == 0 ? 0 : (int) (0xFFFFFFFFL << (32 - prefix));
                        int bc = ip | ~mask;
                        o.put("prefix", prefix);
                        o.put("broadcast", ((bc >>> 24) & 255) + "." + ((bc >>> 16) & 255) + "." + ((bc >>> 8) & 255) + "." + (bc & 255));
                    }
                }
                o.put("iface", lp.getInterfaceName());
            }
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    // ------------------------------------------------------------ UDP
    @JavascriptInterface
    public String open() {
        if (sock != null) return "ok";
        try {
            DatagramSocket s = new DatagramSocket(null);
            s.setReuseAddress(true);
            s.setBroadcast(true);
            s.setReceiveBufferSize(1 << 20);
            s.bind(new InetSocketAddress(PORT));
            if (network != null) {
                try { network.bindSocket(s); } catch (Exception ignored) { }
            }
            sock = s;
            rx = new Thread(this::loop, "artnet-rx");
            rx.setDaemon(true);
            rx.start();
            return "ok";
        } catch (Exception e) {
            return "Fehler: " + e.getMessage();
        }
    }

    @JavascriptInterface
    public void send(String ip, String b64) {
        DatagramSocket s = sock;
        if (s == null) return;
        try {
            byte[] d = Base64.decode(b64, Base64.NO_WRAP);
            s.send(new DatagramPacket(d, d.length, InetAddress.getByName(ip), PORT));
        } catch (Exception ignored) {
            // Netz weg o. ä. – nächster Versuch beim nächsten Frame
        }
    }

    /**
     * Wie send(), aber an einen anderen Port – für sACN (UDP 5568).
     * Multicast (239.x) geht über einen eigenen Socket, der fest auf das WLAN zeigt:
     * so kommt es auch an, wenn der Access Point kein Gateway vergibt.
     */
    @JavascriptInterface
    public void sendTo(String ip, int port, String b64) {
        if (port < 1 || port > 65535) return;
        try {
            byte[] d = Base64.decode(b64, Base64.NO_WRAP);
            InetAddress to = InetAddress.getByName(ip);
            DatagramSocket s = to.isMulticastAddress() ? multicast() : sock;
            if (s == null) return;
            s.send(new DatagramPacket(d, d.length, to, port));
        } catch (Exception ignored) {
            // Netz weg o. ä. – nächster Versuch beim nächsten Frame
        }
    }

    private synchronized MulticastSocket multicast() {
        LinkProperties lp = link;
        String name = lp == null ? null : lp.getInterfaceName();
        if (msock != null && name != null && name.equals(mIface)) return msock;
        if (msock != null) { msock.close(); msock = null; }
        try {
            MulticastSocket m = new MulticastSocket();
            m.setTimeToLive(4);
            Network n = network;
            if (n != null) { try { n.bindSocket(m); } catch (Exception ignored) { } }
            if (name != null) {
                NetworkInterface ni = NetworkInterface.getByName(name);
                if (ni != null) m.setNetworkInterface(ni);
            }
            msock = m;
            mIface = name;
        } catch (Exception ignored) {
            msock = null;
        }
        return msock;
    }

    private void loop() {
        byte[] buf = new byte[2048];
        while (!closed) {
            try {
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                sock.receive(p);
                String ip = p.getAddress().getHostAddress();
                int len = p.getLength();
                if (ip.equals(ownIp)) continue; // eigene Pakete (Broadcast-Echo)
                if (len > 15 && buf[8] == 0x00 && buf[9] == 0x50) { // ArtDmx fremder Quellen drosseln (10/s)
                    String key = ip + ":" + (buf[14] & 255) + ":" + (buf[15] & 255);
                    long now = System.currentTimeMillis();
                    Long last = dmxSeen.get(key);
                    if (last != null && now - last < 100) continue;
                    dmxSeen.put(key, now);
                }
                inbox.add(new String[]{ip, Base64.encodeToString(buf, 0, len, Base64.NO_WRAP)});
                if (flushPending.compareAndSet(false, true)) act.runOnUiThread(this::flush);
            } catch (Exception e) {
                if (closed) return;
                try { Thread.sleep(50); } catch (InterruptedException ie) { return; }
            }
        }
    }

    private void flush() {
        flushPending.set(false);
        JSONArray arr = new JSONArray();
        String[] it;
        int n = 0;
        while ((it = inbox.poll()) != null && n < 400) {
            JSONArray e = new JSONArray();
            e.put(it[0]);
            e.put(it[1]);
            arr.put(e);
            n++;
        }
        if (n > 0) web.evaluateJavascript("window.__udpBatch && window.__udpBatch(" + arr + ")", null);
        if (!inbox.isEmpty() && flushPending.compareAndSet(false, true)) web.postDelayed(this::flush, 10);
    }

    void close() {
        closed = true;
        if (sock != null) sock.close();
        if (msock != null) msock.close();
        if (mlock.isHeld()) mlock.release();
    }

    // ------------------------------------------------------------ Dateien
    /** Speichert Text in "Downloads" (z. B. Patch-Export, Prüfprotokoll). */
    @JavascriptInterface
    public String saveFile(String name, String content) {
        try {
            ContentResolver cr = act.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, name.endsWith(".csv") ? "text/csv" : "text/plain");
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/RDM-Tool");
            Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) return "Fehler: kein Speicherort";
            try (OutputStream os = cr.openOutputStream(uri)) {
                os.write(content.getBytes(StandardCharsets.UTF_8));
            }
            return "ok";
        } catch (Exception e) {
            return "Fehler: " + e.getMessage();
        }
    }

    /** App-interner Speicher für Patch, Einstellungen, Profile (größer als localStorage). */
    @JavascriptInterface
    public String writeData(String key, String content) {
        try {
            File f = new File(act.getFilesDir(), safe(key) + ".json");
            File tmp = new File(f.getPath() + ".tmp");
            try (FileOutputStream os = new FileOutputStream(tmp)) {
                os.write(content.getBytes(StandardCharsets.UTF_8));
            }
            if (!tmp.renameTo(f)) return "Fehler beim Speichern";
            return "ok";
        } catch (Exception e) {
            return "Fehler: " + e.getMessage();
        }
    }

    @JavascriptInterface
    public String readData(String key) {
        File f = new File(act.getFilesDir(), safe(key) + ".json");
        if (!f.exists()) return "";
        try (FileInputStream is = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()];
            int off = 0;
            while (off < b.length) {
                int r = is.read(b, off, b.length - off);
                if (r < 0) break;
                off += r;
            }
            return new String(b, 0, off, StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public String version() {
        try {
            return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    private static String safe(String k) {
        return k.replaceAll("[^a-zA-Z0-9_.-]", "_");
    }
}
