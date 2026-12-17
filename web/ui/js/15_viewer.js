// ------------------------------------------------------------ Plan ansehen: Zeichnung groß, Maß nehmen, markieren, 3D (MVR)
const VW = { open: false, cur: null, view: null, v3: null, mode: "2d", tool: "hand", color: "#e5484d", docs: {}, geo: {}, kind: "", last: null, lit: new Set(), move: { pan: 0.5, tilt: 0.5, kind: "", size: 0.1, speed: 4 } };      // move: nur für diese Sitzung – nach dem Neustart fährt nichts von selbst los
const VW_COLORS = ["#e5484d", "#2f7df6", "#1f9d55", "#f59f00"];
const VICON = {
  hand: svg('<path d="M8 12V5.5a1.5 1.5 0 013 0V11m0-1V4.5a1.5 1.5 0 013 0V11m0-4.5a1.5 1.5 0 013 0V14a7 7 0 01-7 7h-1a6 6 0 01-5-2.7L3.5 14a1.5 1.5 0 012.6-1.5L8 15"/>', 22, 2),
  ruler: svg('<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>', 22, 2),
  pen: svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>', 22, 2),
  pin: svg('<path d="M12 21s6-5.5 6-10a6 6 0 10-12 0c0 4.500 6 10 6 10z"/><circle cx="12" cy="11" r="2"/>', 22, 2),
  erase: svg('<path d="M4 16l9-9 6 6-6 6H8z"/><path d="M11 9l6 6M4 20h16"/>', 22, 2),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.500.400.900 1 .900 1.600V16h5.200v-.500c0-.600.300-1.200.900-1.600A6 6 0 0012 3z"/>', 22, 2),
  frame: svg('<path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3" /><circle cx="12" cy="12" r="2.200"/>', 20, 2),
  move: svg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>', 20, 2),
  expand: svg('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', 22, 2),
  undo: svg('<path d="M8 5L3 10l5 5"/><path d="M3 10h10a6 6 0 010 12h-2"/>', 22, 2.2),
  cube: svg('<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M4 7.500l8 4.500 8-4.500M12 12v9"/>', 22, 2),
};
const viewerOpen = () => VW.open;
const planIsMvr = () => !!(U.patch.plan && (U.patch.plan.yup || Array.isArray(U.patch.plan.trusses)));
const fix3d = () => (U.patch.fixtures || []).filter((f) => f.x != null && f.y != null && f.z != null);
const canView = () => !!(U.patch.plan && (U.patch.plan.pdf || U.patch.plan.bg)) || hasPos();
const fmtLen = (m) => (m >= 100 ? m.toFixed(1) : m.toFixed(2)).replace(".", ",") + " m";
const u8b64 = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

// Plan-PDF ablegen (in Stücken) und wieder holen
async function storePdf(bytes, meta) {
  const pj = await api("/api/simple/projects");
  if (pj.cur) VW.docs[pj.cur] = { bytes, page_no: meta.page };                 // für diese Sitzung reicht der Arbeitsspeicher
  if (bytes.length > 30e6) return false;
  const CH = 600000, n = Math.ceil(bytes.length / CH);
  for (let i = 0; i < n; i++) {
    const r = await api("/api/simple/plan_pdf", { i, n, size: bytes.length, ...meta, data: b64u8(bytes.subarray(i * CH, (i + 1) * CH)) });
    if (!r || r.ok === false) return false;
  }
  return true;
}
async function loadPdfDoc(cur) {
  const d = VW.docs[cur] || (VW.docs[cur] = {}), meta = U.patch.plan.pdf;
  if (d.page) return d;
  if (!d.bytes && meta) {
    const parts = [];
    for (let i = 0; i < meta.n; i++) { const r = await api("/api/simple/plan_pdf", { i }); if (!r.data) return null; parts.push(u8b64(r.data)); }
    const u = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; parts.forEach((p) => { u.set(p, o); o += p.length; });
    d.bytes = u; d.page_no = meta.page;
  }
  if (!d.bytes) return null;
  const r = await window.PdfPlan.openPdf(d.bytes.slice(), d.page_no || 1);
  Object.assign(d, { page: r.page, w: r.w, h: r.h });
  return d;
}

// ---- 3D-Objekte aus dem MVR (Traversen, Bühne, Gebäude): laden und zeichnen
async function loadGeo(cur) {
  if (cur in VW.geo) return VW.geo[cur];
  if (!(U.patch.plan || {}).geo) return (VW.geo[cur] = null);
  let g = null;
  try { const r = await api("/api/simple/plan_geo", {}); if (r && r.data) g = JSON.parse(r.data); } catch (e) { g = null; }
  if (!g) return (VW.geo[cur] = null);
  const meshes = g.meshes.map((m) => { const v = u8b64(m.v), e = u8b64(m.e);
    return { bb: m.bb, v: new Float32Array(v.buffer, 0, v.length >> 2), e: m.w === 16 ? new Uint16Array(e.buffer, 0, e.length >> 1) : new Uint32Array(e.buffer, 0, e.length >> 2) }; });
  const inst = g.inst.map((i) => { const M = i.m, mesh = meshes[i.k], bb = mesh.bb, box = new Float32Array(24);
    for (let c = 0; c < 8; c++) { const x = c & 1 ? bb[3] : bb[0], y = c & 2 ? bb[4] : bb[1], z = c & 4 ? bb[5] : bb[2];
      box[c * 3] = M[9] + x * M[0] + y * M[3] + z * M[6]; box[c * 3 + 1] = M[10] + x * M[1] + y * M[4] + z * M[7]; box[c * 3 + 2] = M[11] + x * M[2] + y * M[5] + z * M[8]; }
    return { mesh, M, t: i.t, n: i.n, l: i.l, box, sb: new Float32Array(16), size: 0 }; });
  let hidden = []; try { hidden = JSON.parse(localStorage.getItem("rdm.layers." + cur) || "[]"); } catch (e) { hidden = []; }
  return (VW.geo[cur] = { layers: g.layers || [""], meshes, inst, hidden: new Set(hidden.map((n) => (g.layers || []).indexOf(n)).filter((i) => i >= 0)) });
}
const BOX_E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
let GEO_SX = new Float32Array(4096), GEO_SY = new Float32Array(4096);
// pr.pt(x, y, z) rechnet einen Punkt auf den Bildschirm (pr.X, pr.Y) und sagt, ob er sichtbar vor der Kamera liegt.
// mode: "detail" = Drahtgitter für die größten Objekte bis zum Budget, "box" = nur Quader, "fast" = Quader, kleine weglassen
function geoRender(c, G, pr, W, H, mode, budget) {
  const vis = [], minSize = mode === "fast" ? 12 : 4;
  for (const it of G.inst) {
    if (G.hidden.has(it.l)) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0; const b = it.box, sb = it.sb;
    for (let k = 0; k < 8; k++) { if (pr.pt(b[k * 3], b[k * 3 + 1], b[k * 3 + 2])) { const X = pr.X, Y = pr.Y; sb[k * 2] = X; sb[k * 2 + 1] = Y; n++; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; } else sb[k * 2] = NaN; }
    if (!n || x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
    it.size = Math.max(x1 - x0, y1 - y0); if (it.size < minSize) continue;
    vis.push(it);
  }
  if (mode === "detail") vis.sort((a, b) => b.size - a.size);
  const paths = { truss: new Path2D(), obj: new Path2D(), screen: new Path2D() }; let used = 0;
  for (const it of vis) {
    const p = paths[it.t] || paths.obj, m = it.mesh, ne = m.e.length >> 1;
    if (mode === "detail" && it.size >= 14 && ne && used + ne <= budget) {
      used += ne; const v = m.v, nv = (v.length / 3) | 0, M = it.M;
      if (GEO_SX.length < nv) { GEO_SX = new Float32Array(nv * 2); GEO_SY = new Float32Array(nv * 2); }
      for (let i = 0; i < nv; i++) { const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
        if (pr.pt(M[9] + x * M[0] + y * M[3] + z * M[6], M[10] + x * M[1] + y * M[4] + z * M[7], M[11] + x * M[2] + y * M[5] + z * M[8])) { GEO_SX[i] = pr.X; GEO_SY[i] = pr.Y; } else GEO_SX[i] = NaN; }
      const e = m.e; for (let k = 0; k < e.length; k += 2) { const a = e[k], b2 = e[k + 1]; if (GEO_SX[a] === GEO_SX[a] && GEO_SX[b2] === GEO_SX[b2]) { p.moveTo(GEO_SX[a], GEO_SY[a]); p.lineTo(GEO_SX[b2], GEO_SY[b2]); } }
    } else { const sb = it.sb; for (let k = 0; k < 24; k += 2) { const a = BOX_E[k] * 2, b2 = BOX_E[k + 1] * 2; if (sb[a] === sb[a] && sb[b2] === sb[b2]) { p.moveTo(sb[a], sb[a + 1]); p.lineTo(sb[b2], sb[b2 + 1]); } } }
  }
  const light = document.documentElement.classList.contains("light");
  c.lineWidth = 1; c.globalAlpha = light ? 0.36 : 0.4; c.strokeStyle = light ? "#6b7280" : "#8a95a3"; c.stroke(paths.obj);
  c.globalAlpha = 0.95; c.strokeStyle = light ? "#1d6fe0" : "#4f9dff"; c.lineWidth = 1.4; c.stroke(paths.screen);
  c.strokeStyle = light ? "#2b3340" : "#d3dae2"; c.lineWidth = 1.2; c.stroke(paths.truss); c.globalAlpha = 1;
  return used;
}
const rrect = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };

