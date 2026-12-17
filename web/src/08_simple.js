// ---------------------------------------------------------------- Oberfläche: Typen, Modus für alle, Chaser, Pläne, Abbau
const persCache = {}; // Modell -> Personalities (per RDM gelesen)
const slotCache = {}; // Modell|Personality -> Slot-Rollen
const liveDevs = () => Object.values(st.devices).filter((d) => !d.missing && d.info);
const fidOf = (uid) => { const f = st.patch.fixtures.find((x) => x.uid === uid); return f ? f.fid : null; };

async function slotsForDev(d) {
  const k = d.model + "|" + d.info.personality;
  if (!(k in slotCache)) slotCache[k] = await readSlots(d.uid);
  return slotCache[k];
}
function devForFixture(f) {
  if (f.uid && st.devices[f.uid] && !st.devices[f.uid].missing && st.devices[f.uid].info) return st.devices[f.uid];
  return liveDevs().find((d) => d.universe === f.universe && d.info.start_address === f.address) || null;
}
// ---- Kanäle von Hand: Der Benutzer sagt für einen Lampentyp, welcher Kanal was macht (Dimmer, Rot, …).
// Gilt für alle Pläne (liegt nicht im Plan) und geht vor GDTF und RDM. Schlüssel: RDM-Lampen „Modell|p<Personality>“, Lampen nur aus dem Plan „Modell|<Kanäle>ch“.
const USLOTS = STORE.get("user_slots") || {};
const ROLE_OK = ["intensity", "red", "green", "blue", "white", "pan", "tilt", "full"];
const devKey = (d) => `${d.model || "Unbekannt"}|p${d.info.personality ?? 0}`, planKey = (f) => `${f.model || "Unbekannt"}|${f.footprint || 1}ch`;
const liveDev = (uid) => (uid && st.devices[uid] && st.devices[uid].info && !st.devices[uid].missing ? st.devices[uid] : null);
function userRoles(f) {
  const d = liveDev(f.uid) || (f.id != null ? devForFixture(f) : null), pf = f.id != null ? PROG.get(f.id) : null;
  const keys = [d && devKey(d), pf && planKey(pf), d ? planKey({ model: d.model, footprint: d.info.footprint }) : planKey(f)].filter(Boolean);
  for (const k of keys) if (USLOTS[k] && Object.keys(USLOTS[k]).length) return USLOTS[k];
  return null;
}
// ---- Profil aus der Bibliothek für einen Lampentyp (eingebaute Bibliothek, GDTF aus einem MVR oder geladene GDTF-Datei).
// Wie die Kanäle von Hand: gilt für alle Pläne, Schlüssel wie oben. Von Hand festgelegte Kanäle gehen vor.
const UPROF = STORE.get("user_profiles") || {};
function typeKeys(f) {
  const d = liveDev(f.uid) || (f.id != null ? devForFixture(f) : null), pf = f.id != null ? PROG.get(f.id) : null;
  return [d && devKey(d), pf && planKey(pf), d ? planKey({ model: d.model, footprint: d.info.footprint }) : planKey(f)].filter(Boolean);
}
function userProfile(f) {
  for (const k of typeKeys(f)) { const u = UPROF[k], p = u && LIB.profiles[u.profile]; if (p) { const m = getMode(p, u.mode); if (m) return [p, m]; } }
  return null;
}
const profFixed = ([p, m], color, lvl) => render(p, m, { intensity: lvl / 255, color: "#" + color.map((x) => x.toString(16).padStart(2, "0")).join(""), shutter: "open" });
function setTypeProfile(b) {
  const key = String(b.key || ""); if (!key) return [400, { ok: false, error: "Typ fehlt" }];
  if (!b.profile) delete UPROF[key];
  else { const p = LIB.profiles[b.profile]; if (!p) return [404, { ok: false, error: "Profil unbekannt" }]; const m = getMode(p, b.mode); if (!m) return [400, { ok: false, error: "Modus unbekannt" }];
    UPROF[key] = { profile: p.id, mode: m.name }; delete USLOTS[key]; STORE.set("user_slots", USLOTS); }
  STORE.set("user_profiles", UPROF); PROG.cache.clear(); return { ok: true };
}
// Vorschläge aus der Bibliothek für einen Typ – nach Namen (und RDM-Kennung), oder freie Suche
async function typeSuggest(b) {
  const t = (await chTypes()).find((x) => x.key === b.key); if (!t) return [404, { ok: false, error: "Typ unbekannt" }];
  const d = t.rdm ? st.devices[t.uids[0]] : null, slim = (p) => ({ id: p.id, source: p.source, manufacturer: p.manufacturer, model: p.model, modes: p.modes.map((m) => ({ name: m.name, fp: m.fp })) });
  let list;
  if ((b.q || "").trim()) list = libSearch(b.q).slice(0, 12).map((e) => slim(LIB.profiles[e.id]));
  else { list = libSuggest(t.model, d ? d.manufacturer || "" : "", d ? parseInt(d.uid.slice(0, 4), 16) : null, d ? d.info.model_id : null, t.footprint, t.mode).filter((x) => x.score >= 45).map((x) => slim(LIB.profiles[x.id])); }
  // was einen Modus mit genau so vielen Kanälen hat, steht oben
  list.sort((a, x) => +x.modes.some((m) => m.fp === t.footprint) - +a.modes.some((m) => m.fp === t.footprint));
  return { ok: true, footprint: t.footprint, results: list.slice(0, 8), stats: libStats() };
}
// Lampentypen mit dem, was die App über ihre Kanäle weiß: von Hand, aus GDTF/Bibliothek, per RDM gelernt oder gar nicht
async function chTypes() {
  const out = {}, add = (key, o) => (out[key] ||= { key, ...o, count: 0, uids: [], ids: [] });
  for (const d of liveDevs()) { const t = add(devKey(d), { model: d.model || "Unbekannt", footprint: d.info.footprint || 1, mode: d.personality_name || "", rdm: true }); t.count++; t.uids.push(d.uid); }
  st.patch.fixtures.forEach((f) => { const d = devForFixture(f); if (d) { out[devKey(d)].ids.push(f.id); return; } const t = add(planKey(f), { model: f.model || "Unbekannt", footprint: f.footprint || 1, mode: f.mode || "", rdm: false }); t.count++; t.ids.push(f.id); });
  for (const t of Object.values(out)) {
    const pf = t.ids.length ? PROG.get(t.ids[0]) : null, [pr] = pf ? PROG.resolve(pf) : [null];
    let roles = null, source = "none";
    const up = UPROF[t.key] && LIB.profiles[UPROF[t.key].profile] ? UPROF[t.key] : null;
    if (USLOTS[t.key] && Object.keys(USLOTS[t.key]).length) { roles = USLOTS[t.key]; source = "hand"; }
    else if (up) { const p = LIB.profiles[up.profile]; source = "prof"; t.profile = { id: p.id, name: `${p.manufacturer} ${p.model}`.trim(), mode: up.mode, source: p.source }; }
    else if (pr && pr.source !== "RDM") source = pr.source === "GDTF" ? "gdtf" : "lib";
    else { const s = t.rdm ? await slotsForDev(st.devices[t.uids[0]]) : pf ? pf.slots || st.patch.model_slots[`${pf.model}|${pf.mode || ""}`] : null;
      if (s && lightKnown({ slots: s })) { roles = s; source = "rdm"; } else if (!t.rdm && t.footprint <= 4) source = "simple"; }
    t.roles = roles; t.source = source;
  }
  return Object.values(out).sort((a, b) => a.model.localeCompare(b.model, "de", { numeric: true }) || a.footprint - b.footprint);
}
function setRoles(b) {
  const key = String(b.key || ""); if (!key) return [400, { ok: false, error: "Typ fehlt" }];
  const roles = {}; Object.entries(b.roles || {}).forEach(([r, l]) => { if (!ROLE_OK.includes(r)) return; const o = [...new Set((l || []).map(Number).filter((n) => n >= 1 && n <= 512))]; if (o.length) roles[r] = o; });
  if (Object.keys(roles).length) USLOTS[key] = roles; else delete USLOTS[key];
  STORE.set("user_slots", USLOTS); return { ok: true, roles: USLOTS[key] || null };
}
function planModeFor(model, ps) {
  const f = st.patch.fixtures.find((x) => sameFamily(x.model, model));
  if (!f) return null;
  let t = resolveMode(f.mode, ps);
  if (t == null && f.footprint > 1) { const s = ps.filter((p) => p.footprint === f.footprint); if (s.length === 1) t = s[0].personality; }
  return t;
}

