/* RDM-Tool – Oberfläche: große Flächen, einhändig und mit Handschuh bedienbar.
   Spricht über fetch("/api/…") und einen WebSocket mit der Engine (engine.js), die Art-Net/RDM macht. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const svg = (d, w = 24, sw = 2.4) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  back: svg('<path d="M15 5l-7 7 7 7"/>', 24, 2.6), next: svg('<path d="M9 5l7 7-7 7"/>', 24, 2.6),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>', 24, 2),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 34, 2.6), hash: svg('<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>', 34),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', 34),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 22, 2.6), refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>', 22),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 22, 2.6), minus: svg('<path d="M5 12h14"/>', 22, 2.6),
  fit: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 22), full: svg('<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6"/>', 22, 2),
  lamp: svg('<rect x="6" y="3" width="12" height="9" rx="2"/><path d="M9 12v3M15 12v3M7 21l2-6h6l2 6"/>', 26, 2),
  sliders: svg('<path d="M6 4v16M12 4v16M18 4v16"/><circle cx="6" cy="14" r="2" fill="currentColor"/><circle cx="12" cy="8" r="2" fill="currentColor"/><circle cx="18" cy="16" r="2" fill="currentColor"/>', 26, 2),
  box: svg('<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>', 26, 2),
  wifi: svg('<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/>', 26, 2),
  set: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 26, 1.8),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1" fill="currentColor"/><circle cx="3.5" cy="12" r="1" fill="currentColor"/><circle cx="3.5" cy="18" r="1" fill="currentColor"/>', 26, 2),
  doc: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>', 26, 2),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', 26, 2),
  share: svg('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>', 22, 2),
  plan: svg('<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>', 22, 2),
  keypad: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>', 22, 2.6),
};
const SPEEDS = [["von Hand", 0], ["langsam", 1.2], ["mittel", 0.6], ["schnell", 0.25]];
const NAPP = window.NativeApp || null;
const UPD = window.NativeUpdate || null;

// ------------------------------------------------------------ Einstellungen der Oberfläche
const PREF = (() => { try { return { theme: "auto", vibrate: true, volkeys: true, live: true, simple3d: false, drop: true, beam: true, light: { color: "#ffffff", color2: "#2f6bff", level: 100, pulse: "", speed: 1.5, hard: false }, ...JSON.parse(localStorage.getItem("rdm.ui") || "{}") }; } catch (e) { return { theme: "auto", vibrate: true, volkeys: true, live: true }; } })();
function savePref() { try { localStorage.setItem("rdm.ui", JSON.stringify(PREF)); } catch (e) { /* egal */ } }

const U = {
  screen: "home", stack: [], status: {}, nodes: [], devices: [], patch: { fixtures: [] }, log: [], check: null, checking: false,
  types: null, model: null, pos: {}, num: "", pick: null, entry: "plan", pendingMode: null, nextAddr: {}, located: null,
  test: { by: null, via: "dmx", unknown: [], port: 0, speed: 0.6, from: "", to: "", bFrom: "1", bTo: "512", bSize: 2 }, lines: [], vis: null, more: false,
  autoDisc: false, started: Date.now(), dev: null, dmx: { u: 0, ch: 1 }, upd: { state: "none" },
};