// ---- 2D-Ansicht
class DocView {
  constructor(cv, o) {
    this.cv = cv; this.o = o; this.v = { s: 0, tx: 0, ty: 0 }; this.ptr = new Map(); this.marks = o.marks || []; this.hist = [];
    this.base = null; this.sharp = null; this.pre = null; this.task = null; this.cur = null; this.pendA = null; this.loupe = null;
    cv.style.touchAction = "none";
    cv.addEventListener("pointerdown", (e) => this.down(e));
    cv.addEventListener("pointermove", (e) => this.move(e));
    cv.addEventListener("pointerup", (e) => this.up(e));
    cv.addEventListener("pointercancel", (e) => { this.ptr.delete(e.pointerId); this.cur = null; this.drag = null; this.loupe = null; if (this.ptr.size < 2) this.pinch = null; this.draw(); });
    cv.addEventListener("wheel", (e) => { e.preventDefault(); const p = this.pos(e); this.zoomAt(e.deltaY < 0 ? 1.25 : 0.8, p.x, p.y); }, { passive: false });
    this.ro = new ResizeObserver(() => { if (!cv.isConnected) return this.ro.disconnect(); const first = !this.v.s; this.size(); if (first) this.fit(); this.changed(); });
    this.ro.observe(cv);
  }
  // eingebettet (Reiter Testen) bringt die Ansicht ihr eigenes Werkzeug mit
  get tool() { return this.o.tool ? this.o.tool() : VW.tool; }
  get rectOn() { return this.o.rect ? this.o.rect() : VW.rect; }
  size() { const r = this.cv.getBoundingClientRect(); this.dpr = Math.min(window.devicePixelRatio || 1, 2.5); this.w = r.width; this.h = r.height;
    const W = Math.round(r.width * this.dpr), H = Math.round(r.height * this.dpr); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } }
  fit() { const W = this.o.world, m = 10; if (!this.w) return; this.fitS = Math.min((this.w - 2 * m) / W.w, (this.h - 2 * m) / W.h);
    this.v.s = this.fitS; this.v.tx = (this.w - W.w * this.v.s) / 2 - W.x * this.v.s; this.v.ty = (this.h - W.h * this.v.s) / 2 - W.y * this.v.s; }
  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  toW(x, y) { return [(x - this.v.tx) / this.v.s, (y - this.v.ty) / this.v.s]; }
  toS(X, Y) { return [X * this.v.s + this.v.tx, Y * this.v.s + this.v.ty]; }
  zoomAt(f, x, y) { const s2 = Math.min(Math.max(this.v.s * f, this.fitS * 0.5), this.fitS * (this.o.page ? 60 : 80)), k = s2 / this.v.s;
    this.v.tx = x - (x - this.v.tx) * k; this.v.ty = y - (y - this.v.ty) * k; this.v.s = s2; this.changed(); }
  zoomBy(f) { this.zoomAt(f, this.w / 2, this.h / 2); }
  changed() { if (this.o.geo) { this.fastGeo = true; clearTimeout(this.tGeo); this.tGeo = setTimeout(() => { this.fastGeo = false; this.draw(); }, 180); }
    this.draw(); clearTimeout(this.tSharp); this.tSharp = setTimeout(() => this.sharpen(), 260); }
  // Ausschnitt in Bildschirmschärfe aus dem PDF nachzeichnen
  async sharpen() {
    const page = this.o.page, W = this.o.world; if (!page || !this.w) return;
    const [ax, ay] = this.toW(0, 0), [bx, by] = this.toW(this.w, this.h);
    const vis = { x0: Math.max(W.x, ax), y0: Math.max(W.y, ay), x1: Math.min(W.x + W.w, bx), y1: Math.min(W.y + W.h, by) };
    if (vis.x1 - vis.x0 < 1 || vis.y1 - vis.y0 < 1) return;
    const mx = (vis.x1 - vis.x0) * 0.2, my = (vis.y1 - vis.y0) * 0.2;
    const r = { x0: Math.max(W.x, vis.x0 - mx), y0: Math.max(W.y, vis.y0 - my) }; r.w = Math.min(W.x + W.w, vis.x1 + mx) - r.x0; r.h = Math.min(W.y + W.h, vis.y1 + my) - r.y0;
    const whole = r.w >= W.w - 1 && r.h >= W.h - 1;
    let k = this.v.s * this.dpr; if (whole) k = Math.max(k, 1800 / Math.max(W.w, W.h));
    k = Math.min(k, 2800 / r.w, 2800 / r.h, Math.sqrt(5.5e6 / (r.w * r.h)));
    const good = (L) => L && L.x0 <= vis.x0 + 0.5 && L.y0 <= vis.y0 + 0.5 && L.x0 + L.w >= vis.x1 - 0.5 && L.y0 + L.h >= vis.y1 - 0.5 && L.k >= k * 0.8;
    if (good(this.base) || good(this.sharp)) return;
    if (this.task) this.task.cancel();
    const job = window.PdfPlan.renderRegion(page, r, k); this.task = job; this.busy(true);
    try {
      const canvas = await job.promise; if (this.task !== job) return;
      const L = { canvas, ...r, k }; if (whole && !this.base) { this.base = L; if (this.o.onBase) this.o.onBase(L); } else this.sharp = L;
      this.draw();
    } catch (e) { /* abgebrochen: der nächste Ausschnitt läuft schon */ }
    finally { if (this.task === job) { this.task = null; this.busy(false); } }
  }
  busy(on) { const b = this.o.busyEl ? this.o.busyEl() : $("#vwBusy"); if (b) b.classList.toggle("hidden", !on); }
  // ---- Markierungen
  snap() { this.hist.push(JSON.stringify(this.marks)); if (this.hist.length > 40) this.hist.shift(); }
  commit() { clearTimeout(this.tSave); this.tSave = setTimeout(() => api("/api/simple/marks", { marks: this.marks }), 500); if (this.o.onMarks) this.o.onMarks(); this.draw(); }
  undo() { if (!this.hist.length) return false; this.marks = JSON.parse(this.hist.pop()); this.pendA = null; this.commit(); return true; }
  lenOf(m) { const mm = this.o.mm(); return mm ? Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) * mm / 1000 : null; }
  hitMark(x, y, R = 18) {
    const seg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0; return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); };
    let best = -1, bd = R;
    this.marks.forEach((m, i) => {
      let d = Infinity;
      if (m.t === "note") d = Math.hypot(...this.toS(...m.p).map((v, k) => v - (k ? y : x))) - 6;
      else if (m.t === "dim") d = seg(x, y, this.toS(...m.a), this.toS(...m.b));
      else for (let k = 0; k + 3 < m.pts.length; k += 2) d = Math.min(d, seg(x, y, this.toS(m.pts[k], m.pts[k + 1]), this.toS(m.pts[k + 2], m.pts[k + 3])));
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  hitEnd(x, y) { for (let i = this.marks.length - 1; i >= 0; i--) { const m = this.marks[i]; if (m.t !== "dim") continue;
    for (const e of ["a", "b"]) { const [sx, sy] = this.toS(...m[e]); if (Math.hypot(sx - x, sy - y) < 24) return { m, e }; } } return null; }
  hitDot(x, y, R = 22) { let best = null, bd = R; (this.o.dots ? this.o.dots() : []).forEach((f) => { const [sx, sy] = this.toS(f.x, f.y), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = f; } }); return best; }
  // Messpunkt: bei Plänen ohne Zeichnung auf die nächste Lampe einrasten
  measurePt(x, y) { const f = this.o.page ? null : this.hitDot(x, y, 16); return f ? [f.x, f.y] : this.toW(x, y); }
  // ---- Finger
  down(e) {
    try { this.cv.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()]; this.cur = null; this.drag = null; this.loupe = null; this.sel = null;
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, s: this.v.s, tx: this.v.tx, ty: this.v.ty }; this.wasPinch = true; return; }
    if (this.ptr.size > 2) return;
    this.start = { ...p, tx: this.v.tx, ty: this.v.ty }; this.moved = false; this.wasPinch = false;
    const t = this.tool;
    if (t === "pen") { this.snap(); this.cur = { t: "pen", c: VW.color, pts: this.toW(p.x, p.y) }; }
    else if (t === "dim") { const h = this.hitEnd(p.x, p.y); if (h) { this.snap(); this.drag = h; } }
    else if (t === "erase") this.eraseAt(p.x, p.y, true);
    else if (t === "lit" && this.rectOn) this.sel = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  }
  move(e) {
    if (!this.ptr.has(e.pointerId)) return; const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.pinch && this.ptr.size >= 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, P = this.pinch;
      const s2 = Math.min(Math.max(P.s * d / P.d, this.fitS * 0.5), this.fitS * (this.o.page ? 60 : 80)), k = s2 / P.s;
      this.v.s = s2; this.v.tx = cx - (P.cx - P.tx) * k; this.v.ty = cy - (P.cy - P.ty) * k; return this.changed(); }
    if (this.wasPinch || !this.start) return;
    const dx = p.x - this.start.x, dy = p.y - this.start.y; if (!this.moved && Math.hypot(dx, dy) > 8) this.moved = true;
    if (!this.moved) return;
    const t = this.tool;
    if (t === "pen" && this.cur) { const n = this.cur.pts.length, [lx, ly] = this.toS(this.cur.pts[n - 2], this.cur.pts[n - 1]); if (Math.hypot(p.x - lx, p.y - ly) >= 3) { this.cur.pts.push(...this.toW(p.x, p.y)); this.draw(); } }
    else if (t === "dim") {
      if (this.drag) this.drag.m[this.drag.e] = this.measurePt(p.x, p.y);
      else { if (!this.cur) { this.pendA = null; this.cur = { t: "dim", c: VW.color, a: this.measurePt(this.start.x, this.start.y), b: null }; } this.cur.b = this.measurePt(p.x, p.y); }
      this.loupe = p; this.draw(); if (this.o.onMeasure) this.o.onMeasure(this.drag ? this.drag.m : this.cur);
    } else if (t === "erase") this.eraseAt(p.x, p.y, false);
    else if (t === "lit" && this.sel) { this.sel.x1 = p.x; this.sel.y1 = p.y; this.draw(); }
    else { this.v.tx = this.start.tx + dx; this.v.ty = this.start.ty + dy; this.changed(); }
  }
  up(e) {
    if (!this.ptr.has(e.pointerId)) return; const p = this.pos(e); this.ptr.delete(e.pointerId);
    if (this.ptr.size < 2) this.pinch = null;
    if (this.ptr.size > 0 || this.wasPinch) { if (!this.ptr.size) { this.cur = null; this.drag = null; this.loupe = null; this.sel = null; this.draw(); } return; }
    const t = this.tool; this.loupe = null;
    if (this.sel) { const q = this.sel; this.sel = null;
      if (this.moved) { const ax = Math.min(q.x0, q.x1), bx = Math.max(q.x0, q.x1), ay = Math.min(q.y0, q.y1), by = Math.max(q.y0, q.y1);
        const l = this.o.dots().filter((f) => { const [x, y] = this.toS(f.x, f.y); return x >= ax && x <= bx && y >= ay && y <= by; }); this.o.onLightMany(l); this.draw(); return; }
      this.draw(); }
    if (t === "pen") { if (this.cur && this.cur.pts.length >= 4) { this.marks.push(this.cur); this.cur = null; this.commit(); } else { this.cur = null; this.hist.pop(); this.draw(); } return; }
    if (t === "dim") {
      if (this.drag) { const m = this.drag.m; this.drag = null; this.commit(); if (this.o.onMeasure) this.o.onMeasure(m); return; }
      if (this.cur && this.cur.b) { this.snap(); const m = this.cur; this.cur = null; this.marks.push(m); this.commit(); if (this.o.onMeasure) this.o.onMeasure(m); return; }
      if (!this.moved) {
        const w = this.measurePt(p.x, p.y);
        if (this.pendA) { this.snap(); const m = { t: "dim", c: VW.color, a: this.pendA, b: w }; this.pendA = null; this.marks.push(m); this.commit(); if (this.o.onMeasure) this.o.onMeasure(m); }
        else { this.pendA = w; this.draw(); if (this.o.onMeasure) this.o.onMeasure(null); }
      }
      return;
    }
    if (t === "erase" || this.moved) return;
    if (t === "lit") { const f = this.hitDot(p.x, p.y, 26); if (f) this.o.onLight(f); return; }
    const hi = this.hitMark(p.x, p.y, 20), hm = hi >= 0 ? this.marks[hi] : null;
    if (hm && hm.t === "note") return this.o.onNote(hm);
    if (t === "note") return this.o.onNote(null, this.toW(p.x, p.y));
    if (hm && hm.t === "dim" && this.o.onMeasure) return this.o.onMeasure(hm, true);
    const f = this.o.page ? null : this.hitDot(p.x, p.y); if (f && this.o.onDot) this.o.onDot(f);
  }
  eraseAt(x, y, first) { const i = this.hitMark(x, y, 16); if (i < 0) return; if (first || !this.erasing) this.snap(); this.erasing = true; this.marks.splice(i, 1); this.commit(); clearTimeout(this.tEr); this.tEr = setTimeout(() => (this.erasing = false), 600); }
  // ---- Zeichnen
  draw(target) {
    const cv = target || this.cv, c = cv.getContext("2d"), d = this.dpr || 1, W = this.o.world, v = this.v; if (!this.w) return;
    c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = THEME.planbg || "#0b0d0f"; c.fillRect(0, 0, this.w, this.h);
    const paper = this.o.page || this.pre;
    if (paper) { c.fillStyle = "#ffffff"; c.fillRect(W.x * v.s + v.tx, W.y * v.s + v.ty, W.w * v.s, W.h * v.s); }
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    const lay = (img, L) => c.drawImage(img, L.x0 * v.s + v.tx, L.y0 * v.s + v.ty, L.w * v.s, L.h * v.s);
    if (this.pre && !this.base) lay(this.pre.img, this.pre);
    if (this.base) lay(this.base.canvas, this.base);
    if (this.sharp) lay(this.sharp.canvas, this.sharp);
    if (!this.o.page && this.o.geo) { const v2 = this.v, pr = { X: 0, Y: 0, pt(x, y) { this.X = x * v2.s + v2.tx; this.Y = -y * v2.s + v2.ty; return true; } };
      geoRender(c, this.o.geo, pr, this.w, this.h, PREF.simple3d ? "box" : this.fastGeo && !target ? "fast" : "detail", 30000); }
    if ((!this.o.page || this.tool === "lit") && this.o.dots) this.drawDots(c);
    this.marks.forEach((m) => this.drawMark(c, m));
    if (this.cur) this.drawMark(c, this.cur);
    if (this.pendA) { const [x, y] = this.toS(...this.pendA); c.strokeStyle = VW.color; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 9, 0, 7); c.moveTo(x - 14, y); c.lineTo(x + 14, y); c.moveTo(x, y - 14); c.lineTo(x, y + 14); c.stroke(); }
    if (this.loupe && !target) this.drawLoupe(c);
    if (this.sel && !target) drawSel(c, this.sel);
  }
  drawDots(c) {
    const dots = this.o.dots(), r = Math.max(4, Math.min(9, (this.o.nn || 0) * this.v.s * 0.32 || 6)), lab = (this.o.nn || 0) * this.v.s > 34;
    const test = this.tool === "lit";
    dots.forEach((f) => { const [x, y] = this.toS(f.x, f.y); if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) return;
      if (test) { const on = litOn(f), sel = VW.lit.has(f.id), R = Math.max(r, 7);        // an = gefüllt in der Lichtfarbe, gewählt aber dunkel = gelber Ring
        if (on) { c.fillStyle = litGlow(); c.beginPath(); c.arc(x, y, R * 2.1, 0, 7); c.fill(); c.strokeStyle = "rgba(17,20,24,.55)"; c.lineWidth = 1.5; c.stroke(); }      // Hof mit Rand: auch weißes Licht auf weißem Papier bleibt sichtbar
        c.fillStyle = on ? litColor() : "rgba(120,130,145,.55)"; c.strokeStyle = on ? "#111418" : "#ffffff"; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.stroke();
        if (sel && !on) { c.strokeStyle = "#111418"; c.lineWidth = 5; c.beginPath(); c.arc(x, y, R + 3, 0, 7); c.stroke(); c.strokeStyle = "#ffc400"; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R + 3, 0, 7); c.stroke(); } }
      else { c.fillStyle = statusColor(f.status); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
      if (lab && f.fid != null && !this.o.page) { c.fillStyle = THEME.text || "#fff"; c.font = "600 11px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "top"; c.fillText(f.fid, x, y + r + 2); } });
  }
  pill(c, text, x, y, color, big) {
    c.font = `700 ${big ? 15 : 13}px system-ui, sans-serif`; const w = c.measureText(text).width + 14, h = big ? 26 : 22;
    c.fillStyle = "#ffffff"; c.strokeStyle = color; c.lineWidth = 2; rrect(c, x - w / 2, y - h / 2, w, h, 7); c.fill(); c.stroke();
    c.fillStyle = "#111418"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, y + 0.5);
  }
  drawMark(c, m) {
    c.strokeStyle = m.c; c.fillStyle = m.c; c.lineCap = "round"; c.lineJoin = "round";
    if (m.t === "pen") { c.lineWidth = 3.2; c.beginPath(); for (let k = 0; k + 1 < m.pts.length; k += 2) { const [x, y] = this.toS(m.pts[k], m.pts[k + 1]); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
    else if (m.t === "dim" && m.b) {
      const [x0, y0] = this.toS(...m.a), [x1, y1] = this.toS(...m.b), l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * 9, ny = (x1 - x0) / l * 9;
      c.lineWidth = 2.4; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.moveTo(x0 - nx, y0 - ny); c.lineTo(x0 + nx, y0 + ny); c.moveTo(x1 - nx, y1 - ny); c.lineTo(x1 + nx, y1 + ny); c.stroke();
      const len = this.lenOf(m); this.pill(c, len == null ? "? m" : fmtLen(len), (x0 + x1) / 2, (y0 + y1) / 2, m.c, m === this.cur || (this.drag && this.drag.m === m));
    } else if (m.t === "note") {
      const [x, y] = this.toS(...m.p); c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
      const t = m.text.length > 30 ? m.text.slice(0, 29) + "…" : m.text; c.font = "700 13px system-ui, sans-serif"; const w = c.measureText(t).width + 14;
      c.fillStyle = "#ffffff"; c.strokeStyle = m.c; c.lineWidth = 2; rrect(c, x + 12, y - 12, w, 24, 7); c.fill(); c.stroke();
      c.fillStyle = "#111418"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t, x + 19, y + 0.5);
    }
  }
  // Lupe beim Messen: zeigt vergrößert, was unter dem Finger liegt
  drawLoupe(c) {
    const p = this.loupe, R = 62, Z = 2.4, d = this.dpr, cx = p.x < this.w / 2 ? this.w - R - 12 : R + 12, cy = R + 12;
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.cv, (p.x - R / Z) * d, (p.y - R / Z) * d, 2 * R / Z * d, 2 * R / Z * d, (cx - R) * d, (cy - R) * d, 2 * R * d, 2 * R * d);
    c.setTransform(d, 0, 0, d, 0, 0); c.restore();
    c.strokeStyle = "#111418"; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    c.strokeStyle = VW.color; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 16, cy); c.lineTo(cx + 16, cy); c.moveTo(cx, cy - 16); c.lineTo(cx, cy + 16); c.stroke();
  }
  jpeg() { const o = document.createElement("canvas"); o.width = this.cv.width; o.height = this.cv.height; const l = this.loupe, pa = this.pendA; this.loupe = null; this.pendA = null; this.draw(o); this.loupe = l; this.pendA = pa; return o.toDataURL("image/jpeg", 0.9); }
}

