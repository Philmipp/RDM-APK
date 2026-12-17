// ---------------------------------------------------------------- Modus, Programmer, Effekte, Abgleich, Check (aus der Demo)
// ====================================================================== Modus-Zuordnung
const nrm = (t) => String(t).toLowerCase().replace(/kanal|channel/g, "ch").replace(/[^a-z0-9]/g, "");
function resolveMode(mode, pers) {
  if (mode == null || mode === "") return null; const m = String(mode).trim(), nums = pers.map((p) => p.personality);
  if (/^\d+$/.test(m) && nums.includes(+m)) return +m;
  const mm = m.match(/^\s*(mode|modus|personality|pers\.?|m)\s*(\d+)\s*$/i); if (mm && nums.includes(+mm[2])) return +mm[2];
  const n = nrm(m); const ex = pers.find((p) => nrm(p.description) === n); if (ex) return ex.personality;
  const hits = pers.filter((p) => n && nrm(p.description) && (nrm(p.description).includes(n) || n.includes(nrm(p.description)))); if (hits.length === 1) return hits[0].personality;
  const ch = m.match(/(\d+)\s*(ch|kan|channel|kanal)/i) || m.match(/^\s*(\d+)\s*$/); if (ch) { const f = pers.filter((p) => p.footprint === +ch[1]); if (f.length === 1) return f[0].personality; }
  return null;
}
function modeMatches(mode, pers, persName, fp) {
  const m = String(mode).trim(), mm = m.match(/^\s*(mode|modus|personality|pers\.?|m)\s*(\d+)\s*$/i); if (mm) return +mm[2] === pers;
  if (/^\d+$/.test(m)) return +m === pers || (+m === fp && +m > 8);
  if (persName && (nrm(m) === nrm(persName) || nrm(persName).includes(nrm(m)) || nrm(m).includes(nrm(persName)))) return true;
  const ch = m.match(/(\d+)\s*(ch|kan|channel|kanal)/i); if (ch && fp != null) return +ch[1] === fp; return !persName;
}