async function simpleTypes(refresh) {
  const g = {};
  liveDevs().forEach((d) => (g[d.model || "Unbekannt"] ||= []).push(d));
  const out = [];
  for (const [model, l] of Object.entries(g)) {
    l.sort((a, b) => a.universe - b.universe || a.info.start_address - b.info.start_address);
    if (!persCache[model] || refresh || !persCache[model].length) persCache[model] = await personalities(l[0].uid);
    const mix = {};
    l.forEach((d) => (mix[d.info.personality] = (mix[d.info.personality] || 0) + 1));
    out.push({
      model, manufacturer: l[0].manufacturer, count: l.length, modes: persCache[model], mix, plan_mode: planModeFor(model, persCache[model]),
      lamps: l.map((d) => ({ uid: d.uid, universe: d.universe, address: d.info.start_address, footprint: d.info.footprint, personality: d.info.personality, label: d.label, fid: fidOf(d.uid), identify: d.identify })),
    });
  }
  return { ok: true, types: out.sort((a, b) => b.count - a.count || a.model.localeCompare(b.model)), plan: st.patch.fixtures.length };
}

function persName(model, p) {
  const m = (persCache[model] || []).find((x) => x.personality === p);
  return m && m.footprint ? `${m.footprint}ch` : `Modus ${p}`;
}