// ---- 3D-Ansicht (Positionen aus dem MVR): drehen mit einem Finger, zoomen/verschieben mit zwei
class View3D {
  constructor(cv, o) {
    this.cv = cv; this.o = o; this.ptr = new Map();
    const P = o.fixtures.map((f) => [f.x, f.y, f.z]).concat((o.trusses || []).map((t) => [t.x, t.y, t.z]));
    // Kamera auf Lampen und Traversen ausrichten (ein ganzes Gebäude im MVR soll das Bild nicht winzig machen)
    if (o.geo) { const tr = o.geo.inst.filter((i) => i.t === "truss"), use = tr.length || P.length ? tr : o.geo.inst; use.forEach((i) => { for (let c = 0; c < 8; c++) P.push([i.box[c * 3], i.box[c * 3 + 1], i.box[c * 3 + 2]]); }); }
    this.budget = 40000; this.fast = false;
    const mn = [0, 1, 2].map((i) => Math.min(...P.map((p) => p[i]))), mx = [0, 1, 2].map((i) => Math.max(...P.map((p) => p[i])));
    this.z0 = Math.min(0, mn[2]); this.mn = mn; this.mx = mx;
    this.R = Math.max(1000, Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - this.z0) / 2);
    this.home = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (this.z0 + mx[2]) / 2];
    this.preset("iso");
    cv.style.touchAction = "none";
    cv.addEventListener("pointerdown", (e) => { try { cv.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } this.ptr.set(e.pointerId, this.pos(e)); this.moved = false; this.g = this.gest();
      const p0 = this.pos(e); this.sel = this.ptr.size === 1 && VW.tool === "lit" && VW.rect ? { x0: p0.x, y0: p0.y, x1: p0.x, y1: p0.y } : null; });
    cv.addEventListener("pointermove", (e) => this.move(e));
    const end = (e) => { if (!this.ptr.has(e.pointerId)) return; const p = this.pos(e), one = this.ptr.size === 1; this.ptr.delete(e.pointerId); this.g = this.gest();
      const q = this.sel; this.sel = null;
      if (q && one && this.moved && e.type === "pointerup") { const ax = Math.min(q.x0, q.x1), bx = Math.max(q.x0, q.x1), ay = Math.min(q.y0, q.y1), by = Math.max(q.y0, q.y1);
        const l = (this.hits || []).filter(([, x, y]) => x >= ax && x <= bx && y >= ay && y <= by).map((h) => h[0]); if (this.o.onMany) this.o.onMany(l); this.draw(); return; }
      if (q) this.draw();
      if (one && !this.moved && e.type === "pointerup") this.tap(p); };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    cv.addEventListener("wheel", (e) => { e.preventDefault(); this.dist = this.clampD(this.dist * (e.deltaY < 0 ? 0.85 : 1.18)); this.moving(); }, { passive: false });
    this.ro = new ResizeObserver(() => { if (!cv.isConnected) return this.ro.disconnect(); this.draw(); }); this.ro.observe(cv);
  }
  preset(k) { this.t = this.home.slice(); this.dist = this.R * 2.7; const P = { iso: [-0.65, 0.5], top: [0, Math.PI / 2], front: [0, 0.03], side: [-Math.PI / 2, 0.03] }[k]; this.yaw = P[0]; this.pitch = P[1]; this.draw(); }
  clampD(d) { return Math.min(Math.max(d, this.R * 0.15), this.R * 12); }
  // während der Bewegung nur Quader, danach das Drahtgitter nachziehen
  moving() { if (this.o.geo) { this.fast = true; clearTimeout(this.tFast); this.tFast = setTimeout(() => { this.fast = false; this.draw(); }, 160); } this.draw(); }
  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  gest() { const a = [...this.ptr.values()]; if (!a.length) return null; const cx = a.reduce((s, p) => s + p.x, 0) / a.length, cy = a.reduce((s, p) => s + p.y, 0) / a.length;
    return { n: a.length, cx, cy, d: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 : 0, yaw: this.yaw, pitch: this.pitch, dist: this.dist, t: this.t.slice() }; }
  move(e) {
    if (!this.ptr.has(e.pointerId) || !this.g) return; this.ptr.set(e.pointerId, this.pos(e));
    const a = [...this.ptr.values()], g = this.g, cx = a.reduce((s, p) => s + p.x, 0) / a.length, cy = a.reduce((s, p) => s + p.y, 0) / a.length, dx = cx - g.cx, dy = cy - g.cy;
    if (Math.hypot(dx, dy) > 6) this.moved = true;
    if (g.n !== 1) this.sel = null;
    if (this.sel) { this.sel.x1 = a[0].x; this.sel.y1 = a[0].y; if (this.moved) this.draw(); return; }
    if (g.n === 1) { if (!this.moved) return; this.yaw = g.yaw - dx * 0.008; this.pitch = Math.min(Math.PI / 2, Math.max(0.02, g.pitch + dy * 0.008)); }
    else { this.moved = true; const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; this.dist = this.clampD(g.dist * g.d / d);
      const k = g.dist / this.F, cy2 = Math.cos(this.yaw), sy2 = Math.sin(this.yaw), sp = Math.max(0.25, Math.sin(this.pitch));
      this.t = [g.t[0] - dx * k * cy2 + dy * k * sy2 / sp, g.t[1] + dx * k * sy2 + dy * k * cy2 / sp, g.t[2]]; }
    this.moving();
  }
  proj(p) {
    const dx = p[0] - this.t[0], dy = p[1] - this.t[1], dz = p[2] - this.t[2], cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x1 = dx * cy - dy * sy, y1 = dx * sy + dy * cy, depth = y1 * cp - dz * sp + this.dist;
    if (depth < this.R * 0.03) return null;
    return [this.w / 2 + this.F * x1 / depth, this.h / 2 - this.F * (y1 * sp + dz * cp) / depth, depth];
  }
  tap(p) { let best = null, bd = 26; (this.hits || []).forEach(([f, x, y]) => { const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; best = f; } }); if (best && this.o.onTap) this.o.onTap(best); }
  draw() {
    const cv = this.cv, r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5); if (!r.width) return;
    const W = Math.round(r.width * d), H = Math.round(r.height * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    this.w = r.width; this.h = r.height; this.F = Math.min(this.w, this.h) * 1.25;
    const c = cv.getContext("2d"); c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = THEME.planbg || "#0b0d0f"; c.fillRect(0, 0, this.w, this.h);
    const line = (a, b) => { const A = this.proj(a), B = this.proj(b); if (!A || !B) return; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); };
    // Bodenraster
    const span = Math.max(this.mx[0] - this.mn[0], this.mx[1] - this.mn[1], 2000), step = [500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => span / s <= 24) || 100000;
    const gx0 = Math.floor((this.mn[0] - step) / step) * step, gx1 = Math.ceil((this.mx[0] + step) / step) * step, gy0 = Math.floor((this.mn[1] - step) / step) * step, gy1 = Math.ceil((this.mx[1] + step) / step) * step;
    c.strokeStyle = THEME.line || "#3a4048"; c.lineWidth = 1; c.globalAlpha = 0.7;
    for (let x = gx0; x <= gx1 + 1; x += step) line([x, gy0, this.z0], [x, gy1, this.z0]);
    for (let y = gy0; y <= gy1 + 1; y += step) line([gx0, y, this.z0], [gx1, y, this.z0]);
    c.globalAlpha = 1; this.step = step;
    const G = this.o.geo;
    if (G) {
      const T = this.t, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), D = this.dist, F = this.F, hw = this.w / 2, hh = this.h / 2, near = this.R * 0.03;
      const pr = { X: 0, Y: 0, pt(x, y, z) { const dx = x - T[0], dy = y - T[1], dz = z - T[2], x1 = dx * cy - dy * sy, y1 = dx * sy + dy * cy, depth = y1 * cp - dz * sp + D; if (depth < near) return false; this.X = hw + F * x1 / depth; this.Y = hh - F * (y1 * sp + dz * cp) / depth; return true; } };
      const mode = PREF.simple3d ? "box" : this.fast ? "fast" : "detail", t0 = performance.now();
      this.used = geoRender(c, G, pr, this.w, this.h, mode, this.budget);
      if (mode === "detail") { const dt = performance.now() - t0;                    // Menge an die Geschwindigkeit des Geräts anpassen
        if (dt > 70) { if (this.budget <= 6000 && dt > 160 && this.o.onSlow) this.o.onSlow(); this.budget = Math.max(6000, Math.round(this.budget * 0.7)); }
        else if (dt < 22 && this.budget < 70000) this.budget = Math.round(this.budget * 1.15); }
    }
    const items = [], hasTr = G && G.inst.some((i) => i.t === "truss");
    if (!hasTr) (this.o.trusses || []).forEach((t) => { const p = this.proj([t.x, t.y, t.z]); if (p) items.push({ p, truss: t }); });
    this.o.fixtures.forEach((f) => { const p = this.proj([f.x, f.y, f.z]); if (p) items.push({ p, f }); });
    items.sort((a, b) => b.p[2] - a.p[2]);
    const few = this.o.fixtures.length <= 70; this.hits = [];
    items.forEach(({ p, f, truss }) => {
      if (truss) { const s = Math.max(3, Math.min(9, this.F * 200 / p[2])); c.strokeStyle = THEME.gray || "#888"; c.lineWidth = 1.5; c.strokeRect(p[0] - s, p[1] - s, 2 * s, 2 * s); return; }
      const rr = Math.max(3.5, Math.min(13, this.F * 170 / p[2])), col = this.o.color(f);
      c.strokeStyle = col;
      if (PREF.drop !== false) { c.globalAlpha = 0.35; c.lineWidth = 1; line([f.x, f.y, f.z], [f.x, f.y, this.z0]); c.globalAlpha = 1; }
      if (f.dir && PREF.beam !== false) { c.lineWidth = 2; line([f.x, f.y, f.z], [f.x + f.dir[0] * 700, f.y + f.dir[1] * 700, f.z + f.dir[2] * 700]); }
      const isOn = this.o.lit && this.o.lit(f);
      if (isOn) { c.fillStyle = litGlow(); c.beginPath(); c.arc(p[0], p[1], rr * 2.2, 0, 7); c.fill(); }
      c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], rr, 0, 7); c.fill();
      if (!isOn && this.o.sel && this.o.sel(f)) { c.strokeStyle = "#ffc400"; c.lineWidth = 2.5; c.beginPath(); c.arc(p[0], p[1], rr + 3, 0, 7); c.stroke(); }
      if (f.fid != null && (few || rr >= 7)) { c.fillStyle = THEME.text || "#fff"; c.font = "600 11px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "bottom"; c.fillText(f.fid, p[0], p[1] - rr - 2); }
      this.hits.push([f, p[0], p[1]]);
    });
    if (this.sel && this.moved) drawSel(c, this.sel);
    if (this.o.onDraw) this.o.onDraw(this);
  }
}

