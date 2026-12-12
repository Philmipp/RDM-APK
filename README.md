# RDM-Tool (Android)

App zum Testen, Adressieren und Prüfen von Licht-Rigs über einen Art-Net-Node mit RDM (z. B. Obsidian Netron EP4) – ohne Pi, direkt vom Handy im WLAN.

**Funktionen:**

- Nodes finden, RDM-Discovery, Lampen-Details (Modus, Adresse, Label, Sensoren, Stunden)
- Patch als CSV oder MVR (inkl. GDTF) laden
- **Adressieren:** Locate → FID eingeben → Modus, Adresse und Label werden per RDM gesetzt
- **Check:** Abgleich Plan ↔ Rig mit Diagnose pro Stromkreis, Universum und Datenleitung, Plan-Ansicht, Ein-Tipp-Korrektur
- FID-Chaser, Steuerung (Auswahl, Farbe, Pan/Tilt, Shutter, Looks), DMX-Fader
- Lampen-Bibliothek: Open Fixture Library (offline, 650+ Profile) plus eigene GDTF-Dateien

## Installieren

1. Unter **Releases** (rechts auf der Repo-Seite) die neueste `RDM-Tool-….apk` auf dem Handy herunterladen.
2. Öffnen und Installation aus dieser Quelle erlauben.
3. Updates genauso: neue APK drüber installieren. Patch und Einstellungen bleiben erhalten, weil jede Version mit demselben Schlüssel signiert ist.

Jeder Push auf `main` baut automatisch eine neue APK (GitHub Actions → „APK bauen“).

## Netz: EP4 am Access Point

```
EP4 ──LAN── Router / Access Point ))) WLAN ))) Handy
```

- **Router:** Ein kleiner Reise-Router (z. B. GL.iNet) genügt; Internet braucht er nicht.
- **EP4:**
  - IP per DHCP vom Router, oder eine feste IP im Router-Netz (z. B. Router `192.168.8.1`, EP4 `192.168.8.50/24`).
  - Ports auf **Art-Net** stellen, nicht sACN, sonst geht kein RDM.
  - RDM an den Ports aktivieren.
- **WLAN-Einstellungen:**
  - **Client-/AP-Isolation** im Router ausschalten, sonst sehen sich Handy und EP4 nicht.
  - Broadcast/Multicast nicht filtern. Art-Net-Poll läuft per Broadcast.
  - 5 GHz und ein eigener Kanal laufen auf Messen meist stabiler.
- **Handy:** Mit dem WLAN verbinden. Fragt Android „Kein Internet – verbunden bleiben?“, mit **Ja** bestätigen. Die App bindet sich selbst ans WLAN, auch wenn Mobilfunk aktiv ist.
- **In der App:** Tab **Netz** → „Nodes suchen“. Die Broadcast-Adresse steht auf `auto` und wird aus dem WLAN berechnet. Unter Log → Einstellungen lässt sie sich ändern, z. B. auf `2.255.255.255`, wenn der EP4 im 2.x-Netz bleiben soll und der Router dieses Netz verteilt.

**Tipp:** Statt eines Routers kann auch der Handy-Hotspot das Netz sein (EP4 dann über einen WLAN-Client/Bridge anbinden). Meist ist ein Router mit LAN-Port aber am einfachsten.

## Patch-CSV

Trennzeichen `;` oder `,`. Erkannte Spalten (Groß-/Kleinschreibung egal):
`FID; Lampe; Mode; Universum; Adresse; Kanäle; Strom; Linie; Layer; X; Y`.
Die Adresse darf auch als `2.141` bzw. `2/141` (Universum.Adresse) angegeben werden.

## Entwicklung

```
web/src/*.js   Engine (Art-Net, RDM, Patch, Check, Programmer, GDTF/MVR) – läuft komplett im WebView
web/ui/        Oberfläche
app/           Android-Hülle (WebView + UDP-Bridge, WLAN-Bindung)
tools/         build_web.py (baut app/src/main/assets/www), dev_relay.py, sim_node.py
```

Am PC testen, ohne Handy und Node:

```bash
pip install aiohttp
python3 tools/build_web.py
python3 tools/sim_node.py --ip 127.0.0.2 --rig mein-patch.csv --off "A1 Output-3" &
python3 tools/dev_relay.py --bind 127.0.0.1 --broadcast 127.0.0.2
# Browser: http://localhost:8090
```

Lampen-Daten: [Open Fixture Library](https://open-fixture-library.org), MIT-Lizenz (siehe `web/OFL-LICENSE.txt`).