async function simpleTypeMode(b) {
  const want = +b.personality, l = liveDevs().filter((d) => d.model === b.model && d.info.personality !== want);
  if (!l.length) return { ok: true, changed: 0, failed: [] };
  let done = 0; const failed = [];
  const busy = () => { st.busy = `Modus wird gesetzt: ${done} von ${l.length}`; emit("status", statusJson()); };
  busy();
  try {
    for (const d of l) { const r = await setPers(d.uid, want); if (!r.ok) failed.push(d.label || d.uid); done++; busy(); }
  } finally { st.busy = ""; emit("status", statusJson()); }
  log(failed.length ? "warn" : "info", `${b.model}: ${persName(b.model, want)} an ${done - failed.length} von ${l.length} Lampen gesetzt` + (failed.length ? ` – Fehler bei ${failed.join(", ")}` : ""));
  emit("devices", devicesJson());
  return { ok: !failed.length, changed: done - failed.length, failed };
}

// Abbau: alle Lampen eines Typs auf eine Startadresse und einen Modus zurücksetzen
async function simpleResetType(b) {
  const l = liveDevs().filter((d) => d.model === b.model);
  if (!l.length) return [400, { ok: false, error: "Keine Lampe dieses Typs gefunden" }];
  const addr = Math.max(1, Math.min(512, +b.address || 1)), pers = +b.personality || null;
  let done = 0; const failed = [];
  const busy = () => { st.busy = `Abbau: ${done} von ${l.length} zurückgesetzt`; emit("status", statusJson()); };
  busy();
  try {
    for (const d of l) {
      let ok = true;
      if (pers && d.info.personality !== pers) ok = (await setPers(d.uid, pers)).ok && ok;
      if (d.info.start_address !== addr) ok = (await setAddress(d.uid, addr)).ok && ok;
      if (b.clear_label !== false && d.label) await setLabel(d.uid, "");
      if (d.identify) await identify(d.uid, false);
      st.patch.fixtures.forEach((f) => { if (f.uid === d.uid) f.uid = null; });
      if (!ok) failed.push(d.label || d.uid);
      done++; busy();
    }
  } finally { st.busy = ""; emit("status", statusJson()); }
  savePatch(); emit("devices", devicesJson());
  log(failed.length ? "warn" : "info", `Abbau ${b.model}: ${done - failed.length} von ${l.length} Lampen auf Adresse ${addr}${pers ? ", " + persName(b.model, pers) : ""}` + (failed.length ? ` – Fehler bei ${failed.join(", ")}` : ""));
  return { ok: !failed.length, done: done - failed.length, total: l.length, failed };
}

