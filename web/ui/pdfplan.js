/* Lichtplan aus PDF lesen (Beschriftungen wie aus Vectorworks/Spotlight: Typ · Stromkreis · Universum/Adresse · FID).
   pdf.js liefert Textstücke mit Position; daraus werden pro DMX-Adresse die Lampen-Beschriftungen zusammengesetzt. */
(function (root) {
  const RX_ADDR = /^(\d{1,3})\s*[\/.]\s*(\d{1,3})$/;
  const RX_INT = /^\d{1,4}$/;
  const RX_POWER = /^(out?put|ouput|outp|ausgang)\s*[-_ ]?\s*(\d{1,2})$/i;
  const RX_CIRC = /^[A-Z]{1,2}\d{1,2}$/;
  const RX_ANGLE = /^\d{1,3}\s*°$/;
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  const GENERIC = new Set(["led", "fluter", "flood", "par", "wash", "spot", "beam", "moving", "head", "movinghead", "profil", "profile", "scheinwerfer", "strahler", "lampe", "fixture", "light", "bar", "leiste", "rgbw", "rgb", "cw", "ww", "me"]);

  function addrOf(s) {
    const m = RX_ADDR.exec(s.trim()); if (!m) return null;
    const u = +m[1], a = +m[2];
    return u >= 1 && u <= 999 && a >= 1 && a <= 512 ? { u, a } : null;
  }

  // Legende: Zeilen „Bezeichnung … Anzahl“
  function findLegend(items) {
    const out = [];
    const words = items.filter((it) => /[a-z]/i.test(it.s) && it.s.trim().split(/\s+/).length >= 2);
    words.forEach((w) => {
      const cnt = items.filter((it) => it !== w && RX_INT.test(it.s.trim()) && Math.abs(it.y - w.y) < w.h * 0.6 && it.x > w.x && it.x - w.x < 400);
      if (!cnt.length) return;
      cnt.sort((a, b) => a.x - b.x);
      let name = w.s.trim().replace(/\s+\d{1,3}(\/\d{1,3})?\s*°.*$/, "").replace(/\s+/g, " ");
      let toks = name.split(" ");
      while (toks.length > 1 && (/^\d$/.test(toks[toks.length - 1]) || /^[A-Z][a-z]?$/.test(toks[toks.length - 1]) && toks[toks.length - 1].length <= 2 && toks[toks.length - 1] !== toks[toks.length - 1].toUpperCase())) toks.pop();
      while (toks.length > 1 && GENERIC.has(norm(toks[0]))) toks.shift();
      name = toks.join(" ");
      if (name.length >= 3) out.push({ name, raw: w.s, count: +cnt[cnt.length - 1].s.trim(), key: norm(w.s) });
    });
    return out;
  }

  function parse(items) {
    items = items.map((it, i) => ({ ...it, s: String(it.s), i })).filter((it) => it.s.trim());
    const anchors = items.filter((it) => addrOf(it.s));
    if (!anchors.length) return { fixtures: [], error: "Keine DMX-Adressen (z. B. 1/121) im PDF gefunden" };
    const legend = findLegend(items);
    // Größenmaß: typischer Abstand zwischen Adressen -> Suchradius
    const hs = anchors.map((a) => a.h).sort((a, b) => a - b), h = hs[Math.floor(hs.length / 2)] || 5;
    const D = h * 12;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    // Reihenfolge im PDF: Beschriftungen einer Lampe stehen zusammen. Zwischen zwei Adressen den besten Schnitt suchen.
    const idx = anchors.map((a) => items.indexOf(a));
    const groups = anchors.map((a) => ({ anchor: a, items: [] }));
    for (let k = 0; k <= idx.length; k++) {
      const lo = k === 0 ? 0 : idx[k - 1] + 1, hi = k === idx.length ? items.length : idx[k];
      const seg = items.slice(lo, hi), prev = k > 0 ? anchors[k - 1] : null, next = k < anchors.length ? anchors[k] : null;
      let best = 0, bestCost = Infinity;
      for (let s = 0; s <= seg.length; s++) {
        let c = 0;
        for (let j = 0; j < seg.length; j++) {
          const t = j < s ? prev : next;
          const dd = t ? dist(seg[j], t) : Infinity;
          c += Math.min(dd, D);
        }
        if (c < bestCost - 1e-9) { bestCost = c; best = s; }
      }
      seg.forEach((it, j) => { const t = j < best ? k - 1 : k; const g = groups[t]; if (g && dist(it, g.anchor) < D) g.items.push(it); });
    }
    const legendFor = (txt) => {
      const n = norm(txt); if (!n || !legend.length) return null;
      const toks = txt.split(/[\s/]+/).map(norm).filter((t) => t && !GENERIC.has(t));
      let best = null, score = 0;
      legend.forEach((l) => {
        let sc = 0;
        if (l.key.includes(n)) sc += 10;
        toks.forEach((t) => { if (t.length >= 2 && l.key.includes(t)) sc += t.length; });
        if (sc > score) { score = sc; best = l; }
      });
      return score >= 2 ? best : null;
    };
    const fixtures = groups.map((g) => {
      const ad = addrOf(g.anchor.s), f = { universe: ad.u, address: ad.a, fid: null, type: "", power: "", circuit: "", x: g.anchor.x, y: g.anchor.y };
      const ints = [], texts = [];
      g.items.forEach((it) => {
        const s = it.s.trim();
        if (RX_POWER.test(s)) f.power = "Output-" + RX_POWER.exec(s)[2];
        else if (RX_ANGLE.test(s)) { /* Abstrahlwinkel */ }
        else if (RX_INT.test(s)) ints.push(it);
        else if (RX_CIRC.test(s) && !(legend.length && legendFor(s))) f.circuit = s;
        else texts.push(it);
      });
      if (ints.length) { ints.sort((a, b) => dist(a, g.anchor) - dist(b, g.anchor)); f.fid = +ints[0].s.trim(); }
      f.type = texts.sort((a, b) => a.y - b.y || a.x - b.x).map((t) => t.s.trim()).join(" ").replace(/\s+/g, " ");
      return f;
    });
    // Typ-Text -> Legenden-Name (Token, notfalls Anzahl)
    // gleiche Beschriftung, andere Reihenfolge (gedrehte Labels) -> ein Typ
    const tkey = (t) => t.split(/\s+/).map((x) => x.toLowerCase()).sort().join(" ");
    const texts = {};
    fixtures.forEach((f) => { const k = tkey(f.type); (texts[k] ||= {})[f.type] = ((texts[k] || {})[f.type] || 0) + 1; });
    fixtures.forEach((f) => { const v = texts[tkey(f.type)]; f.type = Object.keys(v).sort((a, b) => v[b] - v[a])[0]; });
    const byType = {};
    fixtures.forEach((f) => (byType[f.type] ||= []).push(f));
    const used = new Set(), names = {};
    Object.keys(byType).forEach((t) => { const l = legendFor(t); if (l) { names[t] = l.name; used.add(l); } });
    Object.keys(byType).forEach((t) => {
      if (names[t]) return;
      const free = legend.filter((l) => !used.has(l) && l.count === byType[t].length);
      if (free.length === 1) { names[t] = free[0].name; used.add(free[0]); }
    });
    // Kanalzahl aus Adressabständen je Typ schätzen
    const fps = {};
    Object.entries(byType).forEach(([t, l]) => {
      const gaps = {};
      const byU = {}; l.forEach((f) => (byU[f.universe] ||= []).push(f.address));
      Object.values(byU).forEach((as) => { as.sort((a, b) => a - b); for (let i = 1; i < as.length; i++) { const d = as[i] - as[i - 1]; if (d > 0 && d <= 64) gaps[d] = (gaps[d] || 0) + 1; } });
      const g = Object.entries(gaps).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      fps[t] = g ? +g[0] : null;
    });
    fixtures.forEach((f) => { f.model = names[f.type] || f.type || "Unbekannt"; f.footprint = fps[f.type]; });
    fixtures.sort((a, b) => (a.fid ?? 1e9) - (b.fid ?? 1e9) || a.universe - b.universe || a.address - b.address);
    return { fixtures, legend, types: Object.keys(byType).map((t) => ({ text: t, model: names[t] || t, count: byType[t].length, footprint: fps[t] })) };
  }

  function toCsv(res) {
    const rows = ["FID;Lampe;Adresse;Kanäle;Strom;X;Y"];
    res.fixtures.forEach((f) => rows.push([f.fid ?? "", f.model, `${f.universe}.${f.address}`, f.footprint || "", [f.circuit, f.power].filter(Boolean).join(" "), Math.round(f.x), Math.round(f.y)].join(";")));
    return rows.join("\n");
  }

  // pdf.js nur bei Bedarf laden (liegt offline in der App)
  let loading = null;
  function loadPdfJs(base) {
    if (root.pdfjsLib) return Promise.resolve(root.pdfjsLib);
    if (loading) return loading;
    const add = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("pdf.js konnte nicht geladen werden")); document.head.appendChild(s); });
    loading = add(base + "pdf.worker.min.js").then(() => add(base + "pdf.min.js")).then(() => root.pdfjsLib);
    return loading;
  }
  async function readPdf(buf, base = "lib/") {
    const lib = await loadPdfJs(base);
    const doc = await lib.getDocument({ data: buf, isEvalSupported: false, disableFontFace: true }).promise;
    let all = null, bestN = -1;
    for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
      const page = await doc.getPage(p), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
      const items = tc.items.map((it) => ({ s: it.str, x: it.transform[4], y: vp.height - it.transform[5], h: Math.hypot(it.transform[2], it.transform[3]) || it.height || 5 }));
      const res = parse(items);
      if (res.fixtures.length > bestN) { bestN = res.fixtures.length; all = res; all.page = p; all.pageW = vp.width; all.pageH = vp.height; }
    }
    if (all) all.doc = doc;
    return all;
  }
  // Zeichnung des Plans als Bild (Ausschnitt um die Lampen) – liegt später unter den Punkten der Planansicht
  async function renderBg(res, maxPx = 2600) {
    if (!res || !res.doc || !res.fixtures.length) return null;
    const page = await res.doc.getPage(res.page);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    res.fixtures.forEach((f) => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x); y1 = Math.max(y1, f.y); });
    const mx = Math.max(60, (x1 - x0) * 0.12), my = Math.max(60, (y1 - y0) * 0.12);
    x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(res.pageW, x1 + mx); y1 = Math.min(res.pageH, y1 + my);
    const w = x1 - x0, h = y1 - y0, scale = Math.min(maxPx / w, maxPx / h, 4);
    const vp = page.getViewport({ scale, offsetX: -x0 * scale, offsetY: -y0 * scale });
    const cv = document.createElement("canvas");
    cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: vp, background: "#ffffff" }).promise;
    return { data: cv.toDataURL("image/jpeg", 0.78), x0, y0, w, h };
  }
  const api = { parse, toCsv, readPdf, renderBg, lib: loadPdfJs };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PdfPlan = api;
})(typeof window !== "undefined" ? window : globalThis);
