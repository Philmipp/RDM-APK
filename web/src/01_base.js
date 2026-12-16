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