// ====================================================================== Programmer (Port von programmer.py)
const PROG = {
  cache: new Map(), values: {}, selection: [], highlight: false, single: null, looks: [], groups: [], test: null, pulses: [], lastStep: null, layer: {},
  reset() { const p = STORE.get("prog") || {}; Object.assign(this, { values: {}, selection: [], highlight: false, single: null, looks: p.looks || [], groups: p.groups || [], test: null, pulses: [], layer: {} }); this.cache.clear(); },
  persist() { STORE.set("prog", { looks: this.looks, groups: this.groups }); },
  get: (id) => st.patch.fixtures.find((f) => f.id === id),
  resolve(f) {
    const mp = st.patch.model_profiles[f.model], roles = f.slots || st.patch.model_slots[`${f.model}|${f.mode || ""}`];
    const key = JSON.stringify([f.model, f.mode, f.footprint, mp, roles]); if (this.cache.has(key)) return this.cache.get(key);
    let res = [null, null];
    if (mp && LIB.profiles[mp.profile]) { const p = LIB.profiles[mp.profile]; res = [p, getMode(p, (mp.modes || {})[f.mode || ""] || bestMode(p, f.footprint, f.mode || ""))]; }
    else if (roles) { const p = profileFromRoles(f.model || "RDM", roles, f.footprint || 1); res = [p, p.modes[0]]; }
    this.cache.set(key, res); return res;
  },
  position(f) { const d = st.devices[f.uid || ""], i = d?.info || {}; return d && !d.missing ? [d.universe, i.start_address || f.address, i.footprint || f.footprint] : [f.universe, f.address, f.footprint]; },
  fixed(f, color, lvl) { const [p, m] = this.resolve(f); if (!p || p.source === "RDM") return null; return render(p, m, { intensity: lvl / 255, color: "#" + color.map((x) => x.toString(16).padStart(2, "0")).join(""), shutter: "open" }); },
  parse(expr) {
    expr = expr.trim().toLowerCase(); const fx = {}; st.patch.fixtures.forEach((f) => { if (f.fid != null) fx[f.fid] = f; });
    if (["alle", "all", "*"].includes(expr)) return Object.keys(fx).map(Number).sort((a, b) => a - b).map((k) => fx[k].id).concat(st.patch.fixtures.filter((f) => f.fid == null).map((f) => f.id));
    expr = expr.replace(/\s*(thru|bis|>|\.\.)\s*/g, " thru "); const tokens = expr.match(/[+-]|\d+\s+thru\s+\d+|\d+/g) || []; let out = [], sign = 1;
    tokens.forEach((t) => { if (t === "+" || t === "-") { sign = t === "+" ? 1 : -1; return; } let fids;
      if (t.includes("thru")) { const [a, b] = t.split("thru").map((x) => +x); fids = []; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (fx[i]) fids.push(i); if (a > b) fids.reverse(); }
      else fids = fx[+t] ? [+t] : [];
      const ids = fids.map((i) => fx[i].id); out = sign > 0 ? out.concat(ids.filter((i) => !out.includes(i))) : out.filter((i) => !ids.includes(i)); });
    return out;
  },
  autoGroups() { const fx = [...st.patch.fixtures].sort((a, b) => (a.fid ?? 1e9) - (b.fid ?? 1e9) || a.address - b.address), out = [];
    [["type", "", (f) => f.model || "ohne Typ"], ["power", "Strom ", (f) => f.power], ["universe", "Universum ", (f) => String(f.universe)], ["line", "Linie ", (f) => f.line], ["layer", "Pos. ", (f) => f.layer]].forEach(([kind, pre, key]) => {
      const g = {}; fx.forEach((f) => { const k = key(f); if (k) (g[k] ||= []).push(f.id); }); if (kind === "universe" && Object.keys(g).length < 2) return;
      Object.keys(g).sort((a, b) => a.localeCompare(b, "de", { numeric: true })).forEach((k) => out.push({ name: pre + k, ids: g[k], kind })); });
    return out; },
  targets() { return this.single != null && this.selection.length ? [this.selection[this.single % this.selection.length]] : [...this.selection]; },
  set(attr, value) { this.targets().forEach((i) => { const s = (this.values[i] ||= {});
    if (attr === "position") { s.pan = +value[0]; s.tilt = +value[1]; } else if (value == null) delete s[attr]; else s[attr] = value;
    if (attr === "color") delete s.color_wheel_slot; if (attr === "color_wheel_slot") delete s.color; }); },
  caps(ids) {
    ids = ids || this.selection; const out = { attrs: [], color_mode: null, gobos: [], colors: [], controls: [], prism: [], shutter: [], names: {}, profiles: [], missing_profile: 0 };
    const seen = new Set(), attrs = [], modes = [];
    ids.forEach((i) => { const f = this.get(i); if (!f) return; const [p, m] = this.resolve(f); if (!p) { out.missing_profile++; return; }
      const k = p.id + "|" + m.name; if (seen.has(k)) return; seen.add(k); const d = describe(p, m); modes.push(d.color_mode);
      out.profiles.push({ id: p.id, model: p.model, mode: m.name, source: p.source }); d.attrs.forEach((a) => !attrs.includes(a) && attrs.push(a)); Object.assign(out.names, d.names);
      if (seen.size === 1) ["gobos", "colors", "controls", "prism", "shutter"].forEach((x) => (out[x] = d[x])); else ["gobos", "colors", "controls", "prism"].forEach((x) => (out[x] = [])); });
    out.attrs = attrs.sort((a, b) => (ATTR_PRIO.indexOf(a) + 100) % 200 - (ATTR_PRIO.indexOf(b) + 100) % 200);
    out.color_mode = ["rgb", "cmy", "wheel", "white"].find((m) => modes.includes(m)) || null; return out;
  },
  startTest() {
    const ids = this.targets(); if (!ids.length) return false; const c = this.caps(ids), A = new Set(c.attrs), S = [], cos = (t, T) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t / T);
    S.push(["Dimmer auf/ab", 4, (t) => ({ intensity: cos(t, 2) })]);
    if (c.color_mode === "rgb" || c.color_mode === "cmy") [["Rot", "#ff0000"], ["Grün", "#00ff00"], ["Blau", "#0000ff"], ["Weiß", "#ffffff"]].forEach(([n, h]) => S.push(["Farbe " + n, 1.5, () => ({ color: h })]));
    if (c.colors.length) { const n = Math.min(c.colors.length, 10); S.push(["Farbrad", n, (t) => ({ color: null, color_wheel_slot: Math.floor(t) % n })]); }
    if (A.has("pan")) S.push(["Pan ganz", 6, (t) => ({ pan: cos(t, 6) })]); if (A.has("tilt")) S.push(["Tilt ganz", 6, (t) => ({ tilt: cos(t, 6) })]);
    if (c.gobos.length) { const n = Math.min(c.gobos.length, 10); S.push(["Gobos", n, (t) => ({ gobo: Math.floor(t) % n })]); }
    if (A.has("prism")) S.push(["Prisma rein", 2, () => ({ prism: true })]);
    [["zoom", "Zoom"], ["focus", "Fokus"], ["iris", "Iris"]].forEach(([a, n]) => A.has(a) && S.push([n, 4, (t) => ({ [a]: cos(t, 4) })]));
    if (A.has("frost")) S.push(["Frost", 2, () => ({ frost: 1 })]); if (A.has("shutter")) S.push(["Strobe", 2, () => ({ shutter: { strobe: 0.4 } })]);
    this.test = { ids, steps: S, t0: performance.now() / 1000, total: S.reduce((a, s) => a + s[1], 0) }; return true;
  },
  testState(now) { if (!this.test) return null; let t = (now - this.test.t0) % this.test.total;
    for (const [n, d, fn] of this.test.steps) { if (t < d) return [n, { intensity: 1, color: "#ffffff", shutter: "open", ...fn(t) }]; t -= d; } return null; },
  tick() {
    const now = performance.now() / 1000, layer = {}, ts = this.testState(now), testIds = new Set(this.test ? this.test.ids : []), hl = new Set(this.highlight ? this.targets() : []);
    new Set([...Object.keys(this.values).map(Number), ...testIds, ...hl]).forEach((i) => { const f = this.get(i); if (!f) return;
      let s = { ...(this.values[i] || {}) }; if (testIds.has(i) && ts) Object.assign(s, ts[1]); if (hl.has(i)) s.highlight = true;
      const [u, addr] = this.position(f), [p, m] = this.resolve(f); let vals;
      if (p) { if (p.source === "RDM") { const known = new Set(m.ch.map((c, k) => (c && c.a !== "shutter" && c.a !== "other" ? k + 1 : 0))); const pre = {};
          Object.entries(st.patch.model_presets[f.model] || {}).forEach(([k, v]) => { if (!known.has(+k)) pre[k] = v; }); s.raw = { ...pre, ...(s.raw || {}) }; }
        vals = render(p, m, s); }
      else { const l = s.highlight ? 1 : s.intensity; vals = l != null ? { 1: Math.round(255 * l) } : {}; }
      const b = (layer[u] ||= {}); Object.entries(vals).forEach(([o, v]) => { const c = addr + +o - 1; if (c >= 1 && c <= 512) b[c] = v; }); });
    this.pulses = this.pulses.filter((x) => x[3] > now);
    this.pulses.forEach(([i, off, v]) => { const f = this.get(i); if (f) { const [u, addr] = this.position(f); (layer[u] ||= {})[addr + off - 1] = v; } });
    const step = ts ? ts[0] : null; if (step !== this.lastStep) { this.lastStep = step; emit("prog", this.state()); }
    this.layer = layer; return layer;
  },
  state() {
    const sel = this.selection.map((i) => this.get(i)).filter(Boolean), cur = this.targets(), merged = {};
    cur.forEach((i) => Object.entries(this.values[i] || {}).forEach(([k, v]) => { if (!(k in merged)) merged[k] = v; }));
    const ts = this.testState(performance.now() / 1000);
    return { selection: sel.map((f) => ({ id: f.id, fid: f.fid, name: f.name, model: f.model })), single: this.single, current: cur, highlight: this.highlight, values: merged,
      programmed: Object.keys(this.values).length, test: ts ? ts[0] : null, looks: this.looks.map((l) => l.name), groups: this.groups.map((g) => ({ name: g.name, count: g.ids.length })),
      auto_groups: this.autoGroups().map((g) => ({ name: g.name, count: g.ids.length, kind: g.kind })), caps: this.caps(cur) };
  },
};
function progAction(a, b) {
  const P = PROG;
  if (a === "select") { let ids; if ("expr" in b) { ids = P.parse(String(b.expr)); if (!ids.length) return [400, { ok: false, error: "Keine passenden FIDs im Patch" }]; }
    else if ("group" in b) { const g = P.groups.concat(P.autoGroups()).find((x) => x.name === b.group); ids = g ? g.ids : []; } else ids = b.ids || [];
    P.selection = b.add ? P.selection.concat(ids.filter((i) => !P.selection.includes(i))) : ids; P.single = null; }
  else if (a === "set") P.set(b.attr, b.value);
  else if (a === "highlight") P.highlight = b.on ?? !P.highlight;
  else if (a === "step") { if (b.off) P.single = null; else if (P.selection.length) P.single = P.single == null ? 0 : (P.single + (b.delta || 1) + P.selection.length) % P.selection.length; }
  else if (a === "clear") { if (b.selection) P.selection.forEach((i) => delete P.values[i]); else { P.values = {}; P.highlight = false; P.single = null; P.test = null; } }
  else if (a === "look_save") { const n = b.name || `Look ${P.looks.length + 1}`; P.looks = P.looks.filter((l) => l.name !== n).concat([{ name: n, values: clone(P.values) }]); }
  else if (a === "look_recall") { const l = P.looks.find((x) => x.name === b.name); if (l) P.values = { ...(b.merge ? P.values : {}), ...clone(l.values) }; }
  else if (a === "look_delete") P.looks = P.looks.filter((l) => l.name !== b.name);
  else if (a === "group_save") { const n = b.name || `Gruppe ${P.groups.length + 1}`; P.groups = P.groups.filter((g) => g.name !== n); if (P.selection.length) P.groups.push({ name: n, ids: [...P.selection] }); }
  else if (a === "group_delete") P.groups = P.groups.filter((g) => g.name !== b.name);
  else if (a === "test") { if (b.on !== false) { if (!P.startTest()) return [400, { ok: false, error: "Erst Lampen auswählen" }]; } else P.test = null; }
  else if (a === "control") { const until = performance.now() / 1000 + Math.max(0.2, Math.min(+b.seconds || 5, 15)); P.targets().forEach((i) => P.pulses.push([i, +b.off, +b.value, until])); }
  if (/^(look|group)_/.test(a)) P.persist();
  const s = P.state(); emit("prog", s); return s;
}

