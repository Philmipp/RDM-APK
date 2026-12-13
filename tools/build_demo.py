#!/usr/bin/env python3
"""Baut die Browser-Demo (simulierter EP4 + Rig aus einer CSV). Vorher tools/build_web.py laufen lassen.
   python3 tools/build_demo.py plan.csv ziel-ordner"""
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, "app", "src", "main", "assets", "www")
DEMO = os.path.join(ROOT, "web", "demo")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "demo-out")
CSV = sys.argv[1] if len(sys.argv) > 1 else os.path.join(DEMO, "rig.csv")
shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(WWW, OUT)
for f in ("sim.js", "stage.js", "demo.js", "demo.css"):
    shutil.copy(os.path.join(DEMO, f), os.path.join(OUT, f))
open(os.path.join(OUT, "data.js"), "w", encoding="utf-8").write("window.DEMO_CSV = " + json.dumps(open(CSV, encoding="utf-8-sig").read(), ensure_ascii=False) + ";\n")
html = open(os.path.join(OUT, "index.html"), encoding="utf-8").read()
html = html.replace('<link rel="stylesheet" href="app.css">', '<link rel="stylesheet" href="app.css">\n<link rel="stylesheet" href="demo.css">')
html = html.replace('<script src="ofl.js"></script>', '<script src="data.js"></script>\n<script src="sim.js"></script>\n<script src="ofl.js"></script>')
html = html.replace('<script src="ui.js"></script>', '<script src="ui.js"></script>\n<script src="stage.js"></script>\n<script src="demo.js"></script>')
html = html.replace("<title>RDM-Tool</title>", "<title>RDM-Tool – Demo Messestand</title>")
open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(html)
print("Demo gebaut:", OUT)