// ------------------------------------------------------------ Verbindung zur Engine
async function api(path, body) {
  try {
    const r = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return await r.json();
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}
const ws = new WebSocket("ws://app/ws");
const WSH = []; // weitere Empfänger (z. B. DMX-Monitor)
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data), d = m.data;
  if (m.type === "snapshot") { U.status = d.status; U.nodes = d.nodes; U.devices = d.devices; U.patch = d.patch; U.log = d.log || []; if (d.settings) U.settings = d.settings; refresh("all"); maybeAutoDiscover(); }
  else if (m.type === "status") { const was = U.status.busy; U.status = d; refresh("status"); if (was && !d.busy) busyDone(); }
  else if (m.type === "nodes") { U.nodes = d; refresh("nodes"); maybeAutoDiscover(); }
  else if (m.type === "devices") { U.devices = d; refresh("devices"); }
  else if (m.type === "device") { const i = U.devices.findIndex((x) => x.uid === d.uid); if (i >= 0) U.devices[i] = d; else U.devices.push(d); refresh("devices"); }
  else if (m.type === "patch") { U.patch = d; }
  else if (m.type === "log") { U.log.push(d); if (U.log.length > 300) U.log.shift(); if (U.screen === "log") later("log", render, 300); }
  WSH.forEach((f) => f(m));
};
let busyWaiters = [];
function busyDone() { const w = busyWaiters; busyWaiters = []; w.forEach((f) => f()); }
const waitIdle = () => (U.status.busy ? new Promise((r) => busyWaiters.push(r)) : Promise.resolve());
const debounce = {};
function later(k, fn, ms) { clearTimeout(debounce[k]); debounce[k] = setTimeout(fn, ms); }

const realNodes = () => U.nodes.filter((n) => !n.is_controller);
const liveDevs = () => U.devices.filter((d) => !d.missing && d.info);
const hasPlan = () => (U.patch.fixtures || []).length > 0;
const hasPos = () => (U.patch.fixtures || []).some((f) => f.x != null && f.y != null);
const uNum = (u) => +u + 1; // Art-Net-Universum 0 = Universum 1
const planName = () => (U.patch.plan && U.patch.plan.source) || "Plan";

function maybeAutoDiscover() {
  if (U.autoDisc || U.status.busy || !realNodes().length || U.devices.length) return;
  U.autoDisc = true;
  setTimeout(() => api("/api/rdm/discover", { full: true }), 400);
}
async function discoverAndWait() {
  if (!U.status.busy) { const r = await api("/api/rdm/discover", { full: true }); if (r.ok === false && r.error && !U.status.busy) toast(r.error, true); }
  await sleep(300); await waitIdle();
  for (let i = 0; i < 40 && U.devices.some((d) => !d.missing && !d.info && !d.error); i++) await sleep(250);
}

