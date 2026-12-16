// ---------------------------------------------------------------- Zustand & Persistenz
const DEFAULT_SETTINGS = { broadcast: "auto", extra_broadcasts: [], fps: 30, rdm_timeout: 1.5, rdm_retries: 2, rdm_include_checksum: true,
  discovery_wait: 4, always_broadcast_dmx: false, answer_artpoll: true, node_name: "RDM-Tool App", bind_ip: "WLAN",
  protocol: "artnet", sacn_priority: 100, sacn_targets: "", sacn_offset: 1 };          // protocol: artnet | sacn | both
const SACN_CID = (() => { let c = STORE.get("sacn_cid"); if (!Array.isArray(c) || c.length !== 16) { c = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256)); STORE.set("sacn_cid", c); } return Uint8Array.from(c); })();
const SRC_UID = (() => { let u = STORE.get("src_uid"); if (!u) { u = "7FF0:" + [0, 0, 0, 0].map(() => hex2(Math.floor(Math.random() * 256))).join(""); STORE.set("src_uid", u); } return u; })();
const st = {
  settings: { ...DEFAULT_SETTINGS, ...(STORE.get("settings") || {}) }, nodes: {}, devices: {}, output_on: false, blackout: false,
  universes: {}, active: new Set(), effect: null, busy: "", log: [], nextId: 1, foreign: {}, seq: {}, lastFg: 0,
  patch: { fixtures: [], model_presets: {}, model_slots: {}, model_profiles: {}, plan: {}, ...(STORE.get("patch") || {}) },
};
st.nextId = Math.max(0, ...st.patch.fixtures.map((f) => f.id || 0)) + 1;
const savePatch = () => { PROG.cache.clear(); emit("patch", patchJson()); later("patch", () => { STORE.set("patch", st.patch); projStore(); }); };
// Live-Prüfen (Schleife in 09_live.js)
const LIVE = { on: false, timer: null, lastFlush: 0, quietUntil: 0, fails: {}, di: 0, ai: 0 };
const saveSettings = () => STORE.set("settings", st.settings);
function norm(f) {
  const num = (v) => (v === "" || v == null || isNaN(+String(v).replace(",", ".")) ? null : +String(v).replace(",", "."));
  return { fid: num(f.fid), name: String(f.name || "Fixture"), universe: +f.universe || 0, address: +f.address || 1, footprint: +f.footprint || 1,
    model: String(f.model || ""), mode: f.mode == null || f.mode === "" ? null : String(f.mode), uid: f.uid || null, notes: String(f.notes || ""),
    id: f.id || st.nextId++, preset: f.preset || {}, check: f.check === "ok" || f.check === "fail" ? f.check : null, check_note: f.check_note || "",
    slots: f.slots || null, power: String(f.power || ""), line: String(f.line || ""), layer: String(f.layer || ""),
    x: num(f.x), y: num(f.y), z: num(f.z), dir: Array.isArray(f.dir) && f.dir.length === 3 ? f.dir.map(Number) : null, extra: f.extra || {} };
}

// ---------------------------------------------------------------- Event-Bus zur Oberfläche
const sockets = new Set();
const emit = (type, data) => { const m = JSON.stringify({ type, data }); sockets.forEach((s) => s._recv(m)); };
function log(level, msg, uid = null) { const e = { t: Date.now() / 1000, level, msg, uid }; st.log.push(e); if (st.log.length > 300) st.log.shift(); emit("log", e); }
const nodesJson = () => Object.values(st.nodes).sort((a, b) => a.ip.localeCompare(b.ip, "de", { numeric: true }))
  .map((n) => ({ ...n, ports: [...new Set(Object.values(n.ports).filter((p) => p >= 0))].sort((a, b) => a - b), age: +((Date.now() - n.last_seen) / 1000).toFixed(1) }));