// ====================================================================== Effekte
function fixtureValues(fx, mode, level, color) {
  const fp = Math.max(1, fx.footprint || 1); if (mode === "all" || fx.all) { const o = {}; for (let i = 1; i <= fp; i++) o[i] = level; return o; }
  if (fx.fixed) { const o = {}; Object.entries(fx.fixed).forEach(([k, v]) => (o[+k] = v)); Object.entries(fx.preset || {}).forEach(([k, v]) => (o[+k] = +v)); return o; }
  const slots = fx.slots || {}, v = {};
  if (Object.keys(slots).length) { const [r, g, b] = color, k = (slots.intensity || []).length ? 1 : level / 255; (slots.intensity || []).forEach((o) => (v[o] = level));
    [["red", r], ["green", g], ["blue", b], ["white", Math.min(r, g, b)]].forEach(([n, x]) => (slots[n] || []).forEach((o) => (v[o] = Math.round(x * k)))); ["pan", "tilt"].forEach((n) => (slots[n] || []).forEach((o) => (v[o] = 128)));
    (slots.full || []).forEach((o) => (v[o] = 255)); }      // „immer voll“: von Hand festgelegt, z. B. ein Shutter, der nur bei 255 offen ist
  Object.entries(fx.preset || {}).forEach(([o, x]) => (v[+o] = +x)); if (!Object.keys(v).length) v[1] = level; return v;
}
// Identify als Licht: Lampen des laufenden Effekts, die über RDM-Identify gezeigt werden (Kanäle unbekannt oder so gewählt).
// Soll (aus dem Effekt) und Ist werden bei jedem Takt abgeglichen – erst die neue Lampe an, dann die alte aus. Ohne Effekt geht alles wieder aus.
const identHave = new Set(); let identBusy = false;
function identWant() { const e = st.effect; if (!(e instanceof Walk)) return new Set();
  return new Set((e.all_on ? e.list : [e.list[e.index]]).filter((f) => f && f.ident && f.uid && st.devices[f.uid]).map((f) => f.uid)); }
