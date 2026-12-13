// ------------------------------------------------------------ Prüfprotokoll als PDF (eigener kleiner PDF-Schreiber, offline)
const PW = 595.28, PH = 841.89;
// Zeichenbreiten Helvetica / Helvetica-Bold (Standard-PDF-Schriften, Zeichen 32–126, in 1/1000 em)
const HELV = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number);
const HELVB = "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584".split(" ").map(Number);
const WINX = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };
const WBASE = { 0xC4: 65, 0xD6: 79, 0xDC: 85, 0xE4: 97, 0xF6: 111, 0xFC: 117, 0xE0: 97, 0xE1: 97, 0xE2: 97, 0xE8: 101, 0xE9: 101, 0xEA: 101, 0xF2: 111, 0xF3: 111, 0xF4: 111, 0xF9: 117, 0xFA: 117, 0xC9: 69, 0xC0: 65, 0xE7: 99, 0xF1: 110 };
const WFIX = { 0xDF: 611, 0xB7: 278, 0xB0: 400, 0xD7: 584, 0x96: 556, 0x97: 1000, 0x84: 333, 0x93: 333, 0x94: 333, 0x91: 222, 0x92: 222, 0x85: 1000, 0x95: 350, 0x80: 556 };
function winBytes(s) {
  s = String(s ?? "").replace(/→/g, "->").replace(/✓/g, "OK").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/\s+/g, " ");
  const o = [];
  for (const ch of s) { const c = ch.codePointAt(0); o.push(c < 128 ? c : WINX[ch] || (c >= 0xA0 && c <= 0xFF ? c : 63)); }
  return o;
}
function charW(c, bold) {
  const T = bold ? HELVB : HELV;
  if (c >= 32 && c <= 126) return T[c - 32];
  if (WBASE[c]) return T[WBASE[c] - 32];
  return WFIX[c] || 556;
}
const textW = (s, size, bold) => winBytes(s).reduce((a, c) => a + charW(c, bold), 0) * size / 1000;
function fitText(s, w, size, bold) {
  s = String(s ?? ""); if (textW(s, size, bold) <= w) return s;
  while (s.length > 1 && textW(s + "…", size, bold) > w) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}
