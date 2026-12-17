# RDM-Tool (Android)

App zum Testen, Adressieren und Prüfen von Licht-Rigs über einen Art-Net-Node mit RDM (z. B. Obsidian Netron EP4) – ohne Pi, direkt vom Handy im WLAN.

**Startbildschirm mit drei großen Kacheln** – für eine Hand und Handschuhe:

- **Prüfen:** Plan ↔ Rig abgleichen. Fehlende, doppelte und falsch adressierte Lampen als Karten mit Ein-Tipp-Korrektur; Diagnose pro Datenlinie und Universum (Strom wird bewusst nicht ausgewertet).
  - **Live:** sucht im Hintergrund weiter – eingesteckte Lampen werden von selbst grün, das Handy vibriert.
  - **Plan antippen:** Lampen an ihrer Position, Zoomen mit zwei Fingern, Vollbild; beim PDF-Import auf Wunsch mit der Zeichnung als Hintergrund.
  - **Prüfprotokoll als PDF** (Plan, offene Punkte, alle Lampen, Unterschrift) zum Teilen oder Speichern.
- **Adressieren:** Lampentyp wählen, die Lampe blinkt, im Plan auf die Stelle tippen (oder FID tippen) → Modus, Adresse und Label werden per RDM gesetzt. „Modus für alle“ je Typ. Ohne Plan: Startadresse tippen, die nächste wird vorgeschlagen.
- **Testen:** Chaser nach FID, nach Strang (auch Lampen ohne RDM aus dem Plan) oder nach Adressblöcken; automatisch oder von Hand weiterschalten.
- **Bedienen ohne Hinsehen:** Lautstärke + / − schaltet beim Adressieren, in der Sichtprüfung und im Chaser weiter; Vibration bei Erfolg und Fehler.
- **Werkzeuge:** Lampen-Details (Temperatur, Stunden, Modus, Adresse, Label), einzelne DMX-Kanäle, **Abbau** (alle Lampen eines Typs auf Adresse 1 und einen Modus zurücksetzen), Verbindungshilfe, Einstellungen, Meldungen.
- **Plan ansehen:** die Zeichnung groß und scharf (PDF), Format und Maßstab aus dem Plankopf, **Maß nehmen** (mit Lupe; Maßstab lässt sich über eine bekannte Strecke eichen), **Markierungen** mit Stift und Notizen, Ausschnitt als Bild teilen. Bei MVR-Plänen mit Positionen zusätzlich eine **3D-Ansicht**: Traversen, Bühne und Gebäude als Drahtgitter aus den 3D-Modellen im MVR (3DS, glTF/GLB), Ebenen ein- und ausblendbar; für schwache Geräte unter Einstellungen die „Einfache 3D-Ansicht“ (nur Quader). PDFs ohne DMX-Adressen lassen sich nur zum Ansehen laden.
- **Licht im Plan:** im Werkzeug „Licht“ Lampen in der Zeichnung oder in 3D antippen – sie gehen über DMX auf ihrer Plan-Adresse an (ohne RDM). „Alle an / Alle aus“. Mit „Rahmen“ ein Rechteck aufziehen und alle Lampen darin schalten. Unter „Farbe“: Farbe und Helligkeit, dazu Pulsieren zwischen hell und dunkel oder zwischen zwei Farben (Tempo, weich oder hart). Zum schnellen Test eines fertig adressierten Rigs. Dasselbe steckt im Reiter **Testen** unter „Im Plan“: Zeichnung direkt im Reiter, Lampen antippen oder Rahmen ziehen, dann „Chaser starten“ (läuft nach FID durch die Auswahl, die aktuelle Lampe ist im Plan markiert) oder „Auswahl an“. Farbe, Helligkeit und Pulsieren gelten in „Testen“ auch für die Chaser nach FID und nach Strang. **Bewegung** (Knopf „Bewegen“ bzw. Zeile „Bewegung“): Pan/Tilt mit dem Finger in einem Feld setzen, dazu Schwenken, Neigen oder Kreis in drei Größen und Tempi. Das geht nur bei Lampen, deren Pan/Tilt-Kanäle die App kennt – aus dem GDTF im MVR (16 Bit) oder per RDM von der Lampe gelernt (8 Bit). Die Bewegung wird nicht gespeichert: Nach dem Neustart der App fährt nichts von selbst los. In 3D lassen sich die Striche unter den Lampen unter „Anzeige“ abschalten.
- **Identify pro Lampe:** In der Lampen-Liste (Werkzeuge → Lampen) hat jede Lampe einen Schalter für Identify, dazu „Alle aus“. Derselbe Schalter steckt im Lampen-Blatt beim Prüfen und in der Lampen-Karte beim Adressieren (dort bleibt „aus“ auch für die nächsten Lampen). Identify bleibt an, bis man es ausschaltet; die Startseite zeigt, wenn es noch irgendwo an ist.
- **Chaser über Identify:** Im Reiter Testen lässt sich „Licht über“ von DMX auf Identify (RDM) stellen – das geht mit jeder RDM-Lampe, egal in welchem Modus. Kennt die App die Kanäle einer Lampe nicht (kein GDTF, die Lampe meldet per RDM keine brauchbaren Slots), nimmt sie für RDM-Lampen von selbst Identify, statt nur Kanal 1 zu setzen (das blieb bei LED-Lampen mit Dimmer + Farbkanälen dunkel). Ohne RDM werden bei unbekannten Lampen bis 10 Kanäle alle Kanäle voll gesetzt; die App sagt das dazu.
- **Kanäle festlegen:** Kennt die App einen Lampentyp nicht (kein GDTF, die Lampe meldet per RDM keine Kanäle), geht nur Identify – ohne Farbe. Dann lässt sich pro Typ und Modus von Hand festlegen, welcher Kanal Dimmer, Rot, Grün, Blau, Weiß, Pan, Tilt oder „immer voll“ ist: im Reiter Testen über den Hinweis „Kanäle unbekannt“ oder unter Werkzeuge → Lampen. Mit Vorlagen (z. B. „Dimmer R G B W“) und „Probieren“ direkt an den Lampen. Im selben Blatt lässt sich dem Typ stattdessen ein **Profil aus der Bibliothek** geben: Vorschläge und Suche in den eingebauten Profilen (Open Fixture Library, dazu die GDTF aus früher geladenen MVR-Dateien) oder eine **GDTF-Datei laden** (z. B. von gdtf-share.com), dann den Modus mit der passenden Kanalzahl wählen. Das gilt für alle Pläne; von Hand festgelegte Kanäle gehen vor dem Profil, beides vor GDTF aus dem Plan und RDM. „Nach Strang“ nimmt für Lampen, die im Plan stehen, jetzt auch das GDTF-Profil aus dem MVR.
- **sACN:** unter Einstellungen → DMX-Ausgabe „Art-Net“, „sACN“ oder „Beide“. sACN geht per Multicast (239.255.x.x, Port 5568) oder an fest eingetragene IP-Adressen, Priorität einstellbar; Universum 1 im Plan = sACN-Universum 1. Art-Net geht ohnehin an alle gefundenen Nodes. **Prüfen und Adressieren brauchen RDM und damit weiter einen Art-Net-Node.** sACN ist bisher nur im Simulator und gegen eine sACN-Bibliothek am PC geprüft, nicht an echten Geräten.
- **Mehrere Pläne** bleiben gespeichert (PDF, CSV, MVR inkl. GDTF oder aus Excel eingefügt) – Stände lassen sich zu Hause vorbereiten.
- Mehrere Nodes gleichzeitig, helles Design für sonnige Hallen, Update direkt in der App.
- Lampen-Bibliothek: Open Fixture Library (offline, 650+ Profile) plus eigene GDTF-Dateien.

