#!/usr/bin/env python3
"""Baut die Browser-Demo (simulierter EP4 + Messestand-Rig) nach demo-out/. Vorher tools/build_web.py laufen lassen."""
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, "app", "src", "main", "assets", "www")
DEMO = os.path.join(ROOT, "web", "demo")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "demo-out")
CSV = sys.argv[1] if len(sys.argv) > 1 else os.path.join(DEMO, "rig.csv")
os.makedirs(OUT, exist_ok=True)
for f in ("style.css", "simple.css", "ofl.js", "engine.js", "app.js", "simple.js", "pdfplan.js", "OFL-LICENSE.txt"):
    shutil.copy(os.path.join(WWW, f), os.path.join(OUT, f))
shutil.copytree(os.path.join(WWW, "lib"), os.path.join(OUT, "lib"), dirs_exist_ok=True)
for f in ("sim.js", "stage.js", "demo.js", "demo.css"):
    shutil.copy(os.path.join(DEMO, f), os.path.join(OUT, f))
open(os.path.join(OUT, "data.js"), "w", encoding="utf-8").write("window.DEMO_CSV = " + json.dumps(open(CSV, encoding="utf-8-sig").read(), ensure_ascii=False) + ";\n")
html = open(os.path.join(WWW, "index.html"), encoding="utf-8").read()
html = html.replace('<link rel="stylesheet" href="simple.css">', '<link rel="stylesheet" href="simple.css">\n<link rel="stylesheet" href="demo.css">')
html = html.replace('<script src="ofl.js"></script>', '<script src="data.js"></script>\n<script src="sim.js"></script>\n<script src="ofl.js"></script>')
html = html.replace('<script src="simple.js"></script>', '<script src="simple.js"></script>\n<script src="stage.js"></script>\n<script src="demo.js"></script>')
html = html.replace("<title>RDM-Tool</title>", "<title>RDM-Tool – Demo Messestand</title>")
open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(html)
print("Demo gebaut:", OUT)
