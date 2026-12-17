// ---------------------------------------------------------------- Profile (Port von profiles.py)
const ATTR_PRIO = ["intensity", "pan", "tilt", "red", "green", "blue", "white", "amber", "uv", "lime", "indigo", "cyan", "magenta", "yellow", "shutter", "color_wheel", "gobo", "gobo_rot", "prism", "zoom", "focus", "iris", "frost", "cto", "prism_rot", "pt_speed", "control", "color_macro", "effect", "speed", "blade", "fog", "other"];
const ATTR_NAMES = { intensity: "Dimmer", pan: "Pan", tilt: "Tilt", red: "Rot", green: "Grün", blue: "Blau", white: "Weiß", amber: "Amber", uv: "UV", lime: "Lime", indigo: "Indigo", cyan: "Cyan", magenta: "Magenta", yellow: "Yellow", shutter: "Shutter/Strobe", color_wheel: "Farbrad", gobo: "Gobo", gobo_rot: "Gobo-Rotation", prism: "Prisma", zoom: "Zoom", focus: "Fokus", iris: "Iris", frost: "Frost", cto: "CTO", prism_rot: "Prisma-Rotation", pt_speed: "P/T-Speed", control: "Steuerkanal", color_macro: "Farbmakros", effect: "Effekt", speed: "Speed", blade: "Blenden", fog: "Nebel", other: "Sonstiges", none: "ohne Funktion" };
const CONT = { intensity: ["Intensity"], zoom: ["Zoom", "BeamAngle"], focus: ["Focus"], iris: ["Iris"], frost: ["Frost"], pan: ["Pan"], tilt: ["Tilt"], cto: ["ColorTemperature"], pt_speed: ["PanTiltSpeed"] };
const LIB = { profiles: {}, user: {}, index: [], rdmMap: {}, ready: false };
const normS = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
function reindex() {
  LIB.index = Object.values(LIB.profiles).map((p) => ({ id: p.id, source: p.source, manufacturer: p.manufacturer, model: p.model, modes: p.modes.map((m) => ({ name: m.name, fp: m.fp })), key: normS(p.manufacturer + " " + p.model) }));
  LIB.rdmMap = {}; Object.values(LIB.profiles).forEach((p) => { if (p.rdm && p.rdm.model_id != null) LIB.rdmMap[p.rdm.esta + ":" + p.rdm.model_id] = p.id; });
}
reindex();
async function loadLibrary() {
  LIB.user = STORE.get("profiles") || {};
  Object.assign(LIB.profiles, LIB.user);
  reindex();
  try {
    const bin = B64.dec(window.OFL_GZ_B64 || "");
    const txt = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    JSON.parse(txt).forEach((p) => { if (!LIB.profiles[p.id]) LIB.profiles[p.id] = p; });
  } catch (e) { console.warn("Bibliothek nicht entpackt", e); }
  reindex(); LIB.ready = true;
}
function libAdd(p) { LIB.profiles[p.id] = p; LIB.user[p.id] = p; STORE.set("profiles", LIB.user); reindex(); }
const libStats = () => { const src = {}; Object.values(LIB.profiles).forEach((p) => (src[p.source] = (src[p.source] || 0) + 1));
  return { count: Object.keys(LIB.profiles).length, by_source: src, manufacturers: new Set(Object.values(LIB.profiles).map((p) => p.manufacturer)).size }; };
function libSearch(q) { const t = normS(q).split(" ").filter(Boolean);
  return LIB.index.filter((e) => t.every((x) => e.key.includes(x))).sort((a, b) => a.key.localeCompare(b.key)).slice(0, 40).map(({ key, ...r }) => r); }
function libSuggest(model, man, esta, modelId, fp, modeName) {
  const res = [];
  if (esta != null && modelId != null && LIB.rdmMap[esta + ":" + modelId]) res.push([100, LIB.rdmMap[esta + ":" + modelId]]);
  const mt = new Set(normS(model).split(" ").filter(Boolean)), all = normS(man + " " + model).replace(/ /g, "");
  LIB.index.forEach((e) => { const et = new Set(e.key.split(" ")); let common = 0; mt.forEach((x) => et.has(x) && common++); if (!common) return;
    let sc = 60 * common / Math.max(1, mt.size) + (normS(man) && e.key.includes(normS(man)) ? 10 : 0);
    if (normS(model) && e.key.replace(/ /g, "").includes(normS(model).replace(/ /g, ""))) sc += 20;
    if (all === e.key.replace(/ /g, "")) sc += 30; if (fp && e.modes.some((m) => m.fp === fp)) sc += 8; res.push([sc, e.id]); });
  const seen = new Set(), out = [];
  res.sort((a, b) => b[0] - a[0]).forEach(([sc, id]) => { if (seen.has(id) || out.length >= 8) return; seen.add(id); const p = LIB.profiles[id];
    out.push({ id, source: p.source, manufacturer: p.manufacturer, model: p.model, score: Math.round(sc), mode: bestMode(p, fp, modeName), modes: p.modes.map((m) => ({ name: m.name, fp: m.fp })) }); });
  return out;
}
function bestMode(p, fp, modeName) {
  if (!p.modes.length) return null;
  const pers = p.modes.map((m, i) => ({ personality: i + 1, footprint: m.fp, description: m.name }));
  let hit = modeName ? resolveMode(modeName, pers) : null;
  if (hit == null && modeName) { const sh = p.modes.map((m, i) => ({ personality: i + 1, footprint: m.fp, description: m.short || "" })).filter((x) => x.description); hit = sh.length ? resolveMode(modeName, sh) : null; }
  if (hit != null) return p.modes[hit - 1].name;
  if (fp > 1) { const f = p.modes.find((m) => m.fp === fp); if (f) return f.name; }
  return p.modes[0].name;
}
const getMode = (p, n) => p.modes.find((m) => m.name === n) || p.modes[0];
function groups(mode) { const g = new Map(); mode.ch.forEach((c, i) => { if (!c) return; if (!g.has(c.g)) g.set(c.g, []); g.get(c.g).push([i + 1, c]); }); g.forEach((v) => v.sort((a, b) => a[1].f - b[1].f)); return g; }
function put(out, chans, v8) { v8 = Math.max(0, Math.min(255.999, v8)); const n = chans.length, tot = Math.floor(v8 * 256 ** (n - 1));
  chans.forEach(([off], i) => { out[off] = Math.floor(tot / 256 ** (n - 1 - i)) % 256; }); }