async function identSync() {
  if (identBusy) return; const want = identWant(), on = [...want].filter((u) => !identHave.has(u)), off = [...identHave].filter((u) => !want.has(u));
  if (!on.length && !off.length) return; identBusy = true;
  try { for (const u of on) { identHave.add(u); await identify(u, true); } for (const u of off) { identHave.delete(u); if (st.devices[u]) await identify(u, false); } }
  catch (e) { console.warn("Identify", e); } finally { identBusy = false; }
}
// Weiß die App, welche Kanäle Licht machen? (Profil, einfacher Fluter, feste Werte oder brauchbare RDM-Slots)
const lightKnown = (f) => !!(f.fixed || f.all || f.user || Object.keys(f.preset || {}).length || ["intensity", "red", "green", "blue", "white"].some((r) => ((f.slots || {})[r] || []).length));
// Pan/Tilt-Kanäle einer Lampe: aus dem Profil (GDTF/Bibliothek mit Fein-Kanal, also 16 Bit; aus RDM gelernt 8 Bit) oder aus den RDM-Slots der Lampe. null = kann sich nicht bewegen.
function ptChans(f) {
  const src = f.id != null && !f.user ? PROG.get(f.id) : null;
  if ((f.prof && !f.user) || src) { const [p, m] = f.prof && !f.user ? f.prof : PROG.resolve(src);
    if (p && m) { const g = [...groups(m).values()], pick = (a) => g.filter((ch) => ch[0][1].a === a), pan = pick("pan"), tilt = pick("tilt"); return pan.length || tilt.length ? { pan, tilt } : null; } }
  const s = f.slots || {}, mk = (n) => (s[n] || []).map((o) => [[+o, { caps: [] }]]);
  return (s.pan || []).length || (s.tilt || []).length ? { pan: mk("pan"), tilt: mk("tilt") } : null;
}
class Walk {
  constructor(list, o) { Object.assign(this, { list, mode: o.mode || "preset", level: o.level ?? 255, interval: +o.interval || 0, index: Math.max(0, Math.min(+o.index || 0, list.length - 1)), all_on: !!o.all_on, color: o.color, style: o.style || "single", title: o.title || "", pulse: o.pulse || null, move: o.move || null, t0: performance.now(), last: 0 }); }
  frames(now) { const dt = (now - this.t0) / 1000;
    if (this.interval > 0 && !this.all_on && dt - this.last >= this.interval) { this.index = (this.index + 1) % this.list.length; this.last = dt; }
    const on = this.all_on ? this.list : this.style === "fill" ? this.list.slice(0, this.index + 1) : [this.list[this.index]], fr = {};
    this.list.forEach((f) => (fr[f.universe] ||= new Uint8Array(512)));
    // Pulsieren: zwischen den Werten der Lampe (A) und ihrem zweiten Satz f.alt (B – dunkel oder zweite Farbe) hin und her
    const P = this.pulse, ph = P ? (dt / P.period) % 1 : 0, mix = !P ? 0 : P.hard ? (ph < 0.5 ? 0 : 1) : 0.5 - 0.5 * Math.cos(2 * Math.PI * ph);
    const M = this.move, ang = M ? (2 * Math.PI * dt) / M.period : 0;
    on.forEach((f) => { if (f.ident) return;      // diese Lampe zeigt sich über RDM-Identify, nicht über DMX (siehe identSync)
      const b = fr[f.universe]; let v = fixtureValues(f, this.mode, this.level, this.color);
      if (P && f.alt) { const o = {}; new Set([...Object.keys(v), ...Object.keys(f.alt)]).forEach((k) => { const a = +v[k] || 0, z = +f.alt[k] || 0; o[k] = Math.round(a + (z - a) * mix); }); v = o; }
      // Bewegung: Pan/Tilt als Anteil 0…1 um die gewählte Position. Tilt bekommt den doppelten Anteil – bei üblichen 540°/270° ist das derselbe Winkel.
      if (M && f.pt) { let pn = M.pan, tl = M.tilt;
        if (M.kind === "pan") pn += M.size * Math.sin(ang); else if (M.kind === "tilt") tl += 2 * M.size * Math.sin(ang); else if (M.kind === "circle") { pn += M.size * Math.cos(ang); tl += 2 * M.size * Math.sin(ang); }
        f.pt.pan.forEach((ch) => cont(v, ch, pn, CONT.pan)); f.pt.tilt.forEach((ch) => cont(v, ch, tl, CONT.tilt)); }
      Object.entries(v).forEach(([o, x]) => { const c = f.address + +o - 1; if (c >= 1 && c <= 512) b[c - 1] = Math.max(b[c - 1], x); }); });
    return fr; }
  describe() { const c = this.list[this.index]; return { kind: "walk", index: this.index, count: this.list.length, all_on: this.all_on, interval: this.interval, mode: this.mode, style: this.style, title: this.title, ident: this.list.filter((f) => f.ident).length, guess: this.list.filter((f) => f.guess).length, pulse: this.pulse ? this.pulse.kind : "", move: this.move ? this.move.kind || "pos" : "", ids: this.all_on ? this.list.map((f) => f.id).filter((x) => x != null) : null,
    color: "#" + this.color.map((x) => x.toString(16).padStart(2, "0")).join(""), fixture: c, text: this.all_on ? "Alle Fixtures an" : `${this.title || "Rig-Check"} ${this.index + 1}/${this.list.length}: ${c?.fid != null ? "FID " + c.fid + " " : ""}${c?.name || ""}` }; }
}
class Chase {
  constructor(o) { Object.assign(this, { u: +o.universe || 0, start: Math.max(1, +o.start || 1), end: Math.min(512, +o.end || 512), level: o.level ?? 255, step: Math.max(0.05, +o.step_time || 0.5), width: Math.max(1, +o.width || 1), mode: o.mode || "single", pulse: o.kind === "pulse", period: Math.max(0.2, +o.period || 4), t0: performance.now(), pos: 0 }); }
  frames(now) { const dt = (now - this.t0) / 1000, b = new Uint8Array(512);
    if (this.pulse) { const v = Math.round(this.level * (0.5 - 0.5 * Math.cos(2 * Math.PI * dt / this.period))); for (let c = this.start; c <= this.end; c++) b[c - 1] = v; return { [this.u]: b }; }
    const n = Math.max(1, Math.ceil((this.end - this.start + 1) / this.width)); let i = Math.floor(dt / this.step);
    if (this.mode === "pingpong" && n > 1) { const cyc = 2 * n - 2; i %= cyc; if (i >= n) i = cyc - i; } else i %= n; this.pos = i;
    const a = this.mode === "fill" ? this.start : this.start + i * this.width, e = Math.min(this.end, this.start + (i + 1) * this.width - 1); for (let c = a; c <= e; c++) b[c - 1] = this.level; return { [this.u]: b }; }
  describe() { return { kind: this.pulse ? "pulse" : "chase", universe: this.u, index: this.pos, text: this.pulse ? `Pulsieren U${this.u} ${this.start}–${this.end}` : `Lauflicht U${this.u} ${this.start}–${this.end}, aktuell Kanal ${this.start + this.pos * this.width}` }; }
}
function walkList(o) {
  const num = (k) => (String(o[k] ?? "").trim() !== "" && !isNaN(+o[k]) ? +o[k] : null), fa = num("fid_from"), fb = num("fid_to"), uni = o.universe == null || o.universe === "all" || o.universe === "" ? null : +o.universe;
  const l = st.patch.fixtures.filter((f) => (uni == null || f.universe === uni) && ((fa == null && fb == null) || (f.fid != null && (fa == null || f.fid >= fa) && (fb == null || f.fid <= fb))))
    .map((f) => { const [u, a, fp] = PROG.position(f), d = st.devices[f.uid || ""];
      return { ...f, universe: u, address: a, footprint: fp, preset: Object.keys(f.preset || {}).length ? f.preset : st.patch.model_presets[f.model] || st.patch.model_presets[d?.model] || {}, slots: f.slots || st.patch.model_slots[`${f.model}|${f.mode || ""}`] || null }; });
  return l.sort((a, b) => (o.order === "fid" ? (a.fid ?? 1e9) - (b.fid ?? 1e9) || a.universe - b.universe || a.address - b.address : a.universe - b.universe || a.address - b.address));
}

