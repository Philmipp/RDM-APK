/* Engine aus web/src – generiert, nicht direkt bearbeiten */
(() => {
"use strict";
"use strict";
/* RDM-Tool – App-Engine. Ersetzt das Python-Backend des Pi-Tools:
   fetch("/api/...") und WebSocket werden hier im Browser beantwortet, Art-Net/RDM läuft über
   die native UDP-Brücke (window.NativeUdp) der Android-App. */
const NET = window.NativeUdp || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));
const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, "0");
const realFetch = window.fetch.bind(window);

// ---------------------------------------------------------------- Brücke & Speicher
const B64 = {
  enc(u8) { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); },
  dec(b) { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; },
};
function udpSend(ip, u8, port) {
  if (NET) { if (port && port !== 6454) { if (NET.sendTo) NET.sendTo(ip, port, B64.enc(u8)); } else NET.send(ip, B64.enc(u8)); }
  else if (window.__devSend) window.__devSend(ip, u8, port); // Entwicklung im Browser über Relay
}
const canSacn = () => !NET || !!NET.sendTo;
let _ni = {}, _niT = 0;
function netInfo() {
  if (Date.now() - _niT < 1000) return _ni;
  try { _ni = NET ? JSON.parse(NET.netInfo()) : (window.__devNet ? window.__devNet() : {}); } catch (e) { _ni = {}; }
  _niT = Date.now(); return _ni;
}
const STORE = {
  get(k) {
    try {
      const t = NET && NET.readData ? NET.readData(k) : localStorage.getItem("rdm." + k);
      return t ? JSON.parse(t) : null;
    } catch (e) { return null; }
  },
  set(k, v) {
    try {
      const t = JSON.stringify(v);
      if (NET && NET.writeData) NET.writeData(k, t); else localStorage.setItem("rdm." + k, t);
    } catch (e) { console.warn("Speichern fehlgeschlagen", k, e); }
  },
};
const debouncers = {};
function later(key, fn, ms = 600) { clearTimeout(debouncers[key]); debouncers[key] = setTimeout(fn, ms); }

// ---------------------------------------------------------------- Art-Net
const AN_ID = [65, 114, 116, 45, 78, 101, 116, 0];
const OP = { POLL: 0x2000, REPLY: 0x2100, DMX: 0x5000, TODREQ: 0x8000, TODDATA: 0x8100, TODCTRL: 0x8200, RDM: 0x8300 };
function anHdr(op, size) { const b = new Uint8Array(size); b.set(AN_ID); b[8] = op & 255; b[9] = op >> 8; b[11] = 14; return b; }
const splitPA = (pa) => [(pa >> 8) & 0x7f, pa & 0xff];
const joinPA = (net, sub) => ((net & 0x7f) << 8) | (sub & 0xff);
function anOpcode(d) {
  if (d.length < 10) return null;
  for (let i = 0; i < 8; i++) if (d[i] !== AN_ID[i]) return null;
  return d[8] | (d[9] << 8);
}
function buildPoll() { const b = anHdr(OP.POLL, 14); b[12] = 0x02; b[13] = 0x10; return b; }
function buildDmx(pa, seq, data) {
  const [net, sub] = splitPA(pa), b = anHdr(OP.DMX, 18 + 512);
  b[12] = seq & 255; b[14] = sub; b[15] = net; b[16] = 2; b[17] = 0; b.set(data.subarray(0, 512), 18); return b;
}
// sACN (E1.31): ein Universum als Datenpaket, UDP 5568, Multicast 239.255.<hi>.<lo>
const SACN_PORT = 5568;
function buildSacn(universe, seq, data, cid, name, priority, terminate) {
  const b = new Uint8Array(638), w16 = (o, v) => { b[o] = (v >> 8) & 255; b[o + 1] = v & 255; };
  w16(0, 0x0010); w16(2, 0); b.set([0x41, 0x53, 0x43, 0x2d, 0x45, 0x31, 0x2e, 0x31, 0x37, 0, 0, 0], 4);
  w16(16, 0x7000 | (638 - 16)); b[21] = 4; b.set(cid, 22);                       // Root: Vektor 4, Absender-Kennung
  w16(38, 0x7000 | (638 - 38)); b[43] = 2;                                         // Framing: Vektor 2
  const nm = new TextEncoder().encode(name).subarray(0, 63); b.set(nm, 44);
  b[108] = Math.max(0, Math.min(200, priority | 0)); w16(109, 0); b[111] = seq & 255; b[112] = terminate ? 0x40 : 0; w16(113, universe);
  w16(115, 0x7000 | (638 - 115)); b[117] = 2; b[118] = 0xa1; w16(119, 0); w16(121, 1); w16(123, 513); b[125] = 0;   // DMP, Startcode 0
  b.set(data.subarray(0, 512), 126);
  return b;
}
const sacnMulticast = (u) => `239.255.${(u >> 8) & 255}.${u & 255}`;
function buildTodRequest(pa) { const [net, sub] = splitPA(pa), b = anHdr(OP.TODREQ, 56); b[21] = net; b[22] = 0; b[23] = 1; b[24] = sub; return b; }
function buildTodControl(pa, cmd = 1) { const [net, sub] = splitPA(pa), b = anHdr(OP.TODCTRL, 24); b[21] = net; b[22] = cmd; b[23] = sub; return b; }
function buildArtRdm(pa, rdm) { const [net, sub] = splitPA(pa), b = anHdr(OP.RDM, 24 + rdm.length); b[12] = 1; b[21] = net; b[23] = sub; b.set(rdm, 24); return b; }
function buildPollReply(ip, short, long) {
  const b = anHdr(OP.REPLY, 239); b[10] = 0; b[11] = 0;
  (ip || "0.0.0.0").split(".").forEach((x, i) => (b[10 + i] = +x || 0));
  b[14] = 0x36; b[15] = 0x19; b[16] = 1; b[24] = 0xF0; b[25] = 0x7F;
  const enc = (s, n) => [...s].slice(0, n).map((c) => c.charCodeAt(0) & 0x7f);
  b.set(enc(short, 17), 26); b.set(enc(long, 63), 44); b[200] = 1; b[212] = 0x08; return b;
}
const cstr = (u8) => { let s = ""; for (const c of u8) { if (!c) break; s += String.fromCharCode(c); } return s.trim(); };
function parsePollReply(d) {
  if (d.length < 207) return null;
  const net = d[18] & 0x7f, sub = d[19] & 0x0f, nports = Math.min(d[173], 4), outs = [];
  for (let i = 0; i < nports; i++) outs.push(d[174 + i] & 0x80 ? (net << 8) | (sub << 4) | (d[190 + i] & 0x0f) : -1);
  return { ip: [...d.subarray(10, 14)].join("."), short_name: cstr(d.subarray(26, 44)), long_name: cstr(d.subarray(44, 108)),
    report: cstr(d.subarray(108, 172)), esta: d[24] | (d[25] << 8), firmware: (d[16] << 8) | d[17], status1: d[23],
    mac: [...d.subarray(201, 207)].map((x) => x.toString(16).padStart(2, "0")).join(":"), bind: d.length > 211 ? d[211] : 0,
    style: d[200], outs };
}
function parseTodData(d) {
  if (d.length < 28) return null;
  const n = d[27], uids = [];
  for (let i = 0; i < n && 34 + i * 6 <= d.length; i++) uids.push(d.slice(28 + i * 6, 34 + i * 6));
  return { pa: joinPA(d[21], d[23]), total: (d[24] << 8) | d[25], block: d[26], uids };
}

