// ---------------------------------------------------------------- DMX-Ausgabe
const frames = {};
let lastIdx = null, lastSend = 0;
function tick() {
  const now = performance.now();
  const fx = st.effect ? st.effect.frames(now) : {};
  identSync();
  let layer = {};
  try { layer = PROG.tick(); } catch (e) { console.warn("Programmer", e); }
  Object.keys(layer).forEach((u) => st.active.add(+u));
  if (st.effect) {
    Object.keys(fx).forEach((u) => st.active.add(+u));
    if (st.effect.index !== lastIdx) { lastIdx = st.effect.index; emit("status", statusJson()); }
  }
  new Set([...st.active, ...Object.keys(st.universes).map(Number)]).forEach((u) => {
    const m = st.universes[u] || new Uint8Array(512), o = new Uint8Array(512);
    if (!st.blackout) {
      for (let i = 0; i < 512; i++) o[i] = Math.max(m[i], fx[u] ? fx[u][i] : 0);
      Object.entries(layer[u] || {}).forEach(([c, v]) => (o[c - 1] = v));
    }
    frames[u] = o;
  });
  const proto = st.settings.protocol || "artnet", art = proto !== "sacn", sacn = proto !== "artnet" && canSacn();
  if (st.output_on) {
    [...st.active].forEach((pa) => {
      const fr = frames[pa]; if (!fr) return;
      const seq = (st.seq[pa] = ((st.seq[pa] || 0) % 255) + 1);
      if (art) {
        const pkt = buildDmx(pa, seq, fr);
        let targets = nodesFor(pa).map((n) => n.ip);
        if (!targets.length || st.settings.always_broadcast_dmx) targets = targets.concat(broadcastTargets());
        [...new Set(targets)].forEach((ip) => udpSend(ip, pkt));
      }
      if (sacn) sacnSend(pa, seq, fr, false);
    });
  }
  if (sacnLive.size && (!st.output_on || !sacn)) sacnStop();
  else if (sacnLive.size) sacnStop((pa) => !st.active.has(pa));          // abgeschaltetes Universum loslassen
}
// sACN: Art-Net-Universum 0 = sACN-Universum 1 (so stimmen die Universen im Plan mit sACN überein)
const sacnLive = new Map();
function sacnTargets(u) { const t = String(st.settings.sacn_targets || "").split(/[\s,;]+/).filter((x) => /^\d+\.\d+\.\d+\.\d+$/.test(x)); return t.length ? t : [sacnMulticast(u)]; }
function sacnSend(pa, seq, fr, terminate) {
  const u = pa + (st.settings.sacn_offset ?? 1); if (u < 1 || u > 63999) return;
  const pkt = buildSacn(u, seq, fr, SACN_CID, st.settings.node_name || "RDM-Tool", st.settings.sacn_priority ?? 100, terminate);
  sacnTargets(u).forEach((ip) => udpSend(ip, pkt, SACN_PORT));
  if (terminate) sacnLive.delete(pa); else sacnLive.set(pa, fr);
}
// Ende der Ausgabe ansagen, damit die Empfänger sofort loslassen (statt 2,5 s zu warten)
function sacnStop(only) { [...sacnLive.entries()].filter(([pa]) => !only || only(pa)).forEach(([pa, fr]) => { for (let i = 0; i < 3; i++) sacnSend(pa, (st.seq[pa] = ((st.seq[pa] || 0) % 255) + 1), fr, true); }); if (!only) sacnLive.clear(); }
let tickTimer = null;
function startTick() { clearInterval(tickTimer); tickTimer = setInterval(tick, Math.round(1000 / Math.max(1, Math.min(44, st.settings.fps || 30)))); }