const mid = (c) => (c[0] + c[1]) / 2;
const slotOf = (p, ex) => { try { const [wn, sn] = ex; if (Number.isInteger(sn)) return p.wheels[wn][sn - 1]; } catch (e) { } return null; };
function stops(p, mode, attr) {
  const out = [], seen = new Set(), gs = [...groups(mode)].filter(([, ch]) => ch[0][1].a === attr);
  gs.forEach(([g, chans]) => { const c = chans[0][1];
    c.caps.forEach((cap) => { const [lo, hi, typ, label, extra] = cap;
      if (attr === "control" && typ !== "Maintenance" && typ !== "Generic") return;
      if ((attr === "gobo" || attr === "color_wheel") && typ !== "WheelSlot") return;
      let name = label, color = null;
      if (typ === "WheelSlot" && extra) { const sn = extra[1]; if (!Number.isInteger(sn)) return; const s = (p.wheels[extra[0]] || [])[sn - 1];
        if (s) { name = s.name || (s.type === "Open" ? "Offen" : `${s.type} ${sn}`); color = s.color; } }
      if (seen.has(g + "|" + name)) return; seen.add(g + "|" + name);
      out.push({ g, off: chans[0][0], label: name, value: mid(cap), color, lo, hi, wheel: gs.length > 1 ? c.n : "" }); }); });
  return out;
}
function describe(p, mode) {
  const attrs = [...new Set(mode.ch.filter(Boolean).map((c) => c.a))].sort((a, b) => (ATTR_PRIO.indexOf(a) + 100) % 200 - (ATTR_PRIO.indexOf(b) + 100) % 200);
  const has = new Set(attrs);
  const cm = has.has("red") && has.has("green") && has.has("blue") ? "rgb" : has.has("cyan") && has.has("magenta") && has.has("yellow") ? "cmy" : has.has("color_wheel") ? "wheel" : has.has("white") ? "white" : null;
  const names = {}; attrs.forEach((a) => (names[a] = ATTR_NAMES[a] || a));
  return { attrs, color_mode: cm, names, gobos: stops(p, mode, "gobo"), colors: stops(p, mode, "color_wheel"), controls: stops(p, mode, "control"), prism: stops(p, mode, "prism"), shutter: stops(p, mode, "shutter") };
}
function defaults(p, mode) {
  const out = {};
  groups(mode).forEach((chans) => { const c = chans[0][1], a = c.a, caps = c.caps;
    if (c.dv != null && a !== "shutter") return put(out, chans, c.dv);
    if (a === "pan" || a === "tilt" || a === "zoom" || a === "focus") put(out, chans, 127.5);
    else if (a === "shutter") { const op = caps.find((x) => x[2] === "ShutterStrobe" && x[4] === "Open"); put(out, chans, op ? mid(op) : c.dv || 0); }
    else if (a === "color_wheel" || a === "gobo") { const op = caps.find((x) => x[2] === "WheelSlot" && x[4] && slotOf(p, x[4]) && slotOf(p, x[4]).type === "Open"); put(out, chans, op ? op[0] : 0); }
    else { const nf = caps.find((x) => x[2] === "NoFunction"); put(out, chans, nf ? nf[0] : 0); } });
  return out;
}
// Stufenloser Wert 0…1 in den Bereich der Funktion. GDTF teilt eine Funktion oft in Abschnitte (Pan: „unten – Center – oben“):
// deshalb vom größten passenden Abschnitt aus alle direkt anschließenden derselben Art dazunehmen – sonst führe Pan nur den halben Weg.
function cont(out, chans, x, types) { const all = chans[0][1].caps, ok = (c) => (types || []).includes(c[2]), caps = all.filter(ok); let lo = 0, hi = 255.999;
  if (caps.length) { const best = caps.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)); let i = all.indexOf(best), j = i;
    while (i > 0 && ok(all[i - 1]) && all[i][0] - all[i - 1][1] <= 1) i--; while (j < all.length - 1 && ok(all[j + 1]) && all[j + 1][0] - all[j][1] <= 1) j++;
    lo = all[i][0]; hi = all[j][1] + 0.999; }
  put(out, chans, lo + Math.max(0, Math.min(1, x)) * (hi - lo)); }