// ---------------------------------------------------------------- RDM (E1.20)
const CC = { GET: 0x20, GET_R: 0x21, SET: 0x30, SET_R: 0x31 };
const RESP = { ACK: 0, TIMER: 1, NACK: 2, OVERFLOW: 3 };
const PID = { QUEUED: 0x0020, STATUS: 0x0030, SUPPORTED: 0x0050, DEVICE_INFO: 0x0060, MODEL: 0x0080, MANUF: 0x0081, LABEL: 0x0082,
  SOFTWARE: 0x00C0, PERS: 0x00E0, PERS_DESC: 0x00E1, ADDRESS: 0x00F0, SLOT_INFO: 0x0120, SLOT_DESC: 0x0121, SENSOR_DEF: 0x0200,
  SENSOR_VAL: 0x0201, DEVICE_HOURS: 0x0400, LAMP_HOURS: 0x0401, LAMP_STRIKES: 0x0402, LAMP_STATE: 0x0403, POWER_CYCLES: 0x0405,
  DISPLAY_INVERT: 0x0500, PAN_INVERT: 0x0600, TILT_INVERT: 0x0601, PT_SWAP: 0x0602, IDENTIFY: 0x1000, RESET: 0x1001 };
const PID_NAMES = Object.fromEntries(Object.entries({ QUEUED_MESSAGE: 0x0020, STATUS_MESSAGES: 0x0030, SUPPORTED_PARAMETERS: 0x0050,
  PARAMETER_DESCRIPTION: 0x0051, DEVICE_INFO: 0x0060, PRODUCT_DETAIL_ID_LIST: 0x0070, DEVICE_MODEL_DESCRIPTION: 0x0080,
  MANUFACTURER_LABEL: 0x0081, DEVICE_LABEL: 0x0082, FACTORY_DEFAULTS: 0x0090, LANGUAGE: 0x00B0, SOFTWARE_VERSION_LABEL: 0x00C0,
  DMX_PERSONALITY: 0x00E0, DMX_PERSONALITY_DESCRIPTION: 0x00E1, DMX_START_ADDRESS: 0x00F0, SLOT_INFO: 0x0120, SLOT_DESCRIPTION: 0x0121,
  DEFAULT_SLOT_VALUE: 0x0122, SENSOR_DEFINITION: 0x0200, SENSOR_VALUE: 0x0201, DEVICE_HOURS: 0x0400, LAMP_HOURS: 0x0401,
  LAMP_STRIKES: 0x0402, LAMP_STATE: 0x0403, LAMP_ON_MODE: 0x0404, DEVICE_POWER_CYCLES: 0x0405, DISPLAY_INVERT: 0x0500,
  DISPLAY_LEVEL: 0x0501, PAN_INVERT: 0x0600, TILT_INVERT: 0x0601, PAN_TILT_SWAP: 0x0602, REAL_TIME_CLOCK: 0x0603,
  IDENTIFY_DEVICE: 0x1000, RESET_DEVICE: 0x1001, POWER_STATE: 0x1010, PERFORM_SELFTEST: 0x1020 }).map(([k, v]) => [v, k]));
const NACK = { 0: "Unbekannter Parameter (UNKNOWN_PID)", 1: "Formatfehler", 2: "Hardwarefehler", 3: "Proxy hat abgelehnt", 4: "Schreibgeschützt",
  5: "Befehl nicht unterstützt (GET/SET)", 6: "Wert außerhalb des Bereichs", 7: "Puffer voll", 8: "Paketgröße nicht unterstützt",
  9: "Sub-Device außerhalb des Bereichs", 10: "Proxy-Puffer voll" };
const CATEGORIES = { 0x0000: "Nicht deklariert", 0x0100: "Scheinwerfer", 0x0101: "Scheinwerfer (fest)", 0x0102: "Moving Head", 0x0103: "Scanner (Spiegel)",
  0x0200: "Zubehör", 0x0201: "Farbwechsler", 0x0300: "Projektor", 0x0400: "Atmosphäre", 0x0401: "Nebel/Haze", 0x0500: "Dimmer", 0x0506: "Dimmer DC LED",
  0x0600: "Power/Relais", 0x0700: "Bühnentechnik", 0x0800: "Daten", 0x0801: "Datenverteilung (Splitter/Node)", 0x0802: "Datenkonverter",
  0x0900: "AV", 0x0A00: "Monitor", 0x7000: "Steuerung", 0x7100: "Testgerät", 0x7FFF: "Sonstiges" };
const SENSOR_UNITS = { 0: "", 1: "°C", 2: "V DC", 3: "V AC (Spitze)", 4: "V AC", 5: "A DC", 6: "A AC (Spitze)", 7: "A AC", 8: "Hz", 9: "Ω", 10: "W",
  11: "kg", 12: "m", 21: "s", 22: "°", 24: "cd", 25: "lm", 26: "lx", 28: "Byte" };
const SENSOR_EXP = { 0: 0, 1: -1, 2: -2, 3: -3, 4: -6, 5: -9, 0x11: 1, 0x12: 2, 0x13: 3, 0x14: 6 };
const LAMP_STATES = { 0: "Aus", 1: "An", 2: "Zündet", 3: "Standby", 4: "Nicht vorhanden", 0x7f: "Fehler" };
const SLOT_LABELS = { 0x0001: "Intensity", 0x0002: "Intensity Master", 0x0101: "Pan", 0x0102: "Tilt", 0x0201: "Farbrad", 0x0202: "Cyan",
  0x0203: "Yellow", 0x0204: "Magenta", 0x0205: "Rot", 0x0206: "Grün", 0x0207: "Blau", 0x0208: "Farbkorrektur", 0x0211: "Amber",
  0x0212: "Weiß", 0x0213: "Warmweiß", 0x0214: "Kaltweiß", 0x0215: "UV", 0x0216: "Hue", 0x0217: "Sättigung", 0x0301: "Gobo (statisch)",
  0x0302: "Gobo (rotierend)", 0x0303: "Prisma", 0x0304: "Effektrad", 0x0401: "Iris", 0x0402: "Fokus/Edge", 0x0403: "Frost",
  0x0404: "Strobe/Shutter", 0x0405: "Zoom", 0x0406: "Blendenschieber", 0x0501: "Lampensteuerung", 0x0502: "Gerätesteuerung",
  0x0503: "Geschwindigkeit", 0x0504: "Makro", 0x0506: "Lüfter", 0xFFFF: "Undefiniert" };