// ---- Fenster
// Auswahl gilt für einen Plan: anderer Plan oder andere Lampenzahl → leer
function litCheck() { const k = planName() + "|" + (U.patch.fixtures || []).length; if (VW.litKey !== k) { VW.litKey = k; VW.lit = new Set(); } }
// Welt für die Plan-Ansicht: PDF-Seite (Punkte), alte Zeichnung (Bild) oder Lampen-Positionen. Für „Plan ansehen“ und den Plan im Reiter Testen.
async function planScene(cur, alive) {
  const plan = U.patch.plan || {};
  await loadPV();
  const geo = await loadGeo(cur), dots = () => (PV.data && PV.data.fixtures) || [];
  let world, page = null, pre = null, useGeo = null;
  if (plan.pdf || (VW.docs[cur] && VW.docs[cur].bytes)) {
    try { const d = await loadPdfDoc(cur); if (d) { page = d.page; world = { x: 0, y: 0, w: d.w, h: d.h }; } } catch (e) { toast("Plan-PDF nicht lesbar: " + (e.message || e), true); }
    if (!alive()) return null;
  }
  const doc = VW.docs[cur] || {};
  if (page && !doc.base && !doc.prev) { const pr = await api("/api/simple/plan_prev", {}); if (pr && pr.data) { const img = new Image(); img.src = pr.data; try { await img.decode(); doc.prev = { img, x0: 0, y0: 0, w: world.w, h: world.h }; doc.prevSaved = true; } catch (e) { /* ohne Vorschau */ } } }
  if (page) pre = doc.prev || null;
  else if (plan.bg) { const b = await api("/api/simple/plan_bg", {}); if (b && b.data) { const img = new Image(); img.src = b.data; try { await img.decode(); pre = { img, x0: b.x0, y0: b.y0, w: b.w, h: b.h }; } catch (e) { /* ohne Vorschau */ } } }
  if (!world && pre) world = { x: pre.x0, y: pre.y0, w: pre.w, h: pre.h };
  if (!world) { const F = dots(); if (!F.length && !geo) return { empty: true };
    const xs = F.map((f) => f.x), ys = F.map((f) => f.y);
    if (geo) { const tr = geo.inst.filter((i) => i.t === "truss"); (tr.length || F.length ? tr : geo.inst).forEach((i) => { for (let c = 0; c < 8; c++) { xs.push(i.box[c * 3]); ys.push(-i.box[c * 3 + 1]); } }); useGeo = geo; }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), m = Math.max(x1 - x0, y1 - y0, 1) * 0.08;
    world = { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m || 1, h: y1 - y0 + 2 * m || 1 }; }
  if (!alive()) return null;
  // erste ganze Zeichnung merken: in dieser Sitzung sofort wieder da, als kleines Bild auch nach dem Neustart
  const onBase = (L) => { doc.base = L; if (doc.prevSaved) return; doc.prevSaved = true;
    try { const k = Math.min(1, 1500 / Math.max(L.canvas.width, L.canvas.height)), t = document.createElement("canvas"); t.width = Math.round(L.canvas.width * k); t.height = Math.round(L.canvas.height * k);
      t.getContext("2d").drawImage(L.canvas, 0, 0, t.width, t.height); api("/api/simple/plan_prev", { data: t.toDataURL("image/jpeg", 0.7) }); } catch (e) { /* nur Komfort */ } };
  return { world, page, pre, geo, useGeo, doc, dots, onBase, nn: PV.nn, kind: page ? "pdf" : pre ? "bild" : "punkte" };
}
async function openViewer(opt = {}) {
  const plan = U.patch.plan || {};
  if (!canView()) return toast("Dieser Plan hat keine Zeichnung und keine Positionen – PDF oder MVR laden", true);
  const pj = await api("/api/simple/projects"), cur = pj.cur, el = $("#viewer");
  litCheck(); if (!opt.keep && !U.status.effect) VW.lit = new Set();      // woanders gestoppt → Auswahl ist leer (außer man kommt aus „Testen“)
  VW.open = true; VW.cur = cur; VW.tool = opt.tool || "hand"; VW.mode = "2d"; VW.last = null; VW.view = null; VW.v3 = null;
  const has3d = fix3d().length >= 2;
  const tb = (id, icon, label) => `<button data-tool="${id}" aria-label="${label}">${icon}<span>${label}</span></button>`;
  el.innerHTML = `<div class="pvf-head"><button class="icon" id="vwClose" aria-label="Schließen">${ICON.x}</button><b>${esc(planName())}</b><button class="pill" id="vwScale"></button></div>
    <div class="pvf-wrap vw-wrap"><canvas class="pvc" id="vwCv"></canvas><canvas class="pvc hidden" id="vw3d"></canvas>
      <div class="zbtns" id="vwZoom"><button class="zb" data-z="in" aria-label="Vergrößern">${ICON.plus}</button><button class="zb" data-z="out" aria-label="Verkleinern">${ICON.minus}</button><button class="zb" data-z="fit" aria-label="Alles zeigen">${ICON.fit}</button></div>
      <div class="vw-busy hidden" id="vwBusy"><div class="spin sm"></div><span>wird schärfer …</span></div>
      <div class="vw-info hidden" id="vwInfo"></div>
      <div class="vw-views hidden" id="vwViews"><button data-pv="iso">Schräg</button><button data-pv="top">Oben</button><button data-pv="front">Vorne</button><button data-pv="side">Seite</button></div>
      <button class="vw-layers hidden" id="vwLayers">Anzeige</button></div>
    <div class="vw-foot"><div class="vw-tools" id="vwTools">${tb("hand", VICON.hand, "Schieben")}${tb("dim", VICON.ruler, "Messen")}${tb("pen", VICON.pen, "Stift")}${tb("note", VICON.pin, "Notiz")}${tb("erase", VICON.erase, "Löschen")}${tb("lit", VICON.bulb, "Licht")}</div>
      <div class="vw-row"><div class="vw-colors" id="vwColors">${VW_COLORS.map((c) => `<button data-c="${c}" style="--c:${c}" aria-label="Farbe"></button>`).join("")}</div>
        <button class="btn" id="vwUndo" aria-label="Zurück">${VICON.undo}</button><button class="btn" id="vwShare" aria-label="Bild teilen">${ICON.share}</button>${has3d ? `<button class="btn" id="vw3dBtn">${VICON.cube}<span>3D</span></button>` : ""}</div></div>`;
  el.classList.remove("hidden"); document.body.classList.add("noscroll"); litBar(); updateVolKeys();
  $("#vwClose", el).onclick = closeViewer;
  const mr = await api("/api/simple/marks", {});
  if (plan.pdf || (VW.docs[cur] && VW.docs[cur].bytes)) $("#vwBusy", el).classList.remove("hidden");
  const sc = await planScene(cur, () => VW.open && VW.cur === cur);
  if (!sc) return;
  if (sc.empty) { closeViewer(); return toast("Keine Positionen im Plan", true); }
  const { page, pre, doc } = sc;
  const o = { world: sc.world, page, marks: (mr && mr.marks) || [], dots: sc.dots, nn: sc.nn, mm: () => { const s = (U.patch.plan || {}).scale; return s && s.mm > 0 ? s.mm : null; }, onBase: sc.onBase,
    onMeasure: viewerMeasure, onNote: viewerNote, onLight: viewerLight, onLightMany: viewerLightMany, onDot: (f) => { if (U.check) fixtureSheet(f.id); else toast(`FID ${f.fid ?? "–"} · ${f.model}`); } };
  if (sc.useGeo) o.geo = sc.useGeo;
  VW.kind = sc.kind;
  const v = (VW.view = new DocView($("#vwCv", el), o)); v.pre = pre; if (page && doc.base) v.base = doc.base;
  if (!page) $("#vwBusy", el).classList.add("hidden");
  $$("[data-z]", el).forEach((b) => (b.onclick = () => { const z = b.dataset.z; if (VW.mode === "3d") { const t = VW.v3; if (z === "fit") t.preset("iso"); else { t.dist = t.clampD(t.dist * (z === "in" ? 0.7 : 1.4)); t.draw(); } return; }
    if (z === "fit") { v.fit(); v.changed(); } else v.zoomBy(z === "in" ? 1.7 : 1 / 1.7); }));
  $$("[data-tool]", el).forEach((b) => (b.onclick = () => viewerTool(b.dataset.tool)));
  $$("[data-c]", el).forEach((b) => (b.onclick = () => { VW.color = b.dataset.c; viewerUi(); }));
  $("#vwUndo", el).onclick = () => { if (!v.undo()) toast("Nichts zum Zurücknehmen"); viewerUi(); };
  $("#vwShare", el).onclick = () => { const src = VW.mode === "3d" ? $("#vw3d").toDataURL("image/jpeg", 0.9) : v.jpeg();
    shareFile(`Plan ${planName().replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "Plan"} ${fmtDate().replace(/\./g, "-")}.jpg`, u8b64(src.split(",")[1]), "image/jpeg", `Plan ${planName()}`); };
  $("#vwScale", el).onclick = scaleSheet;
  const b3 = $("#vw3dBtn", el); if (b3) b3.onclick = () => viewer3d(VW.mode !== "3d");
  $$("[data-pv]", el).forEach((b) => (b.onclick = () => VW.v3 && VW.v3.preset(b.dataset.pv)));
  $("#vwLayers", el).onclick = layerSheet;
  viewerUi();
  if (!page && plan.bg && !plan.pdf) toast("Für scharfes Zoomen das Plan-PDF einmal neu laden");
}
function closeViewer() {
  if (!VW.open) return; const v = VW.view;
  if (v) { clearTimeout(v.tSave); clearTimeout(v.tSharp); if (v.task) v.task.cancel(); api("/api/simple/marks", { marks: v.marks }); }
  VW.open = false; VW.view = null; VW.v3 = null;
  $("#viewer").classList.add("hidden"); $("#viewer").innerHTML = ""; document.body.classList.remove("noscroll"); litBar(); updateVolKeys();
  if (U.screen === "test") render();
}
function scaleLabel() { const p = U.patch.plan || {}, s = p.scale, parts = []; if (s && s.format) parts.push(s.format); parts.push(s && s.mm > 0 ? s.text || "geeicht" : VW.kind === "punkte" && !planIsMvr() ? "Maße unbekannt" : "Maßstab fehlt"); return parts.join(" · "); }
function viewerUi() {
  const el = $("#viewer"); if (!VW.open) return;
  $$("[data-tool]", el).forEach((b) => b.classList.toggle("sel", b.dataset.tool === VW.tool));
  $$("[data-c]", el).forEach((b) => b.classList.toggle("sel", b.dataset.c === VW.color));
  const s = $("#vwScale", el); if (s) { s.textContent = scaleLabel(); s.classList.toggle("on", !!VW.view && !!VW.view.o.mm()); }
  const is3 = VW.mode === "3d";
  $("#vwCv", el).classList.toggle("hidden", is3); $("#vw3d", el).classList.toggle("hidden", !is3); $("#vwViews", el).classList.toggle("hidden", !is3);
  $("#vwTools", el).classList.toggle("off3", is3); $("#vwColors", el).classList.toggle("off", is3); $("#vwUndo", el).disabled = is3;
  const b3 = $("#vw3dBtn", el); if (b3) { b3.classList.toggle("sel", is3); b3.lastElementChild.textContent = is3 ? "2D" : "3D"; }
  const G = VW.geo[VW.cur]; $("#vwLayers", el).classList.toggle("hidden", !(is3 || (G && G.layers.length > 1 && VW.kind === "punkte")));
  if (VW.tool !== "lit") $("#vwInfo", el).classList.remove("lit");
  if (VW.tool === "lit") viewerLitInfo(); else if (is3 || VW.tool !== "dim") $("#vwInfo", el).classList.add("hidden"); else viewerMeasure(VW.last);
  if (VW.v3 && is3) VW.v3.draw();
  if (VW.view) VW.view.draw();
}
function viewerTool(t) {
  if (VW.mode === "3d") { if (t !== "lit") return; t = VW.tool === "lit" ? "hand" : "lit"; }      // in 3D gibt es nur das Licht-Werkzeug (an/aus)
  VW.tool = t; if (VW.view) { VW.view.pendA = null; VW.view.cur = null; }
  if (t === "dim" && VW.view && !VW.view.o.mm()) toast("Kein Maßstab bekannt: bekannte Strecke messen (z. B. eine 3-m-Traverse) und „Eichen“ tippen");
  viewerUi();
}
// Anzeige beim Messen: Länge groß, darunter Eichen/Löschen
function viewerMeasure(m) {
  const el = $("#vwInfo"), v = VW.view; if (!el || !v) return; if (m !== undefined) VW.last = m;
  if (VW.tool !== "dim") { if (m) viewerTool("dim"); else return; }
  el.classList.remove("hidden");
  const cur = VW.last && v.marks.includes(VW.last) || (VW.last && v.cur === VW.last) ? VW.last : null;
  if (!cur || !cur.b) { el.innerHTML = `<span class="muted">${v.pendA ? "Jetzt den zweiten Punkt antippen" : "Zwei Punkte antippen – oder von Punkt zu Punkt ziehen"}</span>`; return; }
  const len = v.lenOf(cur), dx = Math.abs(cur.b[0] - cur.a[0]), dy = Math.abs(cur.b[1] - cur.a[1]), mm = v.o.mm();
  el.innerHTML = `<b class="vw-len">${len == null ? "? m" : fmtLen(len)}</b>${mm ? `<span class="muted">↔ ${fmtLen(dx * mm / 1000)} · ↕ ${fmtLen(dy * mm / 1000)}</span>` : `<span class="muted">Maßstab fehlt</span>`}
    <button class="act ${mm ? "" : "amber"}" id="vwCal">Eichen</button>`;
  $("#vwCal", el).onclick = () => calibrateSheet(cur);
}
// Bekannte Strecke: daraus den Maßstab berechnen
function calibrateSheet(m) {
  const v = VW.view, d = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]); if (!(d > 0)) return;
  const now = v.lenOf(m);
  sheet(`<h2>Maßstab eichen</h2><p class="muted">Wie lang ist die gemessene Strecke wirklich? Am besten eine lange, bekannte Strecke nehmen – z. B. mehrere Traversenstücke.</p>
    <div class="vw-field"><input class="text" id="clLen" inputmode="decimal" value="${now ? now.toFixed(2).replace(".", ",") : ""}" placeholder="z. B. 3,00"><span class="unit">m</span></div>
    <button class="big amber" id="clOk">Übernehmen</button>`, (b) => {
    const i = $("#clLen", b); i.focus(); i.select();
    const ok = async () => {
      const L = parseFloat(i.value.replace(",", ".")); if (!(L > 0)) return toast("Bitte die Länge in Metern eingeben", true);
      const mm = L * 1000 / d, n = VW.kind === "punkte" ? null : Math.round(mm / window.PdfPlan.MM_PT);
      await api("/api/simple/plan_scale", { mm, src: "hand", text: n ? `ca. 1:${n} (geeicht)` : "geeicht" });
      U.patch = await api("/api/patch"); closeSheet(); vib("ok"); toast("Maßstab geeicht – alle Maße rechnen jetzt damit"); viewerUi();
    };
    $("#clOk", b).onclick = ok; i.onkeydown = (e) => { if (e.key === "Enter") ok(); };
  });
}
function scaleSheet() {
  const p = U.patch.plan || {}, s = p.scale || {}, v = VW.view, isPdf = VW.kind !== "punkte";
  const src = { kopf: "aus dem Plankopf gelesen", zeichnung: "aus den Maßen in der Zeichnung berechnet", hand: "von Hand geeicht", mvr: "Maße stehen im MVR", eingabe: "von Hand eingetragen" }[s.src] || "";
  const pg = v && v.o.page ? `${Math.round(v.o.world.w * window.PdfPlan.MM_PT)} × ${Math.round(v.o.world.h * window.PdfPlan.MM_PT)} mm` : "";
  sheet(`<h2>Format und Maßstab</h2>
    <div class="card list">${s.format || pg ? `<div class="srow"><span class="slabel">Papier</span><span class="sval left">${esc(s.format || "")}${pg ? `<small class="muted"> ${s.format ? "· " : ""}PDF-Seite ${pg}</small>` : ""}</span></div>` : ""}
      <div class="srow"><span class="slabel">Maßstab</span><span class="sval left">${s.mm > 0 ? esc(s.text || "geeicht") : "nicht bekannt"}${src ? `<small class="muted"> · ${src}</small>` : ""}</span></div></div>
    ${s.note ? `<p class="muted">${esc(s.note)}</p>` : ""}
    <p class="muted small">Gemessen wird auf der Zeichnung. Die Genauigkeit hängt davon ab, wie genau die Punkte sitzen – weit hineinzoomen hilft.</p>
    ${isPdf ? `<button class="big dark" id="scType">Maßstab eintippen <small>· 1 : …</small></button>` : ""}
    <button class="big dark" id="scCal">Über eine bekannte Strecke eichen</button>`, (b) => {
    const t = $("#scType", b); if (t) t.onclick = async () => {
      const n = await askNumber("Maßstab 1 : …", "Gilt für die Zeichnung auf der PDF-Seite.", s.mm > 0 ? Math.round(s.mm / window.PdfPlan.MM_PT) : "", 5000);
      if (!n) return; await api("/api/simple/plan_scale", { mm: n * window.PdfPlan.MM_PT, src: "eingabe", text: "1:" + n }); U.patch = await api("/api/patch"); viewerUi();
    };
    $("#scCal", b).onclick = () => { closeSheet(); viewerTool("dim"); toast("Bekannte Strecke messen, dann „Eichen“ tippen"); };
  });
}
function viewerNote(m, at) {
  const v = VW.view;
  sheet(`<h2>${m ? "Notiz ändern" : "Notiz"}</h2><input class="text" id="ntText" maxlength="80" value="${m ? esc(m.text) : ""}" placeholder="z. B. Kabelweg, Strom fehlt, Lampe defekt">
    <button class="big amber" id="ntOk">Speichern</button>${m ? `<button class="big dark" id="ntDel">Notiz löschen</button>` : ""}`, (b) => {
    const i = $("#ntText", b); i.focus();
    const ok = () => { const t = i.value.trim(); if (!t) return toast("Bitte Text eingeben", true); v.snap(); if (m) m.text = t; else v.marks.push({ t: "note", c: VW.color, p: at, text: t }); closeSheet(); v.commit(); };
    $("#ntOk", b).onclick = ok; i.onkeydown = (e) => { if (e.key === "Enter") ok(); };
    const d = $("#ntDel", b); if (d) d.onclick = () => { v.snap(); v.marks.splice(v.marks.indexOf(m), 1); closeSheet(); v.commit(); };
  });
}
function viewer3d(on) {
  VW.mode = on ? "3d" : "2d";
  if (on && !VW.v3) {
    const st = {}; ((PV.data && PV.data.fixtures) || []).forEach((f) => (st[f.id] = f.status));
    VW.v3 = new View3D($("#vw3d"), { geo: VW.geo[VW.cur] || null, lit: (f) => VW.tool === "lit" && litOn(f), sel: (f) => VW.tool === "lit" && VW.lit.has(f.id), onMany: viewerLightMany, onSlow: () => { if (VW.slowHint) return; VW.slowHint = true; toast("3D läuft zäh – unter Einstellungen „Einfache 3D-Ansicht“ einschalten oder Ebenen ausblenden"); },
      fixtures: fix3d(), trusses: ((U.patch.plan || {}).trusses || []).filter((t) => t.x != null), color: (f) => (VW.tool === "lit" ? (litOn(f) ? litColor() : "#7c8794") : statusColor(st[f.id] || "unknown")),
      onTap: (f) => { if (VW.tool === "lit") return viewerLight(f); if (U.check) fixtureSheet(f.id); else toast(`FID ${f.fid ?? "–"} · ${f.model} · Höhe ${fmtLen(f.z / 1000)}`); },
      onDraw: (t) => { const i = $("#vwInfo"); if (i && VW.mode === "3d" && VW.tool !== "lit") { i.classList.remove("hidden"); const G2 = t.o.geo, n = G2 ? G2.inst.filter((x) => !G2.hidden.has(x.l)).length : 0;
        i.innerHTML = `<span class="muted">Raster ${fmtLen(t.step / 1000)} · Höhe bis ${fmtLen((t.mx[2] - t.z0) / 1000)}${n ? ` · ${n} Objekte${PREF.simple3d ? " als Quader" : ""}` : ""} · ein Finger dreht, zwei schieben und zoomen</span>`; } } });
  }
  if (VW.tool !== "lit") VW.tool = "hand";
  viewerUi(); if (on) VW.v3.draw();
}
// ---- Licht: Lampen im Plan antippen und anschalten (über DMX auf ihrer Adresse – ohne RDM)
const TP = { wrap: null, view: null, key: "", rect: false, loading: false };      // Plan im Reiter Testen (siehe 50_test.js)
// Welche Lampen leuchten gerade wirklich (aus dem Status der Engine): alle einer „an“-Liste oder die eine im Chaser
let litFor = null, litIds = null;
function litOn(f) { const e = U.status.effect; if (!e || e.kind !== "walk") return false;
  if (!e.all_on) return !!e.fixture && e.fixture.id != null && e.fixture.id === f.id;
  if (litFor !== e) { litFor = e; litIds = new Set(e.ids || []); } return litIds.has(f.id); }
