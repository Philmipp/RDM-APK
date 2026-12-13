// ---------------------------------------------------------------- Einfache Oberfläche: Typen, Modus für alle, Chaser nach FID/Strang/Liste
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

async function simpleTypeMode(b) {
  const want = +b.personality, l = liveDevs().filter((d) => d.model === b.model && d.info.personality !== want);
  if (!l.length) return { ok: true, changed: 0, failed: [] };
  let done = 0; const failed = [];
  const busy = () => { st.busy = `Modus wird gesetzt: ${done} von ${l.length}`; emit("status", statusJson()); };
  busy();
  try {
    for (const d of l) { const r = await setPers(d.uid, want); if (!r.ok) failed.push(d.label || d.uid); done++; busy(); }
  } finally { st.busy = ""; emit("status", statusJson()); }
  log(failed.length ? "warn" : "info", `${b.model}: Modus ${want} an ${done - failed.length} von ${l.length} Lampen gesetzt` + (failed.length ? ` – Fehler bei ${failed.join(", ")}` : ""));
  emit("devices", devicesJson());
  return { ok: !failed.length, changed: done - failed.length, failed };
}

async function simpleWalk(b) {
  const c = String(b.color || "#ffffff").replace("#", ""), color = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) || 0), lvl = 255;
  let list = [];
  if (b.source === "line") {
    const l = liveDevs().filter((d) => d.universe === +b.universe).sort((a, x) => a.info.start_address - x.info.start_address);
    for (const d of l) list.push({ id: null, uid: d.uid, fid: fidOf(d.uid), name: d.label || d.model, model: d.model, universe: d.universe, address: d.info.start_address, footprint: d.info.footprint, preset: {}, slots: await slotsForDev(d) });
    if (!list.length) return [400, { ok: false, error: "An diesem Port wurde keine RDM-Lampe gefunden" }];
  } else {
    const all = walkList({ order: "fid" });
    if (b.ids) { const pos = new Map(b.ids.map((id, i) => [+id, i])); list = all.filter((f) => pos.has(f.id)).sort((a, x) => pos.get(a.id) - pos.get(x.id)); }
    else list = walkList({ fid_from: b.fid_from, fid_to: b.fid_to, order: "fid" });
    if (!list.length) return [400, { ok: false, error: b.ids ? "Keine Lampen gewählt" : "Keine FIDs in diesem Bereich im Plan" }];
    for (const f of list) {
      const src = PROG.get(f.id), fixed = src ? PROG.fixed(src, color, lvl) : null;
      if (fixed) { f.fixed = fixed; continue; }
      if (!f.slots) { const d = devForFixture(f); if (d) f.slots = await slotsForDev(d); }
    }
  }
  st.effect = new Walk(list, { interval: +b.interval || 0, all_on: !!b.all_on, color, level: lvl, title: b.title || "", style: "single" });
  st.output_on = true; st.blackout = false;
  emit("status", statusJson());
  return { ok: true, count: list.length, status: statusJson() };
}

async function simpleAPI(a, b) {
  if (a === "types") return simpleTypes(!!b.refresh);
  if (a === "type_mode") return simpleTypeMode(b);
  if (a === "walk") return simpleWalk(b);
  if (a === "stop") { st.effect = null; PROG.values = {}; PROG.highlight = false; PROG.single = null; PROG.test = null; emit("status", statusJson()); return { ok: true }; }
  if (a === "lines") {
    const n = nodesJson().find((x) => !x.is_controller), ports = [];
    if (n) Object.entries(n.ports).forEach(([i, pa]) => { if (pa >= 0) ports.push({ port: +i + 1, universe: pa, count: liveDevs().filter((d) => d.universe === pa).length }); });
    return { ok: true, node: n ? n.short_name || n.ip : null, ports };
  }
  if (a === "planview") {
    const c = runCheck(), byId = new Map(st.patch.fixtures.map((f) => [f.id, f])), off = (st.patch.plan && st.patch.plan.universe_offset) || 0;
    const out = [];
    c.fixtures.forEach((r) => { const f = byId.get(r.id); if (!f || f.x == null || f.y == null) return;
      out.push({ id: r.id, fid: r.fid, model: r.model, x: f.x, y: f.y, u: f.universe - off, address: f.address, status: r.status, uid: r.uid || null, sel: b.model ? sameFamily(r.model, b.model) : false }); });
    const sel = out.filter((f) => f.sel), good = (f) => f.status === "ok" || f.status === "visual_ok";
    return { ok: true, fixtures: out, total: out.length, good: out.filter(good).length, sel_total: sel.length, sel_ok: sel.filter(good).length };
  }
  if (a === "plan_source") { st.patch.plan = { ...(st.patch.plan || {}), source: String(b.source || "").slice(0, 60) }; savePatch(); return { ok: true }; }
  if (a === "plan_clear") { st.patch.fixtures = []; st.patch.plan = {}; savePatch(); return { ok: true }; }
  return [404, { ok: false, error: "unbekannt" }];
}