const SLOT_ROLE = { 0x0001: "intensity", 0x0002: "intensity", 0x0101: "pan", 0x0102: "tilt", 0x0205: "red", 0x0206: "green", 0x0207: "blue",
  0x0212: "white", 0x0213: "white", 0x0214: "white", 0x0211: "amber", 0x0215: "uv", 0x0202: "cyan", 0x0203: "yellow", 0x0204: "magenta", 0x0404: "strobe" };
const uidStr = (u) => hex2(u[0]) + hex2(u[1]) + ":" + hex2(u[2]) + hex2(u[3]) + hex2(u[4]) + hex2(u[5]);
const uidBytes = (s) => { const h = s.replace(/[: ]/g, ""); const u = new Uint8Array(6); for (let i = 0; i < 6; i++) u[i] = parseInt(h.substr(i * 2, 2), 16); return u; };
function rdmBuild(dest, src, tn, cc, pid, pd = new Uint8Array(0), sub = 0) {
  const len = 24 + pd.length, b = new Uint8Array(len + 2);
  b[0] = 0xCC; b[1] = 1; b[2] = len; b.set(dest, 3); b.set(src, 9); b[15] = tn & 255; b[16] = 1; b[17] = 0;
  b[18] = sub >> 8; b[19] = sub & 255; b[20] = cc; b[21] = pid >> 8; b[22] = pid & 255; b[23] = pd.length; b.set(pd, 24);
  let s = 0; for (let i = 0; i < len; i++) s += b[i];
  b[len] = (s >> 8) & 255; b[len + 1] = s & 255; return b;
}
function rdmParse(d) {
  if (!d || !d.length) return null;
  if (d[0] === 0xCC) d = d.subarray(1);
  if (d.length < 23 || d[0] !== 1) return null;
  const bodyLen = d[1] - 1;
  if (bodyLen < 23 || d.length < bodyLen) return null;
  const pdl = d[22], pd = d.slice(23, 23 + pdl);
  let ck = true;
  if (d.length >= bodyLen + 2) { let s = 0xCC; for (let i = 0; i < bodyLen; i++) s += d[i]; ck = (s & 0xffff) === ((d[bodyLen] << 8) | d[bodyLen + 1]); }
  return { dest: d.slice(2, 8), src: d.slice(8, 14), tn: d[14], resp: d[15], sub: (d[17] << 8) | d[18], cc: d[19], pid: (d[20] << 8) | d[21], pd, ck };
}
const u16 = (d, o) => (d[o] << 8) | d[o + 1];
const s16 = (d, o) => { const v = u16(d, o); return v & 0x8000 ? v - 0x10000 : v; };
const u32 = (d, o) => ((d[o] << 24) >>> 0) + (d[o + 1] << 16) + (d[o + 2] << 8) + d[o + 3];
const asciiPd = (pd) => cstr(pd);
const encLatin = (s) => Uint8Array.from([...s].slice(0, 32).map((c) => c.charCodeAt(0) & 0xff));
function decDeviceInfo(pd) {
  if (pd.length < 19) throw new Error("DEVICE_INFO zu kurz");
  const cat = u16(pd, 4), start = u16(pd, 14);
  return { rdm_protocol: `${pd[0]}.${pd[1]}`, model_id: u16(pd, 2), category: cat, category_name: CATEGORIES[cat] || CATEGORIES[cat & 0xff00] || "0x" + cat.toString(16),
    software_version_id: u32(pd, 6), footprint: u16(pd, 10), personality: pd[12], personality_count: pd[13],
    start_address: start === 0xffff ? null : start, sub_devices: u16(pd, 16), sensor_count: pd[18] };
}
const decPersDesc = (pd) => ({ personality: pd[0], footprint: u16(pd, 1), description: asciiPd(pd.subarray(3)) });
function decSlotInfo(pd) {
  const out = [];
  for (let i = 0; i + 4 < pd.length; i += 5) {
    const off = u16(pd, i), typ = pd[i + 2], label = u16(pd, i + 3);
    out.push({ offset: off, type: typ, label_id: label, label: typ === 0 ? (SLOT_LABELS[label] || "0x" + label.toString(16)) : `Fine/Sekundär zu Kanal ${label + 1}` });
  }
  return out;
}
const decSensorDef = (pd) => ({ sensor: pd[0], type: pd[1], unit: pd[2], unit_name: SENSOR_UNITS[pd[2]] || "", prefix: pd[3],
  range: [s16(pd, 4), s16(pd, 6)], normal: [s16(pd, 8), s16(pd, 10)], recorded_support: pd[12], description: asciiPd(pd.subarray(13)) });
const decSensorVal = (pd) => ({ sensor: pd[0], value: s16(pd, 1), lowest: s16(pd, 3), highest: s16(pd, 5) });
const scaleSensor = (v, p) => +(v * 10 ** (SENSOR_EXP[p] || 0)).toFixed(3);
function decPidList(pd) { const o = []; for (let i = 0; i + 1 < pd.length; i += 2) o.push(u16(pd, i)); return o; }
function decStatus(pd) {
  const T = { 0: "Keine", 1: "Letzte", 2: "Hinweis", 3: "Warnung", 4: "Fehler" }, o = [];
  for (let i = 0; i + 8 < pd.length; i += 9) o.push({ sub_device: u16(pd, i), type: T[pd[i + 2]] || pd[i + 2], status_id: u16(pd, i + 3), data: [s16(pd, i + 5), s16(pd, i + 7)] });
  return o;
}
function slotsMap(slots) { const o = {}; slots.forEach((s) => { if (s.type === 0 && SLOT_ROLE[s.label_id]) (o[SLOT_ROLE[s.label_id]] ||= []).push(s.offset + 1); }); return o; }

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