function selToggle(f) { if (VW.lit.has(f.id)) VW.lit.delete(f.id); else VW.lit.add(f.id); vib("tick"); }
// Rahmen: alles darin wird gewählt. Ist schon alles im Rahmen gewählt, wird es abgewählt.
function selMany(l, verb = ["an", "aus"]) {
  if (!l.length) { toast("Keine Lampe im Rahmen"); return false; }
  const off = l.every((f) => VW.lit.has(f.id));
  l.forEach((f) => (off ? VW.lit.delete(f.id) : VW.lit.add(f.id)));
  vib("tick"); toast(`${l.length} ${l.length === 1 ? "Lampe" : "Lampen"} ${off ? verb[1] : verb[0]}`); return true;
}
function viewerLight(f) { selToggle(f); viewerLitSend(); viewerUi(); }
function viewerLightMany(l) { if (selMany(l)) { viewerLitSend(); viewerUi(); } }
// Status hat sich geändert (Chaser einen Schritt weiter, Lampen an/aus): Punkte neu malen
function viewerStatus() {
  if (TP.view && U.screen === "test") TP.view.draw();
  if (!VW.open) return;
  if (VW.mode === "3d" && VW.v3) VW.v3.draw(); else if (VW.view) VW.view.draw();
  const t = $("#vlTxt"); if (t && VW.tool === "lit") { t.textContent = litText(); const n = $("#vlN"); if (n) n.textContent = VW.lit.size; }
}
const LITC = [["Weiß", "#ffffff"], ["Warmweiß", "#ffb060"], ["Rot", "#ff2a1f"], ["Orange", "#ff7a00"], ["Gelb", "#ffd21f"], ["Grün", "#22d45a"], ["Cyan", "#19d3e6"], ["Blau", "#2f5bff"], ["Violett", "#8a3dff"], ["Magenta", "#ff2fd0"]];
const LITSPEED = [[3, "Langsam"], [1.5, "Mittel"], [0.6, "Schnell"]];
const light = () => PREF.light || (PREF.light = { color: "#ffffff", color2: "#2f6bff", level: 100, pulse: "", speed: 1.5, hard: false });
const litColor = () => light().color;
const MOVES = [["", "Aus"], ["pan", "Schwenken"], ["tilt", "Neigen"], ["circle", "Kreis"]], MSIZE = [[0.04, "Klein"], [0.1, "Mittel"], [0.2, "Groß"]], MSPEED = [[8, "Langsam"], [4, "Mittel"], [2, "Schnell"]];
const moveOn = () => { const M = VW.move; return !!M.kind || M.pan !== 0.5 || M.tilt !== 0.5; };
const pct = (x) => Math.round(x * 100);
function moveText() { const M = VW.move, nm = (l, v) => (l.find(([k]) => k === v) || ["", ""])[1], pos = M.pan !== 0.5 || M.tilt !== 0.5 ? `Pan ${pct(M.pan)} % · Tilt ${pct(M.tilt)} %` : "";
  return M.kind ? [nm(MOVES, M.kind), nm(MSIZE, M.size).toLowerCase(), nm(MSPEED, M.speed).toLowerCase(), pos].filter(Boolean).join(" · ") : pos || "aus"; }
