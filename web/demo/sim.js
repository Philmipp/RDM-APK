/* Demo: simulierter Netron EP4 mit dem Messestand-Rig – antwortet auf Art-Net/RDM wie echte Hardware.
   Wird VOR engine.js geladen und hängt sich über window.__devSend/__devNet ein. */
(() => {
  try { Object.keys(localStorage).filter((k) => k.startsWith("rdm.")).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* kein Speicher */ }
  const NODE_IP = "2.0.0.10", PHONE_IP = "2.0.0.50", BCAST = "2.255.255.255";
  const PID = { QUEUED: 0x0020, SUPPORTED: 0x0050, DEVICE_INFO: 0x0060, MODEL: 0x0080, MANUF: 0x0081, LABEL: 0x0082, SOFTWARE: 0x00C0,
    PERS: 0x00E0, PERS_DESC: 0x00E1, ADDRESS: 0x00F0, SLOT_INFO: 0x0120, SENSOR_DEF: 0x0200, SENSOR_VAL: 0x0201, HOURS: 0x0400, IDENTIFY: 0x1000, RESET: 0x1001 };
  const S = { DIM: 0x0001, R: 0x0205, G: 0x0206, B: 0x0207, W: 0x0212, WW: 0x0213, CW: 0x0214, STROBE: 0x0404, X: 0xFFFF };
  const pad = (a, n) => a.concat(Array(Math.max(0, n - a.length)).fill(S.X)).slice(0, n);
  const RGBW = [[4, "4ch RGBW", [S.R, S.G, S.B, S.W]], [6, "6ch Dim+RGBW+Strobe", [S.DIM, S.R, S.G, S.B, S.W, S.STROBE]],
    [10, "10ch Standard", pad([S.DIM, S.STROBE, S.R, S.G, S.B, S.W], 10)], [14, "14ch Extended", pad([S.DIM, S.STROBE, S.R, S.G, S.B, S.W], 14)]];
  const TYPES = {
    "SGM Q-8 RGBW": { esta: 0x5347, model: "Q-8 RGBW", manuf: "SGM", modelId: 0x0108, pers: RGBW, def: 3 },
    "SGM P-6 RGBW": { esta: 0x5347, model: "P-6 RGBW", manuf: "SGM", modelId: 0x0106, pers: RGBW.slice(0, 3), def: 3 },
    "Roxx E.Show TW": { esta: 0x524F, model: "E.Show TW", manuf: "Roxx", modelId: 0x0021,
      pers: [[5, "5ch Basic", [S.DIM, S.CW, S.WW, S.STROBE, S.X]], [9, "9ch Standard", pad([S.DIM, S.CW, S.WW, S.STROBE], 9)], [13, "13ch Extended", pad([S.DIM, S.CW, S.WW, S.STROBE], 13)]], def: 2 },
    "WashX.432": { rdm: false, pers: [[2, "2ch", [S.DIM, S.STROBE]]], def: 1 },
  };
  // Fehler im Demo-Rig
  const DEAD = new Set([3, 4, 5, 201, 110]);         // kein Strom/Daten
  const WRONG_ADDR = { 13: 141 };                     // falsch adressiert -> doppelt mit FID 15
  const WRONG_MODE = { 21: 1, 22: 1, 23: 1, 204: 1 }; // falscher Modus

  const fixtures = [];
  function buildRig(csv) {
    fixtures.length = 0;
    const lines = csv.trim().split(/\r?\n/), head = lines.shift().replace(/^﻿/, "").split(";");
    const col = (n) => head.indexOf(n);
    lines.forEach((ln) => {
      const c = ln.split(";"), fid = +c[col("FID")], model = c[col("Lampe")], [u, a] = c[col("Adresse")].split(".").map(Number), T = TYPES[model];
      if (!T) return;
      const f = { fid, planModel: model, T, universe: u - 1, addr: WRONG_ADDR[fid] || a, pers: WRONG_MODE[fid] || T.def, label: "", identify: 0,
        alive: !DEAD.has(fid), rdm: T.rdm !== false, x: +c[col("X")], y: +c[col("Y")],
        uid: [T.esta >> 8 & 255, T.esta & 255, 0x10, 0, (fid >> 8) & 255, fid & 255], hours: 300 + ((fid * 37) % 900), temp: 380 + ((fid * 13) % 90) };
      fixtures.push(f);
    });
  }
  const uidKey = (u) => [...u].map((x) => x.toString(16).padStart(2, "0")).join("");
  const fp = (f) => f.T.pers[f.pers - 1][0];

  // ------------------------------------------------------------ Pakete
  const HDR = [65, 114, 116, 45, 78, 101, 116, 0];
  function hdr(op, len) { const b = new Uint8Array(len); b.set(HDR); b[8] = op & 255; b[9] = op >> 8; b[11] = 14; return b; }
  function deliver(pkts) {
    const batch = pkts.map((p) => { let s = ""; for (const c of p) s += String.fromCharCode(c); return [NODE_IP, btoa(s)]; });
    if (window.__udpBatch) window.__udpBatch(batch);
  }
  const later = (ms, pkts) => setTimeout(() => deliver(pkts), ms);
  function pollReply() {
    const b = hdr(0x2100, 239), enc = (s, at, n) => [...s].slice(0, n).forEach((ch, i) => (b[at + i] = ch.charCodeAt(0)));
    NODE_IP.split(".").forEach((x, i) => (b[10 + i] = +x)); b[14] = 0x36; b[15] = 0x19; b[16] = 1; b[17] = 4; b[23] = 0x02; b[24] = 0x42; b[25] = 0x4F;
    enc("Netron EP4", 26, 17); enc("Obsidian Control Netron EP4 (Demo)", 44, 63); enc("#0001 [0042] Power On Tests successful", 108, 63);
    b[173] = 4; for (let i = 0; i < 4; i++) { b[174 + i] = 0xC0; b[182 + i] = 0x80; b[190 + i] = i; }
    [0x00, 0x50, 0xc2, 0x4e, 0x45, 0x04].forEach((x, i) => (b[201 + i] = x));
    return b;
  }
  function todData(pa) {
    const uids = fixtures.filter((f) => f.universe === pa && f.alive && f.rdm).map((f) => f.uid), b = hdr(0x8100, 28 + uids.length * 6);
    b[12] = 1; b[13] = (pa % 4) + 1; b[20] = 1; b[21] = pa >> 8; b[23] = pa & 255; b[24] = uids.length >> 8; b[25] = uids.length & 255; b[26] = 0; b[27] = uids.length;
    uids.forEach((u, i) => b.set(u, 28 + i * 6));
    return b;
  }
  const be16 = (v) => [(v >> 8) & 255, v & 255], be32 = (v) => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
  const s16 = (v) => be16(v < 0 ? v + 65536 : v), ascii = (s) => [...s].map((c) => c.charCodeAt(0) & 255);
  const ACK = 0, NACK = 2;
  function handle(f, cc, pid, pd) {
    const G = cc === 0x20, T = f.T, P = T.pers[f.pers - 1];
    switch (pid) {
      case PID.SUPPORTED: if (G) return [ACK, [PID.MODEL, PID.MANUF, PID.LABEL, PID.PERS, PID.PERS_DESC, PID.SLOT_INFO, PID.SENSOR_DEF, PID.SENSOR_VAL, PID.HOURS].flatMap(be16)]; break;
      case PID.DEVICE_INFO: if (G) return [ACK, [1, 0, ...be16(T.modelId), ...be16(0x0101), ...be32(0x01020300), ...be16(P[0]), f.pers, T.pers.length, ...be16(f.addr), 0, 0, 1]]; break;
      case PID.MODEL: if (G) return [ACK, ascii(T.model)]; break;
      case PID.MANUF: if (G) return [ACK, ascii(T.manuf)]; break;
      case PID.SOFTWARE: if (G) return [ACK, ascii("2.4.1")]; break;
      case PID.LABEL: if (G) return [ACK, ascii(f.label)]; f.label = String.fromCharCode(...pd).slice(0, 32); return [ACK, []];
      case PID.ADDRESS:
        if (G) return [ACK, be16(f.addr)];
        { const a = (pd[0] << 8) | pd[1]; if (a < 1 || a > 512) return [NACK, be16(6)]; f.addr = a; return [ACK, []]; }
      case PID.PERS:
        if (G) return [ACK, [f.pers, T.pers.length]];
        if (pd[0] < 1 || pd[0] > T.pers.length) return [NACK, be16(6)]; f.pers = pd[0]; return [ACK, []];
      case PID.PERS_DESC: if (G) { const p = T.pers[pd[0] - 1]; if (!p) return [NACK, be16(6)]; return [ACK, [pd[0], ...be16(p[0]), ...ascii(p[1])]]; } break;
      case PID.SLOT_INFO: if (G && window.__simNoSlots) return [NACK, be16(0)];      // Test: Lampe verrät ihre Kanäle nicht (wie manche echte)
        if (G) return [ACK, P[2].flatMap((l, i) => [...be16(i), 0, ...be16(l)])]; break;
      case PID.SENSOR_DEF: if (G) return [ACK, [0, 0, 1, 1, ...s16(-400), ...s16(1500), ...s16(0), ...s16(650), 3, ...ascii("LED Temp")]]; break;
      case PID.SENSOR_VAL: if (G) return [ACK, [0, ...s16(f.temp), ...s16(300), ...s16(f.temp + 40), ...s16(0)]]; break;
      case PID.HOURS: if (G) return [ACK, be32(f.hours)]; break;
      case PID.IDENTIFY: if (G) return [ACK, [f.identify]]; f.identify = pd[0] ? 1 : 0; return [ACK, []];
      case PID.RESET: if (!G) return [ACK, []]; break;
    }
    return [NACK, be16(0)];
  }
  function rdmReply(pa, req) {
    // req: RDM ohne Startcode, optional mit Prüfsumme
    const dest = req.slice(2, 8), src = req.slice(8, 14), tn = req[14], sub = (req[17] << 8) | req[18], cc = req[19], pid = (req[20] << 8) | req[21], pdl = req[22], pd = req.slice(23, 23 + pdl);
    const bcast = dest.every((x) => x === 0xff);
    const out = [];
    fixtures.forEach((f) => {
      if (f.universe !== pa || !f.alive || !f.rdm) return;
      if (!bcast && uidKey(f.uid) !== uidKey(dest)) return;
      const [rt, rpd] = handle(f, cc, pid, pd);
      if (bcast) return;
      const len = 24 + rpd.length, body = [0xCC, 0x01, len, ...src, ...f.uid, tn, rt, 0, ...be16(sub), cc + 1, ...be16(pid), rpd.length, ...rpd];
      let sum = 0; body.forEach((x) => (sum += x));
      const full = body.concat(be16(sum & 0xffff)).slice(1), b = hdr(0x8300, 24 + full.length);
      b[12] = 1; b[21] = pa >> 8; b[23] = pa & 255; b.set(full, 24);
      out.push(b);
    });
    if (out.length) later(6 + Math.random() * 14, out);
  }

  // ------------------------------------------------------------ DMX-Zustand für die Bühne
  const dmx = {};
  let nodeOn = true;
  function recv(ip, u8) {
    if (!nodeOn) return;
    if (ip !== NODE_IP && ip !== BCAST && !ip.endsWith(".255")) return;
    if (u8.length < 12 || u8[0] !== 65) return;
    const op = u8[8] | (u8[9] << 8);
    if (op === 0x2000) later(20 + Math.random() * 30, [pollReply()]);
    else if (op === 0x5000) { const pa = (u8[15] << 8) | u8[14], len = (u8[16] << 8) | u8[17]; const buf = (dmx[pa] ||= new Uint8Array(512)); buf.set(u8.subarray(18, 18 + Math.min(512, len))); }
    else if (op === 0x8000) { const pa = (u8[21] << 8) | u8[24]; later(120, [todData(pa)]); }
    else if (op === 0x8200) { const pa = (u8[21] << 8) | u8[23]; later(400, [todData(pa)]); }
    else if (op === 0x8300) { const pa = (u8[21] << 8) | u8[23]; rdmReply(pa, u8.slice(24)); }
  }
  // Farbe einer Lampe aus dem empfangenen DMX
  function color(f) {
    if (!f.alive) return null;
    const buf = dmx[f.universe], P = f.T.pers[f.pers - 1], slots = P[2];
    const v = (id) => { const i = slots.indexOf(id); return i < 0 || !buf ? null : buf[f.addr - 1 + i] || 0; };
    const dim = v(S.DIM), k = dim == null ? 1 : dim / 255;
    let r = 0, g = 0, b = 0;
    const R = v(S.R), Gr = v(S.G), B = v(S.B), W = v(S.W), CW = v(S.CW), WW = v(S.WW);
    if (R != null) { r += R; g += Gr; b += B; }
    if (W != null) { r += W; g += W; b += W * 0.92; }
    if (CW != null) { r += CW * 0.85; g += CW * 0.92; b += CW; }
    if (WW != null) { r += WW; g += WW * 0.75; b += WW * 0.4; }
    if (R == null && W == null && CW == null && dim != null) { r = g = b = dim; }
    return [r, g, b].map((x) => Math.min(255, Math.round(x * k)));
  }

  window.__devNet = () => ({ wifi: true, ip: PHONE_IP, prefix: 8, broadcast: BCAST, iface: "wlan0 (Demo)" });
  window.__devSend = (ip, u8, port) => (port === 5568 ? recvSacn(ip, u8) : recv(ip, u8));
  // sACN: der simulierte Node hört auf Multicast und auf seine Adresse; sACN-Universum 1 = Port-Universum 0
  function recvSacn(ip, u8) {
    if (!nodeOn || (ip !== NODE_IP && !ip.startsWith("239.255."))) return;
    if (u8.length < 126 || u8[4] !== 0x41 || u8[21] !== 4 || u8[125] !== 0) return;
    const pa = ((u8[113] << 8) | u8[114]) - 1; if (pa < 0) return;
    const buf = (dmx[pa] ||= new Uint8Array(512));
    if (u8[112] & 0x40) buf.fill(0); else buf.set(u8.subarray(126, 638));
    window.__sacnSeen = (window.__sacnSeen || 0) + 1;
  }
  // Kabel ziehen/stecken (Tippen auf eine Lampe in der Bühne), Node ein/aus
  function toggle(f) { f.alive = !f.alive; if (!f.alive) f.identify = 0; return f.alive; }
  window.__sim = { fixtures, buildRig, color, fp, dmx, toggle, setNode: (on) => (nodeOn = !!on), nodeOn: () => nodeOn };
  if (window.DEMO_CSV) buildRig(window.DEMO_CSV);
})();