function foreignJson() {
  const now = Date.now();
  return Object.values(st.foreign).map((f) => ({ ip: f.ip, universe: f.universe, age: +((now - f.last) / 1000).toFixed(1),
    rate: +(f.count / Math.max(0.001, (now - f.first) / 1000)).toFixed(1), active: now - f.last < 3000,
    conflict: st.active.has(f.universe) && st.output_on && now - f.last < 3000 })).sort((a, b) => a.universe - b.universe);
}
const statusJson = () => ({ output_on: st.output_on, blackout: st.blackout, active: [...st.active].sort((a, b) => a - b), busy: st.busy,
  effect: st.effect ? st.effect.describe() : null, foreign: foreignJson(), src_uid: SRC_UID, net: netInfo(), live: LIVE.on });
const devPublic = (d) => { const { details, ...r } = d; return r; };
const devicesJson = () => Object.values(st.devices).map(devPublic).sort((a, b) => a.universe - b.universe || (a.info?.start_address || 999) - (b.info?.start_address || 999) || a.uid.localeCompare(b.uid));
const patchJson = () => clone(st.patch);
const snapshot = () => ({ settings: st.settings, nodes: nodesJson(), devices: devicesJson(), status: statusJson(), patch: patchJson(),
  log: st.log.slice(-100), prog: PROG.state(), library: libStats() });

// ---------------------------------------------------------------- Netzwerk
function broadcastTargets() {
  const out = [], s = st.settings, ni = netInfo();
  if (!s.broadcast || s.broadcast === "auto") { if (ni.broadcast) out.push(ni.broadcast); } else out.push(s.broadcast);
  (s.extra_broadcasts || []).forEach((b) => b && out.push(b));
  if (!out.length) out.push("255.255.255.255");
  return [...new Set(out)];
}
function sendPoll() {
  const p = buildPoll();
  broadcastTargets().forEach((b) => udpSend(b, p));
  Object.keys(st.nodes).forEach((ip) => udpSend(ip, p));
}
const nodesFor = (pa) => Object.values(st.nodes).filter((n) => !n.is_controller && Object.values(n.ports).includes(pa));

window.__udpBatch = (arr) => { for (const [ip, b64] of arr) { try { onPacket(ip, B64.dec(b64)); } catch (e) { console.warn(e); } } };
window.__udpPacket = (ip, u8) => { try { onPacket(ip, u8); } catch (e) { console.warn(e); } };
window.__netChanged = () => { _niT = 0; emit("status", statusJson()); sendPoll(); };

function onPacket(ip, d) {
  const op = anOpcode(d);
  if (op == null) return;
  if (ip === netInfo().ip) return;
  if (op === OP.POLL) { if (st.settings.answer_artpoll) udpSend(ip, buildPollReply(netInfo().ip, st.settings.node_name, "RDM-Tool (Android)")); return; }
  if (op === OP.REPLY) return onPollReply(d);
  if (op === OP.DMX) return onForeignDmx(ip, d);
  if (op === OP.TODDATA) return onTodData(ip, d);
  if (op === OP.RDM) return onArtRdm(ip, d);
}
function onPollReply(d) {
  const r = parsePollReply(d);
  if (!r) return;
  const isNew = !st.nodes[r.ip];
  const n = (st.nodes[r.ip] ||= { ip: r.ip, ports: {} });
  Object.assign(n, { short_name: r.short_name, long_name: r.long_name, report: r.report, mac: r.mac, esta: r.esta, firmware: r.firmware,
    rdm_capable: !!(r.status1 & 0x02), is_controller: r.style === 1, last_seen: Date.now() });
  r.outs.forEach((pa, i) => (n.ports[r.bind * 4 + i] = pa));
  if (isNew) log("info", `Node gefunden: ${n.short_name || n.long_name} (${n.ip})`);
  emit("nodes", nodesJson());
}
function onForeignDmx(ip, d) {
  if (d.length < 18) return;
  const pa = joinPA(d[15], d[14]), len = (d[16] << 8) | d[17], key = ip + "|" + pa, now = Date.now();
  let f = st.foreign[key];
  if (!f) {
    f = st.foreign[key] = { ip, universe: pa, first: now, count: 0, last: 0, frame: new Uint8Array(512) };
    log(st.active.has(pa) ? "warn" : "info", `Fremde Art-Net-Quelle ${ip} sendet Universum ${pa}` + (st.active.has(pa) ? " – Konflikt mit unserer Ausgabe (Merge im Node)!" : ""));
  }
  f.count++; f.last = now; f.frame = d.slice(18, 18 + len);
}