const lightParams = () => { const L = light(), M = VW.move; return { color: L.color, level: Math.round(255 * (L.level || 100) / 100), pulse: L.pulse || "", color2: L.color2, period: L.speed || 1.5, hard: !!L.hard,
  ...(moveOn() ? { pan: M.pan, tilt: M.tilt, move: M.kind, move_size: M.size, move_period: M.speed } : {}) }; };
// Bewegung verlangt, aber keine der Lampen hat Pan/Tilt → einmal sagen, nicht bei jedem Verstellen
function moveHint(r) { if (!moveOn() || !r || r.ok === false) return; if (r.movers) { VW.noMove = false; return; } if (!VW.noMove) { VW.noMove = true; toast("Keine dieser Lampen hat Pan und Tilt, die die App kennt", true); } }
function litText() { const n = VW.lit.size, e = U.status.effect, on = !!(e && e.kind === "walk" && e.all_on), L = light();
  return `${n === 1 ? "Lampe" : "Lampen"} ${on || !n ? "an" : e ? "gewählt · Chaser läuft" : "gewählt · aus"} · ${VW.rect ? "Rahmen ziehen, zwei Finger schieben" : "antippen schaltet"}${L.pulse ? " · pulsiert" : ""}${VW.move.kind ? " · bewegt" : ""}${sacnOn() ? " · sACN" : ""}`; }
