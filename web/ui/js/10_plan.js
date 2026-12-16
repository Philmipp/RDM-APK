// ------------------------------------------------------------ Plan laden, gespeicherte Pläne
const fmtDate = (t) => { const d = new Date(t || Date.now()); return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }); };
const spinner = (t) => `<div class="center"><div class="spin"></div><p class="muted">${t}</p></div>`;
async function planChanged() {
  U.patch = await api("/api/patch"); U.check = null; U.pick = null; PV.data = null;
  if (U.screen === "addr") loadTypes(); else render();
}
async function planSheet() {
  const pj = await api("/api/simple/projects"), list = pj.list || [], cur = list.find((p) => p.id === pj.cur), others = list.filter((p) => p.id !== pj.cur);
  sheet(`<h2>Plan</h2>
    ${cur ? `<div class="card plancur"><div><b>${esc(cur.name)}</b><span class="muted">${cur.count} Lampen · ist geladen</span></div><button class="mini" id="pRen" aria-label="Umbenennen">${svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 20)}</button></div>`
      : `<p class="muted">Kein Plan geladen. Ohne Plan setzt Adressieren Modus und Startadresse direkt, Testen läuft nach Strang oder Adresse.</p>`}
    ${cur && canView() ? `<button class="big amber" id="pView">Plan ansehen <small>· messen, markieren${fix3d().length >= 2 ? ", 3D" : ""}</small></button>` : ""}
    <button class="big ${cur && canView() ? "dark" : "amber"}" id="pFile">Plan laden <small>· PDF, CSV oder MVR</small></button>
    <button class="big dark" id="pPaste">Liste als Text einfügen</button>
    ${window.DEMO_CSV ? '<button class="big dark" id="pDemo">Beispiel: Messestand</button>' : ""}
    ${others.length ? `<h3>Gespeicherte Pläne</h3>${others.map((p) => `<div class="prow"><button class="rowbtn" data-open="${p.id}"><b>${esc(p.name)}</b><small>${p.count} Lampen · ${fmtDate(p.updated)}</small></button>
      <button class="mini" data-del="${p.id}" aria-label="${esc(p.name)} löschen">${ICON.x}</button></div>`).join("")}` : ""}
    ${cur ? `<button class="btn wide" id="pStock">${ICON.list} Lampenliste: Typen, Anzahl, Modus</button>` : ""}
    ${cur ? `<div class="two"><button class="btn" id="pCsv">${ICON.share} Als CSV teilen</button><button class="btn" id="pClose">Ohne Plan</button></div>` : ""}
    <p class="muted small">PDF: Lichtplan mit Beschriftung je Lampe (Typ, Universum/Adresse wie 1/121, FID). CSV: Spalten FID; Lampe; Mode; Adresse (z. B. 1.121); Kanäle. Jeder geladene Plan bleibt gespeichert – so lassen sich Stände zu Hause vorbereiten.</p>`, (b) => {
    $("#pFile", b).onclick = () => { closeSheet(); $("#file").click(); };
    const pv = $("#pView", b); if (pv) pv.onclick = () => { closeSheet(); openViewer(); };
    $("#pPaste", b).onclick = pasteSheet;
    const d = $("#pDemo", b); if (d) d.onclick = async () => { closeSheet(); if (await importCsv(window.DEMO_CSV, "Beispiel Messestand")) { if (window.__demoBg) await window.__demoBg(); planChanged(); } };
    $$("[data-open]", b).forEach((x) => (x.onclick = async () => {
      const r = await api("/api/simple/project_open", { id: x.dataset.open });
      if (r.ok === false) return toast(r.error || "Plan nicht gefunden", true);
      closeSheet(); toast(`Plan geladen: ${r.count} Lampen`); planChanged();
    }));
    $$("[data-del]", b).forEach((x) => (x.onclick = async () => {
      const p = list.find((q) => q.id === x.dataset.del);
      if (!(await ask("Plan löschen?", `„${esc(p.name)}“ mit ${p.count} Lampen wird vom Handy gelöscht.`, "Löschen", "Behalten", true))) return planSheet();
      await api("/api/simple/project_delete", { id: p.id }); planSheet();
    }));
    const sk = $("#pStock", b); if (sk) sk.onclick = () => { closeSheet(); go("stock"); };
    const rn = $("#pRen", b); if (rn) rn.onclick = () => renameSheet(cur);
    const cs = $("#pCsv", b); if (cs) cs.onclick = async () => {
      const t = await (await fetch("/api/patch/export.csv")).text();
      shareFile(`${cur.name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "plan"}.csv`, enc8(t), "text/csv", `Plan ${cur.name}`);
    };
    const cl = $("#pClose", b); if (cl) cl.onclick = async () => { await api("/api/simple/project_close", {}); closeSheet(); toast("Ohne Plan – der Plan bleibt gespeichert"); planChanged(); };
  });
}
function renameSheet(p) {
  sheet(`<h2>Plan umbenennen</h2><input class="text" id="rnName" value="${esc(p.name)}" maxlength="60"><button class="big amber" id="rnOk">Speichern</button>`, (b) => {
    const i = $("#rnName", b); i.focus(); i.select();
    $("#rnOk", b).onclick = async () => { await api("/api/simple/project_rename", { id: p.id, name: i.value }); U.patch = await api("/api/patch"); planSheet(); render(); };
  });
}
// Lampentyp umbenennen (Import-Übersicht und Lampenliste)
function renameType(from, done) {
  sheet(`<h2>Typ umbenennen</h2><p class="muted">Gilt für alle Lampen dieses Typs im Plan. Tipp: Den Namen so lassen, wie die Lampe sich per RDM meldet (z. B. „Q-8 RGBW“), dann findet die App sie leichter.</p>
    <input class="text" id="rtName" value="${esc(from)}" maxlength="60"><button class="big amber" id="rtOk">Speichern</button>`, (b) => {
    const i = $("#rtName", b); i.focus(); i.select();
    const ok = () => { const v = i.value.trim(); if (!v) return toast("Bitte einen Namen eingeben", true); closeSheet(); if (v !== from) done(v); };
    $("#rtOk", b).onclick = ok; i.onkeydown = (e) => { if (e.key === "Enter") ok(); };
  });
}
function pasteSheet() {
  sheet(`<h2>Liste einfügen</h2><p class="muted">Aus Excel, Numbers oder einer Mail kopieren und hier einfügen – erste Zeile mit den Spaltennamen.</p>
    <textarea id="pText" class="text area" placeholder="FID;Lampe;Mode;Adresse&#10;101;Robe Spiider;Mode 1;1.1&#10;102;Robe Spiider;Mode 1;1.49"></textarea>
    <button class="big amber" id="pOk">Übernehmen</button>`, (b) => {
    $("#pOk", b).onclick = async () => {
      const t = $("#pText", b).value; if (!t.trim()) return toast("Nichts eingefügt", true);
      if (await importCsv(t.replace(/\t/g, ";"), "Eingefügte Liste " + fmtDate())) { closeSheet(); planChanged(); }
    };
  });
}
async function importCsv(text, name) {
  const r = await api("/api/simple/import", { csv: text, name, universe_offset: -1 });
  if (r.ok === false) { toast(r.error || "Plan nicht lesbar", true); return false; }
  toast(`Plan geladen: ${r.count} Lampen`); return true;
}
async function loadPlanFile(file) {
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") return importPdf(file);
  if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) return toast("Tabellen bitte als CSV speichern – oder Zellen kopieren und unter Plan › „Liste als Text einfügen“ einfügen", true);
  if (/\.mvr$/i.test(file.name)) {
    sheet(`<h2>MVR wird gelesen …</h2>${spinner(esc(file.name))}`);
    const r = await api("/api/simple/import_mvr", { name: file.name.replace(/\.mvr$/i, ""), data: b64u8(new Uint8Array(await file.arrayBuffer())), universe_offset: -1 });
    closeSheet();
    if (r.ok === false) return toast(r.error || "MVR nicht lesbar", true);
    toast(`Plan geladen: ${r.count} Lampen${r.gdtf ? `, ${r.gdtf} GDTF-Profile` : ""}${r.geo && r.geo.objects ? `, ${r.geo.objects} 3D-Objekte` : ""}`); return planChanged();
  }
  const text = await file.text();
  if (/^PK/.test(text)) return toast("Diese Datei ist kein CSV – bitte als CSV (Trennzeichen ;) speichern", true);
  if (await importCsv(text, file.name)) planChanged();
}
// Plan-PDF samt Format/Maßstab zum Plan legen (für „Plan ansehen“)
async function keepPdf(res) {
  const inf = res.info || {};
  await api("/api/simple/plan_scale", { mm: inf.mm || 0, src: inf.src || "", text: inf.text || "", format: inf.format || "", note: inf.note || "" });
  if (!res.bytes) return;
  sheet(`<h2>Plan wird gespeichert …</h2>${spinner("Damit du ihn später groß ansehen kannst.")}`);
  const ok = await storePdf(res.bytes, { page: res.page, w: res.pageW, h: res.pageH });
  closeSheet();
  if (!ok) toast("Das Plan-PDF passt nicht in den Speicher – groß ansehen geht bis zum Schließen der App", true);
}
async function importPdf(file) {
  sheet(`<h2>PDF wird gelesen …</h2>${spinner(esc(file.name))}`);
  let res;
  try { res = await window.PdfPlan.readPdf(new Uint8Array(await file.arrayBuffer()), "lib/"); }
  catch (e) { closeSheet(); return toast("PDF nicht lesbar: " + (e.message || e), true); }
  if (!res || !res.fixtures.length) {
    closeSheet();
    if (!res || !res.bytes) return toast((res && res.error) || "Im PDF keine Lampen mit DMX-Adresse (z. B. 1/121) gefunden", true);
    if (!(await ask("Keine DMX-Adressen im Plan", "Prüfen und Adressieren gehen mit diesem Plan nicht. Du kannst ihn aber ansehen, Maß nehmen und markieren.", "Nur zum Ansehen laden"))) return;
    await api("/api/simple/new_empty", { name: file.name.replace(/\.pdf$/i, "") });
    await keepPdf(res); U.patch = await api("/api/patch"); planChanged(); return openViewer();
  }
  const fids = res.fixtures.filter((f) => f.fid != null).map((f) => f.fid), noFid = res.fixtures.length - fids.length;
  const cnt = {}; fids.forEach((f) => (cnt[f] = (cnt[f] || 0) + 1));
  const dup = Object.values(cnt).filter((n) => n > 1).length;
  const off = new Set();
  pdfImportSheet(file, res, off, { fids, noFid, dup });
}
function pdfImportSheet(file, res, off, info) {
  const { fids, noFid, dup } = info;
  const types = res.types.slice().sort((a, b) => b.count - a.count);
  const draw = (b) => {
    const n = res.fixtures.filter((f) => !off.has(f.model)).length;
    $("#pdfH", b).textContent = off.size ? `${n} von ${res.fixtures.length} Lampen übernehmen` : `${res.fixtures.length} Lampen im PDF`;
    $$("[data-ty]", b).forEach((r) => r.classList.toggle("off", off.has(r.dataset.ty)));
    $("#pdfOk", b).disabled = !n;
  };
  sheet(`<h2 id="pdfH"></h2>
    <p class="muted small">Tippe auf einen Typ, den du nicht brauchst (z. B. Hauslicht) – er wird nicht übernommen.</p>
    <div class="card list">${types.map((t) => `<button class="srow tyrow" data-ty="${esc(t.model)}"><span class="sval left"><b>${t.count}×</b> ${esc(t.model)}</span><span class="muted">${t.footprint ? t.footprint + "ch" : "?"}</span><span class="tyx">${ICON.x}</span></button><button class="mini tyren" data-tren="${esc(t.model)}" aria-label="${esc(t.model)} umbenennen">${svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 18)}</button>`).join("")}</div>
    <p class="muted small">${fids.length ? `FID ${Math.min(...fids)}–${Math.max(...fids)} · ` : ""}Universen ${[...new Set(res.fixtures.map((f) => f.universe))].sort((a, b) => a - b).join(", ")}${noFid ? ` · ${noFid} ohne FID` : ""}${dup ? ` · ${dup} FIDs doppelt` : ""}. Kanalzahl aus den Adressabständen geschätzt.</p>
    ${res.info && (res.info.format || res.info.text) ? `<p class="muted small"><b>${esc([res.info.format, res.info.text ? "Maßstab " + res.info.text : ""].filter(Boolean).join(" · "))}</b>${res.info.note ? " – " + esc(res.info.note) : ""}</p>` : ""}
    <label class="check"><input type="checkbox" id="pdfBg" checked><span>Zeichnung als Hintergrund im Plan zeigen</span></label>
    <button class="big amber" id="pdfOk">Als Plan übernehmen</button><button class="big dark" id="pdfNo">Abbrechen</button>`, (b) => {
    draw(b);
    $$("[data-ty]", b).forEach((r) => (r.onclick = () => { const m = r.dataset.ty; off.has(m) ? off.delete(m) : off.add(m); draw(b); }));
    $$("[data-tren]", b).forEach((r) => (r.onclick = () => {
      const from = r.dataset.tren;
      renameType(from, (to) => {
        res.fixtures.forEach((f) => { if (f.model === from) f.model = to; });
        const t = res.types.find((x) => x.model === from), t2 = res.types.find((x) => x.model === to);
        if (t && t2 && t !== t2) { t2.count += t.count; res.types.splice(res.types.indexOf(t), 1); } else if (t) t.model = to;
        if (off.delete(from)) off.add(to);
        pdfImportSheet(file, res, off, info);
      });
      // Abbrechen (Blatt geschlossen ohne Speichern) → Übersicht wieder zeigen
      U.onSheetClose = () => setTimeout(() => { if (!sheetOpen()) pdfImportSheet(file, res, off, info); }, 0);
    }));
    $("#pdfNo", b).onclick = closeSheet;
    $("#pdfOk", b).onclick = async () => {
      const withBg = $("#pdfBg", b).checked;
      const use = off.size ? { ...res, fixtures: res.fixtures.filter((f) => !off.has(f.model)), types: res.types.filter((t) => !off.has(t.model)) } : res;
      if (!(await importCsv(window.PdfPlan.toCsv(use), file.name.replace(/\.pdf$/i, "")))) return;
      if (withBg) {
        sheet(`<h2>Zeichnung wird übernommen …</h2>${spinner("Das dauert bei großen Plänen ein paar Sekunden.")}`);
        try { const bg = await window.PdfPlan.renderBg(use); if (bg) await api("/api/simple/plan_bg", bg); }
        catch (e) { toast("Zeichnung nicht übernommen: " + (e.message || e), true); }
      }
      await keepPdf(res);
      closeSheet(); planChanged();
    };
  });
}