// ---------------------------------------------------------------- RDM: Discovery
const todAcc = {};
let fetchQueue = Promise.resolve();
function newDevice(us, ip, pa) {
  return { uid: us, node_ip: ip, universe: pa, missing: false, last_seen: Date.now() / 1000, info: null, manufacturer: "", model: "", label: "",
    software: "", personality_name: "", error: "", details: null, identify: false };
}
function onTodData(ip, d) {
  const t = parseTodData(d);
  if (!t) return;
  const key = ip + "|" + t.pa;
  if (t.block === 0 || !todAcc[key]) todAcc[key] = new Set();
  t.uids.forEach((u) => todAcc[key].add(uidStr(u)));
  if (todAcc[key].size < t.total) return;
  const found = todAcc[key];
  let changed = false;
  found.forEach((us) => {
    const dv = st.devices[us];
    if (!dv) { st.devices[us] = newDevice(us, ip, t.pa); fetchQueue = fetchQueue.then(() => fetchBasic(us)).catch(() => {}); changed = true; }
    else {
      const back = dv.missing && !dv.dead;
      if (back || dv.node_ip !== ip || dv.universe !== t.pa) changed = true;
      Object.assign(dv, { node_ip: ip, universe: t.pa, missing: !!dv.dead, last_seen: Date.now() / 1000 });
      if (back) fetchQueue = fetchQueue.then(() => fetchBasic(us)).catch(() => {});
    }
  });
  Object.values(st.devices).forEach((dv) => {
    if (dv.node_ip === ip && dv.universe === t.pa && !found.has(dv.uid) && !dv.missing) {
      dv.missing = true; changed = true; log("warn", `Gerät ${dv.label || dv.uid} nicht mehr im TOD (Univ. ${t.pa})`, dv.uid);
    }
  });
  log("info", `TOD von ${ip}, Univ. ${t.pa}: ${found.size} Gerät(e)`);
  if (changed) emit("devices", devicesJson());
}
async function discover(nodeIp = null, universe = null, full = true) {
  const targets = [];
  Object.values(st.nodes).forEach((n) => {
    if (n.is_controller || (nodeIp && n.ip !== nodeIp)) return;
    new Set(Object.values(n.ports)).forEach((pa) => { if (pa >= 0 && (universe == null || pa === universe)) targets.push([n.ip, pa]); });
  });
  if (!targets.length) { log("warn", "Keine Node-Ports für RDM-Discovery gefunden – erst Nodes suchen (ArtPoll)."); return 0; }
  st.busy = "RDM-Discovery läuft …"; emit("status", statusJson());
  try {
    targets.forEach(([ip, pa]) => { delete todAcc[ip + "|" + pa]; udpSend(ip, full ? buildTodControl(pa, 1) : buildTodRequest(pa)); });
    log("info", `RDM-Discovery gestartet auf ${targets.length} Port(s)`);
    for (let k = 0; k < 2; k++) { await sleep(st.settings.discovery_wait * 1000); targets.forEach(([ip, pa]) => udpSend(ip, buildTodRequest(pa))); }
    await sleep(1000);
  } finally { st.busy = ""; emit("status", statusJson()); }
  return targets.length;
}

