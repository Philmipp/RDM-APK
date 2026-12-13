#!/usr/bin/env python3
"""Baut app/src/main/assets/www aus web/ (Engine-Quellen, Oberfläche, Lampen-Bibliothek)."""
import base64
import glob
import os
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
OUT = os.path.join(ROOT, "app", "src", "main", "assets", "www")
os.makedirs(OUT, exist_ok=True)

parts = [open(f, encoding="utf-8").read() for f in sorted(glob.glob(os.path.join(WEB, "src", "*.js")))]
engine = "/* generiert aus web/src – nicht direkt bearbeiten */\n(() => {\n" + "\n".join(parts) + "\n})();\n"
open(os.path.join(OUT, "engine.js"), "w", encoding="utf-8").write(engine)

gz = open(os.path.join(WEB, "ofl.json.gz"), "rb").read()
open(os.path.join(OUT, "ofl.js"), "w").write('window.OFL_GZ_B64="' + base64.b64encode(gz).decode() + '";\n')

for f in ("style.css", "app.js", "simple.css", "simple.js", "pdfplan.js"):
    shutil.copy(os.path.join(WEB, "ui", f), os.path.join(OUT, f))
html = open(os.path.join(WEB, "ui", "index.html"), encoding="utf-8").read()
html = html.replace('<link rel="stylesheet" href="/static/style.css">', '<link rel="stylesheet" href="style.css">\n<link rel="stylesheet" href="simple.css">')
html = html.replace('<script src="/static/app.js"></script>',
                    '<script src="ofl.js"></script>\n<script src="engine.js"></script>\n<script src="app.js"></script>\n<script src="pdfplan.js"></script>\n<script src="simple.js"></script>')
html = html.replace("<title>DMX/RDM-Tool</title>", "<title>RDM-Tool</title>")
open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(html)
shutil.copy(os.path.join(WEB, "OFL-LICENSE.txt"), os.path.join(OUT, "OFL-LICENSE.txt"))
os.makedirs(os.path.join(OUT, "lib"), exist_ok=True)
for f in os.listdir(os.path.join(WEB, "lib")):
    shutil.copy(os.path.join(WEB, "lib", f), os.path.join(OUT, "lib", f))
print("www gebaut:", sorted(os.listdir(OUT)))