// ------------------------------------------------------------ Planansicht: Lampen an ihrer Position, zoomen, antippen
const PV = { data: null, bgFor: "", bgImg: null, bgRect: null, proc: {}, nn: 0, nnFor: "" };
const goodSt = (s) => s === "ok" || s === "visual_ok";
function statusColor(s, T = THEME) { return goodSt(s) ? T.green : s === "unknown" ? T.gray : s === "address" || s === "mode" ? T.amber : T.red; }
async function loadPV(model) {
  const d = await api("/api/simple/planview", { model: model || null });
  if (!d || d.ok === false) return null;
  PV.data = d;
  const key = d.bg ? `${d.cur}:${d.bg.v}` : "";
  if (key !== PV.bgFor) { PV.bgFor = key; PV.bgImg = null; PV.proc = {}; if (key) loadBg(key); }
  const nk = `${d.cur}:${d.total}`;
  if (nk !== PV.nnFor) { PV.nnFor = nk; PV.nn = medianNN(d.fixtures); }
  PlanView.all.forEach((v) => v.draw());
  const c = $("#pvCount"); if (c && U.screen === "check") c.textContent = `${d.good} von ${d.total} OK`;
  return d;
}
async function loadBg(key) {
  const b = await api("/api/simple/plan_bg", {});
  if (PV.bgFor !== key || !b || !b.data) return;
  const img = new Image();
  img.onload = () => { if (PV.bgFor !== key) return; PV.bgImg = img; PV.bgRect = { x0: b.x0, y0: b.y0, w: b.w, h: b.h }; PV.proc = {}; PlanView.all.forEach((v) => v.draw()); };
  img.src = b.data;
}
function medianNN(F) {
  if (F.length < 2) return 1e9;
  const d = F.map((a) => { let m = Infinity; for (const b of F) if (a !== b) { const q = Math.hypot(a.x - b.x, a.y - b.y); if (q > 0 && q < m) m = q; } return m; }).filter(isFinite).sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)] || 1e9;
}
// Zeichnung entfärben und abdunkeln (dunkles Design) bzw. aufhellen – damit die Punkte gut sichtbar bleiben
function procBg(dark, print = false) {
  const k = print ? "p" : dark ? "d" : "l";
  if (PV.proc[k]) return PV.proc[k];
  if (!PV.bgImg) return null;
  const img = PV.bgImg, c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  try {
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    const P = dark ? [11, 13, 15] : [255, 255, 255], L = dark ? [118, 126, 136] : print ? [120, 124, 130] : [150, 156, 164];
    for (let i = 0; i < p.length; i += 4) {
      const g = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255, ink = Math.min(1, (1 - g) * 1.3);
      p[i] = P[0] + (L[0] - P[0]) * ink; p[i + 1] = P[1] + (L[1] - P[1]) * ink; p[i + 2] = P[2] + (L[2] - P[2]) * ink;
    }
    x.putImageData(d, 0, 0);
  } catch (e) { /* dann unverändert */ }
  return (PV.proc[k] = c);
}
window.addEventListener("rdm-theme", () => PlanView.all.forEach((v) => v.draw()));