const hexRgb = (h) => { h = String(h || "#ffffff").replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); };
function rgbHsv([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [((h / 6) + 1) % 1, mx ? d / mx : 0, mx]; }
function colorDist(a, b) { const [ha, sa, va] = rgbHsv(a), [hb, sb, vb] = rgbHsv(b); const dh = Math.min(Math.abs(ha - hb), 1 - Math.abs(ha - hb)); return dh * 4 * Math.min(sa, sb) + Math.abs(sa - sb) * 1.5 + Math.abs(va - vb) * 0.3; }
function render(p, mode, st) {
  const out = defaults(p, mode), gs = groups(mode), byA = {};
  gs.forEach((chans) => (byA[chans[0][1].a] ||= []).push(chans));
  if (st.highlight) { st = { ...st, intensity: 1, color: "#ffffff", shutter: "open", gobo: null, prism: null, iris: st.iris ?? 0, frost: 0 };
    Object.values(byA).flat().forEach((chans) => { const c = chans[0][1]; if (c.hv != null && !["pan", "tilt", "zoom", "focus"].includes(c.a)) put(out, chans, c.hv); }); }
  ["intensity", "pan", "tilt", "zoom", "focus", "iris", "frost", "cto", "pt_speed"].forEach((a) => { if (st[a] != null) (byA[a] || []).forEach((ch) => cont(out, ch, +st[a], CONT[a])); });
  if (st.color != null) { const [r, g, b] = hexRgb(st.color), additive = !!(byA.red || byA.green || byA.blue);
    const vals = { red: r, green: g, blue: b, white: Math.min(r, g, b), amber: 0, uv: 0, lime: 0, indigo: 0, ...(additive ? { cyan: 0, magenta: 0, yellow: 0 } : { cyan: 255 - r, magenta: 255 - g, yellow: 255 - b }) };
    if (!additive && byA.white && !byA.cyan) vals.white = Math.max(r, g, b);
    Object.entries(vals).forEach(([a, v]) => (byA[a] || []).forEach((ch) => cont(out, ch, v / 255, ["ColorIntensity"])));
    const ws = stops(p, mode, "color_wheel");
    if (ws.length && !additive && !byA.cyan) { const best = ws.filter((s) => s.color).sort((x, y) => colorDist(hexRgb(x.color), [r, g, b]) - colorDist(hexRgb(y.color), [r, g, b]))[0]; if (best) put(out, gs.get(best.g), best.value); } }
  const sh = st.shutter;
  if (sh != null) (byA.shutter || []).forEach((chans) => { const caps = chans[0][1].caps;
    if (sh === "open" || sh === "closed") { const cap = caps.find((c) => c[2] === "ShutterStrobe" && c[4] === (sh === "open" ? "Open" : "Closed")); if (cap) put(out, chans, mid(cap)); else if (sh === "closed") put(out, chans, 0); }
    else if (sh && sh.strobe != null) { const cap = caps.find((c) => c[4] === "Strobe" || c[2] === "StrobeSpeed"); const lo = cap ? cap[0] : 64, hi = cap ? cap[1] : 255; put(out, chans, lo + sh.strobe * (hi - lo)); } });
  [["gobo", "gobo"], ["prism", "prism"], ["color_wheel_slot", "color_wheel"]].forEach(([k, a]) => { let v = st[k]; if (v == null) return; let l = stops(p, mode, a);
    if (k === "prism" && v === true) { l = l.filter((s) => !/ohne|NoFunction/.test(s.label)); v = 0; }
    if (Number.isInteger(v) && v >= 0 && v < l.length) put(out, gs.get(l[v].g), l[v].value); });
  Object.entries(st.raw || {}).forEach(([o, v]) => (out[+o] = +v));
  return out;
}
const ROLE_ATTR = { intensity: "intensity", pan: "pan", tilt: "tilt", red: "red", green: "green", blue: "blue", white: "white", amber: "amber", uv: "uv", strobe: "shutter" };
function profileFromRoles(name, roles, fp) {
  const n = Math.max(fp, ...Object.values(roles).flat(), 0), ch = new Array(n).fill(null);
  Object.entries(roles).forEach(([r, offs]) => offs.forEach((o) => (ch[o - 1] = { n: r, a: ROLE_ATTR[r] || "other", f: 0, g: "s" + o, dv: null, hv: null, caps: [] })));
  return { id: "rdm/" + normS(name).replace(/ /g, "-"), source: "RDM", manufacturer: "", model: name, rdm: {}, wheels: {}, modes: [{ name: "RDM", short: "", fp: n, ch }] };
}