// ---------------------------------------------------------------- API-Router (gleiche Endpunkte wie das Pi-Tool)
async function handle(path, b, method, q) {
  b = b || {};
  if (path === "/api/state") return snapshot();
  if (path.startsWith("/api/simple/")) return simpleAPI(path.slice(12), b);
  if (path.startsWith("/api/profiles/")) return profAPI(path, b, q) || [404, { ok: false }];
  if (path === "/api/prog/state") return PROG.state();
  if (path.startsWith("/api/prog/")) return progAction(path.slice(10), b);
  if (path === "/api/check") return { ...runCheck(), busy: st.busy };
  if (path.startsWith("/api/check/")) return checkAction(path.slice(11), b);
  if (path === "/api/patch/import_mvr") return importMvr(b);
  if (path === "/api/poll") { sendPoll(); await sleep(1000); return { nodes: nodesJson() }; }
  if (path === "/api/settings") {
    Object.keys(b).forEach((k) => { if (k in DEFAULT_SETTINGS) st.settings[k] = b[k]; });
    saveSettings(); startTick(); return { ok: true, restart_needed: false, settings: st.settings };
  }
  if (path === "/api/output") { if ("on" in b) st.output_on = !!b.on; if ("blackout" in b) st.blackout = !!b.blackout; emit("status", statusJson()); return statusJson(); }
  if (path === "/api/dmx/set") {
    const u = +b.universe || 0, buf = (st.universes[u] ||= new Uint8Array(512));
    if (b.command != null) { const r = parseCmd(String(b.command)); if (r.error) return [400, { ok: false, error: r.error }]; r.ch.forEach((c) => (buf[c - 1] = r.v)); st.active.add(u); return { ok: true, count: r.ch.length, value: r.v }; }
    Object.entries(b.values || {}).forEach(([c, v]) => (buf[+c - 1] = +v)); st.active.add(u); return { ok: true };
  }
  if (path === "/api/dmx/clear") { (b.universe != null ? [b.universe] : Object.keys(st.universes)).forEach((u) => st.universes[u] && st.universes[u].fill(0)); return { ok: true }; }
  if (path === "/api/universe") { if (b.enabled === false) st.active.delete(+b.universe); else st.active.add(+b.universe); emit("status", statusJson()); return statusJson(); }
  if (path === "/api/effect") {
    const k = b.kind, lvl = b.level ?? 255;
    if (k === "stop") st.effect = null;
    else if (k === "chase" || k === "pulse") st.effect = new Chase({ ...b, level: lvl });
    else if (k === "walk") {
      const l = walkList(b); if (!l.length) return [400, { ok: false, error: "Keine passenden Fixtures im Patch" }];
      const c = String(b.color || "#ffffff").replace("#", ""), color = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) || 0);
      l.forEach((f) => { const src = PROG.get(f.id), fixed = src ? PROG.fixed(src, color, lvl) : null; if (fixed) f.fixed = fixed; });
      st.effect = new Walk(l, { ...b, level: lvl, color });
    } else if ((k === "step" || k === "goto") && st.effect instanceof Walk) {
      const w = st.effect;
      w.index = k === "step" ? (w.index + (+b.delta || 1) + w.list.length) % w.list.length : Math.max(0, Math.min(+b.index, w.list.length - 1));
      const cur = w.list[w.index];
      if (b.identify && cur?.uid) { for (const d of Object.values(st.devices)) if (d.identify && d.uid !== cur.uid) identify(d.uid, false); identify(cur.uid, true); }
    } else if (k !== "step" && k !== "goto") return [400, { ok: false, error: "Unbekannter Effekt" }];
    emit("status", statusJson()); return { ok: true, status: statusJson() };
  }
  if (path === "/api/rdm/discover") {
    if (st.busy) return [409, { ok: false, error: st.busy }];
    discover(b.node_ip || null, b.universe == null || b.universe === "" ? null : +b.universe, b.full !== false);
    return { ok: true, started: true };
  }
  if (path === "/api/rdm/details") return fetchDetails(b.uid);
  if (path === "/api/program") return program(b);
  if (path.startsWith("/api/rdm/")) {
    const a = path.slice(9), uid = b.uid;
    if (a === "identify") return identify(uid, b.on !== false);
    if (a === "identify_all_off") { identifyAllOff(); return { ok: true }; }
    if (a === "address") return setAddress(uid, +b.address);
    if (a === "personality") return setPers(uid, +b.personality);
    if (a === "label") return setLabel(uid, String(b.label || ""));
    if (a === "reset") return rdmSet(uid, PID.RESET, Uint8Array.of(b.cold ? 0xff : 0x01));
    if (a === "flag") { const pid = { pan_invert: PID.PAN_INVERT, tilt_invert: PID.TILT_INVERT, pan_tilt_swap: PID.PT_SWAP, display_invert: PID.DISPLAY_INVERT }[b.flag]; return rdmSet(uid, pid, Uint8Array.of(+b.value || 0)); }
    if (a === "refresh") { await fetchBasic(uid); return { ok: true }; }
    if (a === "forget") { delete st.devices[uid]; emit("devices", devicesJson()); return { ok: true }; }
    if (a === "auto_address") {
      let ad = +b.start || 1; const res = [];
      for (const u of b.uids) { const fp = st.devices[u]?.info?.footprint || 1;
        if (ad + fp - 1 > 512) { res.push({ uid: u, ok: false, error: "passt nicht mehr ins Universum" }); continue; }
        const r = await setAddress(u, ad); res.push({ uid: u, address: ad, ok: r.ok, error: r.error }); ad += fp + (+b.gap || 0); }
      return { ok: res.every((x) => x.ok), results: res };
    }
    if (a === "raw") {
      const pid = String(b.pid).toLowerCase().startsWith("0x") ? parseInt(b.pid, 16) : parseInt(b.pid, 10), hex = String(b.pd || "").replace(/\s/g, "");
      if (isNaN(pid) || hex.length % 2 || /[^0-9a-f]/i.test(hex)) return [400, { ok: false, error: "PID/PD ungültig (PD als Hex)" }];
      const pd = Uint8Array.from(hex.match(/../g) || [], (h) => parseInt(h, 16));
      const r = await rdmRequest(uid, b.cc === "set" ? CC.SET : CC.GET, pid, pd, { sub: +b.sub_device || 0 });
      if (r.ok) return { ok: true, pd_hex: [...r.pd].map(hex2).join(" "), pd_ascii: [...r.pd].map((c) => (c >= 32 && c < 127 ? String.fromCharCode(c) : ".")).join("") };
      return r;
    }
  }
  if (path === "/api/patch" && method === "GET") return patchJson();
  if (path === "/api/patch") { st.patch.fixtures = (b.fixtures || []).map(norm); if (b.model_presets) st.patch.model_presets = b.model_presets; savePatch(); return patchJson(); }
  if (path === "/api/patch/import") { try { return { ok: true, count: parseCsv(b.csv || "", +b.universe_offset || 0, b.replace !== false) }; } catch (e) { return [400, { ok: false, error: e.message }]; } }
  if (path === "/api/patch/from_rdm") {
    let n = 0;
    Object.values(st.devices).forEach((d) => { if (d.missing || !d.info?.start_address || st.patch.fixtures.some((f) => f.uid === d.uid)) return;
      if (b.universe != null && b.universe !== "" && d.universe !== +b.universe) return;
      st.patch.fixtures.push(norm({ name: d.label || d.model, universe: d.universe, address: d.info.start_address, footprint: d.info.footprint, model: d.model, mode: d.info.personality, uid: d.uid })); n++; });
    savePatch(); return { ok: true, count: n };
  }
  if (path === "/api/patch/validate") return validate();
  if (path === "/api/patch/apply") {
    const res = [];
    for (const fx of b.fixes || []) {
      let r;
      if (fx.action === "set_address") r = await setAddress(fx.uid, +fx.address);
      else if (fx.action === "set_personality") r = await setPers(fx.uid, +fx.personality);
      else if (fx.action === "set_mode") { const t = resolveMode(fx.mode, await personalities(fx.uid)); r = t ? await setPers(fx.uid, t) : { ok: false, error: `Modus „${fx.mode}“ an der Lampe nicht gefunden` }; }
      else if (fx.action === "link") { const f = st.patch.fixtures.find((x) => x.id === +fx.fixture_id); if (f) f.uid = fx.uid; r = { ok: !!f }; }
      else r = { ok: false, error: "unbekannte Aktion" };
      res.push({ ...fx, ok: r.ok, error: r.error });
    }
    savePatch(); return { results: res, validation: validate() };
  }
  return [404, { ok: false, error: path + " gibt es in der App nicht" }];
}
function parseCmd(cmd) {
  if (!cmd.includes("@")) return { error: "Format: Kanäle @ Wert, z. B. 1-24@255 oder 1+5+9@50%" };
  let [l, r] = cmd.split("@"); r = r.trim().toLowerCase(); l = l.trim().toLowerCase();
  const v = ["full", "ff", "voll", "fl"].includes(r) ? 255 : ["out", "aus"].includes(r) ? 0 : r.endsWith("%") ? Math.round(Math.min(100, parseFloat(r.replace(",", "."))) * 2.55) : Math.min(255, Math.max(0, parseInt(r, 10) || 0));
  if (["alle", "all", "*", ""].includes(l)) return { ch: Array.from({ length: 512 }, (_, i) => i + 1), v };
  const ch = [];
  l.replace(/\s*(thru|bis|>|-)\s*/g, "-").split(/[+,\s]+/).forEach((p) => { if (!p) return; const [a, b] = p.split("-").map(Number); if (b) for (let i = Math.min(a, b); i <= Math.max(a, b); i++) ch.push(i); else ch.push(a); });
  const ok = ch.filter((c) => c >= 1 && c <= 512);
  return ok.length ? { ch: ok, v } : { error: "Keine gültigen Kanäle (1–512)" };
}