// Chaser: nach FID, nach Strang (RDM-Lampen + Plan-Lampen ohne RDM), nach Adressblöcken oder eine feste Liste
function colorOf(b) { const c = String(b.color || "#ffffff").replace("#", ""); return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) || 0); }
async function prepare(list, color, lvl) {
  for (const f of list) {
    if (f.prof && !f.user) { f.fixed = profFixed(f.prof, color, lvl); continue; }
    if (f.id == null || f.user) continue;
    const src = PROG.get(f.id), fixed = src ? PROG.fixed(src, color, lvl) : null;
    if (fixed) { f.fixed = fixed; continue; }
    if (!f.slots) { const d = devForFixture(f); if (d) f.slots = await slotsForDev(d); }
    if (!f.slots && !Object.keys(f.preset || {}).length && (f.footprint || 1) <= 4) f.all = true; // einfache Fluter: alle Kanäle voll
  }
}
// Eine per RDM gefundene Lampe als Chaser-Eintrag. Steht sie im Plan und hat der Plan ein Profil (GDTF aus dem MVR), gilt das Profil – sonst die RDM-Slots.
async function devItem(d, color, lvl) {
  const it = { id: null, uid: d.uid, fid: fidOf(d.uid), name: d.label || d.model, model: d.model, universe: d.universe, address: d.info.start_address, footprint: d.info.footprint, preset: {}, slots: await slotsForDev(d), rdm: true };
  const same = st.patch.fixtures.filter((x) => !x.uid && x.universe === d.universe && x.address === d.info.start_address), pf = st.patch.fixtures.find((x) => x.uid === d.uid) || (same.length === 1 ? same[0] : null);
  const fixed = pf && (pf.footprint || 1) === d.info.footprint ? PROG.fixed(pf, color, lvl) : null;
  if (fixed) { it.id = pf.id; it.fixed = fixed; if (it.fid == null) it.fid = pf.fid; }
  return it;
}
async function simpleWalk(b) {
  const color = colorOf(b), lvl = b.level == null ? 255 : Math.max(1, Math.min(255, Math.round(+b.level) || 255));
  let list = [];
  if (b.source === "line") {
    const pa = +b.universe, l = liveDevs().filter((d) => d.universe === pa && (!b.node_ip || d.node_ip === b.node_ip));
    for (const d of l) list.push(await devItem(d, color, lvl));
    const taken = new Set(l.map((d) => d.info.start_address)), linked = new Set(l.map((d) => d.uid));
    const extra = walkList({ universe: pa }).filter((f) => !(f.uid && linked.has(f.uid)) && !taken.has(f.address));
    await prepare(extra, color, lvl);
    list = list.concat(extra).sort((a, x) => a.address - x.address);
    if (!list.length) return [400, { ok: false, error: "An diesem Port wurde keine Lampe gefunden" }];
  } else if (b.uids) {      // bestimmte RDM-Lampen (z. B. alle eines Typs beim Probieren der Kanäle)
    for (const u of b.uids) { const d = liveDev(u); if (d) list.push(await devItem(d, color, lvl)); }
    if (!list.length) return [400, { ok: false, error: "Diese Lampen antworten gerade nicht" }];
  } else if (b.source === "block") {
    const pa = +b.universe, size = Math.max(1, Math.min(64, +b.size || 1)), from = Math.max(1, +b.from || 1), to = Math.min(512, +b.to || 512);
    for (let a = from; a + size - 1 <= to && list.length < 512; a += size) list.push({ id: null, fid: null, name: `Adr. ${a}–${a + size - 1}`, universe: pa, address: a, footprint: size, preset: {}, all: true });
    if (!list.length) return [400, { ok: false, error: "Bereich ist kleiner als ein Block" }];
  } else {
    const all = walkList({ order: "fid" });
    if (b.ids) { const pos = new Map(b.ids.map((id, i) => [+id, i])); list = all.filter((f) => pos.has(f.id)).sort((a, x) => pos.get(a.id) - pos.get(x.id)); }
    else list = walkList({ fid_from: b.fid_from, fid_to: b.fid_to, order: "fid" });
    if (!list.length) return [400, { ok: false, error: b.ids ? "Keine Lampen gewählt" : "Keine FIDs in diesem Bereich im Plan" }];
    await prepare(list, color, lvl);
  }
  // Wie kommt Licht? Bekannte Lampen über DMX. Sind die Kanäle unbekannt (kein Profil, keine brauchbaren RDM-Slots), wäre nur Kanal 1 an –
  // bei den meisten LED-Lampen bleibt das dunkel. Dann: mit RDM über Identify, ohne RDM bis 10 Kanäle alle Kanäle voll. via "identify" nimmt Identify für alle RDM-Lampen.
  // von Hand festgelegte Kanäle gehen vor allem anderen
  if (b.source !== "block") list.forEach((f) => { const ur = userRoles(f); if (ur) { f.slots = ur; f.user = true; delete f.fixed; delete f.all; return; }
    const up = userProfile(f); if (up) { f.prof = up; f.fixed = profFixed(up, color, lvl); delete f.all; } });      // danach: zugeordnetes Profil aus der Bibliothek
  const via = b.via === "identify" ? "identify" : "dmx", unknown = {};
  list.forEach((f) => {
    const d = f.uid && st.devices[f.uid] && !st.devices[f.uid].missing ? st.devices[f.uid] : f.id != null ? devForFixture(f) : null, known = lightKnown(f);
    if (!known && b.source !== "block") { const k = d ? devKey(d) : planKey(f); (unknown[k] ||= { key: k, model: (d ? d.model : f.model) || "Unbekannt", footprint: (d ? d.info.footprint : f.footprint) || 1, count: 0 }).count++; }
    if (d && (via === "identify" || !known)) { f.ident = true; f.uid = d.uid; }
    else if (!known) { f.guess = true; if ((f.footprint || 1) <= 10) f.all = true; }
  });
  if (via === "identify" && !list.some((f) => f.ident)) return [400, { ok: false, error: "Keine dieser Lampen wurde per RDM gefunden – Identify geht nur mit RDM" }];
  // Pulsieren: zweiter Wertesatz je Lampe – "dim" = dieselbe Farbe ganz dunkel, "color" = zweite Farbe
  let pulse = null;
  if (b.pulse === "dim" || b.pulse === "color") {
    const c2 = b.pulse === "color" ? colorOf({ color: b.color2 || "#000000" }) : color, l2 = b.pulse === "color" ? lvl : 0;
    const twin = list.map((f) => ({ ...f, fixed: undefined })); await prepare(twin, c2, l2);
    list.forEach((f, i) => (f.alt = fixtureValues(twin[i], "preset", l2, c2)));
    pulse = { kind: b.pulse, period: Math.max(0.2, Math.min(20, +b.period || 1.5)), hard: !!b.hard };
  }
  // Bewegung: feste Position und/oder Schwenken, Neigen, Kreis – nur für Lampen mit Pan/Tilt
  let move = null, movers = 0;
  if (b.pan != null || b.tilt != null || b.move) {
    const part = (x, d) => (x != null && Number.isFinite(+x) ? Math.max(0, Math.min(1, +x)) : d);
    list.forEach((f) => { f.pt = ptChans(f); if (f.pt) movers++; });
    if (movers) move = { pan: part(b.pan, 0.5), tilt: part(b.tilt, 0.5), kind: ["pan", "tilt", "circle"].includes(b.move) ? b.move : "", size: Math.max(0.01, Math.min(0.25, +b.move_size || 0.1)), period: Math.max(1, Math.min(60, +b.move_period || 4)) };
  }
  const prev = st.effect;
  const w = (st.effect = new Walk(list, { interval: +b.interval || 0, all_on: !!b.all_on, color, level: lvl, title: b.title || "", style: "single", pulse, move }));
  if (prev instanceof Walk) {
    if ((pulse || move) && (prev.pulse || prev.move) && prev.all_on && b.all_on) w.t0 = prev.t0;      // Takt beim Dazuwählen oder Verstellen nicht neu starten
    else if (b.keep && !prev.all_on && !b.all_on && prev.list.length === list.length) { w.t0 = prev.t0; w.last = prev.last; w.index = prev.index; }      // Chaser läuft an seiner Stelle weiter
  }
  st.output_on = true; st.blackout = false;
  emit("status", statusJson());
  return { ok: true, count: list.length, movers, ident: list.filter((f) => f.ident).length, guess: list.filter((f) => f.guess).length, unknown: Object.values(unknown), status: statusJson() };
}

