// ---------------------------------------------------------------- Lampe einem Fixture zuordnen (Adressieren & Check)
async function assign(f, uid, b) {
  const d = st.devices[uid];
  if (!d) return [404, { ok: false, error: "Lampe unbekannt" }];
  const fid = f.fid != null ? f.fid : f.name, warnings = [], steps = [];
  const prev = f.uid && f.uid !== uid ? f.uid : null;
  if (prev && !b.force && st.devices[prev] && !st.devices[prev].missing)
    return [200, { ok: false, conflict: true, error: `FID ${fid} ist schon einer anderen Lampe zugeordnet (${st.devices[prev].label || prev}). Trotzdem übernehmen?` }];
  const a = nrm(f.model), c = nrm(d.model);
  if (a && c && !a.includes(c) && !c.includes(a)) {
    if (!b.force) return [200, { ok: false, conflict: true, error: `FID ${fid} ist im Patch ein „${f.model}“, die Lampe meldet „${d.model}“. Trotzdem übernehmen?` }];
    warnings.push(`Typ im Patch „${f.model}“, Lampe meldet „${d.model}“`);
  }
  const want = f.mode || (f.footprint > 1 && d.info?.footprint && d.info.footprint !== f.footprint ? f.footprint + "ch" : null);
  let modeOk = !want;
  if (want) {
    const ps = await personalities(uid);
    let t = resolveMode(want, ps);
    if (t == null && f.footprint > 1) { const same = ps.filter((p) => p.footprint === f.footprint); if (same.length === 1) t = same[0].personality; }
    if (t != null) modeOk = true;
    if (t == null) warnings.push(`Modus „${want}“ nicht gefunden – Lampe kann: ` + ps.map((p) => `${p.personality}: ${p.description} (${p.footprint}ch)`).join(", "));
    else if (t !== d.info?.personality) { const r = await setPers(uid, t); if (!r.ok) return [200, { ok: false, error: "Modus setzen fehlgeschlagen: " + r.error, steps }]; steps.push(`Modus → ${t}`); }
    else steps.push(`Modus ${t} passt`);
  }
  if (d.info?.footprint && modeOk) f.footprint = d.info.footprint;
  if (f.address + f.footprint - 1 > 512) warnings.push(`Adresse ${f.address} + ${f.footprint} Kanäle läuft über 512`);
  if (d.info?.start_address !== f.address) { const r = await setAddress(uid, f.address); if (!r.ok) return [200, { ok: false, error: "Adresse setzen fehlgeschlagen: " + r.error, steps }]; steps.push(`Adresse → ${f.address}`); }
  else steps.push(`Adresse ${f.address} passt`);
  if (b.label !== false) { const l = (String(f.name).includes(String(fid)) ? f.name : `${fid} ${f.name}`).slice(0, 32); const r = await setLabel(uid, l); steps.push(r.ok ? `Label „${l}“` : "Label nicht unterstützt"); }
  if (d.identify) await identify(uid, false);
  if (d.universe !== f.universe) warnings.push(`Lampe hängt an Art-Net-U${d.universe}, Patch sagt U${f.universe}`);
  st.patch.fixtures.forEach((o) => { if (o.uid === uid && o !== f) { o.uid = null; warnings.push(`Alte Zuordnung FID ${o.fid} gelöst`); } });
  f.uid = uid;
  if (prev && st.devices[prev]) warnings.push(`Vorherige Lampe ${st.devices[prev].label || prev} hat jetzt keine FID mehr, steht aber noch auf ${st.devices[prev].universe}.${st.devices[prev].info?.start_address}`);
  const s = await readSlots(uid);
  if (s) { f.slots = s; st.patch.model_slots[`${f.model}|${f.mode || ""}`] = s; }
  savePatch(); log("info", `FID ${fid} „${f.name}“ zugeordnet: ${steps.join(", ")}`, uid);
  return [200, { ok: true, fixture: f, steps, warnings }];
}
async function program(b) {
  if (b.id != null) {
    const f = st.patch.fixtures.find((x) => x.id === +b.id);
    return f ? assign(f, b.uid, b) : [404, { ok: false, error: "Lampe steht nicht im Plan" }];
  }
  const fid = parseInt(b.fid, 10);
  if (isNaN(fid)) return [400, { ok: false, error: "Bitte eine Fixture-Nummer eingeben" }];
  const f = st.patch.fixtures.find((x) => x.fid === fid);
  if (!f) return [404, { ok: false, error: `FID ${fid} steht nicht im Patch` }];
  return assign(f, b.uid, b);
}