const litGlow = () => { const c = light().color; return `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},.3)`; };
function hueHex(h) { const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0"); }; return "#" + f(5) + f(3) + f(1); }
function hexHue(hex) { const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return Math.round((h * 60 + 360) % 360); }
function drawSel(c, q) { const x = Math.min(q.x0, q.x1), y = Math.min(q.y0, q.y1), w = Math.abs(q.x1 - q.x0), h = Math.abs(q.y1 - q.y0); if (w < 3 && h < 3) return;
  c.save(); c.fillStyle = "rgba(255,196,0,.14)"; c.fillRect(x, y, w, h); c.strokeStyle = "#ffc400"; c.lineWidth = 2; c.setLineDash([7, 5]); c.strokeRect(x, y, w, h); c.restore(); }
function viewerLitSend() {
  clearTimeout(VW.tLit);
  VW.tLit = setTimeout(async () => {
    const ids = [...VW.lit];
    if (!ids.length) return api("/api/simple/stop", {});
    const r = await api("/api/simple/walk", { ids, all_on: true, interval: 0, title: "Im Plan angeschaltet", ...lightParams() });
    moveHint(r);
    if (r && r.ok === false) toast(r.error || "Lampen lassen sich nicht anschalten", true);
    else if (r && r.count < ids.length) toast(`${ids.length - r.count} gewählte Lampen haben keine Adresse im Plan`, true);
  }, 80);
}
function viewerLitInfo() {
  const el = $("#vwInfo"); if (!el) return; el.classList.remove("hidden"); el.classList.add("lit");
  const n = VW.lit.size, L = light(), all = (PV.data && PV.data.fixtures) || [];
  const sw = L.pulse === "color" ? `linear-gradient(90deg, ${L.color} 50%, ${L.color2} 50%)` : L.pulse === "dim" ? `linear-gradient(90deg, ${L.color} 50%, #1b1f24 50%)` : L.color;
  el.innerHTML = `<div class="vl-top"><b class="vw-len" id="vlN">${n}</b><span class="muted" id="vlTxt">${litText()}</span></div>
    <div class="vl-row"><button class="act ${VW.rect ? "sel" : ""}" id="vlRect" aria-pressed="${VW.rect ? "true" : "false"}">${VICON.frame}<span>Rahmen</span></button>
    <button class="act" id="vlCol"><i class="vl-sw" style="background:${sw}"></i><span>Farbe</span></button>
    <button class="act ${moveOn() ? "mark" : ""}" id="vlMove">${VICON.move}<span>Bewegen</span></button>
    <button class="act" id="vlAll">Alle an</button><button class="act ${n ? "amber" : ""}" id="vlOff">Alle aus</button></div>`;
  $("#vlRect", el).onclick = () => { VW.rect = !VW.rect; viewerUi(); };
  $("#vlCol", el).onclick = () => lightSheet(() => { viewerLitSend(); viewerUi(); }, () => VW.lit.size > 0);
  $("#vlMove", el).onclick = () => moveSheet(() => { viewerLitSend(); viewerUi(); }, () => VW.lit.size > 0);
  $("#vlAll", el).onclick = () => { VW.lit = new Set(all.map((f) => f.id)); viewerLitSend(); viewerUi(); };
  $("#vlOff", el).onclick = () => { VW.lit = new Set(); viewerLitSend(); viewerUi(); };
}
// Farbe, Helligkeit und Pulsieren für die im Plan angeschalteten Lampen – wirkt sofort
function lightSheet(onChange, active) {
  const L = light();
  const sws = (key, cur) => `<div class="colors five">${LITC.map(([n, c]) => `<button class="color ${cur.toLowerCase() === c ? "sel" : ""}" data-${key}="${c}" style="background:${c}" aria-label="${n}"></button>`).join("")}</div>
    <input type="range" class="slider hue" data-hue="${key}" min="0" max="359" value="${hexHue(cur)}" aria-label="Eigene Farbe">`;
  const seg = (key, opts, cur) => `<div class="seg plain">${opts.map(([v, t]) => `<button data-${key}="${v}" class="${String(cur) === String(v) ? "sel" : ""}">${t}</button>`).join("")}</div>`;
  const paint = () => sheet(`<h2>Farbe und Pulsieren</h2>
    <div class="label">Farbe</div>${sws("c1", L.color)}
    <div class="label">Helligkeit <b id="lsLv">${L.level} %</b></div><input type="range" class="slider" id="lsLevel" min="5" max="100" step="5" value="${L.level}">
    <div class="label">Pulsieren</div>${seg("pu", [["", "Aus"], ["dim", "Hell / Dunkel"], ["color", "2 Farben"]], L.pulse || "")}
    ${L.pulse === "color" ? `<div class="label">Zweite Farbe</div>${sws("c2", L.color2)}` : ""}
    ${L.pulse ? `<div class="label">Tempo</div>${seg("sp", LITSPEED, L.speed)}<div class="label">Wechsel</div>${seg("hd", [["0", "Weich"], ["1", "Hart"]], L.hard ? "1" : "0")}
      ${L.pulse === "color" ? `<p class="muted small">Bei Lampen mit Farbrad besser „Hart“ – weich fährt das Rad durch die Farben dazwischen.</p>` : ""}` : ""}
    <p class="muted small">${active() ? "Wirkt sofort auf die Lampen, die gerade an sind." : "Noch keine Lampe an – die Einstellung gilt für die nächsten."} Lampen ohne Farbmischung leuchten einfach in ihrer Farbe.</p>
    <button class="big amber" id="lsOk">Fertig</button>`, (b) => {
    const done = (re) => { savePref(); onChange(); if (re) { const y = $("#sheetIn").scrollTop; paint(); $("#sheetIn").scrollTop = y; } };
    $$("[data-c1]", b).forEach((x) => (x.onclick = () => { L.color = x.dataset.c1; done(true); }));
    $$("[data-c2]", b).forEach((x) => (x.onclick = () => { L.color2 = x.dataset.c2; done(true); }));
    $$("[data-hue]", b).forEach((x) => { x.oninput = () => { L[x.dataset.hue === "c1" ? "color" : "color2"] = hueHex(+x.value); $$(`[data-${x.dataset.hue}]`, b).forEach((q) => q.classList.remove("sel")); savePref(); onChange(); }; });
    $("#lsLevel", b).oninput = (e) => { L.level = +e.target.value; $("#lsLv", b).textContent = L.level + " %"; savePref(); onChange(); };
    $$("[data-pu]", b).forEach((x) => (x.onclick = () => { L.pulse = x.dataset.pu; done(true); }));
    $$("[data-sp]", b).forEach((x) => (x.onclick = () => { L.speed = +x.dataset.sp; done(true); }));
    $$("[data-hd]", b).forEach((x) => (x.onclick = () => { L.hard = x.dataset.hd === "1"; done(true); }));
    $("#lsOk", b).onclick = closeSheet;
  });
  paint();
}
// Bewegung für Lampen mit Pan/Tilt: Position mit dem Finger im Feld setzen, dazu Schwenken, Neigen oder Kreis – wirkt sofort
function moveSheet(onChange, active) {
  const M = VW.move, seg = (key, opts, cur) => `<div class="seg plain">${opts.map(([v, t]) => `<button data-${key}="${v}" class="${String(cur) === String(v) ? "sel" : ""}">${t}</button>`).join("")}</div>`;
  const paint = () => sheet(`<h2>Bewegung</h2>
    <div class="label">Position <b id="mvPos">Pan ${pct(M.pan)} % · Tilt ${pct(M.tilt)} %</b></div>
    <div class="ptpad" id="mvPad" role="slider" aria-label="Pan und Tilt"><i class="ptx"></i><i class="pty"></i><i class="ptdot" id="mvDot" style="left:${M.pan * 100}%;top:${(1 - M.tilt) * 100}%"></i><span class="ptl l">Pan</span><span class="ptl t">Tilt</span></div>
    <button class="btn" id="mvMid">Zurück zur Mitte</button>
    <div class="label">Bewegung</div><div class="seg plain four">${MOVES.map(([v, t]) => `<button data-mk="${v}" class="${M.kind === v ? "sel" : ""}">${t}</button>`).join("")}</div>
    ${M.kind ? `<div class="label">Größe</div>${seg("ms", MSIZE, M.size)}<div class="label">Tempo</div>${seg("mp", MSPEED, M.speed)}` : ""}
    <p class="muted small">Nur für Lampen mit Pan und Tilt (Moving Heads), deren Typ die App kennt. ${active() ? "Wirkt sofort – die Köpfe fahren wirklich." : "Gilt, sobald Lampen an sind – die Köpfe fahren dann wirklich."} Vorher schauen, ob Platz ist.</p>
    <button class="big amber" id="mvOk">Fertig</button>`, (b) => {
    const done = () => { onChange(); const y = $("#sheetIn").scrollTop; paint(); $("#sheetIn").scrollTop = y; };
    const pad = $("#mvPad", b), dot = $("#mvDot", b), lab = $("#mvPos", b);
    const set = (e) => { const r = pad.getBoundingClientRect(); M.pan = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100) / 100; M.tilt = Math.round(Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) * 100) / 100;
      dot.style.left = M.pan * 100 + "%"; dot.style.top = (1 - M.tilt) * 100 + "%"; lab.textContent = `Pan ${pct(M.pan)} % · Tilt ${pct(M.tilt)} %`; onChange(); };
    let down = false;
    pad.addEventListener("pointerdown", (e) => { down = true; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* nur Komfort */ } set(e); e.preventDefault(); });
    pad.addEventListener("pointermove", (e) => { if (down) set(e); });
    ["pointerup", "pointercancel"].forEach((n) => pad.addEventListener(n, () => (down = false)));
    $("#mvMid", b).onclick = () => { M.pan = 0.5; M.tilt = 0.5; done(); };
    $$("[data-mk]", b).forEach((x) => (x.onclick = () => { M.kind = x.dataset.mk; done(); }));
    $$("[data-ms]", b).forEach((x) => (x.onclick = () => { M.size = +x.dataset.ms; done(); }));
    $$("[data-mp]", b).forEach((x) => (x.onclick = () => { M.speed = +x.dataset.mp; done(); }));
    $("#mvOk", b).onclick = closeSheet;
  });
  paint();
}