// ---------------------------------------------------------------- RDM: Transaktionen
const pending = new Map();
const nodeLocks = {};
let tnCounter = Math.floor(Math.random() * 256);
function onArtRdm(ip, d) {
  if (d.length < 24 + 23) return;
  const m = rdmParse(d.subarray(24));
  if (!m || (m.cc !== CC.GET_R && m.cc !== CC.SET_R)) return;
  const us = uidStr(m.src);
  let p = pending.get(us + "|" + m.tn);
  if (!p) for (const [k, v] of pending) if (k.startsWith(us + "|") && v.pid === m.pid) { p = v; break; }
  if (p) p.resolve(m);
}
async function transact(dev, cc, pid, pd, sub, opt = {}) {
  const dest = uidBytes(dev.uid), src = uidBytes(SRC_UID);
  const retries = opt.retries ?? st.settings.rdm_retries, timeout = opt.timeout ?? st.settings.rdm_timeout;
  for (let a = 0; a <= retries; a++) {
    tnCounter = (tnCounter + 1) & 255;
    const tn = tnCounter, pkt = rdmBuild(dest, src, tn, cc, pid, pd, sub);
    const payload = st.settings.rdm_include_checksum ? pkt.subarray(1) : pkt.subarray(1, pkt.length - 2);
    const key = dev.uid + "|" + tn;
    const res = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), timeout * 1000);
      pending.set(key, { pid, resolve: (m) => { clearTimeout(timer); resolve(m); } });
      udpSend(dev.node_ip, buildArtRdm(dev.universe, payload));
    });
    pending.delete(key);
    if (res) return res;
  }
  return null;
}
async function rdmRequest(uid, cc, pid, pd = new Uint8Array(0), opt = {}) {
  const dev = st.devices[uid];
  if (!dev) return { ok: false, error: "Gerät unbekannt" };
  const name = PID_NAMES[pid] || "PID 0x" + pid.toString(16).padStart(4, "0"), verb = cc === CC.GET ? "GET" : "SET", sub = opt.sub || 0;
  const run = async () => {
    let collected = new Uint8Array(0), rcc = cc, rpid = pid, rpd = pd;
    for (let i = 0; i < 40; i++) {
      const r = await transact(dev, rcc, rpid, rpd, sub, opt);
      if (!r) { if (!opt.quiet) log("warn", `${verb} ${name}: keine Antwort (Timeout)`, uid); return { ok: false, error: "Timeout – keine Antwort" }; }
      if (r.resp === RESP.ACK) {
        if (r.pid !== pid && rpid === PID.QUEUED) { rcc = cc; rpid = pid; rpd = pd; continue; }
        if (!opt.quiet) log("info", `${verb} ${name}: OK`, uid);
        const all = new Uint8Array(collected.length + r.pd.length); all.set(collected); all.set(r.pd, collected.length);
        return { ok: true, pd: all, checksum_ok: r.ck };
      }
      if (r.resp === RESP.OVERFLOW) { const c = new Uint8Array(collected.length + r.pd.length); c.set(collected); c.set(r.pd, collected.length); collected = c; continue; }
      if (r.resp === RESP.TIMER) { const w = r.pd.length >= 2 ? u16(r.pd, 0) / 10 : 0.5; await sleep(Math.min(Math.max(w, 0.1), 5) * 1000); rcc = CC.GET; rpid = PID.QUEUED; rpd = Uint8Array.of(4); continue; }
      if (r.resp === RESP.NACK) { const reason = r.pd.length >= 2 ? NACK[u16(r.pd, 0)] || "NACK 0x" + u16(r.pd, 0).toString(16) : "NACK";
        if (!opt.quiet) log("warn", `${verb} ${name}: NACK – ${reason}`, uid); return { ok: false, error: reason, nack: true }; }
      return { ok: false, error: "Unbekannter Response-Typ " + r.resp };
    }
    return { ok: false, error: "Zu viele Teilantworten" };
  };
  if (!opt.bg) st.lastFg = Date.now();
  const lock = nodeLocks[dev.node_ip] || Promise.resolve();
  const p = lock.then(run, run);
  nodeLocks[dev.node_ip] = p.catch(() => {});
  return p;
}
const rdmGet = (uid, pid, pd, quiet = false) => rdmRequest(uid, CC.GET, pid, pd || new Uint8Array(0), { quiet });
const rdmSet = (uid, pid, pd, quiet = false) => rdmRequest(uid, CC.SET, pid, pd || new Uint8Array(0), { quiet });
function rdmBroadcastSet(pa, pid, pd) {
  nodesFor(pa).forEach((n) => {
    tnCounter = (tnCounter + 1) & 255;
    const pkt = rdmBuild(new Uint8Array(6).fill(0xff), uidBytes(SRC_UID), tnCounter, CC.SET, pid, pd);
    udpSend(n.ip, buildArtRdm(pa, st.settings.rdm_include_checksum ? pkt.subarray(1) : pkt.subarray(1, pkt.length - 2)));
  });
}