// ====================================================================== Patch-Abgleich
function validate() {
  const issues = [], used = new Set(), D = st.devices, add = (level, msg, f, uid, fix) => issues.push({ level, msg, fixture_id: f ? f.id : null, fixture: f ? f.name : null, uid: uid || null, fix: fix || null }), byU = {};
  st.patch.fixtures.forEach((f) => { if (f.address < 1 || f.address + f.footprint - 1 > 512) add("error", `Adresse ${f.address} + ${f.footprint} Kanäle passt nicht ins Universum`, f); (byU[f.universe] ||= []).push(f); });
  Object.entries(byU).forEach(([u, l]) => { l.sort((a, b) => a.address - b.address); for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (b.address <= a.address + a.footprint - 1) add("error", `Überschneidung im Patch: ${a.name} (${u}.${a.address}–${a.address + a.footprint - 1}) und ${b.name} (${u}.${b.address})`, b); } });
  const live = Object.values(D).filter((d) => !d.missing);
  st.patch.fixtures.forEach((f) => { let d = f.uid ? D[f.uid] : null;
    if (f.uid && !d) return add("error", "Gerät mit dieser UID wurde per RDM nicht gefunden", f, f.uid);
    if (!f.uid) { const c = live.filter((x) => x.universe === f.universe && !used.has(x.uid) && x.info?.start_address === f.address);
      if (c.length === 1) { d = c[0]; add("info", `Per Adresse zugeordnet: ${d.model} ${d.uid}`, f, d.uid, { action: "link", fixture_id: f.id, uid: d.uid }); }
      else if (c.length > 1) { add("error", `${c.length} RDM-Geräte auf derselben Adresse ${f.address}`, f); c.forEach((x) => used.add(x.uid)); return; }
      else return add("warn", "Kein RDM-Gerät auf dieser Adresse (Gerät aus, kein RDM oder falsch adressiert)", f); }
    used.add(d.uid); const i = d.info || {};
    if (d.universe !== f.universe) add("warn", `Gerät hängt an Universum ${d.universe}, Patch sagt ${f.universe}`, f, d.uid);
    if (f.mode && i.personality && !modeMatches(f.mode, i.personality, d.personality_name, i.footprint)) add("error", `Modus am Gerät ${i.personality} „${d.personality_name}“, Patch will „${f.mode}“`, f, d.uid, { action: "set_mode", uid: d.uid, mode: f.mode });
    if (i.start_address !== f.address) add("error", `Adresse am Gerät ${i.start_address}, Patch will ${f.address}`, f, d.uid, { action: "set_address", uid: d.uid, address: f.address }); });
  live.forEach((d) => { if (!used.has(d.uid)) add("warn", `Nicht im Patch: ${d.manufacturer} ${d.model} auf ${d.universe}.${d.info?.start_address}`, null, d.uid); });
  const rU = {}; live.forEach((d) => d.info && (rU[d.universe] ||= []).push(d));
  Object.entries(rU).forEach(([u, l]) => { l.sort((a, b) => a.info.start_address - b.info.start_address); for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], ea = a.info.start_address + a.info.footprint - 1;
    if (b.info.start_address <= ea) add("error", `Adresskonflikt im Rig U${u}: ${a.label || a.model} ${a.uid} (${a.info.start_address}–${ea}) und ${b.label || b.model} ${b.uid} (${b.info.start_address})`, null, b.uid); } });
  const ord = { error: 0, warn: 1, info: 2 }; issues.sort((a, b) => ord[a.level] - ord[b.level]);
  return { issues, summary: { error: issues.filter((x) => x.level === "error").length, warn: issues.filter((x) => x.level === "warn").length, info: issues.filter((x) => x.level === "info").length }, fixable: issues.filter((x) => x.fix && x.fix.action !== "link").length };
}


