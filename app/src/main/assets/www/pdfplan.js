/* Lichtplan aus PDF lesen (Beschriftungen wie aus Vectorworks/Spotlight: Typ · Stromkreis · Universum/Adresse · FID).
   pdf.js liefert Textstücke mit Position; daraus werden pro DMX-Adresse die Lampen-Beschriftungen zusammengesetzt. */
(function (root) {
  const RX_ADDR = /^(\d{1,3})\s*[\/.]\s*(\d{1,3})$/;
  const RX_INT = /^\d{1,4}$/;
  const RX_POWER = /^(out?put|ouput|outp|ausgang)\s*[-_ ]?\s*(\d{1,2})$/i;
  const RX_POWERWORD = /^(out?put|ouput|outp|ausgang)$/i;
  const RX_CODE = /^([A-Za-z]{1,3})[ -]?(\d{1,3})([.\-]\d{1,2})?$/;      // Q8, KL6, F1, F10-1, F1.1, LX31
  const RX_AMP = /^\d{1,2}\s?A$/;                                          // Stromkreis „3A“
  const RX_ANGLE = /^\d{1,3}\s*°?\s*(-\s*\d{1,3}\s*)?°$/;                  // 36°, 25°-50°
  // Beschriftungen, die nie zu einer Lampe gehören: Traversen, Maße, Lasten, Stromanschlüsse
  const RX_NOISE = [/^(FD|HD|XD|SD|GP)\s?\d{2}\b/i, /^\d+([.,]\d+)?\s?(m|cm|mm|kg|t|kN)$/i, /\bkN$/, /^\d+\s?kg\b/i,
    /^(Doppelrohr|Alu|Alurohr|Stahl|Fixed|Feststrom|Kabelpick|Cable|PE Erdung|Invalid Truss|HOF )/i, /^#\d+$/, /^D\s?8\s?\+/, /^C\s?E\s?E\s?\d\s?\d\s?A$/i,
    /^-\s*\d+x\s/i, /^für Kunde$/i, /^Ma(ß|ss)stab/i];
  const CIRC_PREFIX = new Set(["F", "LX", "DIM", "SK", "CH"]);
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
  const GENERIC = new Set(["led", "fluter", "flood", "par", "wash", "spot", "beam", "moving", "head", "movinghead", "movinglight", "profil", "profile", "profiler", "stufe", "stufenlinse", "linse",
    "scheinwerfer", "strahler", "lampe", "fixture", "light", "instr", "bar", "leiste", "rgbw", "rgb", "cw", "ww", "me", "zoom"]);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function addrOf(s) {
    const m = RX_ADDR.exec(s.trim()); if (!m) return null;
    const u = +m[1], a = +m[2];
    return u >= 1 && u <= 999 && a >= 1 && a <= 512 ? { u, a } : null;
  }
  const isNoise = (s) => RX_NOISE.some((r) => r.test(s));
  // Wörter eines Textes zum Vergleichen: einzeln und je zwei zusammengezogen („Titan Tube“ ↔ „TitanTube“, „Q-8“ ↔ „Q8“)
  function tokensOf(txt, forLegend) {
    const raw = String(txt).toLowerCase().split(/[^a-z0-9äöüß]+/).filter(Boolean), out = new Set();
    raw.forEach((t, i) => {
      out.add(t);
      if (i + 1 < raw.length) out.add(t + raw[i + 1]);
      const m = /^(\d{1,3})deg$/.exec(t); if (m) out.add(m[1]);
    });
    if (!forLegend) GENERIC.forEach((g) => out.delete(g));
    return out;
  }

  // Legende: Spalten aus linksbündigen Zeilen abseits der Lampen; umbrochene Zeilen gehören zusammen, Anzahl rechts daneben (wenn vorhanden)
  function findLegend(items, anchors) {
    const far = (it) => !anchors.some((a) => dist(a, it) < a.h * 12);
    const cand = items.filter((it) => !it.noise && !it.addr && /[a-zäöü]{2}/i.test(it.s) && it.s.length <= 60 && it.s.split(/\s+/).length <= 9 && far(it));
    cand.sort((a, b) => a.x - b.x || a.y - b.y);
    const cols = [];
    cand.forEach((it) => { const c = cols.find((c) => Math.abs(c.x - it.x) < 1.5 && Math.abs(c.h - it.h) < c.h * 0.06); if (c) c.items.push(it); else cols.push({ x: it.x, h: it.h, items: [it] }); });
    const out = [], seen = new Set();
    cols.forEach((c) => {
      c.items.sort((a, b) => a.y - b.y);
      const rows = [];
      c.items.forEach((it) => { const last = rows[rows.length - 1]; const dy = last ? it.y - last.y1 : 99; if (last && dy > c.h * 0.5 && dy <= c.h * 1.45 && !last.count) { last.s += " " + it.s; last.y1 = it.y; } else rows.push({ s: it.s, x: it.x, y: it.y, y1: it.y, h: it.h, w: it.w || 0, count: null }); if (rows[rows.length - 1].count == null) { const r = rows[rows.length - 1];
        const cnt = items.filter((n) => RX_INT.test(n.s) && Math.abs(n.y - it.y) < it.h * 0.6 && n.x > it.x + Math.max(it.w || 0, it.h) && n.x - it.x < it.h * 70 && Math.abs(n.h - it.h) < it.h * 0.2).sort((a, b) => a.x - b.x)[0];
        if (cnt) r.count = +cnt.s; } });
      if (rows.length < 2) return;
      rows.forEach((r) => {
        let name = r.s.replace(/\s+\d{1,3}(\s*[\/-]\s*\d{1,3})?\s*°.*$/, "").replace(/\s+/g, " ").trim();
        const toks = name.split(" ");
        while (toks.length > 1 && GENERIC.has(norm(toks[0]))) toks.shift();
        name = toks.join(" ");
        const key = norm(r.s) + "|" + (r.count ?? "");
        if (name.length < 3 || seen.has(key)) return;
        seen.add(key);
        out.push({ name, raw: r.s, count: r.count, tokens: tokensOf(r.s, true) });
      });
    });
    return out;
  }

  // Verkleinerte Kopie des Plans (z. B. im Legendenfeld) entfernen: gleiche Adressen, viel kleinere Schrift
  function dropThumbnails(items) {
    const anchors = items.filter((it) => it.addr).sort((a, b) => a.h - b.h);
    if (anchors.length < 6) return items;
    const cl = [];
    anchors.forEach((a) => { const c = cl[cl.length - 1]; if (c && a.h <= c.h0 * 1.4) c.list.push(a); else cl.push({ h0: a.h, list: [a] }); });
    let drop = new Set();
    cl.forEach((S, si) => {
      const big = cl.slice(si + 1).filter((L) => L.h0 >= S.list[S.list.length - 1].h * 1.6);
      const keys = new Set(); big.forEach((L) => L.list.forEach((a) => keys.add(a.addr.u + "/" + a.addr.a)));
      const hit = S.list.filter((a) => keys.has(a.addr.u + "/" + a.addr.a)).length;
      if (S.list.length >= 5 && hit >= S.list.length * 0.7) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        S.list.forEach((a) => { x0 = Math.min(x0, a.x); y0 = Math.min(y0, a.y); x1 = Math.max(x1, a.x); y1 = Math.max(y1, a.y); });
        const px = (x1 - x0) * 0.06 + 5, py = (y1 - y0) * 0.06 + 5, hm = S.list[S.list.length - 1].h * 1.5;
        items.forEach((it) => { if (it.h <= hm && it.x >= x0 - px && it.x <= x1 + px && it.y >= y0 - py && it.y <= y1 + py) drop.add(it); });
      } else if (S.list.length < 3 && anchors.length >= 10) S.list.forEach((a) => (a.addr = null));   // einzelne „1/125“ = Maßstab o. Ä.
    });
    return drop.size ? items.filter((it) => !drop.has(it)) : items;
  }

  function parse(items) {
    items = items.map((it) => ({ ...it, s: String(it.s).replace(/\s+/g, " ").trim() })).filter((it) => it.s);
    items.forEach((it) => { it.addr = addrOf(it.s); it.noise = !it.addr && isNoise(it.s); });
    items = dropThumbnails(items);
    items.forEach((it, i) => (it.i = i));
    const anchors = items.filter((it) => it.addr);
    if (!anchors.length) return { fixtures: [], types: [], error: "Im PDF stehen keine DMX-Adressen (z. B. 1/121) – ohne Adressen lässt sich kein Plan daraus machen" };
    // Reihenfolge im PDF: Die Beschriftungen einer Lampe stehen zusammen. Zwischen zwei Adressen den besten Schnitt suchen;
    // Traversen-/Maßtexte dazwischen sind eine Grenze, Wiederholungen desselben Textes (Symbol-Inneres) zählen nicht.
    const groups = anchors.map((a) => ({ anchor: a, items: [], fid: null }));
    // Steht die FID im PDF fast immer direkt vor oder direkt hinter der Adresse, gilt das für alle Lampen (auch wo der Abstand täuscht)
    const fidAt = (a, d) => { const n = items[a.i + d]; return n && RX_INT.test(n.s) && Math.abs(n.h - a.h) < a.h * 0.15 && dist(n, a) < a.h * 12 ? n : null; };
    const nB = anchors.filter((a) => fidAt(a, -1)).length, nA = anchors.filter((a) => fidAt(a, 1)).length;
    const side = nA >= anchors.length * 0.8 && nA > nB * 1.5 ? 1 : nB >= anchors.length * 0.8 && nB > nA * 1.5 ? -1 : 0;
    if (side) groups.forEach((g) => { const n = fidAt(g.anchor, side); if (n) { g.fid = n; n.pinned = true; } });
    const take = (g, it) => { if (g && !it.noise && !it.pinned && dist(it, g.anchor) < g.anchor.h * 12 && g.items.length < 14) g.items.push(it); };
    // 1. Durchgang: je Lücke zwischen zwei Adressen den Schnitt nach Abstand suchen. Liegt er fast überall am selben Ende
    // (alle Texte gehören zur folgenden bzw. zur vorigen Adresse), gilt das im 2. Durchgang für alle – auch wo Labels dicht stehen.
    const segs = [];
    for (let k = 0; k <= anchors.length; k++) {
      const lo = k === 0 ? 0 : anchors[k - 1].i + 1, hi = k === anchors.length ? items.length : anchors[k].i;
      const seg = items.slice(lo, hi).filter((it) => !it.pinned), prev = k > 0 ? groups[k - 1] : null, next = k < anchors.length ? groups[k] : null;
      const rep = {}; seg.forEach((it) => { if (/[a-z]/i.test(it.s)) rep[it.s] = (rep[it.s] || 0) + 1; });
      seg.forEach((it) => { if (rep[it.s] >= 4) it.noise = true; });
      let fn = -1, ln = -1; seg.forEach((it, j) => { if (it.noise) { if (fn < 0) fn = j; ln = j; } });
      const o = { seg, prev, next, fn, ln, best: 0 };
      if (fn < 0) {
        let bestCost = Infinity;
        for (let s = 0; s <= seg.length; s++) {
          let c = 0;
          for (let j = 0; j < seg.length; j++) { const t = j < s ? prev : next; c += t ? Math.min(dist(seg[j], t.anchor), t.anchor.h * 12) : 1e6; }
          if (c < bestCost - 1e-9) { bestCost = c; o.best = s; }
        }
      }
      segs.push(o);
    }
    const inner = segs.filter((o) => o.prev && o.next && o.fn < 0 && o.seg.length);
    const allNext = inner.filter((o) => o.best === 0).length, allPrev = inner.filter((o) => o.best === o.seg.length).length;
    const force = inner.length >= 4 && allNext >= inner.length * 0.75 ? "next" : inner.length >= 4 && allPrev >= inner.length * 0.75 ? "prev" : null;
    segs.forEach((o) => {
      const { seg, prev, next } = o;
      if (o.fn >= 0) { seg.slice(0, o.fn).forEach((it) => take(prev, it)); seg.slice(o.ln + 1).forEach((it) => take(next, it)); return; }
      const cut = force && prev && next ? (force === "next" ? 0 : seg.length) : o.best;
      seg.forEach((it, j) => take(j < cut ? prev : next, it));
    });
    // Kürzel wie F1, LX31 (Stromkreis/Position) von Typ-Kürzeln wie Q8, KL6 unterscheiden:
    // sicher Stromkreis = Unternummer (F1.2), bekannte Vorsilbe oder viele verschiedene Nummern;
    // sonst Stromkreis, wenn das Kürzel neben einem ausgeschriebenen Typ steht und nirgends der einzige Typ-Hinweis wäre
    const code = (it, g) => { const m = RX_CODE.exec(it.s); return m && it.h >= g.anchor.h * 0.7 ? m : null; };   // kleine Schrift im Symbol = Typ
    const plain = (it) => !RX_CODE.test(it.s) && !RX_INT.test(it.s) && !RX_POWER.test(it.s) && !RX_POWERWORD.test(it.s) && !RX_ANGLE.test(it.s) && !RX_AMP.test(it.s) && !CIRC_PREFIX.has(it.s.toUpperCase());
    const enumVals = {};
    groups.forEach((g) => g.items.forEach((it) => { const m = code(it, g); if (m) (enumVals[m[1].toUpperCase()] ||= new Set()).add(it.s.toUpperCase()); }));
    const seed = (m, s) => !!m[3] || CIRC_PREFIX.has(m[1].toUpperCase()) || (enumVals[m[1].toUpperCase()] || new Set()).size >= 3;
    const suspect = new Set();
    groups.forEach((g) => { if (g.items.some(plain)) g.items.forEach((it) => { const m = code(it, g); if (m && !seed(m)) suspect.add(it.s.toUpperCase()); }); });
    const circCodes = new Set(suspect);
    groups.forEach((g) => {
      const other = g.items.some((it) => plain(it) || (RX_CODE.test(it.s) && (!code(it, g) || (!seed(code(it, g)) && !suspect.has(it.s.toUpperCase())))));
      if (!other) g.items.forEach((it) => circCodes.delete(it.s.toUpperCase()));
    });
    const isCircuit = (it, g) => {
      if (!RX_CODE.test(it.s)) return RX_AMP.test(it.s) || CIRC_PREFIX.has(it.s.toUpperCase());
      const m = code(it, g);
      return !!m && (seed(m) || circCodes.has(it.s.toUpperCase()));
    };
    const intFreq = {};
    groups.forEach((g) => g.items.forEach((it) => { if (RX_INT.test(it.s)) intFreq[it.s] = (intFreq[it.s] || 0) + 1; }));
    let fixtures = groups.map((g) => {
      const ad = g.anchor.addr, f = { universe: ad.u, address: ad.a, fid: null, type: "", power: "", circuit: "", x: g.anchor.x, y: g.anchor.y };
      const ints = [], texts = [], angles = [], circ = [];
      g.items.slice().sort((a, b) => a.i - b.i).forEach((it) => {
        const s = it.s;
        if (RX_POWER.test(s)) f.power = "Output-" + RX_POWER.exec(s)[2];
        else if (RX_POWERWORD.test(s)) { /* „Output“ ohne Nummer */ }
        else if (RX_ANGLE.test(s)) angles.push(s.replace(/\s+/g, ""));
        else if (RX_INT.test(s)) ints.push(it);
        else if (isCircuit(it, g)) circ.push(s);
        else texts.push(s);
      });
      // FID: die Zahl, die im Plan am seltensten vorkommt (Stromkreis-Nummern wiederholen sich), sonst die nächste an der Adresse
      if (g.fid) { f.fid = +g.fid.s; ints.forEach((it) => circ.push(it.s)); }
      else if (ints.length) { ints.sort((a, b) => intFreq[a.s] - intFreq[b.s] || dist(a, g.anchor) - dist(b, g.anchor)); f.fid = +ints[0].s; ints.slice(1).forEach((it) => circ.push(it.s)); }
      f.circuit = circ.join(" ");
      f.type = (texts.length ? texts : angles.slice(0, 1)).join(" ");
      return f;
    });
    // Sind die „FIDs“ überwiegend doppelt, waren es keine (Plan ohne Fixture-Nummern)
    const fc = {}; fixtures.forEach((f) => { if (f.fid != null) fc[f.fid] = (fc[f.fid] || 0) + 1; });
    const withFid = fixtures.filter((f) => f.fid != null);
    if (withFid.length && withFid.filter((f) => fc[f.fid] > 1).length > withFid.length * 0.5) fixtures.forEach((f) => (f.fid = null));

    // Kanalzahl: Abstand zur nächsten Adresse im selben Universum
    const byU = {}; fixtures.forEach((f) => (byU[f.universe] ||= []).push(f));
    Object.values(byU).forEach((l) => { const as = [...new Set(l.map((f) => f.address))].sort((a, b) => a - b); l.forEach((f) => { const n = as[as.indexOf(f.address) + 1]; f.gap = n ? n - f.address : null; }); });
    const modeGap = (l) => { const c = {}; l.forEach((f) => { if (f.gap) c[f.gap] = (c[f.gap] || 0) + 1; }); const e = Object.entries(c).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]; return e ? +e[0] : null; };

    // Typen: gleiche Wörter in anderer Reihenfolge (gedrehte Labels) = ein Typ; Lampen ohne Beschriftung nach FID-Hunderter bzw. Kanalzahl
    const tkey = (t) => t.toLowerCase().split(/\s+/).sort().join(" ");
    fixtures.forEach((f) => { f.key = f.type ? "t:" + tkey(f.type) : f.fid != null ? "f:" + Math.floor(f.fid / 100) : "g:" + (f.gap || 0); });
    let G = {};
    fixtures.forEach((f) => (G[f.key] ||= { key: f.key, list: [], texts: {} }).list.push(f));
    Object.values(G).forEach((g) => { g.list.forEach((f) => { if (f.type) g.texts[f.type] = (g.texts[f.type] || 0) + 1; }); g.text = Object.keys(g.texts).sort((a, b) => g.texts[b] - g.texts[a])[0] || ""; g.words = new Set(g.text.toLowerCase().split(/\s+/).filter(Boolean)); });
    // Teil-Beschriftung (ein Label fehlt oder hat einen Zusatz wie „Redner“) zum größeren Typ mit denselben Wörtern
    const sub = (a, b) => a.size && a.size < b.size && [...a].every((w) => b.has(w));
    Object.values(G).sort((a, b) => a.list.length - b.list.length).forEach((g) => {
      if (!g.words.size || !G[g.key]) return;
      const c = Object.values(G).filter((o) => o !== g && o.words.size && o.list.length >= g.list.length && (sub(g.words, o.words) || sub(o.words, g.words)));
      if (c.length === 1) { c[0].list.push(...g.list); delete G[g.key]; }
    });
    G = Object.values(G);
    G.forEach((g) => { g.count = g.list.length; g.footprint = modeGap(g.list); g.tokens = tokensOf(g.text); });

    // Namen aus der Legende: erst über gemeinsame Wörter, dann über die Stückzahl
    const legend = findLegend(items, anchors);
    const pairs = [];
    G.forEach((g) => { if (!g.text) return; const sc = legend.map((l) => { let s = 0; g.tokens.forEach((t) => { if (t.length >= 2 && l.tokens.has(t)) s += t.length; }); return s; });
      const top = Math.max(0, ...sc), nTop = sc.filter((v) => v === top).length;
      sc.forEach((s, i) => { if (s >= 2) pairs.push({ g, l: legend[i], s, clear: s === top && nTop === 1 }); }); });
    const used = new Set();
    pairs.sort((a, b) => b.s - a.s || (a.l.name.length - b.l.name.length)).forEach((p) => { if (p.g.name || (used.has(p.l) && !p.clear)) return; const top = Math.max(...pairs.filter((q) => q.g === p.g && (!used.has(q.l) || q.clear)).map((q) => q.s)); if (p.s < top) return; p.g.name = p.l.name; used.add(p.l); });
    G.forEach((g) => {
      if (g.name) return;
      const free = legend.filter((l) => !used.has(l) && l.count === g.count), same = G.filter((o) => !o.name && o.count === g.count);
      if (free.length === 1 && same.length === 1) { g.name = free[0].name; used.add(free[0]); }
    });
    G.forEach((g) => {
      if (!g.name) {
        const fids = g.list.map((f) => f.fid).filter((v) => v != null);
        g.name = g.text || (fids.length ? `Unbekannt FID ${Math.min(...fids)}–${Math.max(...fids)}` : g.footprint ? `Unbekannt ${g.footprint}ch` : "Unbekannt");
      }
      g.list.forEach((f) => { f.model = g.name; f.footprint = g.footprint; });
    });
    fixtures.sort((a, b) => (a.fid ?? 1e9) - (b.fid ?? 1e9) || a.universe - b.universe || a.address - b.address);
    const types = {};
    G.forEach((g) => { const t = (types[g.name] ||= { text: g.text, model: g.name, count: 0, footprint: g.footprint }); t.count += g.count; });
    Object.values(types).forEach((t) => { const l = fixtures.filter((f) => f.model === t.model); t.footprint = modeGap(l); l.forEach((f) => (f.footprint = t.footprint)); });
    fixtures.forEach((f) => { delete f.key; delete f.gap; });
    return { fixtures, legend: legend.map((l) => ({ name: l.name, raw: l.raw, count: l.count })), types: Object.values(types) };
  }

  // ---- Plankopf: Papierformat und Maßstab; Gegenprobe über Traversenlängen und Maßketten in der Zeichnung
  const MM_PT = 25.4 / 72, A_FORMATS = [["A0", 1189, 841], ["A1", 841, 594], ["A2", 594, 420], ["A3", 420, 297], ["A4", 297, 210]];
  const NICE = [5, 10, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 1000];
  function planInfo(items, pageW, pageH) {
    items = items.map((it) => ({ ...it, s: String(it.s).replace(/\s+/g, " ").trim() })).filter((it) => it.s);
    const L = Math.max(pageW, pageH) * MM_PT, S = Math.min(pageW, pageH) * MM_PT;
    const real = A_FORMATS.find(([, a, b]) => Math.abs(L / a - 1) < 0.03 && Math.abs(S / b - 1) < 0.03);
    const all = items.map((i) => i.s).join(" \n ");
    const mf = /Papierformat:?\s*(?:\n\s*)?(?:DIN\s*)?(A\d)\b/i.exec(all) || /\bDIN\s*(A\d)\b/i.exec(all);
    const out = { format: mf ? "DIN " + mf[1].toUpperCase() : real ? "DIN " + real[0] : "", paper: `${Math.round(L)} × ${Math.round(S)} mm`, head: null, mm: null, src: null, text: "", note: "" };
    for (const m of items.filter((i) => /Ma(ß|ss)stab/i.test(i.s))) {
      const inl = /Ma(?:ß|ss)stab:?\s*1\s*[:\/]\s*(\d+)/i.exec(m.s);
      if (inl) { out.head = +inl[1]; break; }
      const c = items.filter((i) => /^1\s*[:\/]\s*\d+$/.test(i.s) && dist(i, m) < m.h * 25).sort((a, b) => dist(a, m) - dist(b, m))[0];
      if (c) { out.head = +/(\d+)$/.exec(c.s)[1]; break; }
    }
    // Traversen: gleich lange Stücke hintereinander – der Abstand ihrer Beschriftungen ist die Stücklänge
    const RX_T = /^(?:(?:FD|HD|XD|SD)\s?\d{0,2}(?:\s?Up)?|Doppelrohr|Alu|Stahl)?\s*-?\s*(\d+(?:[.,]\d+)?)\s?m$/i;
    const lab = items.map((it) => { const m = RX_T.exec(it.s); return m ? { ...it, L: +m[1].replace(",", ".") } : null; }).filter((l) => l && l.L >= 0.5 && l.ux != null);
    const est = [];
    lab.forEach((a, i) => {
      let bd = Infinity;
      lab.forEach((b, j) => {
        if (i === j || b.s !== a.s || Math.abs(a.ux * b.ux + a.uy * b.uy) < 0.99) return;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d < 1) return;
        const along = Math.abs(dx * a.ux + dy * a.uy) / d;
        if (along < 0.995 && along > 0.1) return;                      // Versatz längs oder quer zur Schrift
        if (d < bd) bd = d;
      });
      if (bd < Infinity) est.push(a.L * 1000 / bd);
    });
    let auto = null, hits = 0;
    est.forEach((e) => { const g = est.filter((x) => Math.abs(x / e - 1) < 0.03); if (g.length > hits) { hits = g.length; auto = g.reduce((p, c) => p + c, 0) / g.length; } });
    if (!(hits >= 6 && hits >= est.length * 0.3)) auto = null;
    // Maßketten: „0m · 1,5m · 2,85m …“ entlang einer Linie
    if (!auto) {
      const dm = items.map((it) => { const m = /^(\d+(?:,\d+)?)\s?m$/.exec(it.s); return m ? { ...it, v: +m[1].replace(",", ".") } : null; }).filter(Boolean);
      const slopes = [];
      [["x", "y"], ["y", "x"]].forEach(([fix, run]) => {
        const g = {}; dm.forEach((d) => (g[Math.round(d[fix] / 3)] ||= []).push(d));
        Object.values(g).forEach((l) => {
          if (new Set(l.map((d) => d.v)).size < 4) return;
          const n = l.length, mx = l.reduce((p, d) => p + d[run], 0) / n, mv = l.reduce((p, d) => p + d.v, 0) / n;
          let sxx = 0, sxv = 0, svv = 0; l.forEach((d) => { sxx += (d[run] - mx) ** 2; sxv += (d[run] - mx) * (d.v - mv); svv += (d.v - mv) ** 2; });
          if (sxx > 0 && svv > 0 && (sxv * sxv) / (sxx * svv) > 0.9995) slopes.push(Math.abs(sxv / sxx) * 1000);
        });
      });
      let h2 = 0; slopes.forEach((e) => { const g = slopes.filter((x) => Math.abs(x / e - 1) < 0.03); if (g.length > h2) { h2 = g.length; auto = g.reduce((p, c) => p + c, 0) / g.length; } });
      if (h2 < 2) auto = null;
    }
    const nice = (mm) => { const n = mm / MM_PT, k = NICE.find((v) => Math.abs(n / v - 1) < 0.025); return k ? { mm: k * MM_PT, text: "1:" + k } : { mm, text: "ca. 1:" + Math.round(n) }; };
    if (out.head > 1 && (!auto || Math.abs(auto / (out.head * MM_PT) - 1) <= 0.12)) { out.mm = out.head * MM_PT; out.src = "kopf"; out.text = "1:" + out.head; }
    else if (auto) {
      Object.assign(out, nice(auto), { src: "zeichnung" });
      out.note = out.head ? `Im Plankopf steht 1:${out.head}. Die Maße in der Zeichnung (Traversen, Maßketten) passen aber zu ${out.text} – damit wird gemessen.` : `Maßstab aus den Maßen in der Zeichnung (Traversen, Maßketten) berechnet.`;
    } else if (out.head === 1) out.note = "Im Plankopf steht 1:1 – das ist nicht der Maßstab der Zeichnung. Zum Messen eine bekannte Strecke eichen.";
    return out;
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
    const keep = new Uint8Array(buf);                          // Kopie fürs spätere Ansehen (pdf.js übernimmt den Puffer)
    const doc = await lib.getDocument({ data: buf, isEvalSupported: false, disableFontFace: true }).promise;
    let all = null, bestN = -1;
    for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
      const page = await doc.getPage(p), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
      const items = tc.items.map((it) => { const t = it.transform, n = Math.hypot(t[0], t[1]) || 1;
        return { s: it.str, x: t[4], y: vp.height - t[5], h: Math.hypot(t[2], t[3]) || it.height || 5, w: it.width || 0, ux: t[0] / n, uy: -t[1] / n }; });
      const res = parse(items);
      if (res.fixtures.length > bestN) { bestN = res.fixtures.length; all = res; all.page = p; all.pageW = vp.width; all.pageH = vp.height; all.info = planInfo(items, vp.width, vp.height); }
    }
    if (all) { all.doc = doc; all.bytes = keep; }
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
  // Plan ansehen: PDF öffnen und einen Ausschnitt in gewünschter Schärfe zeichnen (abbrechbar)
  async function openPdf(bytes, pageNo, base = "lib/") {
    const lib = await loadPdfJs(base);
    const doc = await lib.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true }).promise;
    const page = await doc.getPage(Math.min(Math.max(1, pageNo || 1), doc.numPages)), vp = page.getViewport({ scale: 1 });
    return { doc, page, w: vp.width, h: vp.height };
  }
  function renderRegion(page, r, scale) {
    const vp = page.getViewport({ scale, offsetX: -r.x0 * scale, offsetY: -r.y0 * scale });
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(r.w * scale)); cv.height = Math.max(1, Math.round(r.h * scale));
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
    const task = page.render({ canvasContext: ctx, viewport: vp, background: "#ffffff" });
    return { promise: task.promise.then(() => cv), cancel: () => { try { task.cancel(); } catch (e) { /* schon fertig */ } } };
  }
  const api = { parse, planInfo, toCsv, readPdf, renderBg, openPdf, renderRegion, lib: loadPdfJs, MM_PT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PdfPlan = api;
})(typeof window !== "undefined" ? window : globalThis);