// ---------------------------------------------------------------- ZIP (für GDTF und MVR)
async function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = u8.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("keine ZIP-Datei");
  const n = dv.getUint16(e + 10, true), files = {};
  let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    files[name] = { method, data: u8.subarray(start, start + csize) };
  }
  const lower = {}; Object.keys(files).forEach((k) => (lower[k.toLowerCase()] = k));
  return {
    names: Object.keys(files),
    find: (name) => lower[String(name).toLowerCase()],
    async read(name) {
      const f = files[name] || files[lower[String(name).toLowerCase()]];
      if (!f) throw new Error(name + " fehlt im ZIP");
      if (f.method === 0) return f.data;
      if (f.method === 8) return new Uint8Array(await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      throw new Error("ZIP-Kompression " + f.method + " wird nicht unterstützt");
    },
    async text(name) { return new TextDecoder().decode(await this.read(name)); },
  };
}
const kids = (el, tag) => (el ? [...el.children].filter((c) => c.tagName === tag) : []);
const kid = (el, tag) => kids(el, tag)[0] || null;
const path = (el, ...tags) => tags.reduce((acc, t) => acc.flatMap((x) => kids(x, t)), [el]);

// ---------------------------------------------------------------- GDTF
const GDTF_ATTR = [
  [/^NoFeature$/, "none", "NoFunction"], [/^Dimmer\d*$/, "intensity", "Intensity"], [/^Pan$/, "pan", "Pan"], [/^Tilt$/, "tilt", "Tilt"],
  [/^(Pan|Tilt)Rotate/, "effect", "Effect"], [/^ColorAdd_R$/, "red", "ColorIntensity"], [/^ColorAdd_G$/, "green", "ColorIntensity"],
  [/^ColorAdd_B$/, "blue", "ColorIntensity"], [/^ColorAdd_(W|WW|CW)$/, "white", "ColorIntensity"], [/^ColorAdd_(A|RY)$/, "amber", "ColorIntensity"],
  [/^ColorAdd_UV$/, "uv", "ColorIntensity"], [/^ColorAdd_GY$/, "lime", "ColorIntensity"], [/^ColorAdd_C$/, "cyan", "ColorIntensity"],
  [/^ColorAdd_M$/, "magenta", "ColorIntensity"], [/^ColorAdd_Y$/, "yellow", "ColorIntensity"], [/^ColorSub_C$/, "cyan", "ColorIntensity"],
  [/^ColorSub_M$/, "magenta", "ColorIntensity"], [/^ColorSub_Y$/, "yellow", "ColorIntensity"], [/^Color\d$/, "color_wheel", "WheelSlot"],
  [/^Color\d(WheelSpin|WheelIndex|WheelAudio|Spin)/, "color_wheel", "WheelRotation"], [/^(CTO|CTC|CTB)/, "cto", "ColorTemperature"],
  [/^ColorMacro|^ColorMixMSpeed/, "color_macro", "ColorPreset"], [/^Gobo\d$/, "gobo", "WheelSlot"],
  [/^Gobo\d(SelectShake|SelectSpin|SelectEffects)/, "gobo", "WheelShake"], [/^Gobo\d(Pos|WheelSpin|WheelIndex|PosRotate|PosShake)/, "gobo_rot", "WheelRotation"],
  [/^AnimationWheel/, "effect", "Effect"], [/^Prism\d$/, "prism", "Prism"], [/^Prism\dPos/, "prism_rot", "PrismRotation"], [/^Zoom/, "zoom", "Zoom"],
  [/^Focus\d*($|Adjust|Distance)/, "focus", "Focus"], [/^Iris/, "iris", "Iris"], [/^Frost\d*/, "frost", "Frost"],
  [/^Shutter\d$/, "shutter", "ShutterStrobe"], [/^Shutter\dStrobe/, "shutter", "ShutterStrobe"],
  [/^StrobeFrequency|^StrobeDuration|^StrobeModeShutter/, "shutter", "StrobeSpeed"], [/^Blade|^Shaper/, "blade", "BladeInsertion"],
  [/^PositionMSpeed|^PanTiltMode|^PositionEffectRate|^MSpeed/, "pt_speed", "PanTiltSpeed"],
  [/Reset|^Control\d*|LampControl|^Lamp|^Fans|^Display|^Function|^DimmerCurve|^BlackoutMode|^PanTiltBlackout|Mode$/, "control", "Maintenance"],
  [/^Effects|^Fixture/, "effect", "Effect"],
];
function gdtfVal(s) { if (!s || s.toLowerCase() === "none") return null; const [v, b] = s.split("/"); return +v / 256 ** ((+b || 1) - 1); }
function cieHex(s) {
  try {
    const [x, y] = s.split(",").map(Number); if (!(y > 0)) return null;
    const X = x / y, Z = (1 - x - y) / y;
    let r = 3.2406 * X - 1.5372 - 0.4986 * Z, g = -0.9689 * X + 1.8758 + 0.0415 * Z, b = 0.0557 * X - 0.204 + 1.057 * Z;
    const m = Math.max(r, g, b, 1e-6);
    return "#" + [r, g, b].map((c) => Math.round(255 * Math.max(0, c / m) ** (1 / 2.2)).toString(16).padStart(2, "0")).join("");
  } catch (e) { return null; }
}
function shutterKind(fattr, setName, funcName) {
  if (/Strobe$/.test(fattr)) return "Strobe";
  if (fattr.includes("Strobe")) return "Pulse";
  for (const t of [setName.toLowerCase(), funcName.toLowerCase()]) {
    if (t.includes("open") || / on$/.test(t) || t === "on") return "Open";
    if (t.includes("clos") || / off$/.test(t) || t.includes("blackout")) return "Closed";
  }
  return null;
}
const mapAttr = (a) => { for (const [rx, at, ty] of GDTF_ATTR) if (rx.test(a)) return [at, ty]; return ["other", "Generic"]; };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
async function parseGdtf(u8) {
  const z = await unzip(u8);
  const doc = new DOMParser().parseFromString(await z.text("description.xml"), "application/xml");
  const ft = doc.getElementsByTagName("FixtureType")[0];
  if (!ft) throw new Error("keine FixtureType in der GDTF-Datei");
  const wheels = {};
  path(ft, "Wheels", "Wheel").forEach((w) => {
    const gw = /gobo|animation/i.test(w.getAttribute("Name") || "");
    wheels[w.getAttribute("Name") || ""] = kids(w, "Slot").map((s) => { const nm = s.getAttribute("Name") || "", open = /^(open|offen)$/i.test(nm);
      return { type: open ? "Open" : s.getAttribute("MediaFileName") || gw ? "Gobo" : "Color", name: nm, color: open || /^white$/i.test(nm) ? "#ffffff" : cieHex(s.getAttribute("Color") || "") }; });
  });
  const refs = {};
  [...ft.getElementsByTagName("GeometryReference")].forEach((gr) => { const br = kid(gr, "Break"); (refs[gr.getAttribute("Geometry") || ""] ||= []).push(br ? +(br.getAttribute("DMXOffset") || 1) : 1); });
  const modes = path(ft, "DMXModes", "DMXMode").map((m) => {
    const chans = {};
    path(m, "DMXChannels", "DMXChannel").forEach((dc) => {
      const offs = dc.getAttribute("Offset") || "";
      if (!offs || offs.toLowerCase() === "none") return;
      const olist = offs.split(",").map(Number), geo = dc.getAttribute("Geometry") || "", bases = refs[geo] ? refs[geo].map((o) => o - 1) : [0];
      const lc = kid(dc, "LogicalChannel"); if (!lc) return;
      const an = lc.getAttribute("Attribute") || "", [attr, typ] = mapAttr(an), nb = olist.length, funcs = kids(lc, "ChannelFunction"), caps = [];
      funcs.forEach((cf, i) => {
        const lo = gdtfVal(cf.getAttribute("DMXFrom")) || 0, hi = i + 1 < funcs.length ? gdtfVal(funcs[i + 1].getAttribute("DMXFrom")) - 1 / 256 ** (nb - 1) : 255;
        const fattr = cf.getAttribute("Attribute") || an, ftyp = mapAttr(fattr)[1] === "Generic" ? typ : mapAttr(fattr)[1], wheel = cf.getAttribute("Wheel"), sets = kids(cf, "ChannelSet");
        if (sets.length) sets.forEach((cs, j) => {
          const slo = gdtfVal(cs.getAttribute("DMXFrom")); if (slo == null) return;
          const nxt = sets.slice(j + 1).map((s) => gdtfVal(s.getAttribute("DMXFrom"))).find((v) => v != null);
          const shi = nxt != null ? nxt - 1 / 256 ** (nb - 1) : hi, nm = cs.getAttribute("Name") || "";
          let extra = null;
          if (ftyp === "ShutterStrobe") extra = shutterKind(fattr, nm, cf.getAttribute("Name") || "");
          else if (ftyp === "WheelSlot" && wheel) extra = [wheel, +(cs.getAttribute("WheelSlotIndex") || 0)];
          caps.push([+slo.toFixed(3), +shi.toFixed(3), ftyp, nm || cf.getAttribute("Name") || "", extra]);
        });
        else caps.push([+lo.toFixed(3), +hi.toFixed(3), ftyp, cf.getAttribute("Name") || fattr, ftyp === "ShutterStrobe" ? shutterKind(fattr, "", cf.getAttribute("Name") || "") : null]);
      });
      let dv = gdtfVal(dc.getAttribute("Default"));
      const init = (dc.getAttribute("InitialFunction") || "").split(".").pop();
      if (dv == null && funcs.length) { const f0 = funcs.find((cf) => init && cf.getAttribute("Name") === init) || funcs[0]; dv = gdtfVal(f0.getAttribute("Default")); }
      const hv = gdtfVal(dc.getAttribute("Highlight"));
      bases.forEach((base, bi) => olist.forEach((o, lvl) => {
        chans[base + o] = { n: an + (bases.length > 1 ? " " + (bi + 1) : "") + (lvl ? " fine" : ""), a: attr, f: lvl, g: `${geo}:${bi}:${an}`, dv, hv, caps };
      }));
    });
    const fp = Math.max(0, ...Object.keys(chans).map(Number));
    return { name: m.getAttribute("Name") || "", short: "", fp, ch: Array.from({ length: fp }, (_, i) => chans[i + 1] || null) };
  });
  const man = ft.getAttribute("Manufacturer") || "";
  return { id: "gdtf/" + slug(man + "-" + (ft.getAttribute("Name") || "")), source: "GDTF", manufacturer: man,
    model: ft.getAttribute("LongName") || ft.getAttribute("Name") || "", categories: [], rdm: { esta: null, model_id: null }, wheels, modes };
}