// ---------------------------------------------------------------- Ersatz für fetch/WebSocket der Oberfläche
window.fetch = async (url, opt = {}) => {
  const u = typeof url === "string" ? url : url.url;
  if (!u.startsWith("/api/")) return realFetch(url, opt);
  const [p, qs] = u.split("?"), body = opt.body ? JSON.parse(opt.body) : undefined;
  if (p === "/api/patch/export.csv") return new Response(exportCsv(), { headers: { "content-type": "text/csv" } });
  let res, status = 200;
  try { res = await handle(p, body, opt.method || "GET", new URLSearchParams(qs || "")); } catch (e) { console.error(e); res = [500, { ok: false, error: String(e.message || e) }]; }
  if (Array.isArray(res)) [status, res] = res;
  return new Response(JSON.stringify(res), { status, headers: { "content-type": "application/json" } });
};
class AppSocket {
  constructor() {
    this.readyState = 0; this.watch = null; this.fw = null;
    setTimeout(() => { this.readyState = 1; sockets.add(this); this.onopen && this.onopen(); this._recv(JSON.stringify({ type: "snapshot", data: snapshot() })); }, 50);
    this.timer = setInterval(() => {
      if (this.watch != null) { const u = this.watch, fr = frames[u] || new Uint8Array(512);
        this._recv(JSON.stringify({ type: "frame", data: { universe: u, values: [...fr], manual: [...(st.universes[u] || new Uint8Array(512))], sending: st.output_on && st.active.has(u) } })); }
      if (this.fw) { const f = st.foreign[this.fw[0] + "|" + this.fw[1]]; if (f) this._recv(JSON.stringify({ type: "foreign_frame", data: { ip: f.ip, universe: f.universe, values: [...f.frame] } })); }
    }, 120);
  }
  _recv(m) { this.onmessage && this.onmessage({ data: m }); }
  send(m) {
    const o = JSON.parse(m);
    if ("watch" in o) this.watch = o.watch;
    if ("watch_foreign" in o) this.fw = o.watch_foreign;
    if (o.set) { const u = +o.set.universe, b = (st.universes[u] ||= new Uint8Array(512)); Object.entries(o.set.values).forEach(([c, v]) => (b[+c - 1] = +v)); st.active.add(u); }
  }
  close() { clearInterval(this.timer); sockets.delete(this); }
}
window.WebSocket = AppSocket;