// ---------------------------------------------------------------- CSV-Import / -Export
const CSV_ALIASES = {
  fid: ["fid", "fixture nummer", "fixturenummer", "fixture-nummer", "fixture nr", "fixture-nr", "fixture nr.", "fixture id", "fixture-id", "nr", "nr.", "nummer", "id", "#", "fix"],
  name: ["name", "bezeichnung", "label"], universe: ["universe", "universum", "univ", "uni", "u"],
  address: ["address", "adresse", "addr", "dmx", "start", "startadresse", "patch"], footprint: ["footprint", "kanäle", "kanaele", "channels", "ch", "kanal"],
  model: ["model", "modell", "typ", "type", "fixture type", "fixturetyp", "gerät", "geraet", "lampe", "lampentyp", "fixture", "scheinwerfer"],
  mode: ["mode", "modus", "personality", "dmx mode", "dmx-mode", "kanalmodus"], notes: ["notes", "notiz", "bemerkung", "kommentar"],
  power: ["power", "strom", "stromkreis", "circuit", "abgang", "stromabgang", "output", "ausgang", "sk", "dimmer", "phase"],
  distro: ["verteiler", "distro", "breakout", "multicore", "rack"], line: ["line", "linie", "datenlinie", "dmx-linie", "dmx linie", "data", "daten", "port"],
  layer: ["layer", "position", "traverse", "truss", "hängung", "ort", "zug"], x: ["x", "x (mm)", "pos x"], y: ["y", "y (mm)", "pos y"], z: ["z", "z (mm)", "höhe", "pos z"],
};
function splitCsv(line, del) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) { const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === del) { out.push(cur); cur = ""; } else cur += c; }
  out.push(cur); return out.map((s) => s.trim());
}
function parseCsv(text, off, replace) {
  text = text.replace(/^﻿/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return 0;
  const del = [";", "\t", ","].sort((x, y) => lines[0].split(y).length - lines[0].split(x).length)[0];
  const rows = lines.map((l) => splitCsv(l, del)), H = rows.shift().map((h) => h.toLowerCase()), col = {};
  Object.entries(CSV_ALIASES).forEach(([k, a]) => { const i = H.findIndex((h) => a.includes(h)); if (i >= 0) col[k] = i; });
  if (col.address == null) throw new Error("Spalte für die DMX-Adresse nicht gefunden (z. B. 'Adresse' oder 'Address').");
  const out = [];
  rows.forEach((r) => {
    const g = (k) => (col[k] != null ? r[col[k]] || "" : "");
    let a = g("address"), u = g("universe");
    const m = a.match(/^\s*(\d+)\s*[./:]\s*(\d+)\s*$/); if (m) { u = m[1]; a = m[2]; }
    if (!/^\d+$/.test(a)) { if (!g("fid")) return; a = "1"; }
    out.push(norm({ fid: g("fid") || null, name: g("name") || `${g("model")} ${g("fid")}`.trim(), universe: Math.max(0, (parseInt(u, 10) || 0) + off),
      address: +a, footprint: parseInt(g("footprint"), 10) || 1, model: g("model"), mode: g("mode"), notes: g("notes"),
      power: [g("distro"), g("power")].filter(Boolean).join(" "), line: g("line"), layer: g("layer"), x: g("x"), y: g("y"), z: g("z") }));
  });
  st.patch.fixtures = replace ? out : st.patch.fixtures.concat(out);
  st.patch.plan = { ...st.patch.plan, universe_offset: off, source: "CSV" };
  savePatch(); return out.length;
}
function exportCsv() {
  const q = (v) => { const s = v == null ? "" : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [["FID", "Name", "Universe", "Address", "Footprint", "Model", "Mode", "UID", "Notes", "Strom", "Linie", "Position", "X", "Y", "Z"]]
    .concat([...st.patch.fixtures].sort((a, b) => a.universe - b.universe || a.address - b.address)
      .map((f) => [f.fid ?? "", f.name, f.universe, f.address, f.footprint, f.model, f.mode ?? "", f.uid ?? "", f.notes, f.power, f.line, f.layer, f.x ?? "", f.y ?? "", f.z ?? ""]));
  return "﻿" + rows.map((r) => r.map(q).join(";")).join("\r\n");
}
async function importMvr(b) {
  let res;
  try { res = await parseMvr(B64.dec(b.data || ""), b.universe_offset ?? -1); } catch (e) { return [400, { ok: false, error: "MVR nicht lesbar: " + e.message }]; }
  res.profiles.forEach((p) => libAdd(p));
  const fx = res.fixtures.map((f) => {
    const pid = f._profile; delete f._profile;
    if (pid && f.model) { const mp = (st.patch.model_profiles[f.model] ||= { profile: pid, modes: {} }); mp.profile = pid; if (f.mode) mp.modes[f.mode] = f.mode; }
    return norm({ ...f, id: null });
  });
  st.patch.fixtures = b.replace === false ? st.patch.fixtures.concat(fx) : fx;
  st.patch.plan = { source: b.name || "MVR", trusses: res.trusses, universe_offset: b.universe_offset ?? -1, yup: true, scale: { mm: 1, src: "mvr", text: "Maße aus dem MVR" } };
  savePatch();
  return { ok: true, count: fx.length, gdtf: res.profiles.length, errors: res.errors, version: res.version, _geo: res.geo, geo: res.geoStats,
    with_fid: fx.filter((f) => f.fid != null).length, with_power: fx.filter((f) => f.power).length };
}
async function uploadProfile(b) {
  try {
    const u8 = B64.dec(b.data || "");
    if (!(u8[0] === 0x50 && u8[1] === 0x4b)) throw new Error("bitte eine GDTF-Datei (.gdtf) wählen");
    const p = await parseGdtf(u8);
    libAdd(p); PROG.cache.clear();
    return { ok: true, profile: { id: p.id, manufacturer: p.manufacturer, model: p.model, source: p.source, modes: p.modes.map((m) => ({ name: m.name, fp: m.fp })) } };
  } catch (e) { return [400, { ok: false, error: "Datei nicht lesbar: " + e.message }]; }
}
// ====================================================================== Profil-API
function modelInfo(model) {
  const fx = st.patch.fixtures.filter((f) => f.model === model), d = fx.map((f) => st.devices[f.uid]).find((x) => x && x.info);
  return { model, count: fx.length, modes: [...new Set(fx.map((f) => f.mode || ""))].sort(), footprint: d ? d.info.footprint : fx[0]?.footprint, rdm_model: d ? d.model : "", rdm_manufacturer: d ? d.manufacturer : "",
    esta: d ? parseInt(d.uid.slice(0, 4), 16) : null, model_id: d ? d.info.model_id : null, assigned: st.patch.model_profiles[model] || null };
}
function profAPI(path, b, q) {
  if (path === "/api/profiles/search") return { results: libSearch(q.get("q") || ""), stats: libStats() };
  if (path === "/api/profiles/get") { const p = LIB.profiles[q.get("id")]; if (!p) return [404, { ok: false, error: "Profil nicht gefunden" }]; const m = getMode(p, q.get("mode"));
    return { id: p.id, source: p.source, manufacturer: p.manufacturer, model: p.model, modes: p.modes.map((x) => ({ name: x.name, fp: x.fp })), mode: m.name,
      channels: m.ch.map((c) => (c ? { n: c.n, a: (ATTR_NAMES[c.a] || c.a) + (c.f ? " fein" : "") } : null)), describe: describe(p, m) }; }
  if (path === "/api/profiles/models") return { models: [...new Set(st.patch.fixtures.map((f) => f.model || ""))].sort().map((m) => { const i = modelInfo(m), [p, md] = PROG.resolve(st.patch.fixtures.find((f) => (f.model || "") === m));
    return { ...i, active: p ? { source: p.source, model: p.model, mode: md.name } : null }; }), stats: libStats() };
  if (path === "/api/profiles/suggest") { const i = modelInfo(b.model || ""); let s = libSuggest(i.rdm_model || i.model, i.rdm_manufacturer, i.esta, i.model_id, i.footprint, i.modes[0] || "");
    if (i.rdm_model && i.rdm_model !== i.model) libSuggest(i.model, "", null, null, i.footprint).forEach((x) => { if (!s.some((y) => y.id === x.id)) s.push(x); }); return { info: i, suggestions: s.slice(0, 10) }; }
  if (path === "/api/profiles/assign") { const model = b.model || "";
    if (!b.profile) delete st.patch.model_profiles[model];
    else { const p = LIB.profiles[b.profile]; if (!p) return [404, { ok: false, error: "Profil unbekannt" }]; const modes = {}; Object.entries(b.modes || {}).forEach(([k, v]) => v && (modes[k] = v));
      st.patch.fixtures.filter((f) => f.model === model).forEach((f) => { const fm = f.mode || ""; if (!modes[fm]) modes[fm] = bestMode(p, f.footprint, fm); if (!f.uid) f.footprint = getMode(p, modes[fm]).fp; });
      st.patch.model_profiles[model] = { profile: p.id, modes }; }
    savePatch(); return { ok: true, assigned: st.patch.model_profiles[model] || null }; }
  if (path === "/api/profiles/upload") return uploadProfile(b);
  return null;
}