// ------------------------------------------------------------ Design hell/dunkel
function systemDark() {
  try { if (NAPP && NAPP.systemDark) return NAPP.systemDark(); } catch (e) { /* weiter */ }
  return !window.matchMedia || window.matchMedia("(prefers-color-scheme: dark)").matches;
}
const isDark = () => PREF.theme === "dark" || (PREF.theme !== "light" && systemDark());
let THEME = {};
function applyTheme() {
  const dark = isDark();
  document.documentElement.classList.toggle("light", !dark);
  const m = $('meta[name="theme-color"]'); if (m) m.content = dark ? "#0e1012" : "#f2f3f5";
  try { if (NAPP && NAPP.setBars) NAPP.setBars(dark); } catch (e) { /* egal */ }
  const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
  THEME = { dark, green: v("--green"), red: v("--red"), amber: v("--amber"), blue: v("--blue"), text: v("--text"), muted: v("--muted"), gray: v("--gray"),
    off: v("--dot-off"), planbg: v("--plan-bg"), line: v("--line") };
  window.dispatchEvent(new Event("rdm-theme"));
}
window.__themeChanged = () => { if (PREF.theme === "auto") { applyTheme(); render(); } };
if (window.matchMedia) try { window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", window.__themeChanged); } catch (e) { /* alt */ }

// ------------------------------------------------------------ Handy: Vibration, Lautstärketasten, Teilen
const VIB = { tick: [12], ok: [40], err: [90, 70, 90], found: [30, 60, 30], lost: [160, 90, 160], done: [40, 60, 40, 60, 140] };
function vib(kind) {
  if (!PREF.vibrate) return;
  const p = VIB[kind] || VIB.tick;
  try { if (NAPP && NAPP.vibrate) NAPP.vibrate(p.join(",")); else if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* kein Vibrationsmotor */ }
}
const VOL = {}; // je Bildschirm: Reaktion auf Lautstärke + (1) / − (-1)
let volOn = false;
function updateVolKeys() {
  const on = !!(PREF.volkeys && VOL[U.screen] && (!VOL[U.screen].when || VOL[U.screen].when()));
  if (on === volOn) return;
  volOn = on;
  try { if (NAPP && NAPP.volumeKeys) NAPP.volumeKeys(on); } catch (e) { /* egal */ }
}
window.__volKey = (d) => { const h = VOL[U.screen]; if (!h || !volOn) return; vib("tick"); h.fn(d); };
document.addEventListener("keydown", (e) => {
  if (!volOn || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
  const d = { ArrowUp: 1, PageUp: 1, ArrowRight: 1, ArrowDown: -1, PageDown: -1, ArrowLeft: -1 }[e.key];
  if (d) { e.preventDefault(); window.__volKey(d); }
});
const b64u8 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
function download(name, u8, mime) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([u8], { type: mime })); a.download = name; document.body.appendChild(a);
  (HTMLAnchorElement.prototype.__click || HTMLAnchorElement.prototype.click).call(a); a.remove();
}
async function shareFile(name, u8, mime, title, justSave = false) {
  if (NAPP && NAPP.saveFileB64) {
    const r = NAPP.saveFileB64(name, b64u8(u8), mime);
    if (!r.startsWith("content:")) return toast(r, true);
    if (justSave) return toast(`Gespeichert in Downloads/RDM-Tool`);
    NAPP.shareUri(r, mime, title); return;
  }
  if (!justSave && navigator.canShare) {
    const f = new File([u8], name, { type: mime });
    if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title }); return; } catch (e) { if (e.name === "AbortError") return; } }
  }
  download(name, u8, mime);
}
const enc8 = (t) => new TextEncoder().encode(t);

// ------------------------------------------------------------ Rahmen: Meldung, Blatt von unten, Rückfrage
let toastT;
function toast(msg, bad = false) {
  const t = $("#toast"); if (!t) return;
  t.textContent = msg; t.className = "toast" + (bad ? " bad" : "");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hidden"), bad ? 5200 : 2800);
}
window.toast = toast;
function sheet(html, bind, onClose) {
  const s = $("#sheet");
  if (!s.classList.contains("hidden") && U.onSheetClose) { const f = U.onSheetClose; U.onSheetClose = null; f(); }
  $("#sheetBody").innerHTML = html; s.classList.remove("hidden"); $("#sheetIn").scrollTop = 0;
  U.onSheetClose = onClose || null;
  if (bind) bind($("#sheetBody"));
}
function closeSheet() { $("#sheet").classList.add("hidden"); $("#sheetBody").innerHTML = ""; if (U.onSheetClose) { const f = U.onSheetClose; U.onSheetClose = null; f(); } }
const sheetOpen = () => !$("#sheet").classList.contains("hidden");
function ask(title, text, yes, no = "Abbrechen", danger = false) {
  return new Promise((res) => sheet(`<h2>${title}</h2>${text ? `<p>${text}</p>` : ""}<button class="big ${danger ? "red" : "amber"}" id="qYes">${yes}</button><button class="big dark" id="qNo">${no}</button>`,
    (b) => { $("#qYes", b).onclick = () => { U.onSheetClose = null; closeSheet(); res(true); }; $("#qNo", b).onclick = () => { U.onSheetClose = null; closeSheet(); res(false); }; }, () => res(false)));
}
// Zahlenfeld (Adresse eintippen) als Blatt
const PADKEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"];
const padHtml = () => `<div class="pad">${PADKEYS.map((k) => `<button class="key ${k === "OK" ? "ok" : ""}" data-k="${k}" aria-label="${k === "⌫" ? "Löschen" : k}">${k}</button>`).join("")}</div>`;
function askNumber(title, sub, start, max) {
  return new Promise((res) => {
    let v = String(start ?? "");
    const draw = (b) => { $("#nVal", b).textContent = v || "–"; };
    sheet(`<h2>${title}</h2>${sub ? `<p class="muted">${sub}</p>` : ""}<div class="card entry"><span class="num" id="nVal"></span></div>${padHtml()}`, (b) => {
      draw(b);
      $$("[data-k]", b).forEach((k) => (k.onclick = () => {
        const c = k.dataset.k;
        if (c === "⌫") v = v.slice(0, -1);
        else if (c === "OK") { if (!v) return; U.onSheetClose = null; closeSheet(); res(+v); return; }
        else if (String(+(v + c)).length <= String(max).length && +(v + c) <= max) v = String(+(v + c));
        draw(b);
      }));
    }, () => res(null));
  });
}