// ---------------------------------------------------------------- Pläne (Projekte) und Zeichnung als Hintergrund
const PROJ = { list: STORE.get("projects") || [], cur: STORE.get("project_cur") || null };
function projIndex() { STORE.set("projects", PROJ.list); STORE.set("project_cur", PROJ.cur); }
function projStore() {
  if (!PROJ.cur) return;
  STORE.set("proj_" + PROJ.cur, st.patch);
  const e = PROJ.list.find((p) => p.id === PROJ.cur);
  if (e) { e.count = st.patch.fixtures.length; e.updated = Date.now(); projIndex(); }
}
function projNew(name) {
  const id = "p" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  name = String(name || "Plan").replace(/\.(csv|txt|mvr|pdf)$/i, "").slice(0, 60) || "Plan";
  delete st.patch.plan.bg; delete st.patch.plan.pdf;
  st.patch.plan.source = name;
  PROJ.list.unshift({ id, name, count: st.patch.fixtures.length, created: Date.now(), updated: Date.now() });
  PROJ.cur = id; projIndex(); savePatch(); STORE.set("proj_" + id, st.patch);
  return id;
}
function projLoad(p) {
  st.patch = { fixtures: [], model_presets: {}, model_slots: {}, model_profiles: {}, plan: {}, ...(p || {}) };
  st.patch.fixtures = st.patch.fixtures.map(norm);
  st.nextId = Math.max(0, ...st.patch.fixtures.map((f) => f.id || 0)) + 1;
  PROG.cache.clear(); savePatch();
}
function projAPI(a, b) {
  if (a === "projects") return { ok: true, cur: PROJ.cur, list: PROJ.list };
  if (a === "project_open") {
    const p = STORE.get("proj_" + b.id); if (!p) return [404, { ok: false, error: "Plan nicht gefunden" }];
    projStore(); PROJ.cur = b.id; projIndex(); projLoad(p);
    return { ok: true, count: st.patch.fixtures.length };
  }
  if (a === "project_close") { projStore(); PROJ.cur = null; projIndex(); projLoad({ model_slots: st.patch.model_slots, model_presets: st.patch.model_presets }); return { ok: true }; }
  if (a === "project_rename") { const e = PROJ.list.find((p) => p.id === b.id); if (!e) return [404, { ok: false }]; e.name = String(b.name || "").trim().slice(0, 60) || e.name; if (b.id === PROJ.cur) { st.patch.plan.source = e.name; savePatch(); } projIndex(); return { ok: true }; }
  if (a === "project_delete") {
    const old = STORE.get("proj_" + b.id), nPdf = (old && old.plan && old.plan.pdf && old.plan.pdf.n) || 0;
    for (let i = 0; i < nPdf; i++) STORE.set(`pdf_${b.id}_${i}`, null);
    STORE.set("marks_" + b.id, null); STORE.set("prev_" + b.id, null);
    const nGeo = (old && old.plan && old.plan.geo && old.plan.geo.n) || 0; for (let i = 0; i < nGeo; i++) STORE.set(`geo_${b.id}_${i}`, null);
    PROJ.list = PROJ.list.filter((p) => p.id !== b.id); STORE.set("proj_" + b.id, null); STORE.set("bg_" + b.id, null);
    if (PROJ.cur === b.id) { PROJ.cur = null; projLoad({ model_slots: st.patch.model_slots, model_presets: st.patch.model_presets }); }
    projIndex(); return { ok: true };
  }
  if (a === "plan_bg") {
    if (!PROJ.cur) return [400, { ok: false, error: "Kein Plan geladen" }];
    if (b.data == null) return STORE.get("bg_" + PROJ.cur) || {};
    if (!b.data) { STORE.set("bg_" + PROJ.cur, null); delete st.patch.plan.bg; savePatch(); return { ok: true }; }
    const r = { x0: +b.x0 || 0, y0: +b.y0 || 0, w: +b.w, h: +b.h };
    STORE.set("bg_" + PROJ.cur, { data: String(b.data), ...r });
    st.patch.plan.bg = { ...r, v: Date.now() }; savePatch();
    return { ok: true };
  }
  // Plan ohne Lampen (PDF ohne DMX-Adressen): nur zum Ansehen, Messen, Markieren
  if (a === "new_empty") { projStore(); st.patch.fixtures = []; st.patch.plan = {}; projNew(b.name || "Plan"); return { ok: true, project: PROJ.cur }; }
  if (a === "plan_geo") {
    if (!PROJ.cur || !st.patch.plan.geo) return { ok: true, data: "" };
    if (GEO_MEM && GEO_MEM.id === PROJ.cur) return { ok: true, data: GEO_MEM.str };
    return { ok: true, data: bigGet("geo_" + PROJ.cur, st.patch.plan.geo.n) };
  }
  if (a === "plan_pdf" || a === "plan_scale" || a === "marks" || a === "plan_prev") {
    if (!PROJ.cur) return [400, { ok: false, error: "Kein Plan geladen" }];
    // kleines Vorschaubild der ganzen Seite: ist beim Öffnen sofort da, bis das PDF scharf gezeichnet ist
    if (a === "plan_prev") { if (b.data === undefined) return { ok: true, data: STORE.get("prev_" + PROJ.cur) || "" }; STORE.set("prev_" + PROJ.cur, String(b.data)); return { ok: true }; }
    if (a === "plan_scale") {
      const mm = +b.mm > 0 ? +b.mm : 0, old = st.patch.plan.scale || {};
      st.patch.plan.scale = { mm, src: mm ? String(b.src || "hand") : "", text: mm ? String(b.text || "") : "", format: String(b.format || old.format || ""), note: String(b.note || "") };
      savePatch(); return { ok: true, scale: st.patch.plan.scale };
    }
    if (a === "marks") {
      if (b.marks === undefined) return { ok: true, marks: STORE.get("marks_" + PROJ.cur) || [] };
      STORE.set("marks_" + PROJ.cur, Array.isArray(b.marks) ? b.marks : []); return { ok: true };
    }
    // Plan-PDF in Stücken (Base64) ablegen bzw. lesen – für die scharfe Plan-Ansicht
    if (b.data === undefined) return { ok: true, data: STORE.get(`pdf_${PROJ.cur}_${+b.i || 0}`) || "" };
    const key = `pdf_${PROJ.cur}_${+b.i || 0}`, data = String(b.data);
    STORE.set(key, data);
    if ((STORE.get(key) || "").length !== data.length) { STORE.set(key, null); delete st.patch.plan.pdf; return { ok: false, error: "Speicher voll" }; }
    if (+b.i === +b.n - 1) { st.patch.plan.pdf = { n: +b.n, size: +b.size || 0, page: +b.page || 1, w: +b.w || 0, h: +b.h || 0, v: Date.now() }; savePatch(); }
    return { ok: true };
  }
  return null;
}
// große Texte in Stücken ablegen (3D-Modelle eines MVR); 0 = passte nicht in den Speicher, dann bleibt es bis zum Schließen im Arbeitsspeicher
let GEO_MEM = null;
function bigSet(prefix, str) {
  const CH = 700000, n = Math.ceil(str.length / CH);
  for (let i = 0; i < n; i++) { const part = str.slice(i * CH, (i + 1) * CH); STORE.set(`${prefix}_${i}`, part);
    if ((STORE.get(`${prefix}_${i}`) || "").length !== part.length) { for (let k = 0; k <= i; k++) STORE.set(`${prefix}_${k}`, null); return 0; } }
  return n;
}
function bigGet(prefix, n) { let s = ""; for (let i = 0; i < n; i++) { const p = STORE.get(`${prefix}_${i}`); if (!p) return ""; s += p; } return s; }
// alter Plan aus früheren Versionen -> als ersten Plan übernehmen
if (!PROJ.list.length && st.patch.fixtures.length) {
  const id = "p" + Date.now().toString(36), name = st.patch.plan.source || "Plan";
  PROJ.list = [{ id, name, count: st.patch.fixtures.length, created: Date.now(), updated: Date.now() }]; PROJ.cur = id; projIndex(); STORE.set("proj_" + id, st.patch);
}

