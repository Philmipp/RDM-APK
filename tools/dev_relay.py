#!/usr/bin/env python3
"""Entwicklung ohne Handy: App-Oberfläche im Browser, UDP über dieses Relay.

    python3 tools/build_web.py
    python3 tools/sim_node.py --ip 127.0.0.2 &        # simulierter Node (aus dem Pi-Tool)
    python3 tools/dev_relay.py --bind 127.0.0.1 --broadcast 127.0.0.2
    -> http://localhost:8090
"""
import argparse
import asyncio
import base64
import json
import os
import socket

from aiohttp import web, WSMsgType

WWW = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "src", "main", "assets", "www")
ap = argparse.ArgumentParser()
ap.add_argument("--bind", default="127.0.0.1")
ap.add_argument("--broadcast", default="127.0.0.2")
ap.add_argument("--port", type=int, default=8090)
a = ap.parse_args()

DEV_JS = """
(() => {
  const q = []; let ws;
  function conn() { ws = new WebSocket("ws://" + location.host + "/relay"); ws.onopen = () => { while (q.length) ws.send(q.shift()); };
    ws.onmessage = (e) => window.__udpBatch && window.__udpBatch(JSON.parse(e.data)); ws.onclose = () => setTimeout(conn, 500); }
  const RealWS = window.WebSocket; window.__RealWS = RealWS; conn();
  window.__devSend = (ip, u8, port) => { let s = ""; for (const c of u8) s += String.fromCharCode(c); const m = JSON.stringify([ip, btoa(s), port || 6454]); ws && ws.readyState === 1 ? ws.send(m) : q.push(m); };
  window.__devNet = () => ({ wifi: true, ip: "%s", broadcast: "%s", iface: "dev-relay" });
})();
""" % (a.bind, a.broadcast)


async def index(_):
    html = open(os.path.join(WWW, "index.html"), encoding="utf-8").read()
    return web.Response(text=html.replace('<script src="ofl.js">', '<script src="dev.js"></script>\n<script src="ofl.js">'),
                        content_type="text/html")


async def relay(request):
    ws = web.WebSocketResponse()
    await ws.prepare(request)
    loop = asyncio.get_running_loop()
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    sock.bind((a.bind, 6454))
    sock.setblocking(False)

    async def rx():
        while not ws.closed:
            data, addr = await loop.sock_recvfrom(sock, 2048)
            await ws.send_str(json.dumps([[addr[0], base64.b64encode(data).decode()]]))
    task = asyncio.create_task(rx())
    try:
        async for msg in ws:
            if msg.type == WSMsgType.TEXT:
                ip, b64, *rest = json.loads(msg.data)
                sock.sendto(base64.b64decode(b64), (ip, int(rest[0]) if rest else 6454))
    finally:
        task.cancel()
        sock.close()
    return ws


app = web.Application()
app.router.add_get("/", index)
app.router.add_get("/dev.js", lambda r: web.Response(text=DEV_JS, content_type="application/javascript"))
app.router.add_get("/relay", relay)
app.router.add_static("/", WWW)
web.run_app(app, port=a.port, print=lambda *_: print(f"Dev: http://localhost:{a.port}"))