// ---------------------------------------------------------------- MVR
function mvrMatrix(txt) {
  if (!txt) return [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0]];
  const g = [...txt.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].split(",").map(Number));
  return g.length === 4 ? [[g[0], g[1], g[2]], g[3]] : [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0]];
}
function mvrCompose([[pu, pv, pw], po], [[cu, cv, cw], co]) {
  const tr = (v) => [0, 1, 2].map((i) => v[0] * pu[i] + v[1] * pv[i] + v[2] * pw[i]);
  const o = tr(co); return [[tr(cu), tr(cv), tr(cw)], [o[0] + po[0], o[1] + po[1], o[2] + po[2]]];
}
async function parseMvr(u8, uoff = -1) {
  const z = await unzip(u8);
  const doc = new DOMParser().parseFromString(await z.text(z.find("GeneralSceneDescription.xml") || "GeneralSceneDescription.xml"), "application/xml");
  const root = doc.documentElement, classes = {};
  [...root.getElementsByTagName("Class")].forEach((c) => (classes[c.getAttribute("uuid")] = c.getAttribute("name") || ""));
  const profiles = {}, errors = [], fixtures = [], trusses = [], inst = [], symdefs = {};
  [...root.getElementsByTagName("Symdef")].forEach((sd) => (symdefs[sd.getAttribute("uuid")] = sd));
  const KIND = { Truss: "truss", SceneObject: "obj", VideoScreen: "screen", Projector: "obj", Support: "obj" };
  async function gdtfFor(spec) {
    if (!spec) return null;
    if (spec in profiles) return profiles[spec];
    const fn = z.find(spec) || z.find(spec + ".gdtf");
    let p = null;
    if (fn) { try { p = await parseGdtf(await z.read(fn)); p.id = "gdtf/" + slug(spec); } catch (e) { errors.push(spec + ": " + e.message); } }
    else errors.push(spec + ": GDTF-Datei fehlt im MVR");
    profiles[spec] = p; return p;
  }
  const txt = (el, t) => { const c = kid(el, t); return c && c.textContent ? c.textContent.trim() : ""; };
  const POWER = /circuit|power|strom|dimmer|abgang|phase|distro/i, LINE = /dmx.?line|data|linie|universe.?name|port/i;
  // Geometrien eines Objekts: Dateien direkt oder über Symbole (Symdef), jeweils mit eigener Lage
  function geoms(el, mat, t, n, l, depth) {
    for (const g of [...el.children]) {
      if (g.tagName === "Geometry3D") { const file = g.getAttribute("fileName"); if (file) inst.push({ file, m: mvrCompose(mat, mvrMatrix(txt(g, "Matrix"))), t, n, l }); }
      else if (g.tagName === "Symbol" && depth < 6) { const sd = symdefs[g.getAttribute("symdef")]; if (sd) geoms(kid(sd, "ChildList") || sd, mvrCompose(mat, mvrMatrix(txt(g, "Matrix"))), t, n, l, depth + 1); }
    }
  }
  // Vectorworks exportiert Traversen oft als normales Objekt: am Namen oder an der Ebene erkennen
  const RX_TRUSS = /^(FD|HD|XD|SD|GP|F|H)\s?\d{2}\b|truss|travers/i, RX_SCREEN = /leinwand|screen|led.?wand|videowall/i;
  const kindOf = (tag, name, layer) => tag === "Truss" || RX_TRUSS.test(name) || /travers|truss/i.test(layer) ? "truss" : tag === "VideoScreen" || RX_SCREEN.test(name) ? "screen" : "obj";
  async function walk(el, mat, layer, group) {
    for (const ch of [...el.children]) {
      const tag = ch.tagName;
      if (!["Fixture", "Truss", "SceneObject", "GroupObject", "FocusPoint", "VideoScreen", "Projector", "Support"].includes(tag)) continue;
      const m = mvrCompose(mat, mvrMatrix(txt(ch, "Matrix")));
      if (tag === "Fixture") {
        const spec = txt(ch, "GDTFSpec"), p = await gdtfFor(spec), addrs = [];
        path(ch, "Addresses", "Address").forEach((a) => { const t = (a.textContent || "").trim(); if (!t) return;
          if (t.includes(".")) { const [u, ad] = t.split("."); addrs.push([+u, +ad]); }
          else { const n = Math.floor(+t); if (n > 0) addrs.push([Math.floor((n - 1) / 512) + 1, ((n - 1) % 512) + 1]); } });
        const [u, a] = addrs[0] || [1 - uoff, 1], fidTxt = txt(ch, "FixtureID"), fidNum = txt(ch, "FixtureIDNumeric");
        let fid = /^\d+$/.test(fidNum) && +fidNum ? +fidNum : (fidTxt.replace(/\D/g, "") ? +fidTxt.replace(/\D/g, "") : null);
        const ud = {}, u0 = kid(ch, "UserData");
        if (u0) [...u0.getElementsByTagName("*")].forEach((e) => { if (!e.children.length && e.textContent.trim()) ud[e.getAttribute("name") || e.getAttribute("key") || e.tagName] = e.textContent.trim(); });
        const mode = txt(ch, "GDTFMode"), model = p ? p.model : (spec.split("@")[1] || ch.getAttribute("name") || ""), pm = p ? getMode(p, mode) : null;
        fixtures.push({ fid: fid || null, name: ch.getAttribute("name") || `${model} ${fidTxt}`, model, mode: mode || null,
          universe: Math.max(0, u + uoff), address: a, footprint: pm ? pm.fp : 1, x: Math.round(m[1][0]), y: Math.round(m[1][1]), z: Math.round(m[1][2]), dir: m[0][2].map((v) => -Math.round(v * 1000) / 1000),
          layer: group || layer, power: Object.entries(ud).find(([k]) => POWER.test(k))?.[1] || "", line: Object.entries(ud).find(([k]) => LINE.test(k))?.[1] || "",
          notes: classes[txt(ch, "Classing")] || "", extra: { ...ud, ...(fidTxt ? { FixtureID: fidTxt } : {}), ...(addrs.length ? {} : { Patch: "nicht gepatcht" }) }, _profile: p ? p.id : null });
      } else if (tag === "Truss") trusses.push({ name: ch.getAttribute("name") || "", x: Math.round(m[1][0]), y: Math.round(m[1][1]), z: Math.round(m[1][2]) });
      if (KIND[tag]) { const gs = kid(ch, "Geometries"), nm = ch.getAttribute("name") || ""; if (gs) geoms(gs, m, kindOf(tag, nm, layer), nm, layer, 0); }
      const cl = kid(ch, "ChildList");
      if (cl) await walk(cl, m, layer, tag === "GroupObject" && ch.getAttribute("name") ? ch.getAttribute("name") : group);
    }
  }
  for (const lay of [...root.getElementsByTagName("Layer")]) { const cl = kid(lay, "ChildList"); if (cl) await walk(cl, mvrMatrix(txt(lay, "Matrix")), lay.getAttribute("name") || "", ""); }
  let g3 = { geo: null, stats: { objects: 0, trusses: 0, models: 0, edges: 0 }, errors: [] };
  if (inst.length) { try { g3 = await mvrGeometry(z, inst); } catch (e) { errors.push("3D-Modelle: " + e.message); } }
  return { fixtures, profiles: Object.values(profiles).filter(Boolean), trusses, errors, geo: g3.geo, geoStats: g3.stats, version: `${root.getAttribute("verMajor")}.${root.getAttribute("verMinor")}` };
}