## Installieren

1. Unter **Releases** (rechts auf der Repo-Seite) die neueste `RDM-Tool-….apk` auf dem Handy herunterladen.
2. Öffnen und Installation aus dieser Quelle erlauben.
3. Updates: Die App meldet neue Versionen selbst (Start → Karte „Update“, oder Werkzeuge → „Nach Updates suchen“) und installiert sie. Pläne und Einstellungen bleiben erhalten – vorausgesetzt, jede Version ist mit demselben Schlüssel signiert (Secrets `RDM_KEYSTORE` und `RDM_KEY_PASS` im Repo).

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
- **In der App:** Der Start zeigt, ob WLAN und Node da sind; fehlt der Node, führt „Hilfe beim Verbinden“ Schritt für Schritt durch. Die Broadcast-Adresse steht auf `auto` und wird aus dem WLAN berechnet. Unter Werkzeuge → Einstellungen lässt sie sich ändern, z. B. auf `2.255.255.255`, wenn der EP4 im 2.x-Netz bleiben soll und der Router dieses Netz verteilt.

**Tipp:** Statt eines Routers kann auch der Handy-Hotspot das Netz sein (EP4 dann über einen WLAN-Client/Bridge anbinden). Meist ist ein Router mit LAN-Port aber am einfachsten.

## Patch-CSV

Trennzeichen `;` oder `,`. Erkannte Spalten (Groß-/Kleinschreibung egal):
`FID; Lampe; Mode; Universum; Adresse; Kanäle; Strom; Linie; Layer; X; Y`.
Die Adresse darf auch als `2.141` bzw. `2/141` (Universum.Adresse) angegeben werden.

## Entwicklung

```
web/src/*.js     Engine (Art-Net, RDM, Patch, Prüfen, Live-Suche, Pläne, Chaser, GDTF/MVR) – läuft komplett im WebView
web/ui/js/*.js   Oberfläche (Start, Prüfen, Adressieren, Testen, Plan ansehen, Werkzeuge, Protokoll), web/ui/app.css
web/ui/pdfplan.js  Plan aus PDF lesen (pdf.js), Zeichnung als Hintergrund
web/demo/        Browser-Demo mit simuliertem EP4 und Bühne
app/             Android-Hülle (WebView, UDP-Bridge, WLAN-Bindung, Vibration, Lautstärketasten, Teilen, Update)
tools/           build_web.py (baut app/src/main/assets/www), build_demo.py, dev_relay.py, sim_node.py
```

Am PC testen, ohne Handy und Node:

```bash
pip install aiohttp
python3 tools/build_web.py
python3 tools/sim_node.py --ip 127.0.0.2 --rig mein-patch.csv --missing 3 --wrong 13:141 &
python3 tools/dev_relay.py --bind 127.0.0.1 --broadcast 127.0.0.2
# Browser: http://localhost:8090
```

Oder die Demo im Browser (simulierter Node, Lampen per Klick ab- und anstecken):

```bash
python3 tools/build_demo.py mein-patch.csv /tmp/demo && python3 -m http.server -d /tmp/demo 8095
```

Lampen-Daten: [Open Fixture Library](https://open-fixture-library.org), MIT-Lizenz (siehe `web/OFL-LICENSE.txt`). PDF-Lesen: [pdf.js](https://mozilla.github.io/pdf.js/), Apache-2.0 (`web/lib/PDFJS-LICENSE.txt`).