class PlanView {
  // o: mode "addr"|"check", zoom (verschieben/zoomen), pickable(f), onTap(f), pickId(), curUid(), blink
  constructor(cv, key, o = {}) {
    this.cv = cv; this.o = o;
    this.v = PlanView.views[key] || (PlanView.views[key] = { s: 0 });
    this.ptr = new Map(); this.moved = false; this.pinch = null;
    PlanView.all.add(this);
    cv.style.touchAction = o.zoom ? "none" : "pan-y";
    cv.addEventListener("pointerdown", (e) => this.down(e));
    cv.addEventListener("pointermove", (e) => this.move(e));
    cv.addEventListener("pointerup", (e) => this.up(e));
    cv.addEventListener("pointercancel", (e) => { this.ptr.delete(e.pointerId); this.moved = true; if (this.ptr.size < 2) this.pinch = null; });
    if (o.zoom) cv.addEventListener("wheel", (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); this.zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    requestAnimationFrame(() => this.draw());
  }
  alive() { if (!this.cv.isConnected) { PlanView.all.delete(this); return false; } return true; }
  dataKey() { return PV.data ? `${PV.data.cur}:${PV.data.total}` : ""; }
  bounds() {
    const F = (PV.data && PV.data.fixtures) || [];
    if (!F.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    F.forEach((f) => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x); y1 = Math.max(y1, f.y); });
    return { x0, y0, x1, y1 };
  }
  fit(W = this.cv.clientWidth, H = this.cv.clientHeight) {
    const b = this.bounds(); if (!b || !W || !H) return;
    const m = 22, bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0), s = Math.min((W - 2 * m) / bw, (H - 2 * m) / bh);
    Object.assign(this.v, { s, fitS: s, tx: (W - bw * s) / 2 - b.x0 * s, ty: (H - bh * s) / 2 - b.y0 * s, W, H, key: this.dataKey() });
  }
  ensure(W, H) {
    const v = this.v;
    if (!v.s || v.key !== this.dataKey()) return this.fit(W, H);
    if (v.W !== W || v.H !== H) { // Größe geändert: Ausschnitt um die Mitte behalten
      const cx = (v.W / 2 - v.tx) / v.s, cy = (v.H / 2 - v.ty) / v.s, f = Math.min(W / v.W, H / v.H);
      v.s *= f; v.fitS *= f; v.tx = W / 2 - cx * v.s; v.ty = H / 2 - cy * v.s; v.W = W; v.H = H;
    }
  }
  zoomAt(f, cx, cy) {
    const v = this.v; if (!v.s) return;
    const ns = clamp(v.s * f, v.fitS * 0.6, v.fitS * 24), wx = (cx - v.tx) / v.s, wy = (cy - v.ty) / v.s;
    v.s = ns; v.tx = cx - wx * ns; v.ty = cy - wy * ns; this.draw();
  }
  zoomBy(f) { this.zoomAt(f, this.cv.clientWidth / 2, this.cv.clientHeight / 2); }
  centerOn(f) { // Lampe in die Mitte holen (ohne Zoom zu ändern)
    const v = this.v; if (!v.s) return; v.tx = this.cv.clientWidth / 2 - f.x * v.s; v.ty = this.cv.clientHeight / 2 - f.y * v.s; this.draw();
  }
  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  down(e) {
    try { this.cv.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
    const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.ptr.size === 1) { this.start = { ...p, tx: this.v.tx, ty: this.v.ty }; this.moved = false; this.wasPinch = false; }
    else if (this.ptr.size === 2 && this.o.zoom) {
      const [a, b] = [...this.ptr.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, s: this.v.s, tx: this.v.tx, ty: this.v.ty }; this.wasPinch = true;
    }
  }
  move(e) {
    if (!this.ptr.has(e.pointerId)) return;
    const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.pinch && this.ptr.size === 2) {
      const [a, b] = [...this.ptr.values()], P = this.pinch, v = this.v;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const ns = clamp(P.s * d / P.d, v.fitS * 0.6, v.fitS * 24), wx = (P.cx - P.tx) / P.s, wy = (P.cy - P.ty) / P.s;
      v.s = ns; v.tx = cx - wx * ns; v.ty = cy - wy * ns; this.moved = true; this.draw();
    } else if (this.ptr.size === 1 && this.start) {
      const dx = p.x - this.start.x, dy = p.y - this.start.y;
      if (!this.moved && Math.hypot(dx, dy) > 9) this.moved = true;
      if (this.moved && this.o.zoom && !this.wasPinch) { this.v.tx = this.start.tx + dx; this.v.ty = this.start.ty + dy; this.draw(); }
    }
  }
  up(e) {
    if (!this.ptr.has(e.pointerId)) return;
    const p = this.pos(e); this.ptr.delete(e.pointerId);
    if (this.ptr.size < 2) this.pinch = null;
    if (this.ptr.size === 0 && !this.moved && !this.wasPinch && this.o.onTap) {
      const f = this.hit(p.x, p.y, true), any = f ? null : this.hit(p.x, p.y, false);
      this.o.onTap(f, any);
    }
  }
  hit(x, y, onlyPickable) {
    let best = null, bd = 28;
    (this.pts || []).forEach(([f, X, Y]) => {
      if (onlyPickable && this.o.pickable && !this.o.pickable(f)) return;
      const d = Math.hypot(X - x, Y - y); if (d < bd) { bd = d; best = f; }
    });
    return best;
  }
  draw() {
    if (!this.alive()) return;
    const cv = this.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPlan(ctx, W, H, this, this.o);
  }
}
PlanView.views = {}; PlanView.all = new Set();
setInterval(() => PlanView.all.forEach((v) => v.o.blink && v.draw()), 300);

