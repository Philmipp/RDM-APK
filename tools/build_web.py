#!/usr/bin/env python3
"""Baut app/src/main/assets/www aus web/ (Engine, Oberfläche, Lampen-Bibliothek, pdf.js)."""
import base64
import glob
import os
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
OUT = os.path.join(ROOT, "app", "src", "main", "assets", "www")
shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(os.path.join(OUT, "lib"))


def bundle(pattern, name, head):
    parts = [open(f, encoding="utf-8").read() for f in sorted(glob.glob(pattern))]
    text = f"/* {head} – generiert, nicht direkt bearbeiten */\n(() => {{\n\"use strict\";\n" + "\n".join(parts) + "\n})();\n"
    open(os.path.join(OUT, name), "w", encoding="utf-8").write(text)


bundle(os.path.join(WEB, "src", "*.js"), "engine.js", "Engine aus web/src")
bundle(os.path.join(WEB, "ui", "js", "*.js"), "ui.js", "Oberfläche aus web/ui/js")
gz = open(os.path.join(WEB, "ofl.json.gz"), "rb").read()
open(os.path.join(OUT, "ofl.js"), "w").write('window.OFL_GZ_B64="' + base64.b64encode(gz).decode() + '";\n')
for f in ("app.css", "pdfplan.js"):
    shutil.copy(os.path.join(WEB, "ui", f), os.path.join(OUT, f))
shutil.copy(os.path.join(WEB, "OFL-LICENSE.txt"), os.path.join(OUT, "OFL-LICENSE.txt"))
for f in os.listdir(os.path.join(WEB, "lib")):
    shutil.copy(os.path.join(WEB, "lib", f), os.path.join(OUT, "lib", f))
open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write("""<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0e1012">
<title>RDM-Tool</title>
<link rel="stylesheet" href="app.css">
</head>
<body>
<script src="ofl.js"></script>
<script src="engine.js"></script>
<script src="pdfplan.js"></script>
<script src="ui.js"></script>
</body>
</html>
""")
print("www gebaut:", sorted(os.listdir(OUT)))