// ---------------------------------------------------------------- Dateien speichern (Export, Prüfprotokoll)
function saveText(name, text) {
  if (NET && NET.saveFile) {
    const r = NET.saveFile(name, text);
    setTimeout(() => window.toast && window.toast(r === "ok" ? `Gespeichert: Downloads/RDM-Tool/${name}` : r, r !== "ok"), 30);
  } else { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; HTMLAnchorElement.prototype.__click.call(a); }
}
HTMLAnchorElement.prototype.__click = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  if (this.download && this.href.startsWith("blob:")) { realFetch(this.href).then((r) => r.text()).then((t) => saveText(this.download, t)); return; }
  return this.__click();
};
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[href='/api/patch/export.csv']");
  if (!a) return;
  e.preventDefault();
  saveText(`patch-${new Date().toLocaleDateString("de-DE").replace(/\./g, "-")}.csv`, exportCsv());
}, true);

// ---------------------------------------------------------------- Start
(async () => {
  PROG.reset();
  if (NET) { const r = NET.open(); if (r !== "ok") log("error", "UDP-Port 6454 nicht verfügbar: " + r); }
  startTick();
  sendPoll();
  await loadLibrary();
  emit("status", statusJson());
  log("info", `App gestartet${NET ? " – Version " + NET.version() : " (Browser-Modus)"}. Lampen-Bibliothek: ${libStats().count} Profile.`);
})();