// Zeichnen – auch für das Bild im Prüfprotokoll (o.print)
function drawPlan(ctx, W, H, view, o) {
  const T = o.print ? { ...THEME, planbg: "#ffffff", text: "#111418", off: "#c4c9cf", green: "#12a150", red: "#d93025", amber: "#e39400", gray: "#8a929c" } : THEME;
  ctx.fillStyle = T.planbg; ctx.fillRect(0, 0, W, H);
  const d = PV.data; if (!d || !d.fixtures.length) return;
  view.ensure(W, H);
  const v = view.v, bg = procBg(!o.print && T.dark, o.print);
  if (bg && PV.bgRect) { const r = PV.bgRect; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(bg, v.tx + r.x0 * v.s, v.ty + r.y0 * v.s, r.w * v.s, r.h * v.s); }
  const addr = o.mode === "addr", rel = v.s / (v.fitS || v.s), R = clamp(5 * Math.sqrt(rel), 5, 11) * (o.print ? 2.2 : 1);
  const pts = d.fixtures.map((f) => [f, v.tx + f.x * v.s, v.ty + f.y * v.s]);
  view.pts = pts;
  const inView = (X, Y) => X > -30 && Y > -30 && X < W + 30 && Y < H + 30;
  const order = addr ? pts.slice().sort((a, b) => (a[0].sel ? 1 : 0) - (b[0].sel ? 1 : 0)) : pts;
  for (const [f, X, Y] of order) {
    if (!inView(X, Y)) continue;
    const c = addr ? (f.sel ? (goodSt(f.status) ? T.green : T.red) : T.off) : statusColor(f.status, T);
    const r = addr && !f.sel ? R * 0.55 : R;
    ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fillStyle = c; ctx.fill();
    if (bg || o.print) { ctx.lineWidth = o.print ? 2 : 1.5; ctx.strokeStyle = T.planbg; ctx.stroke(); }
  }
  // FID-Nummern, sobald genug Platz ist
  if (PV.nn * v.s > (o.print ? 44 : 26)) {
    ctx.font = `700 ${o.print ? 24 : 11}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const [f, X, Y] of pts) {
      if ((addr && !f.sel) || f.fid == null || !inView(X, Y)) continue;
      ctx.lineWidth = o.print ? 5 : 3; ctx.strokeStyle = T.planbg; ctx.strokeText(f.fid, X + R + 3, Y); ctx.fillStyle = T.text; ctx.fillText(f.fid, X + R + 3, Y);
    }
  }
  const ring = (X, Y, r, c, w) => { ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
  const pick = o.pickId ? o.pickId() : null, cur = o.curUid ? o.curUid() : null, blink = Math.floor(Date.now() / 300) % 2 === 0;
  for (const [f, X, Y] of pts) {
    if (pick != null && f.id === pick) { ring(X, Y, R + 8, T.planbg, 7); ring(X, Y, R + 8, T.amber, 4); }
    if (cur && f.uid === cur && blink) ring(X, Y, R + 4, T.text, 2.5);
  }
}
// Knöpfe am Plan: "all" = +, −, alles, groß · "zoom" = ohne groß · "full" = nur groß (Plan im Bildschirm ist nicht verschiebbar)
const zoomBtns = (set = "all") => `<div class="zbtns">${set !== "full" ? `<button class="zb" data-z="in" aria-label="Vergrößern">${ICON.plus}</button><button class="zb" data-z="out" aria-label="Verkleinern">${ICON.minus}</button>
  <button class="zb" data-z="fit" aria-label="Alles zeigen">${ICON.fit}</button>` : ""}${set !== "zoom" ? `<button class="zb" data-z="full" aria-label="Plan groß">${ICON.full}</button>` : ""}</div>`;
function bindZoom(el, view, onFull) {
  $$("[data-z]", el).forEach((b) => (b.onclick = (e) => {
    e.stopPropagation();
    const z = b.dataset.z;
    if (z === "in") view.zoomBy(1.6); else if (z === "out") view.zoomBy(1 / 1.6); else if (z === "fit") { view.fit(); view.draw(); } else if (z === "full" && onFull) onFull();
  }));
}

// Plan im Vollbild (zoomen, verschieben, antippen); unten Platz für Bedienelemente
let PF = null;
const planFullOpen = () => !!PF;
function planFull(o) {
  const el = $("#pvfull");
  el.innerHTML = `<div class="pvf-head"><button class="icon" id="pvfClose" aria-label="Schließen">${ICON.x}</button><b>${o.title || "Plan"}</b><span class="muted" id="pvfCount"></span></div>
    <div class="pvf-wrap"><canvas class="pvc" id="pvfCv"></canvas>${zoomBtns("zoom")}</div><div class="pvf-foot" id="pvfFoot"></div>`;
  el.classList.remove("hidden"); document.body.classList.add("noscroll");
  PF = { o, view: new PlanView($("#pvfCv", el), o.key || "full", { ...o, zoom: true }) };
  bindZoom(el, PF.view);
  $("#pvfClose", el).onclick = planFullClose;
  planFullUpdate(); litBar(); updateVolKeys();
}
function planFullUpdate() {
  if (!PF) return;
  const c = $("#pvfCount"); if (c && PF.o.count) c.textContent = PF.o.count();
  const f = $("#pvfFoot"); if (f && PF.o.footer) { f.innerHTML = PF.o.footer(); if (PF.o.bindFooter) PF.o.bindFooter(f); }
  PF.view.draw();
}
function planFullClose() {
  if (!PF) return;
  const o = PF.o; PF = null;
  $("#pvfull").classList.add("hidden"); $("#pvfull").innerHTML = ""; document.body.classList.remove("noscroll");
  if (o.onClose) o.onClose();
  litBar(); updateVolKeys();
}