// ---------------------------------------------------------------- Router für die Oberfläche
async function simpleAPI(a, b) {
  if (a === "types") return simpleTypes(!!b.refresh);
  if (a === "type_mode") return simpleTypeMode(b);
  if (a === "reset_type") return simpleResetType(b);
  if (a === "walk") return simpleWalk(b);
  if (a === "ch_types") return { ok: true, types: await chTypes() };
  if (a === "roles") return setRoles(b);
  if (a === "type_profile") return setTypeProfile(b);
  if (a === "type_suggest") return typeSuggest(b);
  if (a === "step") {
    if (!(st.effect instanceof Walk)) return [400, { ok: false, error: "Kein Chaser aktiv" }];
    const w = st.effect; w.index = (w.index + (+b.delta || 1) + w.list.length) % w.list.length; w.last = (performance.now() - w.t0) / 1000;
    emit("status", statusJson()); return { ok: true, status: statusJson() };
  }
  if (a === "stop") { st.effect = null; PROG.values = {}; PROG.highlight = false; PROG.single = null; PROG.test = null; emit("status", statusJson()); return { ok: true }; }
  if (a === "live") { liveSet(b.on); return { ok: true, live: LIVE.on }; }
  if (a === "lines") {
    const nodes = Object.values(st.nodes).filter((n) => !n.is_controller).sort((x, y) => x.ip.localeCompare(y.ip, "de", { numeric: true })), out = [];
    nodes.forEach((n) => Object.keys(n.ports).map(Number).sort((x, y) => x - y).forEach((i) => {
      const pa = n.ports[i]; if (pa < 0) return;
      out.push({ node: n.short_name || n.ip, ip: n.ip, port: i + 1, universe: pa, count: liveDevs().filter((d) => d.universe === pa && d.node_ip === n.ip).length,
        plan: st.patch.fixtures.filter((f) => f.universe === pa).length });
    }));
    return { ok: true, nodes: nodes.length, ports: out };
  }
  if (a === "planview") {
    const c = runCheck(), byId = new Map(st.patch.fixtures.map((f) => [f.id, f])), off = (st.patch.plan && st.patch.plan.universe_offset) || 0;
    const out = [];
    c.fixtures.forEach((r) => { const f = byId.get(r.id); if (!f || f.x == null || f.y == null) return;
      out.push({ id: r.id, fid: r.fid, name: f.name, model: r.model, x: f.x, y: st.patch.plan.yup ? -f.y : f.y, z: f.z, u: f.universe - off, address: f.address, footprint: f.footprint, status: r.status, msg: r.msg || "",
        uid: r.uid || null, sel: b.model ? sameFamily(r.model, b.model) : false }); });
    const sel = out.filter((f) => f.sel), good = (f) => f.status === "ok" || f.status === "visual_ok";
    return { ok: true, cur: PROJ.cur, bg: st.patch.plan.bg || null, fixtures: out, total: out.length, good: out.filter(good).length, sel_total: sel.length, sel_ok: sel.filter(good).length };
  }
  if (a === "import") {
    projStore();
    const keep = st.patch.plan; st.patch.plan = {};          // Zeichnung, Maßstab, Traversen des vorigen Plans nicht mitnehmen
    try { const n = parseCsv(b.csv || "", b.universe_offset ?? -1, true); projNew(b.name || "Plan"); return { ok: true, count: n, project: PROJ.cur }; }
    catch (e) { st.patch.plan = keep; return [400, { ok: false, error: e.message }]; }
  }
  if (a === "import_mvr") {
    projStore();
    const r = await importMvr({ ...b, replace: true });
    if (Array.isArray(r)) return r;
    projNew(b.name || "MVR");
    const geo = r._geo; delete r._geo;
    if (geo) { const str = JSON.stringify(geo), n = bigSet("geo_" + PROJ.cur, str); GEO_MEM = { id: PROJ.cur, str }; st.patch.plan.geo = { n, objects: r.geo.objects, trusses: r.geo.trusses, edges: r.geo.edges, v: Date.now() }; savePatch(); }
    return { ...r, project: PROJ.cur };
  }
  if (a === "plan_source") { st.patch.plan = { ...(st.patch.plan || {}), source: String(b.source || "").slice(0, 60) }; const e = PROJ.list.find((p) => p.id === PROJ.cur); if (e) { e.name = st.patch.plan.source; projIndex(); } savePatch(); return { ok: true }; }
  if (a === "plan_clear") return projAPI("project_close", b);
  if (a === "rename_type") {
    // Typ umbenennen: alle Lampen dieses Typs, Namen/Labels, die mit dem alten Typ anfangen, und gelernte Profile
    const from = b.from || "", to = String(b.to || "").trim().slice(0, 60);
    if (!to) return [400, { ok: false, error: "Bitte einen Namen eingeben" }];
    let n = 0;
    st.patch.fixtures.forEach((f) => {
      if ((f.model || "") !== from) return;
      f.model = to; n++;
      if (f.name && from && f.name.startsWith(from)) f.name = to + f.name.slice(from.length);
    });
    ["model_profiles", "model_presets"].forEach((k) => { const o = st.patch[k] || {}; if (from in o && !(to in o)) { o[to] = o[from]; delete o[from]; } });
    const ms = st.patch.model_slots || {};
    Object.keys(ms).forEach((k) => { if (k.startsWith(from + "|")) { const nk = to + k.slice(from.length); if (!(nk in ms)) ms[nk] = ms[k]; delete ms[k]; } });
    if (n) { savePatch(); log("info", `Typ „${from || "ohne Typ"}“ heißt jetzt „${to}“ (${n} Lampen)`); }
    return { ok: true, count: n };
  }
  if (a === "remove_type") {
    // Typ aus dem Plan löschen (z. B. Hauslicht), Lampen selbst bleiben unverändert
    const m = b.model || "", before = st.patch.fixtures.length;
    st.patch.fixtures = st.patch.fixtures.filter((f) => (f.model || "") !== m);
    const removed = before - st.patch.fixtures.length;
    if (removed) { savePatch(); log("info", `${removed}× ${m || "ohne Typ"} aus dem Plan entfernt`); }
    return { ok: true, removed };
  }
  if (a === "log") return { ok: true, log: st.log.slice(-200) };
  if (a === "settings") return { ok: true, settings: st.settings };
  return projAPI(a, b) || [404, { ok: false, error: "unbekannt" }];
}