// ---------------------------------------------------------------- RDM: Gerätedaten
async function fetchBasic(uid) {
  const d = st.devices[uid];
  if (!d) return null;
  const r = await rdmGet(uid, PID.DEVICE_INFO, null, true);
  if (!r.ok) { d.error = r.error; emit("device", devPublic(d)); return d; }
  d.error = ""; d.info = decDeviceInfo(r.pd);
  for (const [pid, key] of [[PID.MANUF, "manufacturer"], [PID.MODEL, "model"], [PID.LABEL, "label"], [PID.SOFTWARE, "software"]]) {
    const rr = await rdmGet(uid, pid, null, true); if (rr.ok) d[key] = asciiPd(rr.pd);
  }
  if (d.info.personality) { const rr = await rdmGet(uid, PID.PERS_DESC, Uint8Array.of(d.info.personality), true); if (rr.ok) d.personality_name = decPersDesc(rr.pd).description; }
  emit("device", devPublic(d));
  return d;
}
async function personalities(uid) {
  const d = st.devices[uid], out = [];
  for (let i = 1; i <= (d?.info?.personality_count || 0); i++) { const rr = await rdmGet(uid, PID.PERS_DESC, Uint8Array.of(i), true); if (rr.ok) out.push(decPersDesc(rr.pd)); }
  return out;
}
async function readSlots(uid) { const rr = await rdmGet(uid, PID.SLOT_INFO, null, true); return rr.ok && rr.pd.length ? slotsMap(decSlotInfo(rr.pd)) : null; }
async function fetchDetails(uid) {
  const d = st.devices[uid];
  if (!d) return [404, { error: "Gerät unbekannt" }];
  await fetchBasic(uid);
  const det = { supported: [], personalities: [], slots: [], sensors: [], hours: {}, status: [], auto_preset: {} };
  const r = await rdmGet(uid, PID.SUPPORTED, null, true);
  const sup = new Set(r.ok ? decPidList(r.pd) : []);
  det.supported = [...sup].sort((a, b) => a - b).map((p) => ({ pid: "0x" + p.toString(16).toUpperCase().padStart(4, "0"), name: PID_NAMES[p] || (p >= 0x8000 ? "herstellerspezifisch" : "?") }));
  const info = d.info || {};
  for (let i = 1; i <= (info.personality_count || 0); i++) {
    const rr = await rdmGet(uid, PID.PERS_DESC, Uint8Array.of(i), true);
    det.personalities.push(rr.ok ? decPersDesc(rr.pd) : { personality: i, footprint: null, description: "?" });
  }
  if (!sup.size || sup.has(PID.SLOT_INFO)) {
    const rr = await rdmGet(uid, PID.SLOT_INFO, null, true);
    if (rr.ok) {
      det.slots = decSlotInfo(rr.pd);
      if (sup.has(PID.SLOT_DESC)) for (const s of det.slots) { const sd = await rdmGet(uid, PID.SLOT_DESC, Uint8Array.of(s.offset >> 8, s.offset & 255), true); if (sd.ok && sd.pd.length > 2) s.description = asciiPd(sd.pd.subarray(2)); }
      det.slots.forEach((s) => { if (s.type !== 0) return; if ([0x0001, 0x0002, 0x0205, 0x0206, 0x0207, 0x0211, 0x0212, 0x0213, 0x0214].includes(s.label_id)) det.auto_preset[s.offset + 1] = 255; else if ([0x0101, 0x0102].includes(s.label_id)) det.auto_preset[s.offset + 1] = 128; });
      rememberSlots(uid, slotsMap(det.slots));
    }
  }
  for (let i = 0; i < (info.sensor_count || 0); i++) {
    const sd = await rdmGet(uid, PID.SENSOR_DEF, Uint8Array.of(i), true), sv = await rdmGet(uid, PID.SENSOR_VAL, Uint8Array.of(i), true), e = { sensor: i };
    if (sd.ok) Object.assign(e, decSensorDef(sd.pd));
    if (sv.ok) { const v = decSensorVal(sv.pd), pre = e.prefix || 0; e.value = scaleSensor(v.value, pre); e.lowest = scaleSensor(v.lowest, pre); e.highest = scaleSensor(v.highest, pre);
      if (e.normal && e.normal[0] < e.normal[1]) e.alarm = v.value < e.normal[0] || v.value > e.normal[1]; }
    det.sensors.push(e);
  }
  for (const [pid, key] of [[PID.DEVICE_HOURS, "Betriebsstunden"], [PID.LAMP_HOURS, "Lampenstunden"], [PID.LAMP_STRIKES, "Lampenzündungen"], [PID.POWER_CYCLES, "Einschaltzyklen"]])
    if (sup.has(pid)) { const rr = await rdmGet(uid, pid, null, true); if (rr.ok && rr.pd.length >= 4) det.hours[key] = u32(rr.pd, 0); }
  if (sup.has(PID.LAMP_STATE)) { const rr = await rdmGet(uid, PID.LAMP_STATE, null, true); if (rr.ok && rr.pd.length) det.hours.Lampenstatus = LAMP_STATES[rr.pd[0]] || rr.pd[0]; }
  if (sup.has(PID.STATUS)) { const rr = await rdmGet(uid, PID.STATUS, Uint8Array.of(2), true); if (rr.ok) det.status = decStatus(rr.pd); }
  for (const [pid, key] of [[PID.PAN_INVERT, "pan_invert"], [PID.TILT_INVERT, "tilt_invert"], [PID.PT_SWAP, "pan_tilt_swap"], [PID.DISPLAY_INVERT, "display_invert"]])
    if (sup.has(pid)) { const rr = await rdmGet(uid, pid, null, true); if (rr.ok && rr.pd.length) det[key] = rr.pd[0]; }
  d.details = det;
  return { ...devPublic(d), details: det };
}
function rememberSlots(uid, s) {
  let ch = false;
  st.patch.fixtures.forEach((f) => { if (f.uid === uid) { f.slots = s; st.patch.model_slots[`${f.model}|${f.mode || ""}`] = s; ch = true; } });
  if (ch) savePatch();
}
async function setAddress(uid, a) {
  if (!(a >= 1 && a <= 512)) return { ok: false, error: "Adresse muss 1–512 sein" };
  const r = await rdmSet(uid, PID.ADDRESS, Uint8Array.of(a >> 8, a & 255)); if (r.ok) await fetchBasic(uid); return r;
}
async function setPers(uid, p) { const r = await rdmSet(uid, PID.PERS, Uint8Array.of(p)); if (r.ok) { await sleep(300); await fetchBasic(uid); } return r; }
async function setLabel(uid, l) { const r = await rdmSet(uid, PID.LABEL, encLatin(l)); if (r.ok) { st.devices[uid].label = l.slice(0, 32); emit("device", devPublic(st.devices[uid])); } return r; }
async function identify(uid, on) { const r = await rdmSet(uid, PID.IDENTIFY, Uint8Array.of(on ? 1 : 0)); if (r.ok && st.devices[uid]) { st.devices[uid].identify = on; emit("device", devPublic(st.devices[uid])); } return r; }
function identifyAllOff() {
  new Set(Object.values(st.devices).map((d) => d.universe)).forEach((u) => rdmBroadcastSet(u, PID.IDENTIFY, Uint8Array.of(0)));
  Object.values(st.devices).forEach((d) => (d.identify = false)); emit("devices", devicesJson());
}

// ---------------------------------------------------------------- Schleifen
setInterval(sendPoll, 3000);
setInterval(() => {
  const now = Date.now();
  Object.keys(st.foreign).forEach((k) => { if (now - st.foreign[k].last > 30000) delete st.foreign[k]; });
  const gone = Object.keys(st.nodes).filter((ip) => now - st.nodes[ip].last_seen > 20000);
  gone.forEach((ip) => { log("warn", `Node ${ip} antwortet nicht mehr`); delete st.nodes[ip]; });
  if (gone.length) emit("nodes", nodesJson());
  emit("status", statusJson());
}, 2000);