// ------------------------------------------------------------ Navigation
const SCREENS = {}, BIND = {}, ENTER = {}, LEAVE = {}, REFRESH = {};
function go(screen, opt = {}) {
  if (screen === U.screen && !opt.force) return render();
  if (LEAVE[U.screen]) LEAVE[U.screen](screen);
  if (!opt.back) U.stack.push(U.screen);
  if (screen === "home") U.stack = [];
  U.screen = screen; U.more = false; U.pendingMode = null; U.num = ""; U.pick = null;
  $("#app").scrollTop = 0;
  render();
  if (ENTER[screen]) ENTER[screen]();
  updateVolKeys();
}
function back() {
  if (sheetOpen()) { closeSheet(); return true; }
  if (planFullOpen()) { planFullClose(); return true; }
  if (viewerOpen()) { closeViewer(); return true; }
  if (U.screen === "home") return false;
  go(U.stack.pop() || "home", { back: true });
  return true;
}
window.__back = back;
function render() {
  const el = $("#main"); if (!el) return;
  el.innerHTML = SCREENS[U.screen]();
  if (BIND[U.screen]) BIND[U.screen](el);
  $$("[data-go]", el).forEach((b) => (b.onclick = () => go(b.dataset.go)));
  $$("[data-back]", el).forEach((b) => (b.onclick = back));
  litBar(); updateVolKeys();
}
function refresh(what) {
  litBar();
  if (what === "status" || what === "all") viewerStatus();
  if (REFRESH[U.screen]) REFRESH[U.screen](what);
}
const header = (title, right = "") => `<div class="head"><button class="icon" data-back aria-label="Zurück">${ICON.back}</button><h1>${title}</h1>${right}</div>`;

// Leiste unten, wenn Lampen leuchten (aus jedem Bildschirm abschaltbar)
// Identify einer Lampe an/aus – bleibt, bis man es wieder ausschaltet (oder „Alle aus“)
const identOn = () => U.devices.filter((d) => d.identify && !d.missing);
async function identToggle(uid, on) {
  const d = U.devices.find((x) => x.uid === uid); if (on == null) on = !(d && d.identify);
  const r = await api("/api/rdm/identify", { uid, on });
  if (r && r.ok === false) { vib("err"); toast(r.error || "Die Lampe antwortet nicht auf Identify", true); return false; }
  if (d) d.identify = on; vib("tick"); return true;
}
async function identAllOff() { await api("/api/rdm/identify_all_off", {}); U.devices.forEach((d) => (d.identify = false)); toast("Identify bei allen Lampen aus"); }
function litBar() {
  const e = U.status.effect, el = $("#litbar"); if (!el) return;
  if (!e || ["test", "visual"].includes(U.screen) || planFullOpen()) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  $("#litText").textContent = e.all_on ? (e.title || "Lampen leuchten") : runLine(e);
}
function runLine(e) {
  const f = e.fixture || {};
  return `${e.title ? e.title + " · " : ""}${e.index + 1} von ${e.count}` + (f.fid != null ? ` · FID ${f.fid}` : "") + (f.address ? ` · Adr. ${uNum(f.universe)}.${f.address}` : "");
}