// Anzeige: Striche an den Lampen (3D) und Ebenen aus dem MVR ein- und ausblenden
function layerSheet() {
  const G = VW.geo[VW.cur], is3 = VW.mode === "3d";
  const cnt = G ? G.layers.map(() => 0) : []; if (G) G.inst.forEach((i) => cnt[i.l]++);
  const order = G ? G.layers.map((n, i) => i).filter((i) => cnt[i]).sort((a, b) => G.layers[a].localeCompare(G.layers[b], "de", { numeric: true })) : [];
  const chk = (id, on, title, sub) => `<label class="check lyrow"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span>${title}<small>${sub}</small></span></label>`;
  sheet(`<h2>Anzeige</h2>
    ${is3 ? `<div class="label">Lampen</div><div class="card list">${chk("lyDrop", PREF.drop !== false, "Striche zum Boden", "dünne Linie unter jeder Lampe – zeigt, wo sie über dem Boden hängt")}${chk("lyBeam", PREF.beam !== false, "Blickrichtung", "kurzer Strich in Leuchtrichtung")}</div>` : ""}
    ${order.length > 1 ? `<div class="label">Ebenen aus dem MVR</div><div class="two"><button class="btn" id="lyAll">Alle an</button><button class="btn" id="lyNone">Alle aus</button></div>
    <div class="card list">${order.map((i) => `<label class="check lyrow"><input type="checkbox" data-ly="${i}" ${G.hidden.has(i) ? "" : "checked"}><span>${esc(G.layers[i] || "ohne Ebene")}<small>${cnt[i]} Objekte</small></span></label>`).join("")}</div>` : ""}`, (b) => {
    const redraw = () => { if (VW.v3) VW.v3.draw(); if (VW.view) VW.view.draw(); };
    const d = $("#lyDrop", b); if (d) d.onchange = () => { PREF.drop = d.checked; savePref(); redraw(); };
    const bm = $("#lyBeam", b); if (bm) bm.onchange = () => { PREF.beam = bm.checked; savePref(); redraw(); };
    if (!G) return;
    const apply = () => { G.hidden = new Set($$("[data-ly]", b).filter((c) => !c.checked).map((c) => +c.dataset.ly));
      try { localStorage.setItem("rdm.layers." + VW.cur, JSON.stringify([...G.hidden].map((i) => G.layers[i]))); } catch (e) { /* nur Komfort */ }
      redraw(); };
    $$("[data-ly]", b).forEach((c) => (c.onchange = apply));
    const al = $("#lyAll", b); if (al) al.onclick = () => { $$("[data-ly]", b).forEach((c) => (c.checked = true)); apply(); };
    const no = $("#lyNone", b); if (no) no.onclick = () => { $$("[data-ly]", b).forEach((c) => (c.checked = false)); apply(); };
  });
}