// ---------------------------------------------------------------- 3D-Modelle aus dem MVR (3DS, glTF) → Kanten fürs Drahtgitter
// Koordinaten wie im MVR: Millimeter, Z nach oben.
function parse3ds(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), V = [], F = [];
  let base = 0;
  const walk = (p, end) => {
    while (p + 6 <= end) {
      const id = dv.getUint16(p, true), len = dv.getUint32(p + 2, true);
      if (len < 6 || p + len > end) break;
      if (id === 0x4d4d || id === 0x3d3d || id === 0x4100) walk(p + 6, p + len);
      else if (id === 0x4000) { let q = p + 6; while (q < p + len && u8[q]) q++; walk(q + 1, p + len); }
      else if (id === 0x4110) { const n = dv.getUint16(p + 6, true); base = V.length / 3; if (8 + n * 12 <= len) for (let i = 0; i < n * 3; i++) V.push(dv.getFloat32(p + 8 + i * 4, true)); }
      else if (id === 0x4120) { const n = dv.getUint16(p + 6, true); if (8 + n * 8 <= len) for (let i = 0; i < n; i++) { const q = p + 8 + i * 8; F.push(base + dv.getUint16(q, true), base + dv.getUint16(q + 2, true), base + dv.getUint16(q + 4, true)); } }
      p += len;
    }
  };
  walk(0, u8.length);
  return { V, F };
}
// glTF (GLB): Meter, Y nach oben → Millimeter, Z nach oben
function parseGlb(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("kein GLB");
  let p = 12, json = null, bin = null;
  while (p + 8 <= u8.length) {
    const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true), data = u8.subarray(p + 8, p + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data)); else if (type === 0x004e4942 && !bin) bin = data;
    p += 8 + len;
  }
  if (!json) throw new Error("GLB ohne Inhalt");
  const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COMP = { SCALAR: 1, VEC3: 3 };
  const acc = (i) => {
    const a = (json.accessors || [])[i]; if (!a || a.bufferView == null || !bin || !COMP[a.type] || !SIZE[a.componentType]) return null;
    const bv = json.bufferViews[a.bufferView]; if ((bv.buffer || 0) !== 0) return null;
    const nc = COMP[a.type], sz = SIZE[a.componentType], stride = bv.byteStride || nc * sz, off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    if (off + (a.count - 1) * stride + nc * sz > bin.length) return null;
    const d = new DataView(bin.buffer, bin.byteOffset, bin.byteLength), out = a.componentType === 5126 ? new Float32Array(a.count * nc) : new Uint32Array(a.count * nc);
    const rd = { 5120: (o) => d.getInt8(o), 5121: (o) => d.getUint8(o), 5122: (o) => d.getInt16(o, true), 5123: (o) => d.getUint16(o, true), 5125: (o) => d.getUint32(o, true), 5126: (o) => d.getFloat32(o, true) }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < nc; c++) out[k * nc + c] = rd(off + k * stride + c * sz);
    return out;
  };
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const local = (n) => {
    if (n.matrix) return n.matrix;
    const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], [x, y, z, w] = q;
    return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
      2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
      2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
  };
  const V = [], F = [], nodes = json.nodes || [];
  const put = (m, x, y, z) => { const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14]; V.push(X * 1000, -Z * 1000, Y * 1000); };
  const visit = (i, pm, depth) => {
    const n = nodes[i]; if (!n || depth > 24) return;
    const m = mul(pm, local(n));
    if (n.mesh != null) ((json.meshes[n.mesh] || {}).primitives || []).forEach((pr) => {
      if ((pr.mode ?? 4) !== 4 || !pr.attributes || pr.attributes.POSITION == null) return;
      const pos = acc(pr.attributes.POSITION), base = V.length / 3;
      if (pos) {
        for (let k = 0; k < pos.length; k += 3) put(m, pos[k], pos[k + 1], pos[k + 2]);
        const idx = pr.indices != null ? acc(pr.indices) : null;
        if (idx) for (let k = 0; k + 2 < idx.length; k += 3) F.push(base + idx[k], base + idx[k + 1], base + idx[k + 2]);
        else for (let k = 0; k + 2 < pos.length / 3; k += 3) F.push(base + k, base + k + 1, base + k + 2);
      } else {                                                   // komprimiert (Draco): wenigstens der Quader aus min/max
        const a = json.accessors[pr.attributes.POSITION]; if (!a || !a.min || !a.max) return;
        for (let c = 0; c < 8; c++) put(m, c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2]);
        [[0, 1, 3], [0, 3, 2], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 3, 7], [1, 7, 5]].forEach((t) => F.push(base + t[0], base + t[1], base + t[2]));
      }
    });
    (n.children || []).forEach((c) => visit(c, m, depth + 1));
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], sc = (json.scenes || [])[json.scene || 0];
  const roots = sc && sc.nodes ? sc.nodes : nodes.map((_, i) => i).filter((i) => !nodes.some((n) => (n.children || []).includes(i)));
  roots.forEach((r) => visit(r, I, 0));
  return { V, F };
}
// Aus den Dreiecken die Kanten, die man sieht: Ränder und Knicke. Zu viele → die längsten behalten.
function meshEdges(V, F, cap = 3000) {
  const nv = V.length / 3; if (!nv) return null;
  const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) { const v = V[i * 3 + c]; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
  if (!bb.every(Number.isFinite)) return null;
  if (F.length / 3 > 400000) return { bb, v: new Float32Array(0), e: new Uint32Array(0), all: 0 };   // riesiges Modell: nur Quader
  const map = new Map(), id = new Uint32Array(nv), W = [];
  for (let i = 0; i < nv; i++) { const k = Math.round(V[i * 3] * 2) + "," + Math.round(V[i * 3 + 1] * 2) + "," + Math.round(V[i * 3 + 2] * 2); let j = map.get(k); if (j === undefined) { j = W.length / 3; map.set(k, j); W.push(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); } id[i] = j; }
  const nw = W.length / 3, nf = F.length / 3, N = new Float32Array(nf * 3), E = new Map();
  for (let f = 0; f < nf; f++) {
    const a = id[F[f * 3]], b = id[F[f * 3 + 1]], c = id[F[f * 3 + 2]]; if (a === undefined || b === undefined || c === undefined || a === b || b === c || a === c) continue;
    const ux = W[b * 3] - W[a * 3], uy = W[b * 3 + 1] - W[a * 3 + 1], uz = W[b * 3 + 2] - W[a * 3 + 2], vx = W[c * 3] - W[a * 3], vy = W[c * 3 + 1] - W[a * 3 + 1], vz = W[c * 3 + 2] - W[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (!(l > 1e-9)) continue;
    N[f * 3] = nx / l; N[f * 3 + 1] = ny / l; N[f * 3 + 2] = nz / l;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * nw + q : q * nw + p, e = E.get(k); if (!e) E.set(k, [f, -1, 1]); else { if (e[1] < 0) e[1] = f; e[2]++; } }
  }
  const COS = Math.cos(18 * Math.PI / 180); let keep = [];
  E.forEach((e, k) => {
    if (e[2] === 2 && Math.abs(N[e[0] * 3] * N[e[1] * 3] + N[e[0] * 3 + 1] * N[e[1] * 3 + 1] + N[e[0] * 3 + 2] * N[e[1] * 3 + 2]) > COS) return;
    const q = k % nw, p = (k - q) / nw; keep.push([p, q, Math.hypot(W[p * 3] - W[q * 3], W[p * 3 + 1] - W[q * 3 + 1], W[p * 3 + 2] - W[q * 3 + 2])]);
  });
  const all = keep.length;
  keep.sort((a, b) => b[2] - a[2]); if (keep.length > cap) keep = keep.slice(0, cap);
  const used = new Map(), v = [], e = new Uint32Array(keep.length * 2);
  const vid = (i) => { let j = used.get(i); if (j === undefined) { j = v.length / 3; used.set(i, j); v.push(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); } return j; };
  keep.forEach((k, i) => { e[i * 2] = vid(k[0]); e[i * 2 + 1] = vid(k[1]); });
  return { bb, v: new Float32Array(v), e, all };
}
// Alle Geometrien der Szene laden. inst: [{file, m, t, n}] aus parseMvr
async function mvrGeometry(z, inst) {
  const files = [...new Set(inst.map((i) => i.file))], meshes = {}, errors = [];
  let n = 0;
  for (const file of files) {
    const fn = z.find(file) || z.find(file + ".3ds"); if (!fn) continue;
    try {
      const u8 = await z.read(fn); if (u8.length > 60e6) continue;
      const raw = /\.(glb|gltf)$/i.test(fn) ? parseGlb(u8) : parse3ds(u8), m = meshEdges(raw.V, raw.F);
      if (m) meshes[file] = m;
    } catch (e) { if (errors.length < 5) errors.push(`${file}: ${e.message}`); }
    if (++n % 40 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  // Gesamtmenge begrenzen (Speicher und Zeichenzeit): je Modell die längsten Kanten behalten
  const BUDGET = 160000; let total = 0; Object.values(meshes).forEach((m) => (total += m.e.length / 2));
  if (total > BUDGET) { const k = BUDGET / total; Object.values(meshes).forEach((m) => { const keep = Math.max(12, Math.floor(m.e.length / 2 * k)); if (keep * 2 < m.e.length) { m.e = m.e.slice(0, keep * 2);
    const used = new Map(), v = []; for (let i = 0; i < m.e.length; i++) { let j = used.get(m.e[i]); if (j === undefined) { j = v.length / 3; used.set(m.e[i], j); v.push(m.v[m.e[i] * 3], m.v[m.e[i] * 3 + 1], m.v[m.e[i] * 3 + 2]); } m.e[i] = j; } m.v = new Float32Array(v); } }); }
  const keys = Object.keys(meshes), idx = {}; keys.forEach((k, i) => (idx[k] = i));
  const b64 = (ta) => B64.enc(new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength));
  const r = (v, d) => Math.round(v * d) / d;
  const layers = [...new Set(inst.map((i) => i.l || ""))];
  const out = {
    layers,
    meshes: keys.map((k) => { const m = meshes[k], small = m.v.length / 3 < 65536; return { bb: m.bb.map((v) => r(v, 10)), v: b64(m.v), e: b64(small ? new Uint16Array(m.e) : m.e), w: small ? 16 : 32 }; }),
    inst: inst.filter((i) => i.file in idx).map((i) => ({ k: idx[i.file], t: i.t, n: i.n, l: layers.indexOf(i.l || ""), m: [...i.m[0][0], ...i.m[0][1], ...i.m[0][2]].map((v) => r(v, 100000)).concat(i.m[1].map((v) => r(v, 10))) })),
  };
  let edges = 0; out.inst.forEach((i) => (edges += meshes[keys[i.k]].e.length / 2));
  return { geo: out.inst.length ? out : null, stats: { objects: out.inst.length, trusses: out.inst.filter((i) => i.t === "truss").length, models: keys.length, edges }, errors };
}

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

// ---------------------------------------------------------------- Live-Prüfen: Lampen laufend abfragen
// Während der Prüf-Bildschirm offen ist: TOD der Nodes regelmäßig holen, fehlende Plan-Lampen ab und zu neu suchen
// und bekannte Lampen anpingen. So wird eine Lampe grün, sobald ihr Kabel steckt – und rot, wenn sie verloren geht.
function livePorts() {
  const out = [];
  Object.values(st.nodes).forEach((n) => { if (n.is_controller) return; new Set(Object.values(n.ports)).forEach((pa) => pa >= 0 && out.push([n.ip, pa])); });
  return out;
}
function liveSet(on) {
  on = !!on;
  if (on === LIVE.on) return;
  LIVE.on = on; clearTimeout(LIVE.timer);
  if (on) {
    livePorts().forEach(([ip, pa]) => udpSend(ip, buildTodControl(pa, 3))); // Nodes um Hintergrundsuche bitten (AtcIncOn)
    LIVE.lastFlush = Date.now(); LIVE.timer = setTimeout(liveTick, 600);
  }
  log("info", on ? "Live-Prüfen an" : "Live-Prüfen aus");
  emit("status", statusJson());
}
function missingUniverses() {
  const c = runCheck(), out = new Set();
  c.fixtures.forEach((r) => { if (r.status === "missing") out.add(r.universe); });
  return out;
}
async function ping(d) {
  const r = await rdmRequest(d.uid, CC.GET, PID.DEVICE_INFO, new Uint8Array(0), { quiet: true, bg: true, timeout: 0.6, retries: 0 });
  if (Date.now() < LIVE.quietUntil || !st.devices[d.uid]) return; // während einer Suche nicht werten
  if (r.ok) {
    LIVE.fails[d.uid] = 0;
    const info = decDeviceInfo(r.pd), old = d.info || {}, back = d.dead || d.missing;
    d.dead = false; d.missing = false; d.last_seen = Date.now() / 1000; d.info = info;
    if (back) log("info", `${d.label || d.model || d.uid} antwortet wieder`, d.uid);
    if (old.personality !== info.personality) fetchBasic(d.uid);
    else if (back || old.start_address !== info.start_address || old.footprint !== info.footprint) emit("device", devPublic(d));
  } else if (!r.nack) {
    const n = (LIVE.fails[d.uid] = (LIVE.fails[d.uid] || 0) + 1);
    if (n >= 2 && !d.dead) { d.dead = true; d.missing = true; log("warn", `${d.label || d.model || d.uid} antwortet nicht mehr`, d.uid); emit("device", devPublic(d)); }
  }
}
async function liveTick() {
  if (!LIVE.on) return;
  try {
    const now = Date.now(), ports = livePorts();
    if (!st.busy && ports.length) {
      ports.forEach(([ip, pa]) => udpSend(ip, buildTodRequest(pa)));
      // fehlen Plan-Lampen: alle 20 s eine volle Suche an diesen Universen (Lampen, die noch nie gefunden wurden)
      if (now - LIVE.lastFlush > 20000) {
        LIVE.lastFlush = now;
        const miss = missingUniverses();
        const todo = ports.filter(([, pa]) => miss.has(pa));
        if (todo.length) {
          LIVE.quietUntil = now + (st.settings.discovery_wait + 2) * 1000;
          todo.forEach(([ip, pa]) => { delete todAcc[ip + "|" + pa]; udpSend(ip, buildTodControl(pa, 1)); });
          setTimeout(() => todo.forEach(([ip, pa]) => udpSend(ip, buildTodRequest(pa))), st.settings.discovery_wait * 1000);
        }
      }
      // anpingen: zuerst ein paar fehlende, dann bekannte – nie während einer Suche oder kurz nach einer Bedienung
      if (Date.now() > LIVE.quietUntil && Date.now() - st.lastFg > 2500) {
        const all = Object.values(st.devices).filter((d) => d.info);
        const gone = all.filter((d) => d.dead || d.missing), here = all.filter((d) => !d.dead && !d.missing), t0 = Date.now();
        for (let k = 0; k < Math.min(2, gone.length); k++) await ping(gone[LIVE.di++ % gone.length]);
        for (let k = 0; k < Math.min(30, here.length); k++) {
          if (!LIVE.on || st.busy || Date.now() - t0 > 1500 || Date.now() - st.lastFg < 2500) break;
          await ping(here[LIVE.ai++ % here.length]);
        }
      }
    }
  } catch (e) { console.warn("Live", e); }
  if (LIVE.on) LIVE.timer = setTimeout(liveTick, 2500);
}

})();