// ====================================================================== Aufbau-Check (Port von check.py)
const tok = (s) => new Set(String(s || "").toLowerCase().replace(/-/g, "").split(/[^a-z0-9]+/).filter((t) => t.length >= 2));
function sameFamily(fm, dm) { const a = nrm(fm), b = nrm(dm); if (!a || !b) return false; if (a.includes(b) || b.includes(a)) return true;
  const ta = tok(fm), tb = tok(dm); return [...ta].some((t) => tb.has(t) && (/\d/.test(t) || t.length >= 5)); }
function runCheck() {
  const pu = (u) => u - ((st.patch.plan && st.patch.plan.universe_offset) || 0);
  const F = st.patch.fixtures, D = st.devices, live = {}; Object.values(D).forEach((d) => { if (!d.missing && d.info) live[d.uid] = d; });
  const byAddr = {}; Object.values(live).forEach((d) => (byAddr[d.universe + ":" + d.info.start_address] ||= []).push(d));
  const used = new Set(), res = {};
  const classify = (f, d, how) => { const i = d.info, r = { status: "ok", uid: d.uid, dev_universe: d.universe, dev_address: i.start_address, dev_mode: d.personality_name, dev_model: d.model, how, msg: "", fix: null };
    if (i.start_address !== f.address || d.universe !== f.universe) { r.status = "address"; r.msg = `Lampe steht auf ${pu(d.universe)}.${i.start_address}, Plan sagt ${pu(f.universe)}.${f.address}`; if (d.universe === f.universe) r.fix = { uid: d.uid, address: f.address, mode: f.mode }; }
    else if (f.mode && i.personality && !modeMatches(f.mode, i.personality, d.personality_name, i.footprint) && !(f.footprint > 1 && f.footprint === i.footprint)) { r.status = "mode"; r.msg = `Mode an der Lampe „${d.personality_name}“, Plan sagt „${f.mode}“`; r.fix = { uid: d.uid, address: f.address, mode: f.mode }; }
    else if (!f.mode && f.footprint > 1 && i.footprint && i.footprint !== f.footprint) { r.status = "mode"; r.msg = `Lampe läuft mit ${i.footprint} Kanälen${d.personality_name ? " („" + d.personality_name + "“)" : ""}, Plan: ${f.footprint} Kanäle`; r.fix = { uid: d.uid, address: f.address, mode: f.footprint + "ch" }; }
    return r; };
  F.forEach((f) => { if (f.uid && live[f.uid]) { res[f.id] = classify(f, live[f.uid], "uid"); used.add(f.uid); } else if (f.uid && D[f.uid]) res[f.id] = { status: "missing", uid: f.uid, msg: "War per RDM da, antwortet jetzt nicht mehr" }; });
  F.forEach((f) => { if (res[f.id]) return; const c = (byAddr[f.universe + ":" + f.address] || []).filter((d) => !used.has(d.uid));
    if (c.length === 1) { res[f.id] = classify(f, c[0], "address"); used.add(c[0].uid); }
    else if (c.length > 1) { res[f.id] = { status: "conflict", uids: c.map((d) => d.uid), msg: `${c.length} Lampen stehen auf ${pu(f.universe)}.${f.address}` }; c.forEach((d) => used.add(d.uid)); } });
  const rdmModels = new Set(F.filter((f) => res[f.id] && res[f.id].uid).map((f) => f.model));
  const extra = Object.values(live).filter((d) => !used.has(d.uid)), inConf = F.flatMap((f) => (res[f.id] && res[f.id].uids) || []).map((u) => live[u]).filter(Boolean);
  F.forEach((f) => { if (res[f.id]) return; const sug = extra.concat(inConf).filter((d) => d.universe === f.universe && sameFamily(f.model, d.model));
    const has = rdmModels.has(f.model) || sug.length || Object.values(live).some((d) => sameFamily(f.model, d.model));
    if (has) { const r = { status: "missing", msg: "Antwortet nicht per RDM – Strom, Datenkabel oder Adresse prüfen" };
      if (sug.length) { const nc = sug.filter((d) => inConf.includes(d)).length; r.suggest = sug.slice(0, 8).map((d) => ({ uid: d.uid, address: d.info.start_address, model: d.model, conflict: inConf.includes(d) }));
        r.msg = `Nicht auf ${pu(f.universe)}.${f.address} – vermutlich falsch adressiert: ` + (nc ? `${nc} Lampe(n) dieses Typs stehen doppelt auf einer Adresse` : `${sug.length} Lampe(n) dieses Typs stehen nicht im Plan`) + ". Per Locate finden und hier zuordnen."; }
      res[f.id] = r; }
    else res[f.id] = { status: "unknown", msg: "Typ meldet sich nicht per RDM – per Sichtprüfung abhaken" }; });
  // Stromkreise bewusst nicht auswerten – nur Datenlinie und Universum
  const dead = {}; ["line", "universe"].forEach((k) => { const g = {}; F.forEach((f) => { const v = f[k]; if (v === "" || v == null || res[f.id].status === "unknown") return; (g[v] ||= []).push(res[f.id].status === "missing"); });
    dead[k] = new Set(Object.keys(g).filter((v) => g[v].length >= 2 && g[v].every(Boolean))); });
  const ctxt = { power: (v) => `Ganzer Stromkreis „${v}“ antwortet nicht – Strom/Sicherung prüfen`, line: (v) => `Ganze Datenlinie „${v}“ antwortet nicht – Datenkabel/Splitter prüfen`, universe: (v) => `Ganzes Universum (Plan ${pu(+v)}) antwortet nicht – Node-Port/Datenleitung prüfen` };
  F.forEach((f) => { const r = res[f.id]; if (r.status !== "missing") return; for (const k of ["line", "universe"]) if (f[k] !== "" && f[k] != null && dead[k].has(String(f[k]))) { r.cause = k; r.msg = ctxt[k](f[k]); delete r.suggest; break; } });
  F.forEach((f) => { const r = res[f.id]; if (r.status !== "conflict") return; const lost = F.filter((o) => res[o.id].status === "missing" && !res[o.id].cause && o.universe === f.universe && sameFamily(o.model, f.model));
    r.devices = r.uids.map((u) => live[u]).filter(Boolean).map((d) => ({ uid: d.uid, address: d.info.start_address, model: d.model }));
    if (lost.length) { r.lost = lost.slice(0, 8).map((o) => ({ id: o.id, fid: o.fid, address: o.address })); r.msg += ` – eine davon ist vermutlich FID ${lost.slice(0, 3).map((o) => o.fid).join(", ")}`; } });
  F.forEach((f) => { const r = res[f.id]; if (f.check === "fail") { r.status = "fail"; r.msg = `Sichtprüfung: ${f.check_note || "Fehler"}` + (r.msg ? " · " + r.msg : ""); } else if (f.check === "ok" && r.status === "unknown") r.status = "visual_ok"; });
  const rows = F.map((f) => ({ id: f.id, fid: f.fid, name: f.name, model: f.model, universe: f.universe, address: f.address, footprint: f.footprint, mode: f.mode, check_note: f.check_note,
    power: f.power, line: f.line, layer: f.layer, x: f.x, y: f.y, ...res[f.id] }));
  const diag = [];
  [["universe", "Universum", "Datenleitung bzw. Node-Port prüfen"], ["line", "Datenlinie", "Datenkabel/Splitter dieser Linie prüfen"]].forEach(([k, label, hint]) => {
    const g = {}; rows.forEach((r) => { if (r[k] !== "" && r[k] != null) (g[r[k]] ||= []).push(r); });
    Object.keys(g).sort((a, b) => String(a).localeCompare(String(b), "de", { numeric: true })).forEach((key) => { const l = g[key], rdm = l.filter((r) => !["unknown", "visual_ok"].includes(r.status));
      let miss = rdm.filter((r) => r.status === "missing"); { const ex = miss.filter((r) => r.cause && r.cause !== k); if (ex.length) miss = miss.filter((r) => !ex.includes(r)); }
      const e = { kind: k, label, key, total: l.length, ok: l.filter((r) => ["ok", "visual_ok"].includes(r.status)).length, rdm: rdm.length, missing: miss.length, ids: l.map((r) => r.id), missing_fids: miss.map((r) => r.fid), level: "ok", msg: "" };
      if (rdm.length >= 2 && miss.length === rdm.length) { e.level = "error"; e.msg = `Keine der ${rdm.length} RDM-Lampen antwortet – ${hint}`; }
      else if (miss.length) { e.level = "warn"; e.msg = `${miss.length} von ${rdm.length} antworten nicht`; }
      else if (l.some((r) => ["address", "mode", "conflict", "fail"].includes(r.status))) { e.level = "warn"; e.msg = "Adresse/Mode prüfen"; }
      diag.push(e); }); });
  const summary = {}; rows.forEach((r) => (summary[r.status] = (summary[r.status] || 0) + 1));
  learnSlots(rows);
  return { fixtures: rows, diagnosis: diag, unplanned: extra.map((d) => ({ uid: d.uid, model: d.model, universe: d.universe, address: d.info.start_address })), summary, total: rows.length, plan: st.patch.plan, busy: st.busy };
}
let learning = false;
function learnSlots(rows) {
  if (learning) return;
  const todo = {};
  rows.forEach((r) => { if (!r.uid || !["ok", "mode", "address"].includes(r.status)) return; const f = PROG.get(r.id), k = `${f.model}|${f.mode || ""}`;
    if (!st.patch.model_profiles[f.model] && !f.slots && !st.patch.model_slots[k] && !todo[k]) todo[k] = r.uid; });
  if (!Object.keys(todo).length) return;
  learning = true;
  (async () => { for (const [k, uid] of Object.entries(todo)) { const s = await readSlots(uid); if (s) st.patch.model_slots[k] = s; } savePatch(); })().finally(() => (learning = false));
}
async function checkAction(a, b) {
  const f = PROG.get(+b.id); if (!f) return [404, { ok: false, error: "Fixture unbekannt" }];
  if (a === "mark") { f.check = b.check === "ok" || b.check === "fail" ? b.check : null; f.check_note = b.note || ""; savePatch(); return { ok: true }; }
  if (a === "locate") { const uid = b.uid || f.uid; return uid && st.devices[uid] ? identify(uid, b.on !== false) : [400, { ok: false, error: "Keine RDM-Lampe zugeordnet – „Anleuchten“ nutzen" }]; }
  if (a === "fix") return assign(f, b.uid, { force: true, label: b.label !== false });
  return [404, { ok: false }];
}