function wrapText(s, w, size, bold) {
  const out = []; let line = "";
  String(s ?? "").split(" ").forEach((word) => { const t = line ? line + " " + word : word; if (textW(t, size, bold) <= w || !line) line = t; else { out.push(line); line = word; } });
  if (line) out.push(line);
  return out.map((l) => fitText(l, w, size, bold));
}
const pdfStr = (s) => winBytes(s).map((c) => (c === 40 || c === 41 || c === 92 ? "\\" + String.fromCharCode(c) : String.fromCharCode(c))).join("");
const nf = (v) => (Math.round(v * 100) / 100).toString();
const rgbOp = (c, op) => `${nf(c[0])} ${nf(c[1])} ${nf(c[2])} ${op}`;
class PdfDoc {
  constructor() { this.pages = []; this.images = []; }
  page() { this.p = []; this.pages.push(this.p); return this.p; }
  // y wird von oben gemessen
  text(x, y, s, o = {}) { const size = o.size || 10; this.p.push(`BT /${o.bold ? "F2" : "F1"} ${nf(size)} Tf ${rgbOp(o.color || [0.07, 0.08, 0.09], "rg")} ${nf(x)} ${nf(PH - y)} Td (${pdfStr(s)}) Tj ET`); }
  textR(xr, y, s, o = {}) { this.text(xr - textW(s, o.size || 10, o.bold), y, s, o); }
  rect(x, y, w, h, fill, stroke, lw = 0.6) {
    const r = `${nf(x)} ${nf(PH - y - h)} ${nf(w)} ${nf(h)} re`;
    if (fill && stroke) this.p.push(`${rgbOp(fill, "rg")} ${rgbOp(stroke, "RG")} ${nf(lw)} w ${r} B`);
    else if (fill) this.p.push(`${rgbOp(fill, "rg")} ${r} f`);
    else this.p.push(`${rgbOp(stroke, "RG")} ${nf(lw)} w ${r} S`);
  }
  line(x1, y1, x2, y2, c = [0.7, 0.7, 0.7], lw = 0.6) { this.p.push(`${rgbOp(c, "RG")} ${nf(lw)} w ${nf(x1)} ${nf(PH - y1)} m ${nf(x2)} ${nf(PH - y2)} l S`); }
  dot(x, y, r, c) { const k = 0.5523 * r, X = x, Y = PH - y; this.p.push(`${rgbOp(c, "rg")} ${nf(X + r)} ${nf(Y)} m ${nf(X + r)} ${nf(Y + k)} ${nf(X + k)} ${nf(Y + r)} ${nf(X)} ${nf(Y + r)} c ${nf(X - k)} ${nf(Y + r)} ${nf(X - r)} ${nf(Y + k)} ${nf(X - r)} ${nf(Y)} c ${nf(X - r)} ${nf(Y - k)} ${nf(X - k)} ${nf(Y - r)} ${nf(X)} ${nf(Y - r)} c ${nf(X + k)} ${nf(Y - r)} ${nf(X + r)} ${nf(Y - k)} ${nf(X + r)} ${nf(Y)} c f`); }
  jpeg(dataUrl, w, h) { this.images.push({ bin: atob(dataUrl.split(",")[1]), w, h }); return this.images.length - 1; }
  image(i, x, y, w, h) { this.p.push(`q ${nf(w)} 0 0 ${nf(h)} ${nf(x)} ${nf(PH - y - h)} cm /Im${i} Do Q`); }
  build(title) {
    const objs = [null, null], add = (s) => { objs.push(s); return objs.length; };
    const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const im = this.images.map((m) => add(`<< /Type /XObject /Subtype /Image /Width ${m.w} /Height ${m.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.bin.length} >>\nstream\n${m.bin}\nendstream`));
    const xo = im.length ? ` /XObject << ${im.map((id, i) => `/Im${i} ${id} 0 R`).join(" ")} >>` : "";
    const kids = this.pages.map((ops) => {
      const c = ops.join("\n"), cid = add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${xo} >> /Contents ${cid} 0 R >>`);
    });
    objs[0] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0");
    const info = add(`<< /Title (${pdfStr(title)}) /Creator (RDM-Tool) /Producer (RDM-Tool) /CreationDate (D:${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}) >>`);
    let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const u8 = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 255;
    return u8;
  }
}

// Bild des Plans für das Protokoll (weißer Hintergrund, Farben nach Zustand, FID-Nummern)
async function planImage() {
  if (!hasPos()) return null;
  await loadPV(null);
  for (let i = 0; i < 30 && PV.bgFor && !PV.bgImg; i++) await sleep(100);
  const F = (PV.data && PV.data.fixtures) || []; if (!F.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  F.forEach((f) => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x); y1 = Math.max(y1, f.y); });
  const asp = clamp((x1 - x0 + 1) / (y1 - y0 + 1), 1.1, 2.6), W = 1800, H = Math.round(W / asp);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const view = { v: {}, ensure(w, h) {
    if (this.v.s) return; const m = 60, bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0), s = Math.min((w - 2 * m) / bw, (h - 2 * m) / bh);
    Object.assign(this.v, { s, fitS: s, tx: (w - bw * s) / 2 - x0 * s, ty: (h - bh * s) / 2 - y0 * s });
  } };
  drawPlan(cv.getContext("2d"), W, H, view, { mode: "check", print: true });
  return { data: cv.toDataURL("image/jpeg", 0.86), w: W, h: H };
}
const PCOL = { green: [0.07, 0.63, 0.31], red: [0.85, 0.19, 0.15], amber: [0.89, 0.58, 0], gray: [0.54, 0.57, 0.61], text: [0.07, 0.08, 0.09], muted: [0.36, 0.39, 0.43], line: [0.82, 0.84, 0.87], band: [0.95, 0.96, 0.97] };
const pcolOf = (s) => (goodSt(s) ? PCOL.green : s === "unknown" ? PCOL.gray : s === "address" || s === "mode" ? PCOL.amber : PCOL.red);
const strip = (h) => { const d = document.createElement("div"); d.innerHTML = h; return d.textContent; };
function hintOf(r) {
  if (r.status === "address") return `steht auf ${at(r.dev_universe, r.dev_address)}`;
  if (r.status === "mode") return `an der Lampe: ${r.dev_mode || "?"}`;
  if (r.status === "conflict") return `${(r.devices || []).length} Lampen auf dieser Adresse`;
  if (r.status === "missing") return r.cause === "universe" ? "ganzes Universum ohne Antwort" : r.cause === "line" ? "ganze Datenlinie ohne Antwort" : r.suggest ? "vermutlich falsch adressiert" : "Strom/Daten prüfen";
  if (r.status === "fail") return r.check_note || "bei der Sichtprüfung";
  if (r.status === "unknown") return "kein RDM";
  if (r.status === "visual_ok") return "angesehen";
  return r.dev_mode || "";
}
async function protocolPdf() {
  const c = await api("/api/check"); U.check = c;
  const P = problems(c), doc = new PdfDoc(), M = 42, W = PW - 2 * M, name = planName();
  const s = c.summary, ok = (s.ok || 0) + (s.visual_ok || 0), vis = s.unknown || 0, bad = c.total - ok - vis;
  let y = 0;
  const newPage = () => { doc.page(); y = M; };
  const need = (h) => { if (y + h > PH - 56) { newPage(); return true; } return false; };
  newPage();
  const when = new Date().toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  doc.text(M, y + 20, "Prüfprotokoll Licht", { size: 21, bold: true });
  doc.textR(M + W, y + 20, when, { size: 10, color: PCOL.muted });
  y += 40; doc.text(M, y, fitText(name, W, 13, true), { size: 13, bold: true });
  const nodes = realNodes().map((n) => `${n.short_name || n.ip} (${n.ip})`).join(", ");
  y += 16; doc.text(M, y, fitText(`${c.total} Lampen im Plan${nodes ? " · Node " + nodes : ""} · RDM-Tool ${appVersion()}`, W, 9), { size: 9, color: PCOL.muted });
  y += 16;
  const boxes = [["OK", ok, PCOL.green], ["mit Fehler", bad, PCOL.red], ["ohne RDM, offen", vis, PCOL.gray], ["Lampen gesamt", c.total, PCOL.text]], bw = (W - 3 * 8) / 4;
  boxes.forEach(([l, n, col], i) => { const x = M + i * (bw + 8); doc.rect(x, y, bw, 54, PCOL.band, PCOL.line); doc.text(x + 10, y + 28, String(n), { size: 22, bold: true, color: col }); doc.text(x + 10, y + 44, fitText(l, bw - 16, 8.5), { size: 8.5, color: PCOL.muted }); });
  y += 70;
  const img = await planImage();
  if (img) {
    let ih = Math.min(320, W * img.h / img.w), iw = ih * img.w / img.h;
    const idx = doc.jpeg(img.data, img.w, img.h), ix = M + (W - iw) / 2;
    doc.image(idx, ix, y, iw, ih); doc.rect(ix, y, iw, ih, null, PCOL.line); y += ih + 12;
    let lx = M; [["OK", PCOL.green], ["Adresse/Modus falsch", PCOL.amber], ["fehlt/doppelt/Fehler", PCOL.red], ["ohne RDM", PCOL.gray]].forEach(([l, col]) => { doc.dot(lx + 4, y - 3, 3.5, col); doc.text(lx + 11, y, l, { size: 8.5, color: PCOL.muted }); lx += 22 + textW(l, 8.5); });
    y += 22;
  }
  need(40);
  doc.text(M, y + 4, `Offene Punkte (${P.length})`, { size: 12.5, bold: true }); y += 20;
  if (!P.length) { doc.text(M, y + 4, "Keine offenen Punkte – alle Lampen mit RDM antworten und stehen auf der Adresse aus dem Plan.", { size: 9.5, color: PCOL.green }); y += 18; }
  P.forEach((p) => {
    const lines = wrapText(strip(p.sub), W - 16, 8.5);
    need(16 + lines.length * 11 + 6);
    doc.rect(M, y + 1, 7, 7, p.sev === "err" ? PCOL.red : PCOL.amber);
    doc.text(M + 14, y + 8, fitText(strip(p.title), W - 16, 10, true), { size: 10, bold: true });
    lines.forEach((l, i) => doc.text(M + 14, y + 20 + i * 11, l, { size: 8.5, color: PCOL.muted }));
    y += 20 + lines.length * 11 + 4;
  });
  // Tabelle aller Lampen
  const cols = [["FID", 34], ["Lampe", 150], ["Adresse", 48], ["Kanäle", 40], ["Zustand", 104], ["Hinweis", W - 376]];
  const head = () => { doc.rect(M, y, W, 16, PCOL.band); let x = M + 4; cols.forEach(([t, w]) => { doc.text(x, y + 11, t, { size: 8, bold: true, color: PCOL.muted }); x += w; }); y += 18; };
  if (y + 120 > PH - 56) newPage(); else y += 10;
  doc.text(M, y + 4, "Alle Lampen", { size: 12.5, bold: true }); y += 14; head();
  const rows = c.fixtures.slice().sort((a, b) => (a.fid ?? 1e9) - (b.fid ?? 1e9) || a.universe - b.universe || a.address - b.address);
  rows.forEach((r, i) => {
    if (need(14)) head();
    if (i % 2) doc.rect(M, y - 1, W, 14, [0.975, 0.98, 0.985]);
    let x = M + 4; const v = [r.fid ?? "–", r.model, at(r.universe, r.address), r.footprint ? r.footprint + "ch" : "", "", hintOf(r)];
    cols.forEach(([t, w], k) => {
      if (k === 4) { doc.rect(x, y + 2.5, 6, 6, pcolOf(r.status)); doc.text(x + 10, y + 9, fitText(ST_TXT[r.status] || r.status, w - 14, 8), { size: 8 }); }
      else doc.text(x, y + 9, fitText(String(v[k]), w - 6, 8), { size: 8, color: k === 5 ? PCOL.muted : PCOL.text });
      x += w;
    });
    y += 14;
  });
  // Übergabe
  need(96); y += 26;
  doc.text(M, y, "Übergabe", { size: 12.5, bold: true }); y += 36;
  [["Geprüft von", 0], ["Datum", 0.42], ["Unterschrift", 0.64]].forEach(([l, f]) => { const x = M + W * f, w = f === 0 ? W * 0.38 : f === 0.42 ? W * 0.18 : W * 0.36; doc.line(x, y, x + w, y, PCOL.text, 0.7); doc.text(x, y + 12, l, { size: 8, color: PCOL.muted }); });
  // Fußzeilen
  doc.pages.forEach((pg, i) => { doc.p = pg; doc.line(M, PH - 38, M + W, PH - 38, PCOL.line); doc.text(M, PH - 26, fitText(`RDM-Tool · Prüfprotokoll · ${name}`, W - 80, 7.5), { size: 7.5, color: PCOL.muted }); doc.textR(M + W, PH - 26, `Seite ${i + 1} von ${doc.pages.length}`, { size: 7.5, color: PCOL.muted }); });
  return { bytes: doc.build(`Prüfprotokoll ${name}`), pages: doc.pages.length };
}
async function protocolSheet() {
  sheet(`<h2>Prüfprotokoll</h2>${spinner("wird erstellt …")}`);
  let pdf;
  try { pdf = await protocolPdf(); } catch (e) { console.error(e); closeSheet(); return toast("Protokoll nicht erstellt: " + (e.message || e), true); }
  const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const file = `Prüfprotokoll ${planName().replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "Plan"} ${stamp}.pdf`;
  sheet(`<h2>Prüfprotokoll</h2><p class="muted">${pdf.pages} ${pdf.pages === 1 ? "Seite" : "Seiten"} · ${Math.max(1, Math.round(pdf.bytes.length / 1024))} KB · ${esc(file)}</p>
    <div class="pdfprev" id="pdfPrev"><div class="spin"></div></div>
    <button class="big amber" id="prShare">${ICON.share} Teilen …</button><button class="big dark" id="prSave">In Downloads speichern</button>`, (b) => {
    $("#prShare", b).onclick = () => shareFile(file, pdf.bytes, "application/pdf", `Prüfprotokoll ${planName()}`);
    $("#prSave", b).onclick = () => shareFile(file, pdf.bytes, "application/pdf", "", true);
    pdfPreview(pdf.bytes, $("#pdfPrev", b));
  });
}
async function pdfPreview(bytes, box) {
  try {
    const lib = await window.PdfPlan.lib("lib/"), doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    box.innerHTML = "";
    for (let p = 1; p <= Math.min(doc.numPages, 3); p++) {
      const page = await doc.getPage(p), w = box.clientWidth || 320, vp0 = page.getViewport({ scale: 1 }), sc = (w * (window.devicePixelRatio || 1)) / vp0.width;
      const vp = page.getViewport({ scale: sc }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.className = "pdfpage";
      box.appendChild(cv);
      await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
    }
    if (doc.numPages > 3) box.insertAdjacentHTML("beforeend", `<p class="muted small centertext">… und ${doc.numPages - 3} weitere Seiten</p>`);
  } catch (e) { box.innerHTML = `<p class="muted">Vorschau nicht möglich (${esc(e.message || e)}) – die Datei lässt sich trotzdem teilen.</p>`; }
}
