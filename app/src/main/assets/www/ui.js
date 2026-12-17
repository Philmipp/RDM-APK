/* Oberfläche aus web/ui/js – generiert, nicht direkt bearbeiten */
(() => {
"use strict";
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

// ------------------------------------------------------------ Plan laden, gespeicherte Pläne
const fmtDate = (t) => { const d = new Date(t || Date.now()); return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }); };
const spinner = (t) => `<div class="center"><div class="spin"></div><p class="muted">${t}</p></div>`;
async function planChanged() {
  U.patch = await api("/api/patch"); U.check = null; U.pick = null; PV.data = null;
  if (U.screen === "addr") loadTypes(); else render();
}
async function planSheet() {
  const pj = await api("/api/simple/projects"), list = pj.list || [], cur = list.find((p) => p.id === pj.cur), others = list.filter((p) => p.id !== pj.cur);
  sheet(`<h2>Plan</h2>
    ${cur ? `<div class="card plancur"><div><b>${esc(cur.name)}</b><span class="muted">${cur.count} Lampen · ist geladen</span></div><button class="mini" id="pRen" aria-label="Umbenennen">${svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 20)}</button></div>`
      : `<p class="muted">Kein Plan geladen. Ohne Plan setzt Adressieren Modus und Startadresse direkt, Testen läuft nach Strang oder Adresse.</p>`}
    ${cur && canView() ? `<button class="big amber" id="pView">Plan ansehen <small>· messen, markieren${fix3d().length >= 2 ? ", 3D" : ""}</small></button>` : ""}
    <button class="big ${cur && canView() ? "dark" : "amber"}" id="pFile">Plan laden <small>· PDF, CSV oder MVR</small></button>
    <button class="big dark" id="pPaste">Liste als Text einfügen</button>
    ${window.DEMO_CSV ? '<button class="big dark" id="pDemo">Beispiel: Messestand</button>' : ""}
    ${others.length ? `<h3>Gespeicherte Pläne</h3>${others.map((p) => `<div class="prow"><button class="rowbtn" data-open="${p.id}"><b>${esc(p.name)}</b><small>${p.count} Lampen · ${fmtDate(p.updated)}</small></button>
      <button class="mini" data-del="${p.id}" aria-label="${esc(p.name)} löschen">${ICON.x}</button></div>`).join("")}` : ""}
    ${cur ? `<button class="btn wide" id="pStock">${ICON.list} Lampenliste: Typen, Anzahl, Modus</button>` : ""}
    ${cur ? `<div class="two"><button class="btn" id="pCsv">${ICON.share} Als CSV teilen</button><button class="btn" id="pClose">Ohne Plan</button></div>` : ""}
    <p class="muted small">PDF: Lichtplan mit Beschriftung je Lampe (Typ, Universum/Adresse wie 1/121, FID). CSV: Spalten FID; Lampe; Mode; Adresse (z. B. 1.121); Kanäle. Jeder geladene Plan bleibt gespeichert – so lassen sich Stände zu Hause vorbereiten.</p>`, (b) => {
    $("#pFile", b).onclick = () => { closeSheet(); $("#file").click(); };
    const pv = $("#pView", b); if (pv) pv.onclick = () => { closeSheet(); openViewer(); };
    $("#pPaste", b).onclick = pasteSheet;
    const d = $("#pDemo", b); if (d) d.onclick = async () => { closeSheet(); if (await importCsv(window.DEMO_CSV, "Beispiel Messestand")) { if (window.__demoBg) await window.__demoBg(); planChanged(); } };
    $$("[data-open]", b).forEach((x) => (x.onclick = async () => {
      const r = await api("/api/simple/project_open", { id: x.dataset.open });
      if (r.ok === false) return toast(r.error || "Plan nicht gefunden", true);
      closeSheet(); toast(`Plan geladen: ${r.count} Lampen`); planChanged();
    }));
    $$("[data-del]", b).forEach((x) => (x.onclick = async () => {
      const p = list.find((q) => q.id === x.dataset.del);
      if (!(await ask("Plan löschen?", `„${esc(p.name)}“ mit ${p.count} Lampen wird vom Handy gelöscht.`, "Löschen", "Behalten", true))) return planSheet();
      await api("/api/simple/project_delete", { id: p.id }); planSheet();
    }));
    const sk = $("#pStock", b); if (sk) sk.onclick = () => { closeSheet(); go("stock"); };
    const rn = $("#pRen", b); if (rn) rn.onclick = () => renameSheet(cur);
    const cs = $("#pCsv", b); if (cs) cs.onclick = async () => {
      const t = await (await fetch("/api/patch/export.csv")).text();
      shareFile(`${cur.name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "plan"}.csv`, enc8(t), "text/csv", `Plan ${cur.name}`);
    };
    const cl = $("#pClose", b); if (cl) cl.onclick = async () => { await api("/api/simple/project_close", {}); closeSheet(); toast("Ohne Plan – der Plan bleibt gespeichert"); planChanged(); };
  });
}
function renameSheet(p) {
  sheet(`<h2>Plan umbenennen</h2><input class="text" id="rnName" value="${esc(p.name)}" maxlength="60"><button class="big amber" id="rnOk">Speichern</button>`, (b) => {
    const i = $("#rnName", b); i.focus(); i.select();
    $("#rnOk", b).onclick = async () => { await api("/api/simple/project_rename", { id: p.id, name: i.value }); U.patch = await api("/api/patch"); planSheet(); render(); };
  });
}
// Lampentyp umbenennen (Import-Übersicht und Lampenliste)
function renameType(from, done) {
  sheet(`<h2>Typ umbenennen</h2><p class="muted">Gilt für alle Lampen dieses Typs im Plan. Tipp: Den Namen so lassen, wie die Lampe sich per RDM meldet (z. B. „Q-8 RGBW“), dann findet die App sie leichter.</p>
    <input class="text" id="rtName" value="${esc(from)}" maxlength="60"><button class="big amber" id="rtOk">Speichern</button>`, (b) => {
    const i = $("#rtName", b); i.focus(); i.select();
    const ok = () => { const v = i.value.trim(); if (!v) return toast("Bitte einen Namen eingeben", true); closeSheet(); if (v !== from) done(v); };
    $("#rtOk", b).onclick = ok; i.onkeydown = (e) => { if (e.key === "Enter") ok(); };
  });
}
function pasteSheet() {
  sheet(`<h2>Liste einfügen</h2><p class="muted">Aus Excel, Numbers oder einer Mail kopieren und hier einfügen – erste Zeile mit den Spaltennamen.</p>
    <textarea id="pText" class="text area" placeholder="FID;Lampe;Mode;Adresse&#10;101;Robe Spiider;Mode 1;1.1&#10;102;Robe Spiider;Mode 1;1.49"></textarea>
    <button class="big amber" id="pOk">Übernehmen</button>`, (b) => {
    $("#pOk", b).onclick = async () => {
      const t = $("#pText", b).value; if (!t.trim()) return toast("Nichts eingefügt", true);
      if (await importCsv(t.replace(/\t/g, ";"), "Eingefügte Liste " + fmtDate())) { closeSheet(); planChanged(); }
    };
  });
}
async function importCsv(text, name) {
  const r = await api("/api/simple/import", { csv: text, name, universe_offset: -1 });
  if (r.ok === false) { toast(r.error || "Plan nicht lesbar", true); return false; }
  toast(`Plan geladen: ${r.count} Lampen`); return true;
}
async function loadPlanFile(file) {
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") return importPdf(file);
  if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) return toast("Tabellen bitte als CSV speichern – oder Zellen kopieren und unter Plan › „Liste als Text einfügen“ einfügen", true);
  if (/\.mvr$/i.test(file.name)) {
    sheet(`<h2>MVR wird gelesen …</h2>${spinner(esc(file.name))}`);
    const r = await api("/api/simple/import_mvr", { name: file.name.replace(/\.mvr$/i, ""), data: b64u8(new Uint8Array(await file.arrayBuffer())), universe_offset: -1 });
    closeSheet();
    if (r.ok === false) return toast(r.error || "MVR nicht lesbar", true);
    toast(`Plan geladen: ${r.count} Lampen${r.gdtf ? `, ${r.gdtf} GDTF-Profile` : ""}${r.geo && r.geo.objects ? `, ${r.geo.objects} 3D-Objekte` : ""}`); return planChanged();
  }
  const text = await file.text();
  if (/^PK/.test(text)) return toast("Diese Datei ist kein CSV – bitte als CSV (Trennzeichen ;) speichern", true);
  if (await importCsv(text, file.name)) planChanged();
}
// Plan-PDF samt Format/Maßstab zum Plan legen (für „Plan ansehen“)
async function keepPdf(res) {
  const inf = res.info || {};
  await api("/api/simple/plan_scale", { mm: inf.mm || 0, src: inf.src || "", text: inf.text || "", format: inf.format || "", note: inf.note || "" });
  if (!res.bytes) return;
  sheet(`<h2>Plan wird gespeichert …</h2>${spinner("Damit du ihn später groß ansehen kannst.")}`);
  const ok = await storePdf(res.bytes, { page: res.page, w: res.pageW, h: res.pageH });
  closeSheet();
  if (!ok) toast("Das Plan-PDF passt nicht in den Speicher – groß ansehen geht bis zum Schließen der App", true);
}
async function importPdf(file) {
  sheet(`<h2>PDF wird gelesen …</h2>${spinner(esc(file.name))}`);
  let res;
  try { res = await window.PdfPlan.readPdf(new Uint8Array(await file.arrayBuffer()), "lib/"); }
  catch (e) { closeSheet(); return toast("PDF nicht lesbar: " + (e.message || e), true); }
  if (!res || !res.fixtures.length) {
    closeSheet();
    if (!res || !res.bytes) return toast((res && res.error) || "Im PDF keine Lampen mit DMX-Adresse (z. B. 1/121) gefunden", true);
    if (!(await ask("Keine DMX-Adressen im Plan", "Prüfen und Adressieren gehen mit diesem Plan nicht. Du kannst ihn aber ansehen, Maß nehmen und markieren.", "Nur zum Ansehen laden"))) return;
    await api("/api/simple/new_empty", { name: file.name.replace(/\.pdf$/i, "") });
    await keepPdf(res); U.patch = await api("/api/patch"); planChanged(); return openViewer();
  }
  const fids = res.fixtures.filter((f) => f.fid != null).map((f) => f.fid), noFid = res.fixtures.length - fids.length;
  const cnt = {}; fids.forEach((f) => (cnt[f] = (cnt[f] || 0) + 1));
  const dup = Object.values(cnt).filter((n) => n > 1).length;
  const off = new Set();
  pdfImportSheet(file, res, off, { fids, noFid, dup });
}
function pdfImportSheet(file, res, off, info) {
  const { fids, noFid, dup } = info;
  const types = res.types.slice().sort((a, b) => b.count - a.count);
  const draw = (b) => {
    const n = res.fixtures.filter((f) => !off.has(f.model)).length;
    $("#pdfH", b).textContent = off.size ? `${n} von ${res.fixtures.length} Lampen übernehmen` : `${res.fixtures.length} Lampen im PDF`;
    $$("[data-ty]", b).forEach((r) => r.classList.toggle("off", off.has(r.dataset.ty)));
    $("#pdfOk", b).disabled = !n;
  };
  sheet(`<h2 id="pdfH"></h2>
    <p class="muted small">Tippe auf einen Typ, den du nicht brauchst (z. B. Hauslicht) – er wird nicht übernommen.</p>
    <div class="card list">${types.map((t) => `<button class="srow tyrow" data-ty="${esc(t.model)}"><span class="sval left"><b>${t.count}×</b> ${esc(t.model)}</span><span class="muted">${t.footprint ? t.footprint + "ch" : "?"}</span><span class="tyx">${ICON.x}</span></button><button class="mini tyren" data-tren="${esc(t.model)}" aria-label="${esc(t.model)} umbenennen">${svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 18)}</button>`).join("")}</div>
    <p class="muted small">${fids.length ? `FID ${Math.min(...fids)}–${Math.max(...fids)} · ` : ""}Universen ${[...new Set(res.fixtures.map((f) => f.universe))].sort((a, b) => a - b).join(", ")}${noFid ? ` · ${noFid} ohne FID` : ""}${dup ? ` · ${dup} FIDs doppelt` : ""}. Kanalzahl aus den Adressabständen geschätzt.</p>
    ${res.info && (res.info.format || res.info.text) ? `<p class="muted small"><b>${esc([res.info.format, res.info.text ? "Maßstab " + res.info.text : ""].filter(Boolean).join(" · "))}</b>${res.info.note ? " – " + esc(res.info.note) : ""}</p>` : ""}
    <label class="check"><input type="checkbox" id="pdfBg" checked><span>Zeichnung als Hintergrund im Plan zeigen</span></label>
    <button class="big amber" id="pdfOk">Als Plan übernehmen</button><button class="big dark" id="pdfNo">Abbrechen</button>`, (b) => {
    draw(b);
    $$("[data-ty]", b).forEach((r) => (r.onclick = () => { const m = r.dataset.ty; off.has(m) ? off.delete(m) : off.add(m); draw(b); }));
    $$("[data-tren]", b).forEach((r) => (r.onclick = () => {
      const from = r.dataset.tren;
      renameType(from, (to) => {
        res.fixtures.forEach((f) => { if (f.model === from) f.model = to; });
        const t = res.types.find((x) => x.model === from), t2 = res.types.find((x) => x.model === to);
        if (t && t2 && t !== t2) { t2.count += t.count; res.types.splice(res.types.indexOf(t), 1); } else if (t) t.model = to;
        if (off.delete(from)) off.add(to);
        pdfImportSheet(file, res, off, info);
      });
      // Abbrechen (Blatt geschlossen ohne Speichern) → Übersicht wieder zeigen
      U.onSheetClose = () => setTimeout(() => { if (!sheetOpen()) pdfImportSheet(file, res, off, info); }, 0);
    }));
    $("#pdfNo", b).onclick = closeSheet;
    $("#pdfOk", b).onclick = async () => {
      const withBg = $("#pdfBg", b).checked;
      const use = off.size ? { ...res, fixtures: res.fixtures.filter((f) => !off.has(f.model)), types: res.types.filter((t) => !off.has(t.model)) } : res;
      if (!(await importCsv(window.PdfPlan.toCsv(use), file.name.replace(/\.pdf$/i, "")))) return;
      if (withBg) {
        sheet(`<h2>Zeichnung wird übernommen …</h2>${spinner("Das dauert bei großen Plänen ein paar Sekunden.")}`);
        try { const bg = await window.PdfPlan.renderBg(use); if (bg) await api("/api/simple/plan_bg", bg); }
        catch (e) { toast("Zeichnung nicht übernommen: " + (e.message || e), true); }
      }
      await keepPdf(res);
      closeSheet(); planChanged();
    };
  });
}

// ------------------------------------------------------------ Planansicht: Lampen an ihrer Position, zoomen, antippen
const PV = { data: null, bgFor: "", bgImg: null, bgRect: null, proc: {}, nn: 0, nnFor: "" };
const goodSt = (s) => s === "ok" || s === "visual_ok";
function statusColor(s, T = THEME) { return goodSt(s) ? T.green : s === "unknown" ? T.gray : s === "address" || s === "mode" ? T.amber : T.red; }
async function loadPV(model) {
  const d = await api("/api/simple/planview", { model: model || null });
  if (!d || d.ok === false) return null;
  PV.data = d;
  const key = d.bg ? `${d.cur}:${d.bg.v}` : "";
  if (key !== PV.bgFor) { PV.bgFor = key; PV.bgImg = null; PV.proc = {}; if (key) loadBg(key); }
  const nk = `${d.cur}:${d.total}`;
  if (nk !== PV.nnFor) { PV.nnFor = nk; PV.nn = medianNN(d.fixtures); }
  PlanView.all.forEach((v) => v.draw());
  const c = $("#pvCount"); if (c && U.screen === "check") c.textContent = `${d.good} von ${d.total} OK`;
  return d;
}
async function loadBg(key) {
  const b = await api("/api/simple/plan_bg", {});
  if (PV.bgFor !== key || !b || !b.data) return;
  const img = new Image();
  img.onload = () => { if (PV.bgFor !== key) return; PV.bgImg = img; PV.bgRect = { x0: b.x0, y0: b.y0, w: b.w, h: b.h }; PV.proc = {}; PlanView.all.forEach((v) => v.draw()); };
  img.src = b.data;
}
function medianNN(F) {
  if (F.length < 2) return 1e9;
  const d = F.map((a) => { let m = Infinity; for (const b of F) if (a !== b) { const q = Math.hypot(a.x - b.x, a.y - b.y); if (q > 0 && q < m) m = q; } return m; }).filter(isFinite).sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)] || 1e9;
}
// Zeichnung entfärben und abdunkeln (dunkles Design) bzw. aufhellen – damit die Punkte gut sichtbar bleiben
function procBg(dark, print = false) {
  const k = print ? "p" : dark ? "d" : "l";
  if (PV.proc[k]) return PV.proc[k];
  if (!PV.bgImg) return null;
  const img = PV.bgImg, c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  try {
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    const P = dark ? [11, 13, 15] : [255, 255, 255], L = dark ? [118, 126, 136] : print ? [120, 124, 130] : [150, 156, 164];
    for (let i = 0; i < p.length; i += 4) {
      const g = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255, ink = Math.min(1, (1 - g) * 1.3);
      p[i] = P[0] + (L[0] - P[0]) * ink; p[i + 1] = P[1] + (L[1] - P[1]) * ink; p[i + 2] = P[2] + (L[2] - P[2]) * ink;
    }
    x.putImageData(d, 0, 0);
  } catch (e) { /* dann unverändert */ }
  return (PV.proc[k] = c);
}
window.addEventListener("rdm-theme", () => PlanView.all.forEach((v) => v.draw()));

class PlanView {
  // o: mode "addr"|"check", zoom (verschieben/zoomen), pickable(f), onTap(f), pickId(), curUid(), blink
  constructor(cv, key, o = {}) {
    this.cv = cv; this.o = o;
    this.v = PlanView.views[key] || (PlanView.views[key] = { s: 0 });
    this.ptr = new Map(); this.moved = false; this.pinch = null;
    PlanView.all.add(this);
    cv.style.touchAction = o.zoom ? "none" : "pan-y";
    cv.addEventListener("pointerdown", (e) => this.down(e));
    cv.addEventListener("pointermove", (e) => this.move(e));
    cv.addEventListener("pointerup", (e) => this.up(e));
    cv.addEventListener("pointercancel", (e) => { this.ptr.delete(e.pointerId); this.moved = true; if (this.ptr.size < 2) this.pinch = null; });
    if (o.zoom) cv.addEventListener("wheel", (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); this.zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    requestAnimationFrame(() => this.draw());
  }
  alive() { if (!this.cv.isConnected) { PlanView.all.delete(this); return false; } return true; }
  dataKey() { return PV.data ? `${PV.data.cur}:${PV.data.total}` : ""; }
  bounds() {
    const F = (PV.data && PV.data.fixtures) || [];
    if (!F.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    F.forEach((f) => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x); y1 = Math.max(y1, f.y); });
    return { x0, y0, x1, y1 };
  }
  fit(W = this.cv.clientWidth, H = this.cv.clientHeight) {
    const b = this.bounds(); if (!b || !W || !H) return;
    const m = 22, bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0), s = Math.min((W - 2 * m) / bw, (H - 2 * m) / bh);
    Object.assign(this.v, { s, fitS: s, tx: (W - bw * s) / 2 - b.x0 * s, ty: (H - bh * s) / 2 - b.y0 * s, W, H, key: this.dataKey() });
  }
  ensure(W, H) {
    const v = this.v;
    if (!v.s || v.key !== this.dataKey()) return this.fit(W, H);
    if (v.W !== W || v.H !== H) { // Größe geändert: Ausschnitt um die Mitte behalten
      const cx = (v.W / 2 - v.tx) / v.s, cy = (v.H / 2 - v.ty) / v.s, f = Math.min(W / v.W, H / v.H);
      v.s *= f; v.fitS *= f; v.tx = W / 2 - cx * v.s; v.ty = H / 2 - cy * v.s; v.W = W; v.H = H;
    }
  }
  zoomAt(f, cx, cy) {
    const v = this.v; if (!v.s) return;
    const ns = clamp(v.s * f, v.fitS * 0.6, v.fitS * 24), wx = (cx - v.tx) / v.s, wy = (cy - v.ty) / v.s;
    v.s = ns; v.tx = cx - wx * ns; v.ty = cy - wy * ns; this.draw();
  }
  zoomBy(f) { this.zoomAt(f, this.cv.clientWidth / 2, this.cv.clientHeight / 2); }
  centerOn(f) { // Lampe in die Mitte holen (ohne Zoom zu ändern)
    const v = this.v; if (!v.s) return; v.tx = this.cv.clientWidth / 2 - f.x * v.s; v.ty = this.cv.clientHeight / 2 - f.y * v.s; this.draw();
  }
  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  down(e) {
    try { this.cv.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
    const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.ptr.size === 1) { this.start = { ...p, tx: this.v.tx, ty: this.v.ty }; this.moved = false; this.wasPinch = false; }
    else if (this.ptr.size === 2 && this.o.zoom) {
      const [a, b] = [...this.ptr.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, s: this.v.s, tx: this.v.tx, ty: this.v.ty }; this.wasPinch = true;
    }
  }
  move(e) {
    if (!this.ptr.has(e.pointerId)) return;
    const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.pinch && this.ptr.size === 2) {
      const [a, b] = [...this.ptr.values()], P = this.pinch, v = this.v;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const ns = clamp(P.s * d / P.d, v.fitS * 0.6, v.fitS * 24), wx = (P.cx - P.tx) / P.s, wy = (P.cy - P.ty) / P.s;
      v.s = ns; v.tx = cx - wx * ns; v.ty = cy - wy * ns; this.moved = true; this.draw();
    } else if (this.ptr.size === 1 && this.start) {
      const dx = p.x - this.start.x, dy = p.y - this.start.y;
      if (!this.moved && Math.hypot(dx, dy) > 9) this.moved = true;
      if (this.moved && this.o.zoom && !this.wasPinch) { this.v.tx = this.start.tx + dx; this.v.ty = this.start.ty + dy; this.draw(); }
    }
  }
  up(e) {
    if (!this.ptr.has(e.pointerId)) return;
    const p = this.pos(e); this.ptr.delete(e.pointerId);
    if (this.ptr.size < 2) this.pinch = null;
    if (this.ptr.size === 0 && !this.moved && !this.wasPinch && this.o.onTap) {
      const f = this.hit(p.x, p.y, true), any = f ? null : this.hit(p.x, p.y, false);
      this.o.onTap(f, any);
    }
  }
  hit(x, y, onlyPickable) {
    let best = null, bd = 28;
    (this.pts || []).forEach(([f, X, Y]) => {
      if (onlyPickable && this.o.pickable && !this.o.pickable(f)) return;
      const d = Math.hypot(X - x, Y - y); if (d < bd) { bd = d; best = f; }
    });
    return best;
  }
  draw() {
    if (!this.alive()) return;
    const cv = this.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPlan(ctx, W, H, this, this.o);
  }
}
PlanView.views = {}; PlanView.all = new Set();
setInterval(() => PlanView.all.forEach((v) => v.o.blink && v.draw()), 300);

// Zeichnen – auch für das Bild im Prüfprotokoll (o.print)
function drawPlan(ctx, W, H, view, o) {
  const T = o.print ? { ...THEME, planbg: "#ffffff", text: "#111418", off: "#c4c9cf", green: "#12a150", red: "#d93025", amber: "#e39400", gray: "#8a929c" } : THEME;
  ctx.fillStyle = T.planbg; ctx.fillRect(0, 0, W, H);
  const d = PV.data; if (!d || !d.fixtures.length) return;
  view.ensure(W, H);
  const v = view.v, bg = procBg(!o.print && T.dark, o.print);
  if (bg && PV.bgRect) { const r = PV.bgRect; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(bg, v.tx + r.x0 * v.s, v.ty + r.y0 * v.s, r.w * v.s, r.h * v.s); }
  const addr = o.mode === "addr", rel = v.s / (v.fitS || v.s), R = clamp(5 * Math.sqrt(rel), 5, 11) * (o.print ? 2.2 : 1);
  const pts = d.fixtures.map((f) => [f, v.tx + f.x * v.s, v.ty + f.y * v.s]);
  view.pts = pts;
  const inView = (X, Y) => X > -30 && Y > -30 && X < W + 30 && Y < H + 30;
  const order = addr ? pts.slice().sort((a, b) => (a[0].sel ? 1 : 0) - (b[0].sel ? 1 : 0)) : pts;
  for (const [f, X, Y] of order) {
    if (!inView(X, Y)) continue;
    const c = addr ? (f.sel ? (goodSt(f.status) ? T.green : T.red) : T.off) : statusColor(f.status, T);
    const r = addr && !f.sel ? R * 0.55 : R;
    ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fillStyle = c; ctx.fill();
    if (bg || o.print) { ctx.lineWidth = o.print ? 2 : 1.5; ctx.strokeStyle = T.planbg; ctx.stroke(); }
  }
  // FID-Nummern, sobald genug Platz ist
  if (PV.nn * v.s > (o.print ? 44 : 26)) {
    ctx.font = `700 ${o.print ? 24 : 11}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const [f, X, Y] of pts) {
      if ((addr && !f.sel) || f.fid == null || !inView(X, Y)) continue;
      ctx.lineWidth = o.print ? 5 : 3; ctx.strokeStyle = T.planbg; ctx.strokeText(f.fid, X + R + 3, Y); ctx.fillStyle = T.text; ctx.fillText(f.fid, X + R + 3, Y);
    }
  }
  const ring = (X, Y, r, c, w) => { ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
  const pick = o.pickId ? o.pickId() : null, cur = o.curUid ? o.curUid() : null, blink = Math.floor(Date.now() / 300) % 2 === 0;
  for (const [f, X, Y] of pts) {
    if (pick != null && f.id === pick) { ring(X, Y, R + 8, T.planbg, 7); ring(X, Y, R + 8, T.amber, 4); }
    if (cur && f.uid === cur && blink) ring(X, Y, R + 4, T.text, 2.5);
  }
}
// Knöpfe am Plan: "all" = +, −, alles, groß · "zoom" = ohne groß · "full" = nur groß (Plan im Bildschirm ist nicht verschiebbar)
const zoomBtns = (set = "all") => `<div class="zbtns">${set !== "full" ? `<button class="zb" data-z="in" aria-label="Vergrößern">${ICON.plus}</button><button class="zb" data-z="out" aria-label="Verkleinern">${ICON.minus}</button>
  <button class="zb" data-z="fit" aria-label="Alles zeigen">${ICON.fit}</button>` : ""}${set !== "zoom" ? `<button class="zb" data-z="full" aria-label="Plan groß">${ICON.full}</button>` : ""}</div>`;
function bindZoom(el, view, onFull) {
  $$("[data-z]", el).forEach((b) => (b.onclick = (e) => {
    e.stopPropagation();
    const z = b.dataset.z;
    if (z === "in") view.zoomBy(1.6); else if (z === "out") view.zoomBy(1 / 1.6); else if (z === "fit") { view.fit(); view.draw(); } else if (z === "full" && onFull) onFull();
  }));
}

// Plan im Vollbild (zoomen, verschieben, antippen); unten Platz für Bedienelemente
let PF = null;
const planFullOpen = () => !!PF;
function planFull(o) {
  const el = $("#pvfull");
  el.innerHTML = `<div class="pvf-head"><button class="icon" id="pvfClose" aria-label="Schließen">${ICON.x}</button><b>${o.title || "Plan"}</b><span class="muted" id="pvfCount"></span></div>
    <div class="pvf-wrap"><canvas class="pvc" id="pvfCv"></canvas>${zoomBtns("zoom")}</div><div class="pvf-foot" id="pvfFoot"></div>`;
  el.classList.remove("hidden"); document.body.classList.add("noscroll");
  PF = { o, view: new PlanView($("#pvfCv", el), o.key || "full", { ...o, zoom: true }) };
  bindZoom(el, PF.view);
  $("#pvfClose", el).onclick = planFullClose;
  planFullUpdate(); litBar(); updateVolKeys();
}
function planFullUpdate() {
  if (!PF) return;
  const c = $("#pvfCount"); if (c && PF.o.count) c.textContent = PF.o.count();
  const f = $("#pvfFoot"); if (f && PF.o.footer) { f.innerHTML = PF.o.footer(); if (PF.o.bindFooter) PF.o.bindFooter(f); }
  PF.view.draw();
}
function planFullClose() {
  if (!PF) return;
  const o = PF.o; PF = null;
  $("#pvfull").classList.add("hidden"); $("#pvfull").innerHTML = ""; document.body.classList.remove("noscroll");
  if (o.onClose) o.onClose();
  litBar(); updateVolKeys();
}

// ------------------------------------------------------------ Plan ansehen: Zeichnung groß, Maß nehmen, markieren, 3D (MVR)
const VW = { open: false, cur: null, view: null, v3: null, mode: "2d", tool: "hand", color: "#e5484d", docs: {}, geo: {}, kind: "", last: null, lit: new Set(), move: { pan: 0.5, tilt: 0.5, kind: "", size: 0.1, speed: 4 } };      // move: nur für diese Sitzung – nach dem Neustart fährt nichts von selbst los
const VW_COLORS = ["#e5484d", "#2f7df6", "#1f9d55", "#f59f00"];
const VICON = {
  hand: svg('<path d="M8 12V5.5a1.5 1.5 0 013 0V11m0-1V4.5a1.5 1.5 0 013 0V11m0-4.5a1.5 1.5 0 013 0V14a7 7 0 01-7 7h-1a6 6 0 01-5-2.7L3.5 14a1.5 1.5 0 012.6-1.5L8 15"/>', 22, 2),
  ruler: svg('<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>', 22, 2),
  pen: svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>', 22, 2),
  pin: svg('<path d="M12 21s6-5.5 6-10a6 6 0 10-12 0c0 4.500 6 10 6 10z"/><circle cx="12" cy="11" r="2"/>', 22, 2),
  erase: svg('<path d="M4 16l9-9 6 6-6 6H8z"/><path d="M11 9l6 6M4 20h16"/>', 22, 2),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.500.400.900 1 .900 1.600V16h5.200v-.500c0-.600.300-1.200.900-1.600A6 6 0 0012 3z"/>', 22, 2),
  frame: svg('<path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3" /><circle cx="12" cy="12" r="2.200"/>', 20, 2),
  move: svg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>', 20, 2),
  expand: svg('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', 22, 2),
  undo: svg('<path d="M8 5L3 10l5 5"/><path d="M3 10h10a6 6 0 010 12h-2"/>', 22, 2.2),
  cube: svg('<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M4 7.500l8 4.500 8-4.500M12 12v9"/>', 22, 2),
};
const viewerOpen = () => VW.open;
const planIsMvr = () => !!(U.patch.plan && (U.patch.plan.yup || Array.isArray(U.patch.plan.trusses)));
const fix3d = () => (U.patch.fixtures || []).filter((f) => f.x != null && f.y != null && f.z != null);
const canView = () => !!(U.patch.plan && (U.patch.plan.pdf || U.patch.plan.bg)) || hasPos();
const fmtLen = (m) => (m >= 100 ? m.toFixed(1) : m.toFixed(2)).replace(".", ",") + " m";
const u8b64 = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

// Plan-PDF ablegen (in Stücken) und wieder holen
async function storePdf(bytes, meta) {
  const pj = await api("/api/simple/projects");
  if (pj.cur) VW.docs[pj.cur] = { bytes, page_no: meta.page };                 // für diese Sitzung reicht der Arbeitsspeicher
  if (bytes.length > 30e6) return false;
  const CH = 600000, n = Math.ceil(bytes.length / CH);
  for (let i = 0; i < n; i++) {
    const r = await api("/api/simple/plan_pdf", { i, n, size: bytes.length, ...meta, data: b64u8(bytes.subarray(i * CH, (i + 1) * CH)) });
    if (!r || r.ok === false) return false;
  }
  return true;
}
async function loadPdfDoc(cur) {
  const d = VW.docs[cur] || (VW.docs[cur] = {}), meta = U.patch.plan.pdf;
  if (d.page) return d;
  if (!d.bytes && meta) {
    const parts = [];
    for (let i = 0; i < meta.n; i++) { const r = await api("/api/simple/plan_pdf", { i }); if (!r.data) return null; parts.push(u8b64(r.data)); }
    const u = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; parts.forEach((p) => { u.set(p, o); o += p.length; });
    d.bytes = u; d.page_no = meta.page;
  }
  if (!d.bytes) return null;
  const r = await window.PdfPlan.openPdf(d.bytes.slice(), d.page_no || 1);
  Object.assign(d, { page: r.page, w: r.w, h: r.h });
  return d;
}

// ---- 3D-Objekte aus dem MVR (Traversen, Bühne, Gebäude): laden und zeichnen
async function loadGeo(cur) {
  if (cur in VW.geo) return VW.geo[cur];
  if (!(U.patch.plan || {}).geo) return (VW.geo[cur] = null);
  let g = null;
  try { const r = await api("/api/simple/plan_geo", {}); if (r && r.data) g = JSON.parse(r.data); } catch (e) { g = null; }
  if (!g) return (VW.geo[cur] = null);
  const meshes = g.meshes.map((m) => { const v = u8b64(m.v), e = u8b64(m.e);
    return { bb: m.bb, v: new Float32Array(v.buffer, 0, v.length >> 2), e: m.w === 16 ? new Uint16Array(e.buffer, 0, e.length >> 1) : new Uint32Array(e.buffer, 0, e.length >> 2) }; });
  const inst = g.inst.map((i) => { const M = i.m, mesh = meshes[i.k], bb = mesh.bb, box = new Float32Array(24);
    for (let c = 0; c < 8; c++) { const x = c & 1 ? bb[3] : bb[0], y = c & 2 ? bb[4] : bb[1], z = c & 4 ? bb[5] : bb[2];
      box[c * 3] = M[9] + x * M[0] + y * M[3] + z * M[6]; box[c * 3 + 1] = M[10] + x * M[1] + y * M[4] + z * M[7]; box[c * 3 + 2] = M[11] + x * M[2] + y * M[5] + z * M[8]; }
    return { mesh, M, t: i.t, n: i.n, l: i.l, box, sb: new Float32Array(16), size: 0 }; });
  let hidden = []; try { hidden = JSON.parse(localStorage.getItem("rdm.layers." + cur) || "[]"); } catch (e) { hidden = []; }
  return (VW.geo[cur] = { layers: g.layers || [""], meshes, inst, hidden: new Set(hidden.map((n) => (g.layers || []).indexOf(n)).filter((i) => i >= 0)) });
}
const BOX_E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
let GEO_SX = new Float32Array(4096), GEO_SY = new Float32Array(4096);
// pr.pt(x, y, z) rechnet einen Punkt auf den Bildschirm (pr.X, pr.Y) und sagt, ob er sichtbar vor der Kamera liegt.
// mode: "detail" = Drahtgitter für die größten Objekte bis zum Budget, "box" = nur Quader, "fast" = Quader, kleine weglassen
function geoRender(c, G, pr, W, H, mode, budget) {
  const vis = [], minSize = mode === "fast" ? 12 : 4;
  for (const it of G.inst) {
    if (G.hidden.has(it.l)) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0; const b = it.box, sb = it.sb;
    for (let k = 0; k < 8; k++) { if (pr.pt(b[k * 3], b[k * 3 + 1], b[k * 3 + 2])) { const X = pr.X, Y = pr.Y; sb[k * 2] = X; sb[k * 2 + 1] = Y; n++; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; } else sb[k * 2] = NaN; }
    if (!n || x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
    it.size = Math.max(x1 - x0, y1 - y0); if (it.size < minSize) continue;
    vis.push(it);
  }
  if (mode === "detail") vis.sort((a, b) => b.size - a.size);
  const paths = { truss: new Path2D(), obj: new Path2D(), screen: new Path2D() }; let used = 0;
  for (const it of vis) {
    const p = paths[it.t] || paths.obj, m = it.mesh, ne = m.e.length >> 1;
    if (mode === "detail" && it.size >= 14 && ne && used + ne <= budget) {
      used += ne; const v = m.v, nv = (v.length / 3) | 0, M = it.M;
      if (GEO_SX.length < nv) { GEO_SX = new Float32Array(nv * 2); GEO_SY = new Float32Array(nv * 2); }
      for (let i = 0; i < nv; i++) { const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
        if (pr.pt(M[9] + x * M[0] + y * M[3] + z * M[6], M[10] + x * M[1] + y * M[4] + z * M[7], M[11] + x * M[2] + y * M[5] + z * M[8])) { GEO_SX[i] = pr.X; GEO_SY[i] = pr.Y; } else GEO_SX[i] = NaN; }
      const e = m.e; for (let k = 0; k < e.length; k += 2) { const a = e[k], b2 = e[k + 1]; if (GEO_SX[a] === GEO_SX[a] && GEO_SX[b2] === GEO_SX[b2]) { p.moveTo(GEO_SX[a], GEO_SY[a]); p.lineTo(GEO_SX[b2], GEO_SY[b2]); } }
    } else { const sb = it.sb; for (let k = 0; k < 24; k += 2) { const a = BOX_E[k] * 2, b2 = BOX_E[k + 1] * 2; if (sb[a] === sb[a] && sb[b2] === sb[b2]) { p.moveTo(sb[a], sb[a + 1]); p.lineTo(sb[b2], sb[b2 + 1]); } } }
  }
  const light = document.documentElement.classList.contains("light");
  c.lineWidth = 1; c.globalAlpha = light ? 0.36 : 0.4; c.strokeStyle = light ? "#6b7280" : "#8a95a3"; c.stroke(paths.obj);
  c.globalAlpha = 0.95; c.strokeStyle = light ? "#1d6fe0" : "#4f9dff"; c.lineWidth = 1.4; c.stroke(paths.screen);
  c.strokeStyle = light ? "#2b3340" : "#d3dae2"; c.lineWidth = 1.2; c.stroke(paths.truss); c.globalAlpha = 1;
  return used;
}
const rrect = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };

// ---- 2D-Ansicht
class DocView {
  constructor(cv, o) {
    this.cv = cv; this.o = o; this.v = { s: 0, tx: 0, ty: 0 }; this.ptr = new Map(); this.marks = o.marks || []; this.hist = [];
    this.base = null; this.sharp = null; this.pre = null; this.task = null; this.cur = null; this.pendA = null; this.loupe = null;
    cv.style.touchAction = "none";
    cv.addEventListener("pointerdown", (e) => this.down(e));
    cv.addEventListener("pointermove", (e) => this.move(e));
    cv.addEventListener("pointerup", (e) => this.up(e));
    cv.addEventListener("pointercancel", (e) => { this.ptr.delete(e.pointerId); this.cur = null; this.drag = null; this.loupe = null; if (this.ptr.size < 2) this.pinch = null; this.draw(); });
    cv.addEventListener("wheel", (e) => { e.preventDefault(); const p = this.pos(e); this.zoomAt(e.deltaY < 0 ? 1.25 : 0.8, p.x, p.y); }, { passive: false });
    this.ro = new ResizeObserver(() => { if (!cv.isConnected) return this.ro.disconnect(); const first = !this.v.s; this.size(); if (first) this.fit(); this.changed(); });
    this.ro.observe(cv);
  }
  // eingebettet (Reiter Testen) bringt die Ansicht ihr eigenes Werkzeug mit
  get tool() { return this.o.tool ? this.o.tool() : VW.tool; }
  get rectOn() { return this.o.rect ? this.o.rect() : VW.rect; }
  size() { const r = this.cv.getBoundingClientRect(); this.dpr = Math.min(window.devicePixelRatio || 1, 2.5); this.w = r.width; this.h = r.height;
    const W = Math.round(r.width * this.dpr), H = Math.round(r.height * this.dpr); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } }
  fit() { const W = this.o.world, m = 10; if (!this.w) return; this.fitS = Math.min((this.w - 2 * m) / W.w, (this.h - 2 * m) / W.h);
    this.v.s = this.fitS; this.v.tx = (this.w - W.w * this.v.s) / 2 - W.x * this.v.s; this.v.ty = (this.h - W.h * this.v.s) / 2 - W.y * this.v.s; }
  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  toW(x, y) { return [(x - this.v.tx) / this.v.s, (y - this.v.ty) / this.v.s]; }
  toS(X, Y) { return [X * this.v.s + this.v.tx, Y * this.v.s + this.v.ty]; }
  zoomAt(f, x, y) { const s2 = Math.min(Math.max(this.v.s * f, this.fitS * 0.5), this.fitS * (this.o.page ? 60 : 80)), k = s2 / this.v.s;
    this.v.tx = x - (x - this.v.tx) * k; this.v.ty = y - (y - this.v.ty) * k; this.v.s = s2; this.changed(); }
  zoomBy(f) { this.zoomAt(f, this.w / 2, this.h / 2); }
  changed() { if (this.o.geo) { this.fastGeo = true; clearTimeout(this.tGeo); this.tGeo = setTimeout(() => { this.fastGeo = false; this.draw(); }, 180); }
    this.draw(); clearTimeout(this.tSharp); this.tSharp = setTimeout(() => this.sharpen(), 260); }
  // Ausschnitt in Bildschirmschärfe aus dem PDF nachzeichnen
  async sharpen() {
    const page = this.o.page, W = this.o.world; if (!page || !this.w) return;
    const [ax, ay] = this.toW(0, 0), [bx, by] = this.toW(this.w, this.h);
    const vis = { x0: Math.max(W.x, ax), y0: Math.max(W.y, ay), x1: Math.min(W.x + W.w, bx), y1: Math.min(W.y + W.h, by) };
    if (vis.x1 - vis.x0 < 1 || vis.y1 - vis.y0 < 1) return;
    const mx = (vis.x1 - vis.x0) * 0.2, my = (vis.y1 - vis.y0) * 0.2;
    const r = { x0: Math.max(W.x, vis.x0 - mx), y0: Math.max(W.y, vis.y0 - my) }; r.w = Math.min(W.x + W.w, vis.x1 + mx) - r.x0; r.h = Math.min(W.y + W.h, vis.y1 + my) - r.y0;
    const whole = r.w >= W.w - 1 && r.h >= W.h - 1;
    let k = this.v.s * this.dpr; if (whole) k = Math.max(k, 1800 / Math.max(W.w, W.h));
    k = Math.min(k, 2800 / r.w, 2800 / r.h, Math.sqrt(5.5e6 / (r.w * r.h)));
    const good = (L) => L && L.x0 <= vis.x0 + 0.5 && L.y0 <= vis.y0 + 0.5 && L.x0 + L.w >= vis.x1 - 0.5 && L.y0 + L.h >= vis.y1 - 0.5 && L.k >= k * 0.8;
    if (good(this.base) || good(this.sharp)) return;
    if (this.task) this.task.cancel();
    const job = window.PdfPlan.renderRegion(page, r, k); this.task = job; this.busy(true);
    try {
      const canvas = await job.promise; if (this.task !== job) return;
      const L = { canvas, ...r, k }; if (whole && !this.base) { this.base = L; if (this.o.onBase) this.o.onBase(L); } else this.sharp = L;
      this.draw();
    } catch (e) { /* abgebrochen: der nächste Ausschnitt läuft schon */ }
    finally { if (this.task === job) { this.task = null; this.busy(false); } }
  }
  busy(on) { const b = this.o.busyEl ? this.o.busyEl() : $("#vwBusy"); if (b) b.classList.toggle("hidden", !on); }
  // ---- Markierungen
  snap() { this.hist.push(JSON.stringify(this.marks)); if (this.hist.length > 40) this.hist.shift(); }
  commit() { clearTimeout(this.tSave); this.tSave = setTimeout(() => api("/api/simple/marks", { marks: this.marks }), 500); if (this.o.onMarks) this.o.onMarks(); this.draw(); }
  undo() { if (!this.hist.length) return false; this.marks = JSON.parse(this.hist.pop()); this.pendA = null; this.commit(); return true; }
  lenOf(m) { const mm = this.o.mm(); return mm ? Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) * mm / 1000 : null; }
  hitMark(x, y, R = 18) {
    const seg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0; return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); };
    let best = -1, bd = R;
    this.marks.forEach((m, i) => {
      let d = Infinity;
      if (m.t === "note") d = Math.hypot(...this.toS(...m.p).map((v, k) => v - (k ? y : x))) - 6;
      else if (m.t === "dim") d = seg(x, y, this.toS(...m.a), this.toS(...m.b));
      else for (let k = 0; k + 3 < m.pts.length; k += 2) d = Math.min(d, seg(x, y, this.toS(m.pts[k], m.pts[k + 1]), this.toS(m.pts[k + 2], m.pts[k + 3])));
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  hitEnd(x, y) { for (let i = this.marks.length - 1; i >= 0; i--) { const m = this.marks[i]; if (m.t !== "dim") continue;
    for (const e of ["a", "b"]) { const [sx, sy] = this.toS(...m[e]); if (Math.hypot(sx - x, sy - y) < 24) return { m, e }; } } return null; }
  hitDot(x, y, R = 22) { let best = null, bd = R; (this.o.dots ? this.o.dots() : []).forEach((f) => { const [sx, sy] = this.toS(f.x, f.y), d = Math.hypot(sx - x, sy - y); if (d < bd) { bd = d; best = f; } }); return best; }
  // Messpunkt: bei Plänen ohne Zeichnung auf die nächste Lampe einrasten
  measurePt(x, y) { const f = this.o.page ? null : this.hitDot(x, y, 16); return f ? [f.x, f.y] : this.toW(x, y); }
  // ---- Finger
  down(e) {
    try { this.cv.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()]; this.cur = null; this.drag = null; this.loupe = null; this.sel = null;
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, s: this.v.s, tx: this.v.tx, ty: this.v.ty }; this.wasPinch = true; return; }
    if (this.ptr.size > 2) return;
    this.start = { ...p, tx: this.v.tx, ty: this.v.ty }; this.moved = false; this.wasPinch = false;
    const t = this.tool;
    if (t === "pen") { this.snap(); this.cur = { t: "pen", c: VW.color, pts: this.toW(p.x, p.y) }; }
    else if (t === "dim") { const h = this.hitEnd(p.x, p.y); if (h) { this.snap(); this.drag = h; } }
    else if (t === "erase") this.eraseAt(p.x, p.y, true);
    else if (t === "lit" && this.rectOn) this.sel = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  }
  move(e) {
    if (!this.ptr.has(e.pointerId)) return; const p = this.pos(e); this.ptr.set(e.pointerId, p);
    if (this.pinch && this.ptr.size >= 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, P = this.pinch;
      const s2 = Math.min(Math.max(P.s * d / P.d, this.fitS * 0.5), this.fitS * (this.o.page ? 60 : 80)), k = s2 / P.s;
      this.v.s = s2; this.v.tx = cx - (P.cx - P.tx) * k; this.v.ty = cy - (P.cy - P.ty) * k; return this.changed(); }
    if (this.wasPinch || !this.start) return;
    const dx = p.x - this.start.x, dy = p.y - this.start.y; if (!this.moved && Math.hypot(dx, dy) > 8) this.moved = true;
    if (!this.moved) return;
    const t = this.tool;
    if (t === "pen" && this.cur) { const n = this.cur.pts.length, [lx, ly] = this.toS(this.cur.pts[n - 2], this.cur.pts[n - 1]); if (Math.hypot(p.x - lx, p.y - ly) >= 3) { this.cur.pts.push(...this.toW(p.x, p.y)); this.draw(); } }
    else if (t === "dim") {
      if (this.drag) this.drag.m[this.drag.e] = this.measurePt(p.x, p.y);
      else { if (!this.cur) { this.pendA = null; this.cur = { t: "dim", c: VW.color, a: this.measurePt(this.start.x, this.start.y), b: null }; } this.cur.b = this.measurePt(p.x, p.y); }
      this.loupe = p; this.draw(); if (this.o.onMeasure) this.o.onMeasure(this.drag ? this.drag.m : this.cur);
    } else if (t === "erase") this.eraseAt(p.x, p.y, false);
    else if (t === "lit" && this.sel) { this.sel.x1 = p.x; this.sel.y1 = p.y; this.draw(); }
    else { this.v.tx = this.start.tx + dx; this.v.ty = this.start.ty + dy; this.changed(); }
  }
  up(e) {
    if (!this.ptr.has(e.pointerId)) return; const p = this.pos(e); this.ptr.delete(e.pointerId);
    if (this.ptr.size < 2) this.pinch = null;
    if (this.ptr.size > 0 || this.wasPinch) { if (!this.ptr.size) { this.cur = null; this.drag = null; this.loupe = null; this.sel = null; this.draw(); } return; }
    const t = this.tool; this.loupe = null;
    if (this.sel) { const q = this.sel; this.sel = null;
      if (this.moved) { const ax = Math.min(q.x0, q.x1), bx = Math.max(q.x0, q.x1), ay = Math.min(q.y0, q.y1), by = Math.max(q.y0, q.y1);
        const l = this.o.dots().filter((f) => { const [x, y] = this.toS(f.x, f.y); return x >= ax && x <= bx && y >= ay && y <= by; }); this.o.onLightMany(l); this.draw(); return; }
      this.draw(); }
    if (t === "pen") { if (this.cur && this.cur.pts.length >= 4) { this.marks.push(this.cur); this.cur = null; this.commit(); } else { this.cur = null; this.hist.pop(); this.draw(); } return; }
    if (t === "dim") {
      if (this.drag) { const m = this.drag.m; this.drag = null; this.commit(); if (this.o.onMeasure) this.o.onMeasure(m); return; }
      if (this.cur && this.cur.b) { this.snap(); const m = this.cur; this.cur = null; this.marks.push(m); this.commit(); if (this.o.onMeasure) this.o.onMeasure(m); return; }
      if (!this.moved) {
        const w = this.measurePt(p.x, p.y);
        if (this.pendA) { this.snap(); const m = { t: "dim", c: VW.color, a: this.pendA, b: w }; this.pendA = null; this.marks.push(m); this.commit(); if (this.o.onMeasure) this.o.onMeasure(m); }
        else { this.pendA = w; this.draw(); if (this.o.onMeasure) this.o.onMeasure(null); }
      }
      return;
    }
    if (t === "erase" || this.moved) return;
    if (t === "lit") { const f = this.hitDot(p.x, p.y, 26); if (f) this.o.onLight(f); return; }
    const hi = this.hitMark(p.x, p.y, 20), hm = hi >= 0 ? this.marks[hi] : null;
    if (hm && hm.t === "note") return this.o.onNote(hm);
    if (t === "note") return this.o.onNote(null, this.toW(p.x, p.y));
    if (hm && hm.t === "dim" && this.o.onMeasure) return this.o.onMeasure(hm, true);
    const f = this.o.page ? null : this.hitDot(p.x, p.y); if (f && this.o.onDot) this.o.onDot(f);
  }
  eraseAt(x, y, first) { const i = this.hitMark(x, y, 16); if (i < 0) return; if (first || !this.erasing) this.snap(); this.erasing = true; this.marks.splice(i, 1); this.commit(); clearTimeout(this.tEr); this.tEr = setTimeout(() => (this.erasing = false), 600); }
  // ---- Zeichnen
  draw(target) {
    const cv = target || this.cv, c = cv.getContext("2d"), d = this.dpr || 1, W = this.o.world, v = this.v; if (!this.w) return;
    c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = THEME.planbg || "#0b0d0f"; c.fillRect(0, 0, this.w, this.h);
    const paper = this.o.page || this.pre;
    if (paper) { c.fillStyle = "#ffffff"; c.fillRect(W.x * v.s + v.tx, W.y * v.s + v.ty, W.w * v.s, W.h * v.s); }
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    const lay = (img, L) => c.drawImage(img, L.x0 * v.s + v.tx, L.y0 * v.s + v.ty, L.w * v.s, L.h * v.s);
    if (this.pre && !this.base) lay(this.pre.img, this.pre);
    if (this.base) lay(this.base.canvas, this.base);
    if (this.sharp) lay(this.sharp.canvas, this.sharp);
    if (!this.o.page && this.o.geo) { const v2 = this.v, pr = { X: 0, Y: 0, pt(x, y) { this.X = x * v2.s + v2.tx; this.Y = -y * v2.s + v2.ty; return true; } };
      geoRender(c, this.o.geo, pr, this.w, this.h, PREF.simple3d ? "box" : this.fastGeo && !target ? "fast" : "detail", 30000); }
    if ((!this.o.page || this.tool === "lit") && this.o.dots) this.drawDots(c);
    this.marks.forEach((m) => this.drawMark(c, m));
    if (this.cur) this.drawMark(c, this.cur);
    if (this.pendA) { const [x, y] = this.toS(...this.pendA); c.strokeStyle = VW.color; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 9, 0, 7); c.moveTo(x - 14, y); c.lineTo(x + 14, y); c.moveTo(x, y - 14); c.lineTo(x, y + 14); c.stroke(); }
    if (this.loupe && !target) this.drawLoupe(c);
    if (this.sel && !target) drawSel(c, this.sel);
  }
  drawDots(c) {
    const dots = this.o.dots(), r = Math.max(4, Math.min(9, (this.o.nn || 0) * this.v.s * 0.32 || 6)), lab = (this.o.nn || 0) * this.v.s > 34;
    const test = this.tool === "lit";
    dots.forEach((f) => { const [x, y] = this.toS(f.x, f.y); if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) return;
      if (test) { const on = litOn(f), sel = VW.lit.has(f.id), R = Math.max(r, 7);        // an = gefüllt in der Lichtfarbe, gewählt aber dunkel = gelber Ring
        if (on) { c.fillStyle = litGlow(); c.beginPath(); c.arc(x, y, R * 2.1, 0, 7); c.fill(); c.strokeStyle = "rgba(17,20,24,.55)"; c.lineWidth = 1.5; c.stroke(); }      // Hof mit Rand: auch weißes Licht auf weißem Papier bleibt sichtbar
        c.fillStyle = on ? litColor() : "rgba(120,130,145,.55)"; c.strokeStyle = on ? "#111418" : "#ffffff"; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.stroke();
        if (sel && !on) { c.strokeStyle = "#111418"; c.lineWidth = 5; c.beginPath(); c.arc(x, y, R + 3, 0, 7); c.stroke(); c.strokeStyle = "#ffc400"; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R + 3, 0, 7); c.stroke(); } }
      else { c.fillStyle = statusColor(f.status); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
      if (lab && f.fid != null && !this.o.page) { c.fillStyle = THEME.text || "#fff"; c.font = "600 11px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "top"; c.fillText(f.fid, x, y + r + 2); } });
  }
  pill(c, text, x, y, color, big) {
    c.font = `700 ${big ? 15 : 13}px system-ui, sans-serif`; const w = c.measureText(text).width + 14, h = big ? 26 : 22;
    c.fillStyle = "#ffffff"; c.strokeStyle = color; c.lineWidth = 2; rrect(c, x - w / 2, y - h / 2, w, h, 7); c.fill(); c.stroke();
    c.fillStyle = "#111418"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, y + 0.5);
  }
  drawMark(c, m) {
    c.strokeStyle = m.c; c.fillStyle = m.c; c.lineCap = "round"; c.lineJoin = "round";
    if (m.t === "pen") { c.lineWidth = 3.2; c.beginPath(); for (let k = 0; k + 1 < m.pts.length; k += 2) { const [x, y] = this.toS(m.pts[k], m.pts[k + 1]); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
    else if (m.t === "dim" && m.b) {
      const [x0, y0] = this.toS(...m.a), [x1, y1] = this.toS(...m.b), l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * 9, ny = (x1 - x0) / l * 9;
      c.lineWidth = 2.4; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.moveTo(x0 - nx, y0 - ny); c.lineTo(x0 + nx, y0 + ny); c.moveTo(x1 - nx, y1 - ny); c.lineTo(x1 + nx, y1 + ny); c.stroke();
      const len = this.lenOf(m); this.pill(c, len == null ? "? m" : fmtLen(len), (x0 + x1) / 2, (y0 + y1) / 2, m.c, m === this.cur || (this.drag && this.drag.m === m));
    } else if (m.t === "note") {
      const [x, y] = this.toS(...m.p); c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
      const t = m.text.length > 30 ? m.text.slice(0, 29) + "…" : m.text; c.font = "700 13px system-ui, sans-serif"; const w = c.measureText(t).width + 14;
      c.fillStyle = "#ffffff"; c.strokeStyle = m.c; c.lineWidth = 2; rrect(c, x + 12, y - 12, w, 24, 7); c.fill(); c.stroke();
      c.fillStyle = "#111418"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t, x + 19, y + 0.5);
    }
  }
  // Lupe beim Messen: zeigt vergrößert, was unter dem Finger liegt
  drawLoupe(c) {
    const p = this.loupe, R = 62, Z = 2.4, d = this.dpr, cx = p.x < this.w / 2 ? this.w - R - 12 : R + 12, cy = R + 12;
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.cv, (p.x - R / Z) * d, (p.y - R / Z) * d, 2 * R / Z * d, 2 * R / Z * d, (cx - R) * d, (cy - R) * d, 2 * R * d, 2 * R * d);
    c.setTransform(d, 0, 0, d, 0, 0); c.restore();
    c.strokeStyle = "#111418"; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    c.strokeStyle = VW.color; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 16, cy); c.lineTo(cx + 16, cy); c.moveTo(cx, cy - 16); c.lineTo(cx, cy + 16); c.stroke();
  }
  jpeg() { const o = document.createElement("canvas"); o.width = this.cv.width; o.height = this.cv.height; const l = this.loupe, pa = this.pendA; this.loupe = null; this.pendA = null; this.draw(o); this.loupe = l; this.pendA = pa; return o.toDataURL("image/jpeg", 0.9); }
}

// ---- 3D-Ansicht (Positionen aus dem MVR): drehen mit einem Finger, zoomen/verschieben mit zwei
class View3D {
  constructor(cv, o) {
    this.cv = cv; this.o = o; this.ptr = new Map();
    const P = o.fixtures.map((f) => [f.x, f.y, f.z]).concat((o.trusses || []).map((t) => [t.x, t.y, t.z]));
    // Kamera auf Lampen und Traversen ausrichten (ein ganzes Gebäude im MVR soll das Bild nicht winzig machen)
    if (o.geo) { const tr = o.geo.inst.filter((i) => i.t === "truss"), use = tr.length || P.length ? tr : o.geo.inst; use.forEach((i) => { for (let c = 0; c < 8; c++) P.push([i.box[c * 3], i.box[c * 3 + 1], i.box[c * 3 + 2]]); }); }
    this.budget = 40000; this.fast = false;
    const mn = [0, 1, 2].map((i) => Math.min(...P.map((p) => p[i]))), mx = [0, 1, 2].map((i) => Math.max(...P.map((p) => p[i])));
    this.z0 = Math.min(0, mn[2]); this.mn = mn; this.mx = mx;
    this.R = Math.max(1000, Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - this.z0) / 2);
    this.home = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (this.z0 + mx[2]) / 2];
    this.preset("iso");
    cv.style.touchAction = "none";
    cv.addEventListener("pointerdown", (e) => { try { cv.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } this.ptr.set(e.pointerId, this.pos(e)); this.moved = false; this.g = this.gest();
      const p0 = this.pos(e); this.sel = this.ptr.size === 1 && VW.tool === "lit" && VW.rect ? { x0: p0.x, y0: p0.y, x1: p0.x, y1: p0.y } : null; });
    cv.addEventListener("pointermove", (e) => this.move(e));
    const end = (e) => { if (!this.ptr.has(e.pointerId)) return; const p = this.pos(e), one = this.ptr.size === 1; this.ptr.delete(e.pointerId); this.g = this.gest();
      const q = this.sel; this.sel = null;
      if (q && one && this.moved && e.type === "pointerup") { const ax = Math.min(q.x0, q.x1), bx = Math.max(q.x0, q.x1), ay = Math.min(q.y0, q.y1), by = Math.max(q.y0, q.y1);
        const l = (this.hits || []).filter(([, x, y]) => x >= ax && x <= bx && y >= ay && y <= by).map((h) => h[0]); if (this.o.onMany) this.o.onMany(l); this.draw(); return; }
      if (q) this.draw();
      if (one && !this.moved && e.type === "pointerup") this.tap(p); };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    cv.addEventListener("wheel", (e) => { e.preventDefault(); this.dist = this.clampD(this.dist * (e.deltaY < 0 ? 0.85 : 1.18)); this.moving(); }, { passive: false });
    this.ro = new ResizeObserver(() => { if (!cv.isConnected) return this.ro.disconnect(); this.draw(); }); this.ro.observe(cv);
  }
  preset(k) { this.t = this.home.slice(); this.dist = this.R * 2.7; const P = { iso: [-0.65, 0.5], top: [0, Math.PI / 2], front: [0, 0.03], side: [-Math.PI / 2, 0.03] }[k]; this.yaw = P[0]; this.pitch = P[1]; this.draw(); }
  clampD(d) { return Math.min(Math.max(d, this.R * 0.15), this.R * 12); }
  // während der Bewegung nur Quader, danach das Drahtgitter nachziehen
  moving() { if (this.o.geo) { this.fast = true; clearTimeout(this.tFast); this.tFast = setTimeout(() => { this.fast = false; this.draw(); }, 160); } this.draw(); }
  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  gest() { const a = [...this.ptr.values()]; if (!a.length) return null; const cx = a.reduce((s, p) => s + p.x, 0) / a.length, cy = a.reduce((s, p) => s + p.y, 0) / a.length;
    return { n: a.length, cx, cy, d: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 : 0, yaw: this.yaw, pitch: this.pitch, dist: this.dist, t: this.t.slice() }; }
  move(e) {
    if (!this.ptr.has(e.pointerId) || !this.g) return; this.ptr.set(e.pointerId, this.pos(e));
    const a = [...this.ptr.values()], g = this.g, cx = a.reduce((s, p) => s + p.x, 0) / a.length, cy = a.reduce((s, p) => s + p.y, 0) / a.length, dx = cx - g.cx, dy = cy - g.cy;
    if (Math.hypot(dx, dy) > 6) this.moved = true;
    if (g.n !== 1) this.sel = null;
    if (this.sel) { this.sel.x1 = a[0].x; this.sel.y1 = a[0].y; if (this.moved) this.draw(); return; }
    if (g.n === 1) { if (!this.moved) return; this.yaw = g.yaw - dx * 0.008; this.pitch = Math.min(Math.PI / 2, Math.max(0.02, g.pitch + dy * 0.008)); }
    else { this.moved = true; const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; this.dist = this.clampD(g.dist * g.d / d);
      const k = g.dist / this.F, cy2 = Math.cos(this.yaw), sy2 = Math.sin(this.yaw), sp = Math.max(0.25, Math.sin(this.pitch));
      this.t = [g.t[0] - dx * k * cy2 + dy * k * sy2 / sp, g.t[1] + dx * k * sy2 + dy * k * cy2 / sp, g.t[2]]; }
    this.moving();
  }
  proj(p) {
    const dx = p[0] - this.t[0], dy = p[1] - this.t[1], dz = p[2] - this.t[2], cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x1 = dx * cy - dy * sy, y1 = dx * sy + dy * cy, depth = y1 * cp - dz * sp + this.dist;
    if (depth < this.R * 0.03) return null;
    return [this.w / 2 + this.F * x1 / depth, this.h / 2 - this.F * (y1 * sp + dz * cp) / depth, depth];
  }
  tap(p) { let best = null, bd = 26; (this.hits || []).forEach(([f, x, y]) => { const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; best = f; } }); if (best && this.o.onTap) this.o.onTap(best); }
  draw() {
    const cv = this.cv, r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2.5); if (!r.width) return;
    const W = Math.round(r.width * d), H = Math.round(r.height * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    this.w = r.width; this.h = r.height; this.F = Math.min(this.w, this.h) * 1.25;
    const c = cv.getContext("2d"); c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = THEME.planbg || "#0b0d0f"; c.fillRect(0, 0, this.w, this.h);
    const line = (a, b) => { const A = this.proj(a), B = this.proj(b); if (!A || !B) return; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); };
    // Bodenraster
    const span = Math.max(this.mx[0] - this.mn[0], this.mx[1] - this.mn[1], 2000), step = [500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => span / s <= 24) || 100000;
    const gx0 = Math.floor((this.mn[0] - step) / step) * step, gx1 = Math.ceil((this.mx[0] + step) / step) * step, gy0 = Math.floor((this.mn[1] - step) / step) * step, gy1 = Math.ceil((this.mx[1] + step) / step) * step;
    c.strokeStyle = THEME.line || "#3a4048"; c.lineWidth = 1; c.globalAlpha = 0.7;
    for (let x = gx0; x <= gx1 + 1; x += step) line([x, gy0, this.z0], [x, gy1, this.z0]);
    for (let y = gy0; y <= gy1 + 1; y += step) line([gx0, y, this.z0], [gx1, y, this.z0]);
    c.globalAlpha = 1; this.step = step;
    const G = this.o.geo;
    if (G) {
      const T = this.t, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), D = this.dist, F = this.F, hw = this.w / 2, hh = this.h / 2, near = this.R * 0.03;
      const pr = { X: 0, Y: 0, pt(x, y, z) { const dx = x - T[0], dy = y - T[1], dz = z - T[2], x1 = dx * cy - dy * sy, y1 = dx * sy + dy * cy, depth = y1 * cp - dz * sp + D; if (depth < near) return false; this.X = hw + F * x1 / depth; this.Y = hh - F * (y1 * sp + dz * cp) / depth; return true; } };
      const mode = PREF.simple3d ? "box" : this.fast ? "fast" : "detail", t0 = performance.now();
      this.used = geoRender(c, G, pr, this.w, this.h, mode, this.budget);
      if (mode === "detail") { const dt = performance.now() - t0;                    // Menge an die Geschwindigkeit des Geräts anpassen
        if (dt > 70) { if (this.budget <= 6000 && dt > 160 && this.o.onSlow) this.o.onSlow(); this.budget = Math.max(6000, Math.round(this.budget * 0.7)); }
        else if (dt < 22 && this.budget < 70000) this.budget = Math.round(this.budget * 1.15); }
    }
    const items = [], hasTr = G && G.inst.some((i) => i.t === "truss");
    if (!hasTr) (this.o.trusses || []).forEach((t) => { const p = this.proj([t.x, t.y, t.z]); if (p) items.push({ p, truss: t }); });
    this.o.fixtures.forEach((f) => { const p = this.proj([f.x, f.y, f.z]); if (p) items.push({ p, f }); });
    items.sort((a, b) => b.p[2] - a.p[2]);
    const few = this.o.fixtures.length <= 70; this.hits = [];
    items.forEach(({ p, f, truss }) => {
      if (truss) { const s = Math.max(3, Math.min(9, this.F * 200 / p[2])); c.strokeStyle = THEME.gray || "#888"; c.lineWidth = 1.5; c.strokeRect(p[0] - s, p[1] - s, 2 * s, 2 * s); return; }
      const rr = Math.max(3.5, Math.min(13, this.F * 170 / p[2])), col = this.o.color(f);
      c.strokeStyle = col;
      if (PREF.drop !== false) { c.globalAlpha = 0.35; c.lineWidth = 1; line([f.x, f.y, f.z], [f.x, f.y, this.z0]); c.globalAlpha = 1; }
      if (f.dir && PREF.beam !== false) { c.lineWidth = 2; line([f.x, f.y, f.z], [f.x + f.dir[0] * 700, f.y + f.dir[1] * 700, f.z + f.dir[2] * 700]); }
      const isOn = this.o.lit && this.o.lit(f);
      if (isOn) { c.fillStyle = litGlow(); c.beginPath(); c.arc(p[0], p[1], rr * 2.2, 0, 7); c.fill(); }
      c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], rr, 0, 7); c.fill();
      if (!isOn && this.o.sel && this.o.sel(f)) { c.strokeStyle = "#ffc400"; c.lineWidth = 2.5; c.beginPath(); c.arc(p[0], p[1], rr + 3, 0, 7); c.stroke(); }
      if (f.fid != null && (few || rr >= 7)) { c.fillStyle = THEME.text || "#fff"; c.font = "600 11px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "bottom"; c.fillText(f.fid, p[0], p[1] - rr - 2); }
      this.hits.push([f, p[0], p[1]]);
    });
    if (this.sel && this.moved) drawSel(c, this.sel);
    if (this.o.onDraw) this.o.onDraw(this);
  }
}

// ---- Fenster
// Auswahl gilt für einen Plan: anderer Plan oder andere Lampenzahl → leer
function litCheck() { const k = planName() + "|" + (U.patch.fixtures || []).length; if (VW.litKey !== k) { VW.litKey = k; VW.lit = new Set(); } }
// Welt für die Plan-Ansicht: PDF-Seite (Punkte), alte Zeichnung (Bild) oder Lampen-Positionen. Für „Plan ansehen“ und den Plan im Reiter Testen.
async function planScene(cur, alive) {
  const plan = U.patch.plan || {};
  await loadPV();
  const geo = await loadGeo(cur), dots = () => (PV.data && PV.data.fixtures) || [];
  let world, page = null, pre = null, useGeo = null;
  if (plan.pdf || (VW.docs[cur] && VW.docs[cur].bytes)) {
    try { const d = await loadPdfDoc(cur); if (d) { page = d.page; world = { x: 0, y: 0, w: d.w, h: d.h }; } } catch (e) { toast("Plan-PDF nicht lesbar: " + (e.message || e), true); }
    if (!alive()) return null;
  }
  const doc = VW.docs[cur] || {};
  if (page && !doc.base && !doc.prev) { const pr = await api("/api/simple/plan_prev", {}); if (pr && pr.data) { const img = new Image(); img.src = pr.data; try { await img.decode(); doc.prev = { img, x0: 0, y0: 0, w: world.w, h: world.h }; doc.prevSaved = true; } catch (e) { /* ohne Vorschau */ } } }
  if (page) pre = doc.prev || null;
  else if (plan.bg) { const b = await api("/api/simple/plan_bg", {}); if (b && b.data) { const img = new Image(); img.src = b.data; try { await img.decode(); pre = { img, x0: b.x0, y0: b.y0, w: b.w, h: b.h }; } catch (e) { /* ohne Vorschau */ } } }
  if (!world && pre) world = { x: pre.x0, y: pre.y0, w: pre.w, h: pre.h };
  if (!world) { const F = dots(); if (!F.length && !geo) return { empty: true };
    const xs = F.map((f) => f.x), ys = F.map((f) => f.y);
    if (geo) { const tr = geo.inst.filter((i) => i.t === "truss"); (tr.length || F.length ? tr : geo.inst).forEach((i) => { for (let c = 0; c < 8; c++) { xs.push(i.box[c * 3]); ys.push(-i.box[c * 3 + 1]); } }); useGeo = geo; }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), m = Math.max(x1 - x0, y1 - y0, 1) * 0.08;
    world = { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m || 1, h: y1 - y0 + 2 * m || 1 }; }
  if (!alive()) return null;
  // erste ganze Zeichnung merken: in dieser Sitzung sofort wieder da, als kleines Bild auch nach dem Neustart
  const onBase = (L) => { doc.base = L; if (doc.prevSaved) return; doc.prevSaved = true;
    try { const k = Math.min(1, 1500 / Math.max(L.canvas.width, L.canvas.height)), t = document.createElement("canvas"); t.width = Math.round(L.canvas.width * k); t.height = Math.round(L.canvas.height * k);
      t.getContext("2d").drawImage(L.canvas, 0, 0, t.width, t.height); api("/api/simple/plan_prev", { data: t.toDataURL("image/jpeg", 0.7) }); } catch (e) { /* nur Komfort */ } };
  return { world, page, pre, geo, useGeo, doc, dots, onBase, nn: PV.nn, kind: page ? "pdf" : pre ? "bild" : "punkte" };
}
async function openViewer(opt = {}) {
  const plan = U.patch.plan || {};
  if (!canView()) return toast("Dieser Plan hat keine Zeichnung und keine Positionen – PDF oder MVR laden", true);
  const pj = await api("/api/simple/projects"), cur = pj.cur, el = $("#viewer");
  litCheck(); if (!opt.keep && !U.status.effect) VW.lit = new Set();      // woanders gestoppt → Auswahl ist leer (außer man kommt aus „Testen“)
  VW.open = true; VW.cur = cur; VW.tool = opt.tool || "hand"; VW.mode = "2d"; VW.last = null; VW.view = null; VW.v3 = null;
  const has3d = fix3d().length >= 2;
  const tb = (id, icon, label) => `<button data-tool="${id}" aria-label="${label}">${icon}<span>${label}</span></button>`;
  el.innerHTML = `<div class="pvf-head"><button class="icon" id="vwClose" aria-label="Schließen">${ICON.x}</button><b>${esc(planName())}</b><button class="pill" id="vwScale"></button></div>
    <div class="pvf-wrap vw-wrap"><canvas class="pvc" id="vwCv"></canvas><canvas class="pvc hidden" id="vw3d"></canvas>
      <div class="zbtns" id="vwZoom"><button class="zb" data-z="in" aria-label="Vergrößern">${ICON.plus}</button><button class="zb" data-z="out" aria-label="Verkleinern">${ICON.minus}</button><button class="zb" data-z="fit" aria-label="Alles zeigen">${ICON.fit}</button></div>
      <div class="vw-busy hidden" id="vwBusy"><div class="spin sm"></div><span>wird schärfer …</span></div>
      <div class="vw-info hidden" id="vwInfo"></div>
      <div class="vw-views hidden" id="vwViews"><button data-pv="iso">Schräg</button><button data-pv="top">Oben</button><button data-pv="front">Vorne</button><button data-pv="side">Seite</button></div>
      <button class="vw-layers hidden" id="vwLayers">Anzeige</button></div>
    <div class="vw-foot"><div class="vw-tools" id="vwTools">${tb("hand", VICON.hand, "Schieben")}${tb("dim", VICON.ruler, "Messen")}${tb("pen", VICON.pen, "Stift")}${tb("note", VICON.pin, "Notiz")}${tb("erase", VICON.erase, "Löschen")}${tb("lit", VICON.bulb, "Licht")}</div>
      <div class="vw-row"><div class="vw-colors" id="vwColors">${VW_COLORS.map((c) => `<button data-c="${c}" style="--c:${c}" aria-label="Farbe"></button>`).join("")}</div>
        <button class="btn" id="vwUndo" aria-label="Zurück">${VICON.undo}</button><button class="btn" id="vwShare" aria-label="Bild teilen">${ICON.share}</button>${has3d ? `<button class="btn" id="vw3dBtn">${VICON.cube}<span>3D</span></button>` : ""}</div></div>`;
  el.classList.remove("hidden"); document.body.classList.add("noscroll"); litBar(); updateVolKeys();
  $("#vwClose", el).onclick = closeViewer;
  const mr = await api("/api/simple/marks", {});
  if (plan.pdf || (VW.docs[cur] && VW.docs[cur].bytes)) $("#vwBusy", el).classList.remove("hidden");
  const sc = await planScene(cur, () => VW.open && VW.cur === cur);
  if (!sc) return;
  if (sc.empty) { closeViewer(); return toast("Keine Positionen im Plan", true); }
  const { page, pre, doc } = sc;
  const o = { world: sc.world, page, marks: (mr && mr.marks) || [], dots: sc.dots, nn: sc.nn, mm: () => { const s = (U.patch.plan || {}).scale; return s && s.mm > 0 ? s.mm : null; }, onBase: sc.onBase,
    onMeasure: viewerMeasure, onNote: viewerNote, onLight: viewerLight, onLightMany: viewerLightMany, onDot: (f) => { if (U.check) fixtureSheet(f.id); else toast(`FID ${f.fid ?? "–"} · ${f.model}`); } };
  if (sc.useGeo) o.geo = sc.useGeo;
  VW.kind = sc.kind;
  const v = (VW.view = new DocView($("#vwCv", el), o)); v.pre = pre; if (page && doc.base) v.base = doc.base;
  if (!page) $("#vwBusy", el).classList.add("hidden");
  $$("[data-z]", el).forEach((b) => (b.onclick = () => { const z = b.dataset.z; if (VW.mode === "3d") { const t = VW.v3; if (z === "fit") t.preset("iso"); else { t.dist = t.clampD(t.dist * (z === "in" ? 0.7 : 1.4)); t.draw(); } return; }
    if (z === "fit") { v.fit(); v.changed(); } else v.zoomBy(z === "in" ? 1.7 : 1 / 1.7); }));
  $$("[data-tool]", el).forEach((b) => (b.onclick = () => viewerTool(b.dataset.tool)));
  $$("[data-c]", el).forEach((b) => (b.onclick = () => { VW.color = b.dataset.c; viewerUi(); }));
  $("#vwUndo", el).onclick = () => { if (!v.undo()) toast("Nichts zum Zurücknehmen"); viewerUi(); };
  $("#vwShare", el).onclick = () => { const src = VW.mode === "3d" ? $("#vw3d").toDataURL("image/jpeg", 0.9) : v.jpeg();
    shareFile(`Plan ${planName().replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "Plan"} ${fmtDate().replace(/\./g, "-")}.jpg`, u8b64(src.split(",")[1]), "image/jpeg", `Plan ${planName()}`); };
  $("#vwScale", el).onclick = scaleSheet;
  const b3 = $("#vw3dBtn", el); if (b3) b3.onclick = () => viewer3d(VW.mode !== "3d");
  $$("[data-pv]", el).forEach((b) => (b.onclick = () => VW.v3 && VW.v3.preset(b.dataset.pv)));
  $("#vwLayers", el).onclick = layerSheet;
  viewerUi();
  if (!page && plan.bg && !plan.pdf) toast("Für scharfes Zoomen das Plan-PDF einmal neu laden");
}
function closeViewer() {
  if (!VW.open) return; const v = VW.view;
  if (v) { clearTimeout(v.tSave); clearTimeout(v.tSharp); if (v.task) v.task.cancel(); api("/api/simple/marks", { marks: v.marks }); }
  VW.open = false; VW.view = null; VW.v3 = null;
  $("#viewer").classList.add("hidden"); $("#viewer").innerHTML = ""; document.body.classList.remove("noscroll"); litBar(); updateVolKeys();
  if (U.screen === "test") render();
}
function scaleLabel() { const p = U.patch.plan || {}, s = p.scale, parts = []; if (s && s.format) parts.push(s.format); parts.push(s && s.mm > 0 ? s.text || "geeicht" : VW.kind === "punkte" && !planIsMvr() ? "Maße unbekannt" : "Maßstab fehlt"); return parts.join(" · "); }
function viewerUi() {
  const el = $("#viewer"); if (!VW.open) return;
  $$("[data-tool]", el).forEach((b) => b.classList.toggle("sel", b.dataset.tool === VW.tool));
  $$("[data-c]", el).forEach((b) => b.classList.toggle("sel", b.dataset.c === VW.color));
  const s = $("#vwScale", el); if (s) { s.textContent = scaleLabel(); s.classList.toggle("on", !!VW.view && !!VW.view.o.mm()); }
  const is3 = VW.mode === "3d";
  $("#vwCv", el).classList.toggle("hidden", is3); $("#vw3d", el).classList.toggle("hidden", !is3); $("#vwViews", el).classList.toggle("hidden", !is3);
  $("#vwTools", el).classList.toggle("off3", is3); $("#vwColors", el).classList.toggle("off", is3); $("#vwUndo", el).disabled = is3;
  const b3 = $("#vw3dBtn", el); if (b3) { b3.classList.toggle("sel", is3); b3.lastElementChild.textContent = is3 ? "2D" : "3D"; }
  const G = VW.geo[VW.cur]; $("#vwLayers", el).classList.toggle("hidden", !(is3 || (G && G.layers.length > 1 && VW.kind === "punkte")));
  if (VW.tool !== "lit") $("#vwInfo", el).classList.remove("lit");
  if (VW.tool === "lit") viewerLitInfo(); else if (is3 || VW.tool !== "dim") $("#vwInfo", el).classList.add("hidden"); else viewerMeasure(VW.last);
  if (VW.v3 && is3) VW.v3.draw();
  if (VW.view) VW.view.draw();
}
function viewerTool(t) {
  if (VW.mode === "3d") { if (t !== "lit") return; t = VW.tool === "lit" ? "hand" : "lit"; }      // in 3D gibt es nur das Licht-Werkzeug (an/aus)
  VW.tool = t; if (VW.view) { VW.view.pendA = null; VW.view.cur = null; }
  if (t === "dim" && VW.view && !VW.view.o.mm()) toast("Kein Maßstab bekannt: bekannte Strecke messen (z. B. eine 3-m-Traverse) und „Eichen“ tippen");
  viewerUi();
}
// Anzeige beim Messen: Länge groß, darunter Eichen/Löschen
function viewerMeasure(m) {
  const el = $("#vwInfo"), v = VW.view; if (!el || !v) return; if (m !== undefined) VW.last = m;
  if (VW.tool !== "dim") { if (m) viewerTool("dim"); else return; }
  el.classList.remove("hidden");
  const cur = VW.last && v.marks.includes(VW.last) || (VW.last && v.cur === VW.last) ? VW.last : null;
  if (!cur || !cur.b) { el.innerHTML = `<span class="muted">${v.pendA ? "Jetzt den zweiten Punkt antippen" : "Zwei Punkte antippen – oder von Punkt zu Punkt ziehen"}</span>`; return; }
  const len = v.lenOf(cur), dx = Math.abs(cur.b[0] - cur.a[0]), dy = Math.abs(cur.b[1] - cur.a[1]), mm = v.o.mm();
  el.innerHTML = `<b class="vw-len">${len == null ? "? m" : fmtLen(len)}</b>${mm ? `<span class="muted">↔ ${fmtLen(dx * mm / 1000)} · ↕ ${fmtLen(dy * mm / 1000)}</span>` : `<span class="muted">Maßstab fehlt</span>`}
    <button class="act ${mm ? "" : "amber"}" id="vwCal">Eichen</button>`;
  $("#vwCal", el).onclick = () => calibrateSheet(cur);
}
// Bekannte Strecke: daraus den Maßstab berechnen
function calibrateSheet(m) {
  const v = VW.view, d = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]); if (!(d > 0)) return;
  const now = v.lenOf(m);
  sheet(`<h2>Maßstab eichen</h2><p class="muted">Wie lang ist die gemessene Strecke wirklich? Am besten eine lange, bekannte Strecke nehmen – z. B. mehrere Traversenstücke.</p>
    <div class="vw-field"><input class="text" id="clLen" inputmode="decimal" value="${now ? now.toFixed(2).replace(".", ",") : ""}" placeholder="z. B. 3,00"><span class="unit">m</span></div>
    <button class="big amber" id="clOk">Übernehmen</button>`, (b) => {
    const i = $("#clLen", b); i.focus(); i.select();
    const ok = async () => {
      const L = parseFloat(i.value.replace(",", ".")); if (!(L > 0)) return toast("Bitte die Länge in Metern eingeben", true);
      const mm = L * 1000 / d, n = VW.kind === "punkte" ? null : Math.round(mm / window.PdfPlan.MM_PT);
      await api("/api/simple/plan_scale", { mm, src: "hand", text: n ? `ca. 1:${n} (geeicht)` : "geeicht" });
      U.patch = await api("/api/patch"); closeSheet(); vib("ok"); toast("Maßstab geeicht – alle Maße rechnen jetzt damit"); viewerUi();
    };
    $("#clOk", b).onclick = ok; i.onkeydown = (e) => { if (e.key === "Enter") ok(); };
  });
}
function scaleSheet() {
  const p = U.patch.plan || {}, s = p.scale || {}, v = VW.view, isPdf = VW.kind !== "punkte";
  const src = { kopf: "aus dem Plankopf gelesen", zeichnung: "aus den Maßen in der Zeichnung berechnet", hand: "von Hand geeicht", mvr: "Maße stehen im MVR", eingabe: "von Hand eingetragen" }[s.src] || "";
  const pg = v && v.o.page ? `${Math.round(v.o.world.w * window.PdfPlan.MM_PT)} × ${Math.round(v.o.world.h * window.PdfPlan.MM_PT)} mm` : "";
  sheet(`<h2>Format und Maßstab</h2>
    <div class="card list">${s.format || pg ? `<div class="srow"><span class="slabel">Papier</span><span class="sval left">${esc(s.format || "")}${pg ? `<small class="muted"> ${s.format ? "· " : ""}PDF-Seite ${pg}</small>` : ""}</span></div>` : ""}
      <div class="srow"><span class="slabel">Maßstab</span><span class="sval left">${s.mm > 0 ? esc(s.text || "geeicht") : "nicht bekannt"}${src ? `<small class="muted"> · ${src}</small>` : ""}</span></div></div>
    ${s.note ? `<p class="muted">${esc(s.note)}</p>` : ""}
    <p class="muted small">Gemessen wird auf der Zeichnung. Die Genauigkeit hängt davon ab, wie genau die Punkte sitzen – weit hineinzoomen hilft.</p>
    ${isPdf ? `<button class="big dark" id="scType">Maßstab eintippen <small>· 1 : …</small></button>` : ""}
    <button class="big dark" id="scCal">Über eine bekannte Strecke eichen</button>`, (b) => {
    const t = $("#scType", b); if (t) t.onclick = async () => {
      const n = await askNumber("Maßstab 1 : …", "Gilt für die Zeichnung auf der PDF-Seite.", s.mm > 0 ? Math.round(s.mm / window.PdfPlan.MM_PT) : "", 5000);
      if (!n) return; await api("/api/simple/plan_scale", { mm: n * window.PdfPlan.MM_PT, src: "eingabe", text: "1:" + n }); U.patch = await api("/api/patch"); viewerUi();
    };
    $("#scCal", b).onclick = () => { closeSheet(); viewerTool("dim"); toast("Bekannte Strecke messen, dann „Eichen“ tippen"); };
  });
}
function viewerNote(m, at) {
  const v = VW.view;
  sheet(`<h2>${m ? "Notiz ändern" : "Notiz"}</h2><input class="text" id="ntText" maxlength="80" value="${m ? esc(m.text) : ""}" placeholder="z. B. Kabelweg, Strom fehlt, Lampe defekt">
    <button class="big amber" id="ntOk">Speichern</button>${m ? `<button class="big dark" id="ntDel">Notiz löschen</button>` : ""}`, (b) => {
    const i = $("#ntText", b); i.focus();
    const ok = () => { const t = i.value.trim(); if (!t) return toast("Bitte Text eingeben", true); v.snap(); if (m) m.text = t; else v.marks.push({ t: "note", c: VW.color, p: at, text: t }); closeSheet(); v.commit(); };
    $("#ntOk", b).onclick = ok; i.onkeydown = (e) => { if (e.key === "Enter") ok(); };
    const d = $("#ntDel", b); if (d) d.onclick = () => { v.snap(); v.marks.splice(v.marks.indexOf(m), 1); closeSheet(); v.commit(); };
  });
}
function viewer3d(on) {
  VW.mode = on ? "3d" : "2d";
  if (on && !VW.v3) {
    const st = {}; ((PV.data && PV.data.fixtures) || []).forEach((f) => (st[f.id] = f.status));
    VW.v3 = new View3D($("#vw3d"), { geo: VW.geo[VW.cur] || null, lit: (f) => VW.tool === "lit" && litOn(f), sel: (f) => VW.tool === "lit" && VW.lit.has(f.id), onMany: viewerLightMany, onSlow: () => { if (VW.slowHint) return; VW.slowHint = true; toast("3D läuft zäh – unter Einstellungen „Einfache 3D-Ansicht“ einschalten oder Ebenen ausblenden"); },
      fixtures: fix3d(), trusses: ((U.patch.plan || {}).trusses || []).filter((t) => t.x != null), color: (f) => (VW.tool === "lit" ? (litOn(f) ? litColor() : "#7c8794") : statusColor(st[f.id] || "unknown")),
      onTap: (f) => { if (VW.tool === "lit") return viewerLight(f); if (U.check) fixtureSheet(f.id); else toast(`FID ${f.fid ?? "–"} · ${f.model} · Höhe ${fmtLen(f.z / 1000)}`); },
      onDraw: (t) => { const i = $("#vwInfo"); if (i && VW.mode === "3d" && VW.tool !== "lit") { i.classList.remove("hidden"); const G2 = t.o.geo, n = G2 ? G2.inst.filter((x) => !G2.hidden.has(x.l)).length : 0;
        i.innerHTML = `<span class="muted">Raster ${fmtLen(t.step / 1000)} · Höhe bis ${fmtLen((t.mx[2] - t.z0) / 1000)}${n ? ` · ${n} Objekte${PREF.simple3d ? " als Quader" : ""}` : ""} · ein Finger dreht, zwei schieben und zoomen</span>`; } } });
  }
  if (VW.tool !== "lit") VW.tool = "hand";
  viewerUi(); if (on) VW.v3.draw();
}
// ---- Licht: Lampen im Plan antippen und anschalten (über DMX auf ihrer Adresse – ohne RDM)
const TP = { wrap: null, view: null, key: "", rect: false, loading: false };      // Plan im Reiter Testen (siehe 50_test.js)
// Welche Lampen leuchten gerade wirklich (aus dem Status der Engine): alle einer „an“-Liste oder die eine im Chaser
let litFor = null, litIds = null;
function litOn(f) { const e = U.status.effect; if (!e || e.kind !== "walk") return false;
  if (!e.all_on) return !!e.fixture && e.fixture.id != null && e.fixture.id === f.id;
  if (litFor !== e) { litFor = e; litIds = new Set(e.ids || []); } return litIds.has(f.id); }
function selToggle(f) { if (VW.lit.has(f.id)) VW.lit.delete(f.id); else VW.lit.add(f.id); vib("tick"); }
// Rahmen: alles darin wird gewählt. Ist schon alles im Rahmen gewählt, wird es abgewählt.
function selMany(l, verb = ["an", "aus"]) {
  if (!l.length) { toast("Keine Lampe im Rahmen"); return false; }
  const off = l.every((f) => VW.lit.has(f.id));
  l.forEach((f) => (off ? VW.lit.delete(f.id) : VW.lit.add(f.id)));
  vib("tick"); toast(`${l.length} ${l.length === 1 ? "Lampe" : "Lampen"} ${off ? verb[1] : verb[0]}`); return true;
}
function viewerLight(f) { selToggle(f); viewerLitSend(); viewerUi(); }
function viewerLightMany(l) { if (selMany(l)) { viewerLitSend(); viewerUi(); } }
// Status hat sich geändert (Chaser einen Schritt weiter, Lampen an/aus): Punkte neu malen
function viewerStatus() {
  if (TP.view && U.screen === "test") TP.view.draw();
  if (!VW.open) return;
  if (VW.mode === "3d" && VW.v3) VW.v3.draw(); else if (VW.view) VW.view.draw();
  const t = $("#vlTxt"); if (t && VW.tool === "lit") { t.textContent = litText(); const n = $("#vlN"); if (n) n.textContent = VW.lit.size; }
}
const LITC = [["Weiß", "#ffffff"], ["Warmweiß", "#ffb060"], ["Rot", "#ff2a1f"], ["Orange", "#ff7a00"], ["Gelb", "#ffd21f"], ["Grün", "#22d45a"], ["Cyan", "#19d3e6"], ["Blau", "#2f5bff"], ["Violett", "#8a3dff"], ["Magenta", "#ff2fd0"]];
const LITSPEED = [[3, "Langsam"], [1.5, "Mittel"], [0.6, "Schnell"]];
const light = () => PREF.light || (PREF.light = { color: "#ffffff", color2: "#2f6bff", level: 100, pulse: "", speed: 1.5, hard: false });
const litColor = () => light().color;
const MOVES = [["", "Aus"], ["pan", "Schwenken"], ["tilt", "Neigen"], ["circle", "Kreis"]], MSIZE = [[0.04, "Klein"], [0.1, "Mittel"], [0.2, "Groß"]], MSPEED = [[8, "Langsam"], [4, "Mittel"], [2, "Schnell"]];
const moveOn = () => { const M = VW.move; return !!M.kind || M.pan !== 0.5 || M.tilt !== 0.5; };
const pct = (x) => Math.round(x * 100);
function moveText() { const M = VW.move, nm = (l, v) => (l.find(([k]) => k === v) || ["", ""])[1], pos = M.pan !== 0.5 || M.tilt !== 0.5 ? `Pan ${pct(M.pan)} % · Tilt ${pct(M.tilt)} %` : "";
  return M.kind ? [nm(MOVES, M.kind), nm(MSIZE, M.size).toLowerCase(), nm(MSPEED, M.speed).toLowerCase(), pos].filter(Boolean).join(" · ") : pos || "aus"; }
const lightParams = () => { const L = light(), M = VW.move; return { color: L.color, level: Math.round(255 * (L.level || 100) / 100), pulse: L.pulse || "", color2: L.color2, period: L.speed || 1.5, hard: !!L.hard,
  ...(moveOn() ? { pan: M.pan, tilt: M.tilt, move: M.kind, move_size: M.size, move_period: M.speed } : {}) }; };
// Bewegung verlangt, aber keine der Lampen hat Pan/Tilt → einmal sagen, nicht bei jedem Verstellen
function moveHint(r) { if (!moveOn() || !r || r.ok === false) return; if (r.movers) { VW.noMove = false; return; } if (!VW.noMove) { VW.noMove = true; toast("Keine dieser Lampen hat Pan und Tilt, die die App kennt", true); } }
function litText() { const n = VW.lit.size, e = U.status.effect, on = !!(e && e.kind === "walk" && e.all_on), L = light();
  return `${n === 1 ? "Lampe" : "Lampen"} ${on || !n ? "an" : e ? "gewählt · Chaser läuft" : "gewählt · aus"} · ${VW.rect ? "Rahmen ziehen, zwei Finger schieben" : "antippen schaltet"}${L.pulse ? " · pulsiert" : ""}${VW.move.kind ? " · bewegt" : ""}${sacnOn() ? " · sACN" : ""}`; }
const litGlow = () => { const c = light().color; return `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},.3)`; };
function hueHex(h) { const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0"); }; return "#" + f(5) + f(3) + f(1); }
function hexHue(hex) { const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return Math.round((h * 60 + 360) % 360); }
function drawSel(c, q) { const x = Math.min(q.x0, q.x1), y = Math.min(q.y0, q.y1), w = Math.abs(q.x1 - q.x0), h = Math.abs(q.y1 - q.y0); if (w < 3 && h < 3) return;
  c.save(); c.fillStyle = "rgba(255,196,0,.14)"; c.fillRect(x, y, w, h); c.strokeStyle = "#ffc400"; c.lineWidth = 2; c.setLineDash([7, 5]); c.strokeRect(x, y, w, h); c.restore(); }
function viewerLitSend() {
  clearTimeout(VW.tLit);
  VW.tLit = setTimeout(async () => {
    const ids = [...VW.lit];
    if (!ids.length) return api("/api/simple/stop", {});
    const r = await api("/api/simple/walk", { ids, all_on: true, interval: 0, title: "Im Plan angeschaltet", ...lightParams() });
    moveHint(r);
    if (r && r.ok === false) toast(r.error || "Lampen lassen sich nicht anschalten", true);
    else if (r && r.count < ids.length) toast(`${ids.length - r.count} gewählte Lampen haben keine Adresse im Plan`, true);
  }, 80);
}
function viewerLitInfo() {
  const el = $("#vwInfo"); if (!el) return; el.classList.remove("hidden"); el.classList.add("lit");
  const n = VW.lit.size, L = light(), all = (PV.data && PV.data.fixtures) || [];
  const sw = L.pulse === "color" ? `linear-gradient(90deg, ${L.color} 50%, ${L.color2} 50%)` : L.pulse === "dim" ? `linear-gradient(90deg, ${L.color} 50%, #1b1f24 50%)` : L.color;
  el.innerHTML = `<div class="vl-top"><b class="vw-len" id="vlN">${n}</b><span class="muted" id="vlTxt">${litText()}</span></div>
    <div class="vl-row"><button class="act ${VW.rect ? "sel" : ""}" id="vlRect" aria-pressed="${VW.rect ? "true" : "false"}">${VICON.frame}<span>Rahmen</span></button>
    <button class="act" id="vlCol"><i class="vl-sw" style="background:${sw}"></i><span>Farbe</span></button>
    <button class="act ${moveOn() ? "mark" : ""}" id="vlMove">${VICON.move}<span>Bewegen</span></button>
    <button class="act" id="vlAll">Alle an</button><button class="act ${n ? "amber" : ""}" id="vlOff">Alle aus</button></div>`;
  $("#vlRect", el).onclick = () => { VW.rect = !VW.rect; viewerUi(); };
  $("#vlCol", el).onclick = () => lightSheet(() => { viewerLitSend(); viewerUi(); }, () => VW.lit.size > 0);
  $("#vlMove", el).onclick = () => moveSheet(() => { viewerLitSend(); viewerUi(); }, () => VW.lit.size > 0);
  $("#vlAll", el).onclick = () => { VW.lit = new Set(all.map((f) => f.id)); viewerLitSend(); viewerUi(); };
  $("#vlOff", el).onclick = () => { VW.lit = new Set(); viewerLitSend(); viewerUi(); };
}
// Farbe, Helligkeit und Pulsieren für die im Plan angeschalteten Lampen – wirkt sofort
function lightSheet(onChange, active) {
  const L = light();
  const sws = (key, cur) => `<div class="colors five">${LITC.map(([n, c]) => `<button class="color ${cur.toLowerCase() === c ? "sel" : ""}" data-${key}="${c}" style="background:${c}" aria-label="${n}"></button>`).join("")}</div>
    <input type="range" class="slider hue" data-hue="${key}" min="0" max="359" value="${hexHue(cur)}" aria-label="Eigene Farbe">`;
  const seg = (key, opts, cur) => `<div class="seg plain">${opts.map(([v, t]) => `<button data-${key}="${v}" class="${String(cur) === String(v) ? "sel" : ""}">${t}</button>`).join("")}</div>`;
  const paint = () => sheet(`<h2>Farbe und Pulsieren</h2>
    <div class="label">Farbe</div>${sws("c1", L.color)}
    <div class="label">Helligkeit <b id="lsLv">${L.level} %</b></div><input type="range" class="slider" id="lsLevel" min="5" max="100" step="5" value="${L.level}">
    <div class="label">Pulsieren</div>${seg("pu", [["", "Aus"], ["dim", "Hell / Dunkel"], ["color", "2 Farben"]], L.pulse || "")}
    ${L.pulse === "color" ? `<div class="label">Zweite Farbe</div>${sws("c2", L.color2)}` : ""}
    ${L.pulse ? `<div class="label">Tempo</div>${seg("sp", LITSPEED, L.speed)}<div class="label">Wechsel</div>${seg("hd", [["0", "Weich"], ["1", "Hart"]], L.hard ? "1" : "0")}
      ${L.pulse === "color" ? `<p class="muted small">Bei Lampen mit Farbrad besser „Hart“ – weich fährt das Rad durch die Farben dazwischen.</p>` : ""}` : ""}
    <p class="muted small">${active() ? "Wirkt sofort auf die Lampen, die gerade an sind." : "Noch keine Lampe an – die Einstellung gilt für die nächsten."} Lampen ohne Farbmischung leuchten einfach in ihrer Farbe.</p>
    <button class="big amber" id="lsOk">Fertig</button>`, (b) => {
    const done = (re) => { savePref(); onChange(); if (re) { const y = $("#sheetIn").scrollTop; paint(); $("#sheetIn").scrollTop = y; } };
    $$("[data-c1]", b).forEach((x) => (x.onclick = () => { L.color = x.dataset.c1; done(true); }));
    $$("[data-c2]", b).forEach((x) => (x.onclick = () => { L.color2 = x.dataset.c2; done(true); }));
    $$("[data-hue]", b).forEach((x) => { x.oninput = () => { L[x.dataset.hue === "c1" ? "color" : "color2"] = hueHex(+x.value); $$(`[data-${x.dataset.hue}]`, b).forEach((q) => q.classList.remove("sel")); savePref(); onChange(); }; });
    $("#lsLevel", b).oninput = (e) => { L.level = +e.target.value; $("#lsLv", b).textContent = L.level + " %"; savePref(); onChange(); };
    $$("[data-pu]", b).forEach((x) => (x.onclick = () => { L.pulse = x.dataset.pu; done(true); }));
    $$("[data-sp]", b).forEach((x) => (x.onclick = () => { L.speed = +x.dataset.sp; done(true); }));
    $$("[data-hd]", b).forEach((x) => (x.onclick = () => { L.hard = x.dataset.hd === "1"; done(true); }));
    $("#lsOk", b).onclick = closeSheet;
  });
  paint();
}
// Bewegung für Lampen mit Pan/Tilt: Position mit dem Finger im Feld setzen, dazu Schwenken, Neigen oder Kreis – wirkt sofort
function moveSheet(onChange, active) {
  const M = VW.move, seg = (key, opts, cur) => `<div class="seg plain">${opts.map(([v, t]) => `<button data-${key}="${v}" class="${String(cur) === String(v) ? "sel" : ""}">${t}</button>`).join("")}</div>`;
  const paint = () => sheet(`<h2>Bewegung</h2>
    <div class="label">Position <b id="mvPos">Pan ${pct(M.pan)} % · Tilt ${pct(M.tilt)} %</b></div>
    <div class="ptpad" id="mvPad" role="slider" aria-label="Pan und Tilt"><i class="ptx"></i><i class="pty"></i><i class="ptdot" id="mvDot" style="left:${M.pan * 100}%;top:${(1 - M.tilt) * 100}%"></i><span class="ptl l">Pan</span><span class="ptl t">Tilt</span></div>
    <button class="btn" id="mvMid">Zurück zur Mitte</button>
    <div class="label">Bewegung</div><div class="seg plain four">${MOVES.map(([v, t]) => `<button data-mk="${v}" class="${M.kind === v ? "sel" : ""}">${t}</button>`).join("")}</div>
    ${M.kind ? `<div class="label">Größe</div>${seg("ms", MSIZE, M.size)}<div class="label">Tempo</div>${seg("mp", MSPEED, M.speed)}` : ""}
    <p class="muted small">Nur für Lampen mit Pan und Tilt (Moving Heads), deren Typ die App kennt. ${active() ? "Wirkt sofort – die Köpfe fahren wirklich." : "Gilt, sobald Lampen an sind – die Köpfe fahren dann wirklich."} Vorher schauen, ob Platz ist.</p>
    <button class="big amber" id="mvOk">Fertig</button>`, (b) => {
    const done = () => { onChange(); const y = $("#sheetIn").scrollTop; paint(); $("#sheetIn").scrollTop = y; };
    const pad = $("#mvPad", b), dot = $("#mvDot", b), lab = $("#mvPos", b);
    const set = (e) => { const r = pad.getBoundingClientRect(); M.pan = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100) / 100; M.tilt = Math.round(Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) * 100) / 100;
      dot.style.left = M.pan * 100 + "%"; dot.style.top = (1 - M.tilt) * 100 + "%"; lab.textContent = `Pan ${pct(M.pan)} % · Tilt ${pct(M.tilt)} %`; onChange(); };
    let down = false;
    pad.addEventListener("pointerdown", (e) => { down = true; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* nur Komfort */ } set(e); e.preventDefault(); });
    pad.addEventListener("pointermove", (e) => { if (down) set(e); });
    ["pointerup", "pointercancel"].forEach((n) => pad.addEventListener(n, () => (down = false)));
    $("#mvMid", b).onclick = () => { M.pan = 0.5; M.tilt = 0.5; done(); };
    $$("[data-mk]", b).forEach((x) => (x.onclick = () => { M.kind = x.dataset.mk; done(); }));
    $$("[data-ms]", b).forEach((x) => (x.onclick = () => { M.size = +x.dataset.ms; done(); }));
    $$("[data-mp]", b).forEach((x) => (x.onclick = () => { M.speed = +x.dataset.mp; done(); }));
    $("#mvOk", b).onclick = closeSheet;
  });
  paint();
}

// Anzeige: Striche an den Lampen (3D) und Ebenen aus dem MVR ein- und ausblenden
function layerSheet() {
  const G = VW.geo[VW.cur], is3 = VW.mode === "3d";
  const cnt = G ? G.layers.map(() => 0) : []; if (G) G.inst.forEach((i) => cnt[i.l]++);
  const order = G ? G.layers.map((n, i) => i).filter((i) => cnt[i]).sort((a, b) => G.layers[a].localeCompare(G.layers[b], "de", { numeric: true })) : [];
  const chk = (id, on, title, sub) => `<label class="check lyrow"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span>${title}<small>${sub}</small></span></label>`;
  sheet(`<h2>Anzeige</h2>
    ${is3 ? `<div class="label">Lampen</div><div class="card list">${chk("lyDrop", PREF.drop !== false, "Striche zum Boden", "dünne Linie unter jeder Lampe – zeigt, wo sie über dem Boden hängt")}${chk("lyBeam", PREF.beam !== false, "Blickrichtung", "kurzer Strich in Leuchtrichtung")}</div>` : ""}
    ${order.length > 1 ? `<div class="label">Ebenen aus dem MVR</div><div class="two"><button class="btn" id="lyAll">Alle an</button><button class="btn" id="lyNone">Alle aus</button></div>
    <div class="card list">${order.map((i) => `<label class="check lyrow"><input type="checkbox" data-ly="${i}" ${G.hidden.has(i) ? "" : "checked"}><span>${esc(G.layers[i] || "ohne Ebene")}<small>${cnt[i]} Objekte</small></span></label>`).join("")}</div>` : ""}`, (b) => {
    const redraw = () => { if (VW.v3) VW.v3.draw(); if (VW.view) VW.view.draw(); };
    const d = $("#lyDrop", b); if (d) d.onchange = () => { PREF.drop = d.checked; savePref(); redraw(); };
    const bm = $("#lyBeam", b); if (bm) bm.onchange = () => { PREF.beam = bm.checked; savePref(); redraw(); };
    if (!G) return;
    const apply = () => { G.hidden = new Set($$("[data-ly]", b).filter((c) => !c.checked).map((c) => +c.dataset.ly));
      try { localStorage.setItem("rdm.layers." + VW.cur, JSON.stringify([...G.hidden].map((i) => G.layers[i]))); } catch (e) { /* nur Komfort */ }
      redraw(); };
    $$("[data-ly]", b).forEach((c) => (c.onchange = apply));
    const al = $("#lyAll", b); if (al) al.onclick = () => { $$("[data-ly]", b).forEach((c) => (c.checked = true)); apply(); };
    const no = $("#lyNone", b); if (no) no.onclick = () => { $$("[data-ly]", b).forEach((c) => (c.checked = false)); apply(); };
  });
}

// ------------------------------------------------------------ START
function nodeText() {
  const n = realNodes();
  if (!n.length) return "keiner gefunden";
  const ports = n.reduce((a, x) => a + (x.ports || []).length, 0);
  return n.length === 1 ? `${esc(n[0].short_name || n[0].ip)} · ${ports} ${ports === 1 ? "Universum" : "Universen"}` : `${n.length} Nodes · ${ports} Universen`;
}
const sacnOn = () => ((U.settings || {}).protocol || "artnet") !== "artnet";
function statusRows() {
  const net = U.status.net || {}, busy = U.status.busy, live = liveDevs();
  const row = (id, ok, label, text, extra = "") => `<div class="srow"><button class="srowbtn" id="${id}"><span class="dot ${ok}"></span><span class="slabel">${label}</span><span class="sval">${text}</span></button>${extra}</div>`;
  return row("stWifi", net.wifi === false ? "bad" : net.ip ? "ok" : "warn", "WLAN", net.ip ? esc(net.ip) : net.wifi === false ? "nicht verbunden" : "…")
    + row("stNode", realNodes().length ? "ok" : "bad", "Node", nodeText())
    + (sacnOn() ? row("stSacn", "ok", "sACN", `sendet · ${(U.settings || {}).sacn_targets ? "feste Adressen" : "Multicast"}`) : "")
    + row("stLamps", busy ? "warn" : live.length ? "ok" : "bad", "Lampen", busy ? esc(busy) : `${live.length} per RDM`, `<button class="mini" id="sDisc" aria-label="Lampen neu suchen">${ICON.refresh}</button>`)
    + (identOn().length ? row("stIdent", "warn", "Identify", `an bei ${identOn().length} ${identOn().length === 1 ? "Lampe" : "Lampen"}`, `<button class="mini txt" id="sIdOff">Alle aus</button>`) : "")
    + row("stPlan", hasPlan() ? "ok" : "off", "Plan", hasPlan() ? `${esc(planName())} · ${U.patch.fixtures.length}` : canView() ? `${esc(planName())} · nur ansehen` : "kein Plan");
}
function foreignWarn() {
  const f = (U.status.foreign || []).filter((x) => x.conflict);
  if (!f.length) return "";
  return `<div class="card warnbox"><b>Noch ein Pult sendet</b><span>${f.map((x) => `${esc(x.ip)} auf Universum ${uNum(x.universe)}`).join(", ")} – der Node mischt beide Signale. Im Zweifel das Pult für den Test abziehen.</span></div>`;
}
function problemCount() { return U.check ? problems(U.check).length : null; }
SCREENS.home = () => {
  const pc = problemCount(), noNode = !realNodes().length && Date.now() - U.started > 6000 && (U.settings || {}).protocol !== "sacn";
  const tile = (go, color, icon, title, sub, badge = "") => `<button class="tile" data-go="${go}"><span class="ticon" style="background:var(--${color});color:var(--${color}-ink)">${icon}</span>
    <span class="ttext"><span class="ttitle">${title}</span><span class="tsub">${sub}</span></span>${badge}</button>`;
  return `<div class="top"><span class="brand">RDM-Tool</span><button class="icon" data-go="tools" aria-label="Werkzeuge">${ICON.gear}</button></div>
    ${updCard()}
    ${noNode ? `<div class="card errbox"><b>Kein Node gefunden</b><span>Das Handy sieht keinen Art-Net-Node im WLAN.</span><button class="act amber" data-go="conn">Hilfe beim Verbinden</button></div>` : ""}
    ${foreignWarn()}
    <div class="card status" id="sStatus">${statusRows()}</div>
    ${tile("check", "green", ICON.check, "Prüfen", hasPlan() ? "Verkabelung &amp; Adressen" : "braucht einen Plan", pc ? `<span class="badge">${pc}</span>` : pc === 0 ? `<span class="badge ok">✓</span>` : "")}
    ${tile("addr", "amber", ICON.hash, "Adressieren", hasPlan() ? (hasPos() ? "Lampe blinkt, im Plan antippen" : "Lampe blinkt, FID tippen") : "Modus &amp; Adresse setzen")}
    ${tile("test", "blue", ICON.bulb, "Testen", "Chaser, Anleuchten")}
    ${canView() ? `<button class="btn wide" id="sView">${VICON.ruler} Plan ansehen <small class="muted">· messen, markieren${fix3d().length >= 2 ? ", 3D" : ""}</small></button>` : ""}
    <div class="two"><button class="btn" id="sPlanBtn">${ICON.plan} ${hasPlan() ? "Plan" : "Plan laden"}</button><button class="btn" data-go="tools">${ICON.gear} Werkzeuge</button></div>`;
};
function bindStatus(el) {
  const d = $("#sDisc", el); if (d) d.onclick = async (e) => {
    e.stopPropagation();
    if (!realNodes().length) { api("/api/poll", {}); toast("Suche Node …"); return; }
    await discoverAndWait(); toast(`${liveDevs().length} Lampen gefunden`);
  };
  const w = $("#stWifi", el); if (w) w.onclick = () => go("conn");
  const n = $("#stNode", el); if (n) n.onclick = () => go("conn");
  const l = $("#stLamps", el); if (l) l.onclick = () => go("devices");
  const si = $("#stIdent", el); if (si) si.onclick = () => go("devices");
  const so = $("#sIdOff", el); if (so) so.onclick = async () => { await identAllOff(); refresh("status"); };
  const p = $("#stPlan", el); if (p) p.onclick = planSheet;
}
BIND.home = (el) => {
  bindStatus(el); bindUpd();
  $("#sPlanBtn", el).onclick = planSheet;
  const sv = $("#sView", el); if (sv) sv.onclick = openViewer;
};
REFRESH.home = (what) => {
  if (what === "status" || what === "devices") { const c = $("#sStatus"); if (c) { c.innerHTML = statusRows(); bindStatus(c); } return; }
  later("home", render, 150);
};
setTimeout(() => { if (U.screen === "home" && !realNodes().length) render(); }, 6500);

// ------------------------------------------------------------ Verbindungshilfe
let connT = null;
function ipHint(net) {
  const ip = net.ip || "", p = net.prefix;
  if (!ip) return "";
  const part = ip.split(".");
  if (p === 24 || (!p && part[0] === "192")) return `Dein Handy hat <b>${esc(ip)}</b>. Der Node braucht eine Adresse <b>${part.slice(0, 3).join(".")}.x</b> – im Node DHCP einschalten oder fest z. B. <b>${part.slice(0, 3).join(".")}.50</b>, Maske 255.255.255.0.`;
  if (p === 16) return `Dein Handy hat <b>${esc(ip)}</b>. Der Node braucht eine Adresse <b>${part.slice(0, 2).join(".")}.x.x</b> (Maske 255.255.0.0).`;
  if (p === 8) return `Dein Handy hat <b>${esc(ip)}</b> im ${part[0]}.x-Netz. Der Node braucht eine Adresse <b>${part[0]}.x.x.x</b> mit Maske 255.0.0.0.`;
  return `Dein Handy hat <b>${esc(ip)}</b>. Der Node muss im selben IP-Bereich sein.`;
}
SCREENS.conn = () => {
  const net = U.status.net || {}, nodes = realNodes(), wifiOk = !!net.ip, nodeOk = nodes.length > 0;
  const other = (U.status.foreign || []).filter((f) => f.active), ctrl = U.nodes.filter((n) => n.is_controller);
  const step = (ok, title, body) => `<div class="card step ${ok ? "good" : "bad"}"><span class="stepdot">${ok ? "✓" : "!"}</span><div><b>${title}</b>${body ? `<div class="stepbody">${body}</div>` : ""}</div></div>`;
  const extra = (U.settings && U.settings.extra_broadcasts) || [];
  return header("Verbindung") + step(wifiOk, wifiOk ? "Handy im WLAN" : "Handy nicht im WLAN",
    wifiOk ? `${esc(net.ip)}${net.iface ? " · " + esc(net.iface) : ""}` : "Mit dem WLAN des Routers verbinden, an dem der Node hängt. Fragt Android „Kein Internet – verbunden bleiben?“: Ja.")
    + (NAPP ? `<button class="btn wide" id="cWifi">${ICON.wifi} WLAN-Einstellungen öffnen</button>` : "")
    + step(nodeOk, nodeOk ? "Node antwortet" : "Kein Node antwortet",
      nodeOk ? nodes.map((n) => `${esc(n.short_name || n.long_name)} · ${esc(n.ip)} · ${(n.ports || []).length} Universen${n.rdm_capable ? " · RDM" : " · <b>kein RDM gemeldet</b>"}`).join("<br>") : "Die App fragt alle 3 Sekunden im WLAN nach (Art-Net-Poll).")
    + (!nodeOk ? `<div class="card"><b>Woran es meist liegt</b><ol class="tips">
        <li><b>Kabel:</b> Node per Netzwerkkabel an einen LAN-Anschluss des Routers – nicht an WAN/Internet.</li>
        <li><b>IP-Bereich:</b> ${ipHint(net) || "Handy und Node müssen im selben IP-Bereich sein."}${/^(2|10)\./.test(net.ip || "") ? "" : " Steht der Node auf 2.x.x.x (Art-Net-Standard), sieht ihn das Handy im Router-Netz nicht."}</li>
        <li><b>Router:</b> Client- bzw. AP-Isolation ausschalten, Broadcast/Multicast nicht filtern.</li>
        <li><b>Node:</b> Ports auf Art-Net (nicht sACN) und RDM an den Ports einschalten.</li></ol></div>` : "")
    + (other.length || ctrl.length ? `<div class="card"><b>Andere Art-Net-Geräte gesehen</b><span class="muted">${other.map((f) => `${esc(f.ip)} sendet Universum ${uNum(f.universe)}`).concat(ctrl.map((n) => `${esc(n.short_name || n.ip)} (Pult)`)).join(" · ")} – das WLAN lässt Art-Net also durch.</span></div>` : "")
    + `<label class="check card"><input type="checkbox" id="cBc" ${extra.includes("255.255.255.255") ? "checked" : ""}><span>Zusätzlich an 255.255.255.255 suchen<small>hilft bei manchen Routern, die gerichtete Broadcasts schlucken</small></span></label>
    <button class="big amber" id="cPoll">Erneut suchen</button>
    ${nodeOk ? `<button class="big green" data-go="home">Weiter zum Start</button>` : ""}`;
};
BIND.conn = (el) => {
  const w = $("#cWifi", el); if (w) w.onclick = () => NAPP.openWifiSettings();
  $("#cPoll", el).onclick = async () => { const b = $("#cPoll"); b.disabled = true; b.textContent = "Sucht …"; await api("/api/poll", {}); await sleep(1500); render(); if (!realNodes().length) toast("Noch kein Node", true); };
  $("#cBc", el).onchange = async (e) => {
    const s = U.settings || (U.settings = (await api("/api/simple/settings", {})).settings);
    const ex = (s.extra_broadcasts || []).filter((x) => x !== "255.255.255.255"); if (e.target.checked) ex.push("255.255.255.255");
    U.settings = (await api("/api/settings", { extra_broadcasts: ex })).settings; api("/api/poll", {});
  };
};
ENTER.conn = async () => { U.settings = (await api("/api/simple/settings", {})).settings; render(); clearInterval(connT); connT = setInterval(() => { if (U.screen === "conn" && !sheetOpen()) render(); }, 3000); };
LEAVE.conn = () => clearInterval(connT);
REFRESH.conn = (w) => { if (w === "nodes") later("conn", render, 200); };

// ------------------------------------------------------------ PRÜFEN
const uPlan = (u) => +u - ((U.check && U.check.plan && U.check.plan.universe_offset) || 0);
const at = (u, a) => `${uPlan(u)}.${a}`;
const ST_TXT = { ok: "OK", visual_ok: "OK (angesehen)", unknown: "ohne RDM – nicht angesehen", missing: "antwortet nicht", address: "falsche Adresse", mode: "falscher Modus", conflict: "Adresse doppelt", fail: "Fehler (angesehen)" };
function problems(c) {
  if (!c || !c.fixtures) return [];
  const rows = c.fixtures, out = [], byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const dead = c.diagnosis.filter((d) => d.kind !== "power" && d.level === "error"), deadIds = new Set();
  dead.forEach((d) => { d.ids.forEach((i) => deadIds.add(i));
    out.push({ sev: "err", title: d.kind === "universe" ? `Universum ${uPlan(+d.key)}: keine Antwort` : `Linie ${esc(d.key)}: keine Antwort`, sub: `Keine der ${d.rdm} RDM-Lampen antwortet – Datenleitung bzw. Node-Port prüfen`, act: "lit", ids: d.ids }); });
  const lost = new Set(rows.filter((r) => r.status === "conflict").flatMap((r) => (r.lost || []).map((l) => l.id)));
  rows.filter((r) => r.status === "conflict").forEach((r) => out.push({ sev: "err", title: `Doppelt auf ${at(r.universe, r.address)}`, sub: `${(r.devices || []).length} Lampen stehen auf der Adresse von FID ${r.fid}` + ((r.lost || []).length ? ` – eine ist vermutlich FID ${r.lost.map((l) => l.fid).join(", ")}` : ""), act: "resolve", row: r,
    cands: [r].concat((r.lost || []).map((l) => byId[l.id]).filter(Boolean)), devs: r.devices || [], ids: [r.id] }));
  rows.filter((r) => r.status === "missing" && r.suggest && !lost.has(r.id) && !deadIds.has(r.id)).forEach((r) => out.push({ sev: "err", title: `FID ${r.fid} fehlt`, sub: "Vermutlich falsch adressiert – Lampe per Blinken finden und zuordnen", act: "resolve", row: r, cands: [r], devs: r.suggest, ids: [r.id] }));
  const miss = rows.filter((r) => r.status === "missing" && !r.suggest && !deadIds.has(r.id) && !lost.has(r.id));
  const mg = {}; miss.forEach((r) => (mg[r.universe] ||= []).push(r));
  Object.values(mg).forEach((l) => { l.sort((a, b) => a.address - b.address);
    out.push({ sev: "err", title: l.length === 1 ? `FID ${l[0].fid} antwortet nicht` : `${l.length} Lampen antworten nicht`, sub: (l.length > 1 ? `FID ${l.map((r) => r.fid).join(", ")} · ` : `${esc(l[0].model)} · `) + "Strom, Datenkabel und Adresse prüfen", act: "lit", ids: l.map((r) => r.id) }); });
  rows.filter((r) => r.status === "address").forEach((r) => out.push({ sev: "warn", title: `FID ${r.fid} · falsche Adresse`, sub: `steht auf ${at(r.dev_universe, r.dev_address)}, Plan sagt ${at(r.universe, r.address)}`, act: r.fix ? "fix" : "lit", rows: [r], ids: [r.id], btn: r.fix ? `Auf ${r.address} setzen` : null }));
  const mm = {}; rows.filter((r) => r.status === "mode").forEach((r) => (mm[r.model] ||= []).push(r));
  Object.entries(mm).forEach(([model, l]) => out.push({ sev: "warn", title: l.length === 1 ? `FID ${l[0].fid} · falscher Modus` : `${l.length}× ${esc(model)} · falscher Modus`, sub: (l.length > 1 ? `FID ${l.map((r) => r.fid).join(", ")} · ` : "") + esc(l[0].msg), act: "fix", rows: l, ids: l.map((r) => r.id), btn: l.length === 1 ? "Richtig setzen" : `Alle ${l.length} richtig setzen` }));
  rows.filter((r) => r.status === "fail").forEach((r) => out.push({ sev: "warn", title: `FID ${r.fid} · Sichtprüfung`, sub: esc(r.msg), act: "lit", ids: [r.id] }));
  return out;
}
SCREENS.check = () => {
  const live = `<button class="pill ${U.status.live ? "on live" : ""}" id="cLive" aria-label="Live-Prüfen ein/aus"><i></i>Live</button>`;
  if (!hasPlan()) return header("Prüfen") + `<div class="card"><p>Zum Prüfen braucht die App einen Plan (PDF, CSV oder MVR) mit FID, Lampe und Adresse.</p></div><button class="big amber" id="sLoad">Plan laden</button>`;
  const c = U.check;
  if (!c || U.checking) return header("Prüfen", live) + `<div class="card center"><div class="spin"></div><p id="cBusy">${esc(U.status.busy || "Lampen werden abgefragt …")}</p></div>`;
  const P = problems(c), s = c.summary, ok = (s.ok || 0) + (s.visual_ok || 0), vis = s.unknown || 0, bad = c.total - ok - vis;
  const shown = U.more ? P : P.slice(0, 4);
  const card = (p, i) => `<div class="card prob ${p.sev}"><div class="ptitle">${p.title}</div><div class="psub">${p.sub}</div>
    <button class="act ${p.act === "lit" ? "dark" : "amber"}" data-p="${i}">${p.btn || (p.act === "resolve" ? "Finden &amp; zuordnen" : "Anleuchten")}</button></div>`;
  return header("Prüfen", live) + `<div class="card sum">
      <div class="sumrow"><span class="sumnum ${P.length ? "bad" : "good"}">${P.length || "✓"}</span><span class="sumlbl">${P.length ? (P.length === 1 ? "Problem" : "Probleme") : "Alles gefunden"}</span></div>
      <div class="bar"><span style="flex:${ok};background:var(--green)"></span><span style="flex:${vis};background:var(--gray)"></span><span style="flex:${bad};background:var(--red)"></span></div>
      <div class="legend"><span>${ok} OK</span><span>${bad} mit Fehler</span>${vis ? `<button class="link" id="sVis">${vis} ohne RDM ansehen</button>` : ""}</div>
      ${U.status.live ? `<div class="livehint"><i></i>Sucht laufend – Lampen werden grün, sobald sie antworten</div>` : ""}</div>
    ${hasPos() ? `<div class="card pv"><div class="pvhead"><b>Plan</b><span class="muted" id="pvCount">${PV.data ? `${PV.data.good} von ${PV.data.total} OK` : "…"}</span></div>
      <div class="pvwrap"><canvas class="pvc" id="pvCheck"></canvas>${zoomBtns("full")}</div>
      <div class="pvleg"><span><i style="background:var(--green)"></i>OK</span><span><i style="background:var(--amber)"></i>Adresse/Modus</span><span><i style="background:var(--red)"></i>fehlt/doppelt</span><span><i style="background:var(--gray)"></i>ohne RDM</span></div></div>` : ""}
    ${shown.map((p, i) => card(p, i)).join("")}
    ${P.length > 4 && !U.more ? `<button class="rowbtn more" id="sMore"><span>+ ${P.length - 4} weitere</span>${ICON.next}</button>` : ""}
    <div class="sticky two"><button class="big green" id="sRecheck">Neu prüfen</button><button class="big dark" id="sProt">${ICON.doc} Protokoll</button></div>`;
};
const checkPlanOpts = () => ({ mode: "check", onTap: (f) => f && fixtureSheet(f.id) });
BIND.check = (el) => {
  const l = $("#sLoad", el); if (l) l.onclick = planSheet;
  const lv = $("#cLive", el); if (lv) lv.onclick = () => { PREF.live = !U.status.live; savePref(); api("/api/simple/live", { on: PREF.live }); toast(PREF.live ? "Live an: sucht laufend weiter" : "Live aus"); };
  if (!U.check || U.checking) return;
  const P = problems(U.check);
  const cv = $("#pvCheck", el);
  if (cv) { const v = new PlanView(cv, "check", checkPlanOpts()); bindZoom(el, v, () => planFull({ ...checkPlanOpts(), key: "checkfull", title: "Plan · Prüfen", count: () => (PV.data ? `${PV.data.good} von ${PV.data.total} OK` : "") })); }
  $$("[data-p]", el).forEach((b) => (b.onclick = () => problemAction(P[+b.dataset.p], b)));
  const m = $("#sMore", el); if (m) m.onclick = () => { U.more = true; render(); };
  const v = $("#sVis", el); if (v) v.onclick = () => startVisual();
  $("#sRecheck", el).onclick = () => runCheck(true);
  $("#sProt", el).onclick = () => protocolSheet();
};
ENTER.check = () => {
  if (hasPlan()) { if (!U.check) runCheck(true); else loadPV(); }
  if (PREF.live && hasPlan()) api("/api/simple/live", { on: true });
};
LEAVE.check = (to) => { if (to !== "visual") api("/api/simple/live", { on: false }); };
REFRESH.check = (what) => {
  if (what === "status") { const b = $("#cBusy"); if (b) b.textContent = U.status.busy || "Lampen werden abgefragt …"; const lv = $("#cLive"); if (lv && lv.classList.contains("on") !== !!U.status.live) render(); return; }
  if ((what === "devices" || what === "nodes") && U.check && !U.checking) later("live", liveReload, 700);
};
document.addEventListener("visibilitychange", () => {
  if (U.screen !== "check" || !hasPlan()) return;
  api("/api/simple/live", { on: !document.hidden && PREF.live });
});
async function runCheck(scan) {
  U.checking = true; if (U.screen === "check") render();
  if (scan) await discoverAndWait();
  U.check = await api("/api/check");
  U.checking = false;
  if (U.screen === "check" || U.screen === "home") render();
  if (U.screen === "check") loadPV();
}
// Live: nach Änderungen an den Lampen neu abgleichen und Neues melden
async function liveReload() {
  if (U.screen !== "check" || U.checking || !U.check) return;
  const old = U.check, c = await api("/api/check");
  if (U.screen !== "check" || U.checking) return;
  const prev = new Map(old.fixtures.map((r) => [r.id, r.status])), won = [], lost = [];
  c.fixtures.forEach((r) => { const p = prev.get(r.id); if (p == null || p === r.status) return; if (goodSt(r.status) && !goodSt(p)) won.push(r); else if (goodSt(p) && !goodSt(r.status) && r.status !== "unknown") lost.push(r); });
  const changed = c.fixtures.some((r) => prev.get(r.id) !== r.status) || c.total !== old.total;
  U.check = c;
  if (!changed) return;
  const before = problems(old).length, now = problems(c).length;
  if (!sheetOpen()) render(); loadPV(); if (PF) planFullUpdate();
  const list = (l) => l.slice(0, 6).map((r) => r.fid).join(", ") + (l.length > 6 ? " …" : "");
  if (lost.length) { vib("lost"); toast(lost.length === 1 ? `FID ${lost[0].fid} antwortet nicht mehr` : `${lost.length} Lampen verloren: FID ${list(lost)}`, true); }
  else if (won.length) { vib(now === 0 && before ? "done" : "found"); toast((won.length === 1 ? `FID ${won[0].fid} antwortet ✓` : `${won.length} Lampen gefunden ✓ FID ${list(won)}`) + (now === 0 ? " – alles gefunden" : "")); }
}
async function reloadCheck() { U.check = await api("/api/check"); if (U.screen === "check") { render(); loadPV(); } }
async function lightIds(ids, title) {
  const r = await api("/api/simple/walk", { ids, all_on: true, color: "#ffffff", title });
  if (r.ok === false) toast(r.error, true);
}
async function problemAction(p, btn) {
  if (p.act === "lit") return lightIds(p.ids, p.title.replace(/<[^>]+>/g, "") + " leuchten");
  if (p.act === "fix") {
    btn.disabled = true; btn.textContent = "wird gesetzt …";
    let ok = 0; const errs = [];
    for (const r of p.rows) { const res = await api("/api/check/fix", { id: r.id, uid: r.fix ? r.fix.uid : r.uid }); if (res.ok) ok++; else errs.push(`FID ${r.fid}: ${res.error || "Fehler"}`); }
    vib(errs.length ? "err" : "ok");
    toast(errs.length ? errs.join(" · ") : ok === 1 ? "Gesetzt" : `${ok} Lampen gesetzt`, !!errs.length);
    return reloadCheck();
  }
  if (p.act === "resolve") return resolveFlow(p);
}
// Doppelte/verschobene Lampen: nacheinander blinken lassen, FID antippen
async function resolveFlow(p) {
  const devs = p.devs.slice(), cands = p.cands; let k = 0, done = 0;
  const step = async () => {
    await api("/api/rdm/identify_all_off", {});
    if (k >= devs.length) { U.onSheetClose = null; closeSheet(); toast(done ? `${done} Lampe(n) zugeordnet` : "Nichts geändert"); return reloadCheck(); }
    const d = devs[k];
    await api("/api/rdm/identify", { uid: d.uid, on: true });
    sheet(`<h2>Lampe ${k + 1} von ${devs.length} blinkt</h2><p class="muted">${esc(d.model)} · steht auf Adresse ${d.address}</p>
      <p>Welche Lampe aus dem Plan ist das?</p>
      ${cands.map((c, i) => `<button class="big amber" data-c="${i}">FID ${c.fid} <small>· Plan ${at(c.universe, c.address)}</small></button>`).join("")}
      <button class="big dark" id="cSkip">Keine davon / weiter</button>`, (b) => {
      $$("[data-c]", b).forEach((x) => (x.onclick = async () => {
        x.disabled = true; x.textContent = "wird gesetzt …";
        const c = cands[+x.dataset.c], r = await api("/api/check/fix", { id: c.id, uid: d.uid });
        if (r.ok) { done++; vib("ok"); toast(`FID ${c.fid}: ${(r.steps || []).join(", ")}`); } else { vib("err"); toast(r.error || "Fehler", true); }
        k++; step();
      }));
      $("#cSkip", b).onclick = () => { k++; step(); };
    }, () => api("/api/rdm/identify_all_off", {}));
  };
  step();
}
// Lampe im Plan angetippt: Zustand und passende Knöpfe
function fixtureSheet(id) {
  const r = U.check && U.check.fixtures.find((x) => x.id === id);
  if (!r) return;
  const devUid = r.uid || (r.fix && r.fix.uid) || null;
  const col = statusColor(r.status), canLocate = !!(r.uid && U.devices.find((d) => d.uid === r.uid && !d.missing));
  const idUid = r.uid, idOn = () => !!(U.devices.find((d) => d.uid === idUid) || {}).identify;
  sheet(`<h2>FID ${r.fid ?? "–"} <span class="muted">· ${esc(r.model)}</span></h2>
    <div class="card list"><div class="srow"><span class="slabel">Zustand</span><span class="sval left"><i class="sdot" style="background:${col}"></i>${ST_TXT[r.status] || r.status}</span></div>
      <div class="srow"><span class="slabel">Plan</span><span class="sval left">${at(r.universe, r.address)} · ${r.footprint || "?"}ch${r.mode ? " · " + esc(r.mode) : ""}</span></div>
      ${r.dev_address ? `<div class="srow"><span class="slabel">Lampe</span><span class="sval left">${at(r.dev_universe, r.dev_address)}${r.dev_mode ? " · " + esc(r.dev_mode) : ""}</span></div>` : ""}
</div>
    ${r.msg ? `<p class="muted">${esc(r.msg)}</p>` : ""}
    ${r.fix ? `<button class="big amber" id="fFix">Richtig setzen</button>` : ""}
    ${devUid ? `<button class="btn wide" id="fFid">Das ist eine andere FID …</button>` : ""}
    <div class="two"><button class="btn" id="fLit">${ICON.bulb} Anleuchten</button>${canLocate ? `<button class="btn ${idOn() ? "on" : ""}" id="fLoc" aria-pressed="${idOn() ? "true" : "false"}">${idOn() ? "Identify: an" : "Identify: aus"}</button>` : `<button class="btn" id="fOk">${r.status === "visual_ok" ? "Haken entfernen" : "Als OK abhaken"}</button>`}</div>`, (b) => {
    $("#fLit", b).onclick = () => { lightIds([r.id], `FID ${r.fid} leuchtet`); closeSheet(); };
    const loc = $("#fLoc", b); if (loc) loc.onclick = async () => { loc.disabled = true; await identToggle(idUid); loc.disabled = false;
      loc.classList.toggle("on", idOn()); loc.setAttribute("aria-pressed", idOn() ? "true" : "false"); loc.textContent = idOn() ? "Identify: an" : "Identify: aus"; };
    const okb = $("#fOk", b); if (okb) okb.onclick = async () => { await api("/api/check/mark", { id: r.id, check: r.status === "visual_ok" ? null : "ok" }); vib("ok"); closeSheet(); reloadCheck(); };
    const ff = $("#fFid", b); if (ff) ff.onclick = async () => {
      // Lampe gehört zu einer anderen FID: Adresse, Modus und Label dieser FID setzen und die Lampe ihr zuordnen
      const n = await askNumber("Welche FID ist es?", `Diese Lampe (bisher FID ${r.fid ?? "–"}) bekommt Adresse, Modus und Label der neuen FID.`, "", 9999);
      if (n == null || n === "" || +n === r.fid) return;
      const body = { fid: n, uid: devUid };
      let res = await api("/api/program", body);
      if (res.conflict) { if (!(await ask("Wirklich?", esc(res.error), "Trotzdem übernehmen"))) return; res = await api("/api/program", { ...body, force: true }); }
      vib(res.ok ? "ok" : "err");
      toast(res.ok ? `Jetzt FID ${n}: ${(res.steps || []).join(", ")}` : res.error || "Fehler", !res.ok);
      closeSheet(); reloadCheck();
    };
    const fx = $("#fFix", b); if (fx) fx.onclick = async () => { fx.disabled = true; fx.textContent = "wird gesetzt …"; const res = await api("/api/check/fix", { id: r.id, uid: r.fix.uid }); vib(res.ok ? "ok" : "err"); toast(res.ok ? "Gesetzt" : res.error || "Fehler", !res.ok); closeSheet(); reloadCheck(); };
  });      // Identify bleibt so, wie man es geschaltet hat – auf der Startseite steht, wo es noch an ist
}

// ------------------------------------------------------------ Sichtprüfung der Lampen ohne RDM (Lauter = Ja, Leiser = Nein)
function startVisual() {
  const rows = U.check.fixtures.filter((r) => r.status === "unknown" || r.status === "visual_ok" || (r.status === "fail" && !r.uid)).sort((a, b) => (a.fid ?? 1e9) - (b.fid ?? 1e9));
  if (!rows.length) return;
  U.vis = { rows, i: Math.max(0, rows.findIndex((r) => r.status === "unknown")) };
  go("visual");
}
SCREENS.visual = () => {
  const v = U.vis, r = v.rows[v.i], done = v.rows.filter((x) => x.status !== "unknown").length;
  return header("Ansehen", `<span class="count">${done} / ${v.rows.length}</span>`) + `
    <div class="card lamp big"><span class="kicker">LEUCHTET · ${v.i + 1} VON ${v.rows.length}</span>
      <span class="lname">FID ${r.fid}</span><span class="muted">${esc(r.model)} · ${at(r.universe, r.address)}</span>
      ${r.status === "visual_ok" ? '<span class="tag ok">abgehakt</span>' : r.status === "fail" ? '<span class="tag bad">als Fehler markiert</span>' : ""}</div>
    <p class="muted centertext">Leuchtet die Lampe richtig?</p>
    <div class="two tall"><button class="big red" id="vFail">Nein</button><button class="big green" id="vOk">Ja</button></div>
    <div class="two"><button class="btn" id="vPrev">${ICON.back} vorige</button><button class="btn" id="vNext">nächste ${ICON.next}</button></div>
    ${PREF.volkeys ? `<p class="muted small centertext">Ohne Hinsehen: Lautstärke + = Ja · Lautstärke − = Nein</p>` : ""}`;
};
function visMove(d) { const v = U.vis; v.i = (v.i + d + v.rows.length) % v.rows.length; render(); visLight(); }
function visLight() { const v = U.vis; api("/api/simple/walk", { ids: [v.rows[v.i].id], all_on: true, color: "#ffffff", title: "Sichtprüfung" }); }
async function visMark(check) {
  const v = U.vis, r = v.rows[v.i];
  await api("/api/check/mark", { id: r.id, check }); r.status = check === "ok" ? "visual_ok" : "fail";
  vib(check === "ok" ? "ok" : "err");
  if (v.rows.every((x) => x.status !== "unknown")) { vib("done"); toast("Alle angesehen"); return back(); }
  let n = v.i; for (let k = 1; k <= v.rows.length; k++) { const j = (v.i + k) % v.rows.length; if (v.rows[j].status === "unknown") { n = j; break; } }
  v.i = n; render(); visLight();
}
BIND.visual = (el) => {
  $("#vOk", el).onclick = () => visMark("ok"); $("#vFail", el).onclick = () => visMark("fail");
  $("#vPrev", el).onclick = () => visMove(-1); $("#vNext", el).onclick = () => visMove(1);
};
ENTER.visual = visLight;
LEAVE.visual = () => { api("/api/simple/stop", {}); api("/api/check").then((c) => { U.check = c; if (U.screen === "check") { render(); loadPV(); } }); };
VOL.visual = { fn: (d) => visMark(d > 0 ? "ok" : "fail") };

// ------------------------------------------------------------ ADRESSIEREN
async function loadTypes(refresh = false) {
  const r = await api("/api/simple/types", { refresh });
  U.types = r.types || [];
  // Reihenfolge je Typ stabil halten: eine umadressierte Lampe springt nicht in der Liste
  U.order ||= {};
  U.types.forEach((t) => {
    const old = U.order[t.model] || [], idx = (uid) => { const i = old.indexOf(uid); return i < 0 ? 1e9 : i; };
    t.lamps = t.lamps.map((l, i) => [l, i]).sort((a, b) => idx(a[0].uid) - idx(b[0].uid) || a[1] - b[1]).map((x) => x[0]);
    U.order[t.model] = t.lamps.map((l) => l.uid);
  });
  if (!U.types.find((t) => t.model === U.model)) U.model = U.types[0]?.model || null;
  if (U.screen === "addr") { render(); locate(); }
  if (hasPos() && U.model) loadPV(U.model).then(() => { addrCount(); if (PF) planFullUpdate(); });
}
const curType = () => (U.types || []).find((t) => t.model === U.model);
const curLamp = () => { const t = curType(); if (!t || !t.lamps.length) return null; const i = Math.min(U.pos[t.model] || 0, t.lamps.length - 1); return t.lamps[i]; };
// Die Lampe, die gerade dran ist, zeigt sich per Identify. Mit dem Schalter in der Karte lässt sich das abstellen (U.identOff) –
// dann bleibt es auch bei den nächsten Lampen aus, bis man es wieder einschaltet.
async function locate() {
  const l = curLamp(); if (!l || U.located === l.uid) return;
  const prev = U.located; U.located = l.uid;
  if (prev) await api("/api/rdm/identify", { uid: prev, on: false });
  if (!U.identOff) await api("/api/rdm/identify", { uid: l.uid, on: true });
}
async function addrIdent() {
  const l = curLamp(); if (!l) return;
  U.identOff = !U.identOff; await identToggle(l.uid, !U.identOff);
  if (U.screen === "addr") render(); if (PF) planFullUpdate();
}
function modeLabel(t, p) {
  const m = t.modes.find((x) => x.personality === +p); if (!m) return `Modus ${p}`;
  return t.modes.filter((x) => x.footprint === m.footprint).length > 1 ? `${m.footprint}ch (${m.personality})` : `${m.footprint}ch`;
}
const shortName = (m) => m.replace(/^(SGM|Robe|Martin|GLP|Ayrton|Clay Paky|Chauvet( Professional)?|ADJ|Cameo|Roxx)\s+/i, "");
const planEntry = () => hasPlan() && hasPos() && U.entry === "plan";
const addrPlanOpts = () => ({
  mode: "addr", blink: true, pickable: (f) => f.sel, pickId: () => U.pick, curUid: () => (curLamp() || {}).uid,
  onTap: (f, other) => {
    if (f) { U.pick = f.id; U.num = f.fid != null ? String(f.fid) : ""; vib("tick"); addrPickUpdate(); return; }
    if (other) { vib("err"); toast(`Das ist FID ${other.fid ?? "–"} (${other.model}) – oben den Typ wechseln`, true); }
  },
});
function pickedFixture() { return PV.data && U.pick != null ? PV.data.fixtures.find((f) => f.id === U.pick) : null; }
function pickLine() {
  const f = pickedFixture();
  if (!f) return `<span class="muted">Im Plan auf die Stelle tippen, an der die Lampe blinkt</span>`;
  return `<b>FID ${f.fid ?? "–"}</b> · ${f.u}.${f.address} · ${esc(f.model)}${goodSt(f.status) ? ` <span class="tag ok">schon eingerichtet</span>` : ""}`;
}
function addrPickUpdate() {
  const p = $("#aPick"); if (p) p.innerHTML = pickLine();
  const b = $("#aOk"); if (b) { const f = pickedFixture(); b.disabled = !f; b.textContent = f ? `FID ${f.fid ?? ""} übernehmen` : "Übernehmen"; }
  PlanView.all.forEach((v) => v.draw());
  if (PF) planFullUpdate();
}
function addrCount() {
  const c = $("#pvCount"), pv = PV.data;
  if (c && pv) c.textContent = pv.sel_total ? `${pv.sel_ok} von ${pv.sel_total} eingerichtet` : "Typ nicht im Plan";
}
function lampCard(t, l, i) {
  return `<div class="card lamp"><button class="nav" data-nav="-1" aria-label="Vorige Lampe dieses Typs">${ICON.back}</button>
    <div class="lampinfo"><span class="kicker">${U.identOff ? "IDENTIFY AUS" : "BLINKT"} · ${i + 1} VON ${t.count}</span><span class="lname">${esc(t.model)}</span>
      <span class="muted">${l.fid != null ? "FID " + l.fid + " · " : ""}${uNum(l.universe)}.${l.address} · ${l.footprint || 1}ch${l.label && l.fid == null ? " · " + esc(l.label) : ""}</span>
      <button class="idbtn inline ${U.identOff ? "" : "on"}" id="aIdent" aria-pressed="${U.identOff ? "false" : "true"}" aria-label="Identify ${U.identOff ? "einschalten" : "ausschalten"}">${ICON.bulb}<span>Identify: ${U.identOff ? "aus" : "an"}</span></button></div>
    <button class="nav" data-nav="1" aria-label="Nächste Lampe dieses Typs">${ICON.next}</button></div>`;
}
SCREENS.addr = () => {
  const pill = `<button class="pill ${hasPlan() ? "on" : ""}" id="aPlan">${hasPlan() ? esc(planName()).slice(0, 14) : "ohne Plan"}</button>`;
  if (!U.types) return header("Adressieren", pill) + `<div class="card center"><div class="spin"></div><p>Lampen werden gelesen …</p></div>`;
  if (!U.types.length) return header("Adressieren", pill) + `<div class="card"><p>Keine Lampe per RDM gefunden. Ist der Node verbunden und RDM an den Ports eingeschaltet?</p></div>
    <button class="big amber" id="aDisc">Lampen suchen</button><p class="muted" id="aBusy">${esc(U.status.busy || "")}</p>`;
  const t = curType(), l = curLamp(), i = U.pos[t.model] || 0, plan = hasPlan();
  const mixKeys = Object.keys(t.mix), uniform = mixKeys.length === 1 ? +mixKeys[0] : null;
  const major = +mixKeys.slice().sort((a, b) => t.mix[b] - t.mix[a])[0];
  const stateOk = uniform != null && (!plan || t.plan_mode == null || uniform === t.plan_mode);
  const mixText = uniform != null ? `alle ${modeLabel(t, uniform)}` + (plan && t.plan_mode != null && uniform !== t.plan_mode ? ` · Plan ${modeLabel(t, t.plan_mode)}` : "")
    : mixKeys.slice().sort((a, b) => t.mix[b] - t.mix[a]).map((p) => `${t.mix[p]}× ${modeLabel(t, p)}`).join(", ");
  const busy = U.status.busy && /Modus|Abbau/.test(U.status.busy), open = !stateOk || U.modeOpen || U.pendingMode != null;
  const modeCard = `<div class="card mode ${stateOk ? "" : "bad"}">
      <div class="modehead"><b>Modus${open ? ` für alle ${t.count}` : ""}</b><span class="${stateOk ? "goodtxt" : "badtxt"}" id="aMix">${busy ? esc(U.status.busy) : mixText}${stateOk ? " ✓" : ""}</span>${!open ? `<button class="mini txt" id="mOpen">ändern</button>` : ""}</div>
      ${!open ? "" : U.pendingMode == null ? `<div class="modes">${t.modes.map((m) => `<button class="mchip ${uniform === m.personality ? "cur" : m.personality === major && uniform == null ? "maj" : ""}" data-m="${m.personality}" title="${esc(m.description)}">${modeLabel(t, m.personality)}${plan && m.personality === t.plan_mode ? "<i>P</i>" : ""}</button>`).join("")}</div>`
      : `<div class="modes"><button class="act amber grow" id="mApply">Alle ${t.count} → ${modeLabel(t, U.pendingMode)}</button><button class="act dark sq" id="mCancel" aria-label="Abbrechen">${ICON.x}</button></div>`}
    </div>`;
  let entry;
  if (planEntry()) {
    entry = `<div class="card pv"><div class="pvhead"><b>Plan</b><span class="muted" id="pvCount">…</span></div>
        <div class="pvwrap"><canvas class="pvc tall" id="pvAddr"></canvas>${zoomBtns()}</div>
        <div class="pvleg"><span><i style="background:var(--green)"></i>eingerichtet</span><span><i style="background:var(--red)"></i>fehlt noch</span><span><i class="ring" style="border-color:var(--amber)"></i>gewählt</span></div></div>
      <div class="card pick" id="aPick">${pickLine()}</div>
      <button class="big amber" id="aOk" ${pickedFixture() ? "" : "disabled"}>${pickedFixture() ? `FID ${pickedFixture().fid ?? ""} übernehmen` : "Übernehmen"}</button>
      <button class="link wide" id="aKeys">${ICON.keypad} FID lieber eintippen</button>`;
  } else {
    const fp = l.footprint || 1, sugg = U.nextAddr[l.universe] || 1, num = U.num, n = +num;
    let preview;
    if (plan) { const f = (U.patch.fixtures || []).find((x) => x.fid === n); preview = !num ? "FID tippen, OK setzt alles" : f ? `→ ${uNum(f.universe)}.${f.address} · ${esc(f.model)}` : `FID ${num} steht nicht im Plan`; }
    else { const a = +(num || sugg), end = a + fp - 1; preview = end > 512 ? "Passt nicht mehr ins Universum" : `Kanal ${a}–${end} · ${fp}ch` + (num ? "" : " · OK = Vorschlag"); }
    entry = `<div class="card entry"><div class="entryrow"><span class="muted">${plan ? "FID" : "Adresse"}</span><span class="num ${num ? "" : "dim"}">${num || (plan ? "–" : sugg)}</span></div><span class="prev">${preview}</span></div>
      ${padHtml()}${hasPlan() && hasPos() ? `<button class="link wide" id="aMap">${ICON.plan} Im Plan antippen statt tippen</button>` : ""}`;
  }
  return header("Adressieren", pill) + `
    <div class="chips">${U.types.map((x) => `<button class="chip ${x.model === t.model ? "sel" : ""}" data-t="${esc(x.model)}"><b>${esc(shortName(x.model))}</b><small>${x.count} Lampen</small></button>`).join("")}</div>
    ${modeCard}${lampCard(t, l, i)}${entry}
    ${PREF.volkeys ? `<p class="muted small centertext">Lautstärke + / − = nächste / vorige Lampe</p>` : ""}`;
};
function addrMove(d) {
  const t = curType(); if (!t) return;
  U.pos[t.model] = ((U.pos[t.model] || 0) + d + t.lamps.length) % t.lamps.length; U.num = ""; U.pick = null;
  render(); locate(); if (PF) planFullUpdate();
}
BIND.addr = (el) => {
  const p = $("#aPlan", el); if (p) p.onclick = planSheet;
  const d = $("#aDisc", el); if (d) d.onclick = async () => { await discoverAndWait(); loadTypes(true); };
  if (!U.types || !U.types.length) return;
  const t = curType();
  $$("[data-t]", el).forEach((b) => (b.onclick = () => { U.model = b.dataset.t; U.num = ""; U.pick = null; U.pendingMode = null; U.modeOpen = false; render(); locate(); if (hasPos()) loadPV(U.model).then(addrCount); }));
  const mo = $("#mOpen", el); if (mo) mo.onclick = () => { U.modeOpen = true; render(); };
  $$("[data-m]", el).forEach((b) => (b.onclick = () => { if (U.status.busy) return; U.pendingMode = +b.dataset.m; render(); }));
  const ap = $("#mApply", el); if (ap) ap.onclick = async () => {
    const want = U.pendingMode; U.pendingMode = null; U.modeOpen = false; render();
    const r = await api("/api/simple/type_mode", { model: t.model, personality: want });
    vib(r.ok ? "ok" : "err");
    toast(r.ok ? `${r.changed} Lampen auf ${modeLabel(t, want)} gesetzt` : `Fehler bei ${(r.failed || []).length} Lampen`, !r.ok);
    U.located = null; await loadTypes();
  };
  const mc = $("#mCancel", el); if (mc) mc.onclick = () => { U.pendingMode = null; U.modeOpen = false; render(); };
  $$("[data-nav]", el).forEach((b) => (b.onclick = () => addrMove(+b.dataset.nav)));
  const ai = $("#aIdent", el); if (ai) ai.onclick = addrIdent;
  $$("[data-k]", el).forEach((b) => (b.onclick = () => addrKey(b.dataset.k)));
  const cv = $("#pvAddr", el);
  if (cv) {
    const v = new PlanView(cv, "addr", addrPlanOpts());
    bindZoom(el, v, addrFull);
    if (PV.data && PV.data.fixtures.some((f) => f.sel)) addrCount();
  }
  const ok = $("#aOk", el); if (ok) ok.onclick = () => addrKey("OK");
  const k = $("#aKeys", el); if (k) k.onclick = () => { U.entry = "keys"; U.pick = null; U.num = ""; render(); };
  const m = $("#aMap", el); if (m) m.onclick = () => { U.entry = "plan"; U.num = ""; render(); };
};
function addrFull() {
  planFull({ ...addrPlanOpts(), key: "addrfull", title: "Adressieren", count: () => { const pv = PV.data; return pv && pv.sel_total ? `${pv.sel_ok}/${pv.sel_total} eingerichtet` : ""; },
    footer: () => { const t = curType(), l = curLamp(); if (!t || !l) return "";
      return `${lampCard(t, l, U.pos[t.model] || 0)}<div class="card pick">${pickLine()}</div>
        <button class="big amber" id="fOk" ${pickedFixture() ? "" : "disabled"}>${pickedFixture() ? `FID ${pickedFixture().fid ?? ""} übernehmen` : "Übernehmen"}</button>`; },
    bindFooter: (f) => { $$("[data-nav]", f).forEach((b) => (b.onclick = () => addrMove(+b.dataset.nav))); const ai = $("#aIdent", f); if (ai) ai.onclick = addrIdent; const o = $("#fOk", f); if (o) o.onclick = () => addrKey("OK"); },
    onClose: () => render() });
}
ENTER.addr = () => { U.modeOpen = false; U.entry = hasPos() ? (U.entry || "plan") : "keys"; loadTypes(); };
LEAVE.addr = () => { api("/api/rdm/identify_all_off", {}); U.located = null; if (PF) planFullClose(); };
REFRESH.addr = (what) => {
  if (what === "status") { const m = $("#aMix"); if (m && U.status.busy && /Modus|Abbau/.test(U.status.busy)) m.textContent = U.status.busy; const b = $("#aBusy"); if (b) b.textContent = U.status.busy || ""; return; }
  if (what === "devices" && U.types && !U.types.length && !U.status.busy) later("types", () => loadTypes(true), 800);
};
VOL.addr = { when: () => !!curLamp(), fn: (d) => addrMove(d) };
async function addrKey(k) {
  const plan = hasPlan(), l = curLamp(); if (!l) return;
  if (k === "⌫") { U.num = U.num.slice(0, -1); return render(); }
  if (k !== "OK") { if (U.num.length < (plan ? 4 : 3)) U.num += k; return render(); }
  const picked = planEntry() ? pickedFixture() : null;
  if (plan) {
    if (!picked && !U.num) { vib("err"); return toast(planEntry() ? "Erst im Plan auf die Lampe tippen" : "Erst FID tippen", true); }
    const body = picked ? { id: picked.id, uid: l.uid } : { fid: U.num, uid: l.uid }, label = picked ? `FID ${picked.fid ?? "–"}` : `FID ${U.num}`;
    let r = await api("/api/program", body);
    if (r.conflict) {
      if (!(await ask("Wirklich?", esc(r.error), "Trotzdem übernehmen"))) return;
      r = await api("/api/program", { ...body, force: true });
    }
    if (!r.ok) { vib("err"); return toast(r.error || "Fehler", true); }
    vib((r.warnings || []).length ? "err" : "ok");
    toast(`${label}: ${(r.steps || []).join(", ")}` + ((r.warnings || []).length ? " · " + r.warnings[0] : ""), !!(r.warnings || []).length);
  } else {
    const a = +(U.num || U.nextAddr[l.universe] || 1);
    if (a + (l.footprint || 1) - 1 > 512) { vib("err"); return toast("Adresse passt nicht mehr ins Universum", true); }
    const r = await api("/api/rdm/address", { uid: l.uid, address: a });
    if (!r.ok) { vib("err"); return toast(r.error || "Fehler", true); }
    U.nextAddr[l.universe] = a + (l.footprint || 1); vib("ok");
    toast(`Adresse ${uNum(l.universe)}.${a} gesetzt`);
  }
  U.num = ""; U.pick = null;
  const t = curType(), keep = U.pos[t.model] || 0;
  await loadTypes();
  const t2 = curType();
  if (t2) {
    U.pos[t2.model] = (keep + 1) % t2.lamps.length;
    // die eben eingerichtete Lampe hört auf zu blinken; bei nur einer Lampe neu anblinken
    if ((curLamp() || {}).uid === U.located) U.located = null;
    render(); locate();
  }
  if (PF) planFullUpdate();
}

// ------------------------------------------------------------ TESTEN: Chaser nach FID, Strang, Adresse oder Auswahl im Plan
async function loadLines() {
  const r = await api("/api/simple/lines", {});
  U.lines = r.ports || []; U.lineNodes = r.nodes || 0;
  const T = U.test;
  if (T.by == null) T.by = hasPlan() ? "fid" : "line";
  if (T.by === "plan" && !planTestable()) T.by = hasPlan() ? "fid" : "line";
  if (!U.lines[T.port] || !(U.lines[T.port].count || U.lines[T.port].plan)) { const i = U.lines.findIndex((p) => p.count || p.plan); if (i >= 0) T.port = i; }
  if (hasPlan() && !T.from) { const f = U.patch.fixtures.map((x) => x.fid).filter((x) => x != null); if (f.length) { T.from = String(Math.min(...f)); T.to = String(Math.max(...f)); } }
  if (U.screen === "test") render();
}
const walking = () => !!(U.status.effect && U.status.effect.kind === "walk" && !U.status.effect.all_on);
const manualRun = () => walking() && !U.status.effect.interval;
function runText() {
  const e = U.status.effect, T = U.test;
  if (!e) return T.by === "line" ? "Alle Lampen eines Ports nach Adresse, aufsteigend – auch Lampen ohne RDM aus dem Plan." : T.by === "block" ? "Schritt für Schritt durch Adressblöcke – für Lampen ohne RDM und ohne Plan." : T.by === "plan" ? "Lampe für Lampe durch die Auswahl, nach FID." : "FID für FID, aufsteigend.";
  // ehrlich dazusagen, wenn Lampen nicht über ihre Kanäle laufen
  const how = e.ident ? (e.ident === e.count ? " · über Identify" : ` · ${e.ident} über Identify`) : "", unk = e.guess ? ` · ${e.guess} mit unbekanntem Typ` : "";
  if (e.all_on) return `Leuchten: ${esc(e.title || "alle")}${how}${unk}`;
  const f = e.fixture || {}, one = f.ident ? " · Identify" : f.guess ? (f.all ? " · Typ unbekannt: alle Kanäle voll" : " · Typ unbekannt: nur Kanal 1") : "";
  return runStep(e, f) + one;
}
// Lampentypen, deren Kanäle die App nicht kennt (aus der letzten Antwort des Chasers): Hinweis mit Knopf zum Festlegen
function unkCard() {
  const u = U.test.unknown || []; if (!u.length || !U.status.effect || U.test.by === "block") return "";
  const nm = (t) => `${esc(t.model)} ${t.footprint}ch`;
  return `<div class="card unk"><p><b>Kanäle unbekannt:</b> ${u.map((t) => `${nm(t)} (${t.count}×)`).join(", ")}. Deshalb nur ${U.status.effect.ident ? "Identify" : "geraten"} – Farbe geht so nicht.</p>
    ${u.slice(0, 4).map((t) => `<button class="btn wide" data-unk="${esc(t.key)}">Kanäle für „${nm(t)}“ festlegen</button>`).join("")}</div>`;
}
function runStep(e, f) {
  return `<b>${e.index + 1} von ${e.count}</b> · ${f.fid != null ? "FID " + f.fid + " · " : ""}${f.name && f.fid == null && !/^Adr\./.test(f.name) ? esc(f.name) + " · " : ""}Adr. ${uNum(f.universe)}.${f.address}${f.footprint > 1 ? "–" + (f.address + f.footprint - 1) : ""}${U.test.by === "line" && !f.rdm ? " · ohne RDM" : ""}`;
}
// ---- Auswahl im Plan: Lampen antippen oder Rahmen ziehen, dann Chaser oder „Auswahl an“
const planTestable = () => hasPlan() && hasPos();
function selIds() { const fx = new Map(((PV.data && PV.data.fixtures) || []).map((f) => [f.id, f])); return [...VW.lit].filter((id) => fx.has(id)).sort((a, b) => (fx.get(a).fid ?? 1e9) - (fx.get(b).fid ?? 1e9) || a - b); }
const selText = () => { const n = VW.lit.size; return n ? `<b>${n}</b> ${n === 1 ? "Lampe" : "Lampen"} gewählt` : TP.rect ? "Rahmen über die Lampen ziehen" : "Lampen antippen oder Rahmen ziehen"; };
// Auswahl geändert: Zähler nachziehen und, wenn gerade etwas läuft, sofort mit der neuen Auswahl weitermachen
function testSel() {
  const t = $("#tSelN"); if (t) t.innerHTML = selText();
  const k = $("#tSelNone"); if (k) k.disabled = !VW.lit.size;
  if (TP.view) TP.view.draw();
  if (!U.status.effect || U.status.effect.kind !== "walk") return;
  clearTimeout(TP.tSend); TP.tSend = setTimeout(() => { if (!VW.lit.size) api("/api/simple/stop", {}); else testStart(!!U.status.effect.all_on, true); }, 80);
}
async function mountTestPlan(slot) {
  litCheck();
  if (TP.wrap && TP.key === VW.litKey && (TP.view || TP.loading)) { slot.replaceWith(TP.wrap); if (TP.view) { TP.view.ro.observe(TP.view.cv); TP.view.draw(); } return; }
  const w = document.createElement("div"); w.className = "tplan"; w.id = "tPlan";
  w.innerHTML = `<canvas class="pvc"></canvas>
    <div class="zbtns"><button class="zb" data-z="in" aria-label="Vergrößern">${ICON.plus}</button><button class="zb" data-z="out" aria-label="Verkleinern">${ICON.minus}</button><button class="zb" data-z="fit" aria-label="Alles zeigen">${ICON.fit}</button><button class="zb" data-z="full" aria-label="Groß öffnen, auch in 3D">${VICON.expand}</button></div>
    <div class="vw-busy"><div class="spin sm"></div><span>Plan wird geladen …</span></div>`;
  TP.wrap = w; TP.key = VW.litKey; TP.view = null; TP.loading = true; slot.replaceWith(w);
  const pj = await api("/api/simple/projects"), sc = await planScene(pj.cur, () => TP.wrap === w);
  if (TP.wrap !== w) return; TP.loading = false;
  const busy = $(".vw-busy", w); busy.classList.add("hidden"); $("span", busy).textContent = "wird schärfer …";
  if (!sc || sc.empty || !sc.dots().length) { TP.wrap = null; w.classList.add("empty"); w.innerHTML = `<p class="muted">Dieser Plan hat keine Positionen für die Lampen. Mit einem PDF-Plan oder MVR geht die Auswahl im Plan.</p>`; return; }
  const o = { world: sc.world, page: sc.page, marks: [], dots: sc.dots, nn: sc.nn, mm: () => null, onBase: sc.onBase, tool: () => "lit", rect: () => TP.rect, busyEl: () => busy,
    onLight: (f) => { selToggle(f); testSel(); }, onLightMany: (l) => { if (selMany(l, ["gewählt", "abgewählt"])) testSel(); } };
  if (sc.useGeo) o.geo = sc.useGeo;
  const v = (TP.view = new DocView($("canvas", w), o)); v.pre = sc.pre; if (sc.page && sc.doc.base) v.base = sc.doc.base;
  $$("[data-z]", w).forEach((b) => (b.onclick = () => { const z = b.dataset.z; if (z === "full") return openViewer({ tool: "lit", keep: true }); if (z === "fit") { v.fit(); v.changed(); } else v.zoomBy(z === "in" ? 1.7 : 1 / 1.7); }));
}
// Farbe: fünf schnelle Farben, dahinter alles Weitere (eigene Farbe, Helligkeit, Pulsieren)
const QUICK = [0, 2, 5, 7, 4];
function lightRow() {
  const L = light(), quick = QUICK.map((i) => LITC[i]), own = !quick.some(([, c]) => c === L.color.toLowerCase());
  const sp = (LITSPEED.find(([v]) => v === L.speed) || [0, "Mittel"])[1].toLowerCase();
  const extra = [L.level < 100 ? `Helligkeit ${L.level} %` : "", L.pulse === "dim" ? `pulsiert hell/dunkel · ${sp}` : L.pulse === "color" ? `pulsiert zwischen 2 Farben · ${sp}` : ""].filter(Boolean).join(" · ");
  return `<div class="label">Farbe</div>
    <div class="colors">${quick.map(([n, c]) => `<button class="color ${L.color.toLowerCase() === c ? "sel" : ""}" data-c="${c}" style="background:${c}" aria-label="${n}"></button>`).join("")}<button class="color more ${own ? "sel" : ""}" id="tMore" ${own ? `style="background:${L.color}"` : ""} aria-label="Mehr: eigene Farbe, Helligkeit, Pulsieren">${ICON.sliders}</button></div>
    ${extra ? `<button class="linkrow" id="tMore2">${extra} ✎</button>` : ""}
    <button class="linkrow ${moveOn() ? "on" : ""}" id="tMove">${VICON.move}<span>Bewegung: ${moveText()}</span><span>✎</span></button>`;
}
function testLight() {
  if (U.screen === "test") { testParams(); render(); }
  clearTimeout(TP.tLight); TP.tLight = setTimeout(() => { const e = U.status.effect; if (e && e.kind === "walk") testStart(!!e.all_on, true); }, 80);
}
function portChips(sel, key) {
  const list = U.lines.length ? U.lines : [{ port: 1, universe: 0, count: 0, plan: 0, node: "" }];
  let lastNode = null, html = "";
  list.forEach((p, i) => {
    if (U.lineNodes > 1 && p.node !== lastNode) { lastNode = p.node; html += `<div class="label wide">${esc(p.node)} · ${esc(p.ip)}</div>`; }
    const n = p.count + (key === "line" && hasPlan() ? Math.max(0, p.plan - p.count) : 0);
    const sub = key === "line" ? (p.count || p.plan ? `${p.count} RDM${hasPlan() && p.plan > p.count ? ` + ${p.plan - p.count} ohne` : ""}` : "keine gefunden") : `Universum ${uNum(p.universe)}`;
    html += `<button class="chip tall ${sel === i ? "selblue" : ""} ${key === "line" && !n ? "off" : ""}" data-port="${i}"><b>Port ${p.port}</b><small>${sub}</small></button>`;
  });
  return `<div class="grid2">${html}</div>`;
}
SCREENS.test = () => {
  const T = U.test, plan = hasPlan(), run = walking();
  let src;
  if (T.by === "fid") src = plan ? `<div class="two"><label class="field">Von FID<input id="tFrom" inputmode="numeric" value="${esc(T.from)}"></label><label class="field">Bis FID<input id="tTo" inputmode="numeric" value="${esc(T.to)}"></label></div>`
    : `<div class="card"><p>Ohne Plan gibt es keine FIDs – „Nach Strang“ oder „Nach Adresse“ nehmen oder einen Plan laden.</p></div>`;
  else if (T.by === "line") src = portChips(T.port, "line");
  else src = portChips(T.port, "block") + `<div class="three"><label class="field">Von Adr.<input id="bFrom" inputmode="numeric" value="${esc(T.bFrom)}"></label><label class="field">Bis Adr.<input id="bTo" inputmode="numeric" value="${esc(T.bTo)}"></label><label class="field">Kanäle je Lampe<input id="bSize" inputmode="numeric" value="${esc(T.bSize)}"></label></div>
    <div class="chips small">${[1, 2, 3, 4, 6, 8, 10, 12, 16].map((n) => `<button class="chip mini2 ${+T.bSize === n ? "sel" : ""}" data-bs="${n}">${n}</button>`).join("")}</div>`;
  const byPlan = T.by === "plan", segB = (k, t) => `<button data-by="${k}" class="${T.by === k ? "sel" : ""}">${t}</button>`;
  if (byPlan) src = `<div id="tPlan" class="tplan"></div>
    <div class="tsel"><span id="tSelN">${selText()}</span><button class="btn ${TP.rect ? "on" : ""}" id="tRect" aria-pressed="${TP.rect ? "true" : "false"}">${VICON.frame}<span>Rahmen</span></button><button class="btn" id="tSelAll">Alle</button><button class="btn" id="tSelNone" ${VW.lit.size ? "" : "disabled"}>Keine</button></div>`;
  // Im Plan stehen Start und An/Aus direkt unter der Zeichnung, damit man sie beim Bedienen sieht; Farbe und Tempo darunter
  // Licht über DMX (Farbe, Pulsieren, Bewegung) oder über RDM-Identify – das geht bei jeder RDM-Lampe, egal welcher Modus
  const rdm = liveDevs().length > 0; if (!rdm) T.via = "dmx";
  const viaSeg = rdm && T.by !== "block" ? `<div class="label">Licht über</div><div class="seg plain"><button data-via="dmx" class="${T.via !== "identify" ? "sel" : ""}">DMX</button><button data-via="identify" class="${T.via === "identify" ? "sel" : ""}">Identify (RDM)</button></div>` : "";
  const look = `${T.by === "block" ? `<p class="muted small">Setzt alle Kanäle eines Blocks auf voll. Bei Lampen mit Strobe-Kanal lieber „Nach Strang“ mit Plan nehmen.</p>`
    : viaSeg + (T.via === "identify" ? `<p class="muted small">Die Lampe zeigt selbst, dass sie gemeint ist. Geht mit jeder RDM-Lampe, egal in welchem Modus. Farbe und Bewegung gelten dabei nicht; Lampen ohne RDM laufen weiter über DMX.</p>` : lightRow())}
    <div class="label">Tempo</div>
    <div class="seg plain">${SPEEDS.map(([n, s]) => `<button data-s="${s}" class="${T.speed === s ? "sel" : ""}">${n}</button>`).join("")}</div>`;
  const run_ = `${run && manualRun() ? `<div class="two tall"><button class="big dark" id="tPrev">${ICON.back} vorige</button><button class="big blue" id="tNext">nächste ${ICON.next}</button></div>` : ""}
    <button class="big ${run ? "red" : "blue"}" id="tPlay">${run ? "Stopp" : T.speed === 0 ? "Start (von Hand)" : "Chaser starten"}</button>
    <div class="card runtext" id="tRun">${runText()}</div>${unkCard()}
    <div class="two"><button class="btn" id="tAll">${byPlan ? "Auswahl an" : "Alle an"}</button><button class="btn" id="tOff">Alles aus</button></div>`;
  return header("Testen") + `
    <div class="seg ${planTestable() ? "four" : ""}">${segB("fid", "Nach FID")}${segB("line", "Nach Strang")}${segB("block", "Nach Adresse")}${planTestable() ? segB("plan", "Im Plan") : ""}</div>
    ${src}
    ${byPlan ? run_ + look : look + run_}
    ${PREF.volkeys && T.speed === 0 ? `<p class="muted small centertext">Von Hand: Lautstärke + / − = nächste / vorige Lampe</p>` : ""}`;
};
function testParams() {
  const T = U.test;
  const g = (id) => { const e = $("#" + id); return e ? e.value.trim() : null; };
  if (g("tFrom") != null) T.from = g("tFrom"); if (g("tTo") != null) T.to = g("tTo");
  if (g("bFrom") != null) T.bFrom = g("bFrom"); if (g("bTo") != null) T.bTo = g("bTo"); if (g("bSize") != null) T.bSize = g("bSize");
  const p = U.lines[T.port];
  if (T.by === "line") return p ? { source: "line", universe: p.universe, node_ip: U.lineNodes > 1 ? p.ip : null, title: `Port ${p.port}` } : null;
  if (T.by === "plan") { const ids = selIds(); return ids.length ? { ids, title: `Auswahl im Plan · ${ids.length}` } : null; }
  if (T.by === "block") return p ? { source: "block", universe: p.universe, from: +T.bFrom || 1, to: +T.bTo || 512, size: +T.bSize || 1, title: `Port ${p.port} · je ${+T.bSize || 1} Kanäle` } : null;
  if (!hasPlan()) return null;
  return { fid_from: T.from, fid_to: T.to, title: `FID ${T.from}–${T.to}` };
}
async function testStart(allOn, quiet) {
  const p = testParams(), T = U.test;
  if (!p) { if (quiet) return; vib("err"); return toast(T.by === "plan" ? "Erst im Plan Lampen antippen oder einen Rahmen ziehen" : T.by === "fid" ? "Ohne Plan: „Nach Strang“ oder „Nach Adresse“ nehmen" : "Kein Port – ist der Node verbunden?", true); }
  const ident = T.by !== "block" && T.via === "identify";
  const r = await api("/api/simple/walk", { ...p, ...(T.by === "block" ? {} : ident ? { via: "identify" } : lightParams()), interval: allOn ? 0 : T.speed, all_on: allOn, keep: !!quiet });
  if (T.by !== "block" && !ident) moveHint(r);
  if (r && r.ok !== false) { const was = JSON.stringify(T.unknown || []); T.unknown = ident ? [] : r.unknown || []; if (JSON.stringify(T.unknown) !== was && U.screen === "test" && !sheetOpen()) { testParams(); render(); } }
  // Lampen, deren Kanäle die App nicht kennt: einmal sagen, wie sie trotzdem laufen
  if (r && r.ok !== false && !ident && !quiet) { if (r.ident) toast(`${r.ident === r.count ? "Kanäle unbekannt" : r.ident + " Lampen mit unbekannten Kanälen"} – läuft über Identify`); else if (r.guess) toast(`${r.guess} ${r.guess === 1 ? "Lampe" : "Lampen"} mit unbekanntem Typ – ohne RDM nur geraten`, true); }
  if (r.ok === false) { vib("err"); toast(r.error, true); }
}
async function testStep(d) { if (!manualRun()) return; await api("/api/simple/step", { delta: d }); }
BIND.test = (el) => {
  const T = U.test;
  $$("[data-by]", el).forEach((b) => (b.onclick = () => { testParams(); T.by = b.dataset.by; render(); }));
  $$("[data-port]", el).forEach((b) => (b.onclick = () => { testParams(); T.port = +b.dataset.port; render(); if (walking()) testStart(false); }));
  $$("[data-bs]", el).forEach((b) => (b.onclick = () => { testParams(); T.bSize = +b.dataset.bs; render(); }));
  $$("[data-c]", el).forEach((b) => (b.onclick = () => { light().color = b.dataset.c; savePref(); testLight(); }));
  $$("[data-via]", el).forEach((b) => (b.onclick = () => { testParams(); T.via = b.dataset.via; render(); const e = U.status.effect; if (e && e.kind === "walk") testStart(!!e.all_on, true); }));
  // Nach dem Festlegen läuft weiter, was vorher lief – jetzt mit den neuen Kanälen
  $$("[data-unk]", el).forEach((b) => (b.onclick = () => { const e = U.status.effect, was = e && e.kind === "walk" ? !!e.all_on : null;
    openRoles(b.dataset.unk, () => { if (was != null) testStart(was, true); else { T.unknown = []; render(); } }); }));
  const more = () => lightSheet(testLight, () => !!U.status.effect);
  const m1 = $("#tMore", el); if (m1) m1.onclick = more;
  const m2 = $("#tMore2", el); if (m2) m2.onclick = more;
  const m3 = $("#tMove", el); if (m3) m3.onclick = () => moveSheet(testLight, () => !!U.status.effect);
  const slot = $("#tPlan", el);
  if (slot) {
    mountTestPlan(slot);
    $("#tRect", el).onclick = () => { TP.rect = !TP.rect; testParams(); render(); };
    $("#tSelAll", el).onclick = () => { VW.lit = new Set(((PV.data && PV.data.fixtures) || []).map((f) => f.id)); testSel(); };
    $("#tSelNone", el).onclick = () => { VW.lit = new Set(); testSel(); };
  }
  $$("[data-s]", el).forEach((b) => (b.onclick = () => { testParams(); T.speed = +b.dataset.s; render(); if (walking()) testStart(false); }));
  $("#tPlay", el).onclick = async () => { if (walking()) await api("/api/simple/stop", {}); else await testStart(false); };
  $("#tAll", el).onclick = () => testStart(true);
  $("#tOff", el).onclick = () => api("/api/simple/stop", {});
  const pv = $("#tPrev", el); if (pv) pv.onclick = () => testStep(-1);
  const nx = $("#tNext", el); if (nx) nx.onclick = () => testStep(1);
};
ENTER.test = loadLines;
let lastWalk = null;
REFRESH.test = (what) => {
  if (what === "status") {
    const run = $("#tRun"); if (run) run.innerHTML = runText();
    const k = `${walking()}|${manualRun()}`; if (k !== lastWalk) { lastWalk = k; testParams(); render(); }
    return;
  }
  if (what === "nodes" || what === "devices") later("lines", loadLines, 1000);
};
VOL.test = { when: manualRun, fn: (d) => testStep(d) };

// ------------------------------------------------------------ WERKZEUGE
SCREENS.tools = () => {
  const row = (go, icon, title, sub) => `<button class="trow" data-go="${go}"><span class="tricon">${icon}</span><span class="ttext"><b>${title}</b><small>${sub}</small></span>${ICON.next}</button>`;
  return header("Werkzeuge") + `<div class="card tlist">
      ${row("devices", ICON.lamp, "Lampen", `${liveDevs().length} per RDM · Details, Temperatur, Stunden`)}
      ${canView() ? `<button class="trow" id="tView"><span class="tricon">${VICON.ruler}</span><span class="ttext"><b>Plan ansehen</b><small>Zeichnung groß, Maß nehmen, markieren${fix3d().length >= 2 ? ", 3D" : ""}</small></span>${ICON.next}</button>` : ""}
      ${row("stock", ICON.list, "Lampenliste", (U.patch.fixtures || []).length ? `Typen, Anzahl und Modus aus dem Plan` : "Erst einen Plan laden")}
      ${row("dmx", ICON.sliders, "DMX-Kanäle", "Einzelne Kanäle setzen und ansehen")}
      ${row("abbau", ICON.box, "Abbau", "Lampen fürs Lager zurücksetzen")}
      ${row("conn", ICON.wifi, "Verbindung", realNodes().length ? `${nodeText()}` : "Hilfe, wenn der Node fehlt")}</div>
    <div class="card tlist">
      ${row("settings", ICON.set, "Einstellungen", "Hell/Dunkel, Vibration, Netz")}
      ${row("log", ICON.list, "Meldungen", "Was die App zuletzt gemacht hat")}
      ${row("lic", ICON.info, "Über die App", `Version ${esc(appVersion())} · Lizenzen`)}</div>
    ${UPD ? updCard() : ""}
    ${UPD ? `<button class="btn wide" id="tUpd">${ICON.refresh} Nach Updates suchen</button>` : ""}`;
};
BIND.tools = (el) => { const tv = $("#tView", el); if (tv) tv.onclick = openViewer; const u = $("#tUpd", el); if (u) u.onclick = () => checkUpdate(true); bindUpd(); };
function appVersion() { try { return UPD ? JSON.parse(UPD.info()).version : NET_VERSION(); } catch (e) { return "?"; } }
function NET_VERSION() { try { return window.NativeUdp ? window.NativeUdp.version() : "Browser"; } catch (e) { return "?"; } }

// ------------------------------------------------------------ Lampenliste aus dem Plan: Typen, Anzahl, Modus / Kanalzahl
function stockList() {
  const g = {};
  (U.patch.fixtures || []).forEach((f) => {
    const t = (g[f.model || "Ohne Typ"] ||= { model: f.model || "Ohne Typ", n: 0, modes: {}, unis: new Set() });
    t.n++; if (f.universe != null) t.unis.add(f.universe);
    const k = `${f.mode || ""}|${f.footprint || ""}`;
    (t.modes[k] ||= { mode: f.mode || "", ch: f.footprint || null, n: 0 }).n++;
  });
  return Object.values(g).sort((a, b) => b.n - a.n || a.model.localeCompare(b.model))
    .map((t) => ({ ...t, modes: Object.values(t.modes).sort((a, b) => b.n - a.n), unis: [...t.unis].sort((a, b) => a - b) }));
}
const modeTxt = (m) => [m.mode, m.ch ? `${m.ch} Kanäle` : (m.mode ? "" : "Kanalzahl unbekannt")].filter(Boolean).join(" · ");
function stockText(L) {
  const total = L.reduce((a, t) => a + t.n, 0);
  return [`Lampenliste – ${planName()} (${total} Lampen)`, ""].concat(L.map((t) =>
    `${t.n}× ${t.model}\n` + t.modes.map((m) => `   ${m.n}× ${modeTxt(m)}`).join("\n"))).join("\n");
}
SCREENS.stock = () => {
  const L = stockList(), total = L.reduce((a, t) => a + t.n, 0);
  if (!total) return header("Lampenliste") + `<div class="card"><p class="muted">Kein Plan geladen.</p></div><button class="big amber" id="kPlan">Plan laden</button>`;
  const ch = L.reduce((a, t) => a + t.modes.reduce((b, m) => b + (m.ch || 0) * m.n, 0), 0);
  return header("Lampenliste", `<span class="count">${total}</span>`) + `
    <p class="muted">${L.length} Typen · ${total} Lampen · ${ch} DMX-Kanäle</p>
    ${L.map((t) => `<div class="card stock"><div class="sthead"><b class="stn">${t.n}×</b><button class="stm stren" data-ren="${esc(t.model)}">${esc(t.model)} ${svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 16)}</button><button class="mini" data-rm="${esc(t.model)}" aria-label="${esc(t.model)} aus dem Plan entfernen">${ICON.x}</button></div>
      ${t.modes.map((m) => `<div class="srow"><span class="slabel grow">${esc(modeTxt(m))}</span><span class="sval val"><b>${m.n}×</b></span></div>`).join("")}
      ${t.unis.length ? `<div class="muted small">Universum ${t.unis.map((u) => uNum(u)).join(", ")}</div>` : ""}</div>`).join("")}
    <button class="btn wide" id="kShare">${ICON.share} Als Text teilen</button>`;
};
BIND.stock = (el) => {
  const pl = $("#kPlan", el); if (pl) pl.onclick = planSheet;
  $$("[data-ren]", el).forEach((x) => (x.onclick = () => renameType(x.dataset.ren, async (to) => {
    const r = await api("/api/simple/rename_type", { from: x.dataset.ren === "Ohne Typ" ? "" : x.dataset.ren, to });
    if (r.ok === false) return toast(r.error || "Fehler", true);
    toast(`Umbenannt: ${r.count} Lampen`); U.patch = await api("/api/patch"); planChanged(); render();
  })));
  $$("[data-rm]", el).forEach((x) => (x.onclick = async () => {
    const m = x.dataset.rm, n = (U.patch.fixtures || []).filter((f) => (f.model || "Ohne Typ") === m).length;
    if (!(await ask("Aus dem Plan entfernen?", `${n}× ${esc(m)} werden aus diesem Plan gelöscht (z. B. Hauslicht). Die Lampen selbst bleiben unverändert.`, "Entfernen", "Behalten", true))) return;
    const r = await api("/api/simple/remove_type", { model: m === "Ohne Typ" ? "" : m });
    if (r.ok === false) return toast(r.error || "Fehler", true);
    toast(`${r.removed}× ${m} entfernt`); planChanged(); render();
  }));
  const sh = $("#kShare", el); if (sh) sh.onclick = () => shareFile("Lampenliste.txt", enc8(stockText(stockList())), "text/plain", "Lampenliste");
};

// ------------------------------------------------------------ Lampen (RDM) – Liste nach Typ
// ------------------------------------------------------------ Kanäle eines Lampentyps von Hand festlegen
// Für Lampen, die die App nicht kennt (kein GDTF, die Lampe meldet per RDM keine Kanäle): danach gehen Farbe, Pulsieren und Bewegung.
const ROLES = [["", "– nichts"], ["intensity", "Dimmer"], ["red", "Rot"], ["green", "Grün"], ["blue", "Blau"], ["white", "Weiß"], ["pan", "Pan"], ["tilt", "Tilt"], ["full", "Immer voll"]];
const ROLE_SETS = [["Dimmer R G B W", ["intensity", "red", "green", "blue", "white"]], ["R G B W", ["red", "green", "blue", "white"]], ["Dimmer R G B", ["intensity", "red", "green", "blue"]], ["R G B", ["red", "green", "blue"]], ["nur Dimmer", ["intensity"]]];
const CH_SRC = { hand: "von Hand festgelegt", prof: "aus der Bibliothek zugeordnet", gdtf: "aus dem GDTF im MVR", lib: "aus der Bibliothek", rdm: "von der Lampe gemeldet (RDM)", simple: "einfache Lampe, alle Kanäle", none: "unbekannt" };
const chLabel = (t) => (t.mode && t.mode.toLowerCase().includes(t.footprint + "ch") ? esc(t.mode) : `${t.footprint}ch${t.mode ? " · " + esc(t.mode) : ""}`);
const chSrcText = (t) => (t.source === "prof" && t.profile ? `${esc(t.profile.name)} · ${esc(t.profile.mode)}` : CH_SRC[t.source] || t.source);
// Ein Blatt, zwei Wege: Profil aus der Bibliothek (Vorschläge, Suche, GDTF-Datei) oder Kanäle von Hand. „Probieren“ zeigt es sofort an den Lampen.
function rolesSheet(t, onDone) {
  const n = Math.min(t.footprint || 1, 64), ch = new Array(n).fill("");
  const S = { color: null, view: "main", sug: null, q: "", pick: null, hand: t.source === "hand" };
  const fill = () => { ch.fill(""); Object.entries(t.roles || {}).forEach(([r, l]) => l.forEach((o) => { if (o >= 1 && o <= n && ROLES.some((x) => x[0] === r)) ch[o - 1] = r; })); };
  fill();
  const target = t.rdm ? { uids: t.uids } : { ids: t.ids }, body = () => $("#sheetBody");
  const probe = async (color) => { S.color = color; if (!color) return api("/api/simple/stop", {});
    const r = await api("/api/simple/walk", { ...target, all_on: true, interval: 0, color, title: `Probe ${t.model}` });
    if (r && r.ok === false) toast(r.error || "Probe geht nicht", true); else if (r && r.ident) toast("Die App kennt noch keinen Kanal für Licht – deshalb Identify"); };
  const reload = async () => { const r = await api("/api/simple/ch_types", {}), x = ((r && r.types) || []).find((y) => y.key === t.key); if (x) Object.assign(t, x, { profile: x.profile || null }); fill(); };
  const save = async () => { const roles = {}; ch.forEach((r, i) => { if (r) (roles[r] ||= []).push(i + 1); });
    const r = await api("/api/simple/roles", { key: t.key, roles }); if (r && r.ok === false) return toast(r.error || "Speichern ging nicht", true);
    await reload(); S.hand = t.source === "hand"; const now = $("#rNow"); if (now) now.innerHTML = chSrcText(t); if (S.color) probe(S.color); };
  const suggest = async () => { const r = await api("/api/simple/type_suggest", { key: t.key, q: S.q }); S.sug = (r && r.results) || []; S.libCount = r && r.stats ? r.stats.count : null; if (S.view === "main") paint(); };
  const assign = async (id, mode) => { const r = await api("/api/simple/type_profile", { key: t.key, profile: id, mode });
    if (r && r.ok === false) return toast(r.error || "Zuordnen ging nicht", true);
    await reload(); S.view = "main"; S.hand = false; vib("ok"); toast(id ? "Profil zugeordnet" : "Zuordnung entfernt"); paint(); if (S.color) probe(S.color); };
  const fits = (p) => p.modes.filter((m) => m.fp === t.footprint);
  function paint() {
    const b = body(); if (!b) return; const y = $("#sheetIn").scrollTop;
    if (S.view === "modes") { const p = S.pick, ms = [...p.modes].sort((x, z) => +(z.fp === t.footprint) - +(x.fp === t.footprint) || x.fp - z.fp);
      b.innerHTML = `<h2>Welcher Modus?</h2><p class="muted">${esc(p.manufacturer)} ${esc(p.model)} · ${p.source === "GDTF" ? "GDTF" : "Bibliothek (OFL)"}. Deine Lampe steht auf <b>${t.footprint} Kanälen</b>${t.mode ? ` (${esc(t.mode)})` : ""}.</p>
        ${fits(p).length ? "" : `<p class="muted small">Kein Modus mit ${t.footprint} Kanälen in diesem Profil – dann passt es wahrscheinlich nicht zu dieser Lampe oder Firmware.</p>`}
        <div class="card list">${ms.map((m, i) => `<button class="srowbtn mrow" data-m="${i}"><span class="slabel grow">${esc(m.name)}</span><span class="sval">${m.fp} Kanäle${m.fp === t.footprint ? ` <span class="tag ok">passt</span>` : ""}</span></button>`).join("")}</div>
        <button class="btn wide" id="rBack">Zurück</button>`;
      $$("[data-m]", b).forEach((x) => (x.onclick = () => assign(p.id, ms[+x.dataset.m].name)));
      $("#rBack", b).onclick = () => { S.view = "main"; paint(); };
      $("#sheetIn").scrollTop = 0; return; }
    const sug = S.sug;
    b.innerHTML = `<h2>Kanäle: ${esc(t.model)}</h2>
      <p class="muted">${chLabel(t)} · ${t.count} ${t.count === 1 ? "Lampe" : "Lampen"}. Die App muss wissen, welcher Kanal was macht – dann gehen Farbe, Pulsieren und Bewegung.</p>
      <div class="card list"><div class="srow"><span class="slabel">Jetzt</span><span class="sval left" id="rNow">${chSrcText(t)}</span></div></div>
      <div class="label">Aus der Bibliothek</div>
      <div class="rsearch"><input class="text" id="rQ" value="${esc(S.q)}" placeholder="Hersteller oder Modell" autocapitalize="off" enterkeyhint="search"><button class="btn" id="rFind">Suchen</button></div>
      ${sug == null ? `<p class="muted small">Suche …</p>` : sug.length ? `<div class="card list">${sug.map((p, i) => `<button class="srowbtn mrow" data-sg="${i}"><span class="slabel grow">${esc(p.manufacturer)} ${esc(p.model)}<small>${p.source === "GDTF" ? "GDTF" : "OFL"} · ${fits(p).length ? `passt: ${esc(fits(p)[0].name)}` : `kein Modus mit ${t.footprint} Kanälen`}</small></span>${ICON.next}</button>`).join("")}</div>`
        : `<p class="muted small">${S.q ? "Nichts gefunden." : "Kein passender Vorschlag."} In der App stecken ${S.libCount || "einige hundert"} Profile (Open Fixture Library und GDTF aus deinen MVR-Dateien).</p>`}
      <button class="btn wide" id="rGdtf">GDTF-Datei laden …</button><input type="file" id="rFile" accept=".gdtf,application/zip,application/octet-stream" class="hidden">
      <p class="muted small">GDTF-Dateien der Hersteller gibt es kostenlos bei gdtf-share.com (Konto nötig): dort die Lampe suchen, herunterladen und hier laden.</p>
      ${t.source === "prof" ? `<button class="btn wide" id="rUn">Zuordnung „${esc(t.profile.name)}“ entfernen</button>` : ""}
      <div class="label">Oder von Hand</div>
      ${S.hand || !["prof", "gdtf", "lib"].includes(t.source) ? `<div class="rsets">${ROLE_SETS.filter(([, l]) => l.length <= n).map(([nm], i) => `<button class="chip" data-set="${i}">${nm}</button>`).join("")}</div>
      <div class="card list rlist">${ch.map((r, i) => `<label class="srow rrow"><span class="slabel">Kanal ${i + 1}</span><select class="rsel" data-ch="${i}">${ROLES.map(([v, nm]) => `<option value="${v}" ${v === r ? "selected" : ""}>${nm}</option>`).join("")}</select></label>`).join("")}</div>
      ${t.footprint > n ? `<p class="muted small">Gezeigt sind die ersten ${n} Kanäle.</p>` : ""}
      <p class="muted small">Steht in der DMX-Tabelle der Lampe. „Immer voll“ für einen Kanal, der für Licht auf 255 stehen muss (z. B. Shutter). Strobe und Makros bleiben auf „nichts“.</p>`
        : `<button class="btn wide" id="rHand">Kanäle selbst festlegen (geht vor dem Profil)</button>`}
      <div class="label">Probieren</div>
      <div class="rprobe">${[["Weiß", "#ffffff"], ["Rot", "#ff0000"], ["Grün", "#00ff00"], ["Blau", "#0000ff"]].map(([nm, c]) => `<button class="btn ${S.color === c ? "on" : ""}" data-pc="${c}"><i style="background:${c}"></i>${nm}</button>`).join("")}<button class="btn" data-pc="">Aus</button></div>
      <button class="big amber" id="rOk">Fertig</button>
      <button class="btn wide" id="rReset">Zurücksetzen – App soll es selbst herausfinden</button>`;
    const sync = () => $$("[data-ch]", b).forEach((x) => (x.value = ch[+x.dataset.ch]));
    $$("[data-ch]", b).forEach((x) => (x.onchange = () => { ch[+x.dataset.ch] = x.value; save(); }));
    $$("[data-set]", b).forEach((x) => (x.onclick = () => { const l = ROLE_SETS.filter(([, q]) => q.length <= n)[+x.dataset.set][1]; ch.fill(""); l.forEach((r, i) => (ch[i] = r)); sync(); vib("tick"); save(); }));
    $$("[data-pc]", b).forEach((x) => (x.onclick = () => { $$("[data-pc]", b).forEach((q) => q.classList.toggle("on", q === x && !!x.dataset.pc)); probe(x.dataset.pc || null); }));
    $$("[data-sg]", b).forEach((x) => (x.onclick = () => { const p = sug[+x.dataset.sg], f = fits(p); if (f.length === 1) return assign(p.id, f[0].name); S.pick = p; S.view = "modes"; paint(); }));
    const find = () => { S.q = $("#rQ", b).value.trim(); S.sug = null; paint(); suggest(); };
    $("#rFind", b).onclick = find; $("#rQ", b).onkeydown = (e) => { if (e.key === "Enter") find(); };
    $("#rGdtf", b).onclick = () => $("#rFile", b).click();
    $("#rFile", b).onchange = async (e) => { const file = e.target.files[0]; if (!file) return; toast("GDTF wird gelesen …");
      const r = await api("/api/profiles/upload", { name: file.name, data: b64u8(new Uint8Array(await file.arrayBuffer())) });
      if (!r || r.ok === false) { vib("err"); return toast((r && r.error) || "Datei nicht lesbar", true); }
      const pr = r.profile, f = pr.modes.filter((m) => m.fp === t.footprint); if (f.length === 1) return assign(pr.id, f[0].name); S.pick = pr; S.view = "modes"; paint(); };
    const un = $("#rUn", b); if (un) un.onclick = () => assign(null);
    const hd = $("#rHand", b); if (hd) hd.onclick = () => { S.hand = true; paint(); };
    $("#rOk", b).onclick = closeSheet;
    $("#rReset", b).onclick = async () => { await api("/api/simple/type_profile", { key: t.key, profile: null }); ch.fill(""); await save(); S.hand = false; toast("Zurückgesetzt"); paint(); };
    $("#sheetIn").scrollTop = y;
  }
  sheet("", null, () => { if (S.color) api("/api/simple/stop", {}); if (onDone) onDone(); });
  paint(); suggest();
}
async function openRoles(key, onDone) {
  const r = await api("/api/simple/ch_types", {}), t = ((r && r.types) || []).find((x) => x.key === key);
  if (!t) return toast("Diesen Lampentyp gibt es gerade nicht", true);
  rolesSheet(t, onDone);
}
SCREENS.devices = () => {
  const all = U.devices.filter((d) => d.info || d.missing), g = {};
  all.forEach((d) => (g[d.model || "Unbekannt"] ||= []).push(d));
  const F = U.patch.fixtures || [];
  // FID: fest zugeordnet, sonst die Plan-Lampe auf derselben Adresse (wenn eindeutig)
  const fidOf = (d) => { const f = F.find((x) => x.uid === d.uid); if (f) return f.fid; if (!d.info) return null;
    const m = F.filter((x) => !x.uid && x.universe === d.universe && x.address === d.info.start_address); return m.length === 1 ? m[0].fid : null; };
  const groups = Object.keys(g).sort((a, b) => g[b].length - g[a].length).map((m) => {
    const l = g[m].sort((a, b) => a.universe - b.universe || (a.info?.start_address || 0) - (b.info?.start_address || 0));
    const cht = (U.chTypes || []).filter((t) => t.rdm && t.model === m).map((t) => `<button class="linkrow chrow ${t.source === "none" ? "warn" : ""}" data-chk="${esc(t.key)}"><span>Kanäle ${chLabel(t)}: <b>${CH_SRC[t.source] || t.source}</b></span><span>✎</span></button>`).join("");
    return `<h3>${esc(m)} <span class="muted">· ${l.length}</span></h3>${cht}<div class="card dlist">${l.map((d) => { const fid = fidOf(d);
      return `<div class="drow ${d.missing ? "gone" : ""}"><button class="dgo" data-dev="${esc(d.uid)}"><span class="dfid ${fid != null ? "" : "nofid"}">${fid != null ? esc(fid) : ICON.lamp}</span>
        <span class="dmain"><b>${d.info ? `${uNum(d.universe)}.${d.info.start_address}` : "?"}</b><small>${d.missing ? "antwortet nicht" : `${d.info?.footprint || "?"}ch${d.personality_name ? " · " + esc(d.personality_name) : ""}${d.label ? " · " + esc(d.label) : ""}`}</small></span>${ICON.next}</button>
        ${d.missing ? "" : `<button class="idbtn ${d.identify ? "on" : ""}" data-id="${esc(d.uid)}" aria-pressed="${d.identify ? "true" : "false"}" aria-label="Identify ${d.identify ? "ausschalten" : "einschalten"}">${ICON.bulb}<span>${d.identify ? "an" : "aus"}</span></button>`}</div>`; }).join("")}</div>`;
  }).join("");
  return header("Lampen", `<button class="icon" id="dDisc" aria-label="Neu suchen">${ICON.refresh}</button>`)
    + (U.status.busy ? `<div class="card center"><div class="spin"></div><p>${esc(U.status.busy)}</p></div>` : "")
    + (groups ? `<div class="idhead"><span class="muted">Identify: Lampe rechts an- und ausschalten${identOn().length ? ` · <b>${identOn().length} an</b>` : ""}</span><button class="btn" id="dIdOff" ${identOn().length ? "" : "disabled"}>Alle aus</button></div>` : "")
    + (groups || `<div class="card"><p>Noch keine Lampe per RDM gefunden.</p></div>`);
};
BIND.devices = (el) => {
  $("#dDisc", el).onclick = async () => { await discoverAndWait(); render(); };
  $$("[data-dev]", el).forEach((b) => (b.onclick = () => { U.dev = b.dataset.dev; go("detail"); }));
  $$("[data-id]", el).forEach((b) => (b.onclick = async () => { b.disabled = true; await identToggle(b.dataset.id); render(); }));
  $$("[data-chk]", el).forEach((b) => (b.onclick = () => openRoles(b.dataset.chk, loadChTypes)));
  const off = $("#dIdOff", el); if (off) off.onclick = async () => { await identAllOff(); render(); };
};
async function loadChTypes() { const r = await api("/api/simple/ch_types", {}); U.chTypes = (r && r.types) || []; if (U.screen === "devices" && !sheetOpen()) render(); }
ENTER.devices = loadChTypes;
REFRESH.devices = (w) => { if (w !== "status" || U.status.busy) later("devs", render, 300); };

// ------------------------------------------------------------ Lampe im Detail
SCREENS.detail = () => {
  const d = U.devices.find((x) => x.uid === U.dev);
  if (!d) return header("Lampe") + `<div class="card"><p>Lampe nicht mehr da.</p></div>`;
  const det = U.det && U.det.uid === d.uid ? U.det.details : null, i = d.info || {};
  const row = (k, v) => `<div class="srow"><span class="slabel">${k}</span><span class="sval left">${v}</span></div>`;
  const mrow = (k, v) => `<div class="srow"><span class="slabel grow">${k}</span><span class="sval val">${v}</span></div>`;
  const sensors = det ? det.sensors.filter((s) => s.value != null).map((s) => mrow(esc(s.description || "Sensor " + s.sensor), `<b class="${s.alarm ? "badtxt" : ""}">${s.value} ${esc(s.unit_name)}</b>${s.highest != null ? ` <small class="muted">(max ${s.highest})</small>` : ""}`)).join("") : "";
  const hours = det ? Object.entries(det.hours).map(([k, v]) => mrow(esc(k), `<b>${esc(v)}</b>`)).join("") : "";
  const status = det && det.status.length ? det.status.map((s) => mrow(esc(s.type), `Meldung ${s.status_id}`)).join("") : "";
  return header(esc(d.model || "Lampe"), `<button class="icon" id="lRe" aria-label="Neu einlesen">${ICON.refresh}</button>`) + `
    <button class="big ${d.identify ? "amber" : "dark"}" id="lId">${d.identify ? "Identify ist an – ausschalten" : "Identify einschalten"}</button>
    <div class="card list">
      ${row("Adresse", `<button class="valbtn" id="lAddr">${uNum(d.universe)}.${i.start_address ?? "?"} ✎</button>`)}
      ${row("Kanäle", `${i.footprint ?? "?"}${d.personality_name ? " · " + esc(d.personality_name) : ""}`)}
      ${row("Label", `<button class="valbtn" id="lLabel">${esc(d.label) || "<span class='muted'>leer</span>"} ✎</button>`)}
      ${row("Hersteller", esc(d.manufacturer || "?"))}${row("UID", `<code>${esc(d.uid)}</code>`)}${d.software ? row("Software", esc(d.software)) : ""}
      ${d.missing ? row("Zustand", `<b class="badtxt">antwortet nicht</b>`) : ""}</div>
    ${det && det.personalities.length ? `<h3>Modus</h3><div class="modes mgrid">${det.personalities.map((p) => `<button class="mchip ${p.personality === i.personality ? "cur" : ""}" data-pers="${p.personality}"><span>${p.footprint ?? "?"}ch</span><small>${esc(p.description)}</small></button>`).join("")}</div>` : ""}
    ${det ? (sensors || hours ? `<h3>Messwerte</h3><div class="card list">${sensors}${hours}</div>` : `<p class="muted">Die Lampe meldet keine Temperaturen oder Stunden.</p>`) + (status ? `<h3>Meldungen der Lampe</h3><div class="card list">${status}</div>` : "")
      : `<div class="card center"><div class="spin"></div><p class="muted">Messwerte werden gelesen …</p></div>`}`;
};
async function loadDetail() {
  const uid = U.dev; U.det = null;
  const r = await api("/api/rdm/details", { uid });
  if (U.dev !== uid) return;
  U.det = r && r.details ? r : { uid, details: { sensors: [], hours: {}, status: [], personalities: [] } };
  if (U.screen === "detail") render();
}
BIND.detail = (el) => {
  const d = U.devices.find((x) => x.uid === U.dev); if (!d) return;
  $("#lRe", el).onclick = () => { U.det = null; render(); loadDetail(); };
  $("#lId", el).onclick = async () => { await identToggle(d.uid); render(); };
  $("#lAddr", el).onclick = async () => {
    const a = await askNumber("Startadresse", `${esc(d.model)} · ${d.info?.footprint || 1} Kanäle`, d.info?.start_address, 512); if (!a) return;
    const r = await api("/api/rdm/address", { uid: d.uid, address: a }); vib(r.ok ? "ok" : "err"); toast(r.ok ? `Adresse ${a} gesetzt` : r.error, !r.ok);
  };
  $("#lLabel", el).onclick = () => sheet(`<h2>Label</h2><p class="muted">Steht im Display der Lampe (max. 32 Zeichen).</p><input class="text" id="lbl" maxlength="32" value="${esc(d.label)}"><button class="big amber" id="lblOk">Speichern</button>`, (b) => {
    $("#lbl", b).focus(); $("#lblOk", b).onclick = async () => { const r = await api("/api/rdm/label", { uid: d.uid, label: $("#lbl", b).value }); closeSheet(); toast(r.ok ? "Label gesetzt" : r.error, !r.ok); };
  });
  $$("[data-pers]", el).forEach((b) => (b.onclick = async () => {
    const p = +b.dataset.pers; if (p === d.info?.personality) return;
    b.disabled = true; const r = await api("/api/rdm/personality", { uid: d.uid, personality: p }); vib(r.ok ? "ok" : "err"); toast(r.ok ? "Modus gesetzt" : r.error, !r.ok); loadDetail();
  }));
};
ENTER.detail = loadDetail;
REFRESH.detail = (w) => { if (w === "devices") later("det", () => { if (!sheetOpen()) render(); }, 200); };

// ------------------------------------------------------------ DMX-Kanäle
let dmxFrame = null;
SCREENS.dmx = () => {
  const D = U.dmx, us = [...new Set(U.lines.map((p) => p.universe).concat(U.status.active || []))].sort((a, b) => a - b);
  if (!us.includes(D.u)) us.unshift(D.u);
  return header("DMX-Kanäle") + `
    <div class="chips">${us.map((u) => `<button class="chip ${u === D.u ? "sel" : ""}" data-u="${u}"><b>Univ. ${uNum(u)}</b><small>${U.lines.filter((p) => p.universe === u).map((p) => "Port " + p.port).join(", ") || "frei"}</small></button>`).join("")}<button class="chip" id="dU"><b>…</b><small>anderes</small></button></div>
    <div class="card dmxsel"><button class="valbtn big" id="dCh">Kanal ${D.ch}</button><span class="dmxval" id="dVal">0</span></div>
    <input type="range" class="slider" id="dSl" min="0" max="255" value="0">
    <div class="three"><button class="btn" data-v="0">0</button><button class="btn" data-v="128">50 %</button><button class="btn" data-v="255">Voll</button></div>
    <div class="card"><label class="field">Mehrere Kanäle: Kanäle @ Wert<input id="dCmd" placeholder="1-24@255 · 1+5+9@50% · alle@0" autocapitalize="off"></label><button class="act amber" id="dGo">Setzen</button></div>
    <div class="label">Ausgabe Universum ${uNum(D.u)} <span class="muted" id="dSend"></span></div>
    <canvas class="dmxgrid" id="dGrid"></canvas>
    <button class="btn wide" id="dClr">Alle Kanäle dieses Universums auf 0</button>
    ${foreignWarn()}`;
};
function dmxSet(v) {
  const D = U.dmx; v = clamp(Math.round(v), 0, 255);
  ws.send(JSON.stringify({ set: { universe: D.u, values: { [D.ch]: v } } }));
  if (!U.status.output_on) api("/api/output", { on: true });
  const e = $("#dVal"); if (e) e.textContent = v; const s = $("#dSl"); if (s && +s.value !== v) s.value = v;
}
function drawDmx() {
  const cv = $("#dGrid"); if (!cv || !dmxFrame) return;
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, cols = 16, cw = W / cols, ch = 22, H = Math.ceil(512 / cols) * ch;
  if (cv.height !== Math.round(H * dpr) || cv.width !== Math.round(W * dpr)) { cv.style.height = H + "px"; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.font = "9px system-ui"; x.textBaseline = "middle"; x.textAlign = "center";
  for (let i = 0; i < 512; i++) {
    const v = dmxFrame.values[i] || 0, X = (i % cols) * cw, Y = Math.floor(i / cols) * ch;
    x.fillStyle = THEME.line; x.fillRect(X + 1, Y + 1, cw - 2, ch - 2);
    if (v) { x.fillStyle = THEME.amber; x.globalAlpha = 0.25 + 0.75 * v / 255; x.fillRect(X + 1, Y + 1 + (ch - 2) * (1 - v / 255), cw - 2, (ch - 2) * v / 255); x.globalAlpha = 1; }
    if (i + 1 === U.dmx.ch) { x.strokeStyle = THEME.text; x.lineWidth = 2; x.strokeRect(X + 1, Y + 1, cw - 2, ch - 2); }
    x.fillStyle = v > 140 ? "#111" : THEME.muted; x.fillText(i + 1, X + cw / 2, Y + ch / 2);
  }
  const s = $("#dSend"); if (s) s.textContent = dmxFrame.sending ? "· wird gesendet" : "· wird nicht gesendet";
}
const dmxWs = (m) => { if (m.type === "frame" && U.screen === "dmx" && m.data.universe === U.dmx.u) { dmxFrame = m.data; drawDmx(); } };
BIND.dmx = (el) => {
  const D = U.dmx;
  $$("[data-u]", el).forEach((b) => (b.onclick = () => { D.u = +b.dataset.u; ws.send(JSON.stringify({ watch: D.u })); render(); }));
  $("#dU", el).onclick = async () => { const u = await askNumber("Universum", "Art-Net-Universum 1–32768", uNum(D.u), 32768); if (u) { D.u = u - 1; ws.send(JSON.stringify({ watch: D.u })); render(); } };
  $("#dCh", el).onclick = async () => { const c = await askNumber("Kanal", `Universum ${uNum(D.u)}`, D.ch, 512); if (c) { D.ch = c; render(); } };
  $("#dSl", el).oninput = (e) => dmxSet(+e.target.value);
  $$("[data-v]", el).forEach((b) => (b.onclick = () => dmxSet(+b.dataset.v)));
  const cmd = async () => { const r = await api("/api/dmx/set", { universe: D.u, command: $("#dCmd").value }); if (r.ok === false) return toast(r.error, true); if (!U.status.output_on) api("/api/output", { on: true }); toast(`${r.count} Kanäle auf ${r.value}`); };
  $("#dGo", el).onclick = cmd; $("#dCmd", el).onkeydown = (e) => { if (e.key === "Enter") cmd(); };
  $("#dClr", el).onclick = () => api("/api/dmx/clear", { universe: D.u });
  const g = $("#dGrid", el);
  g.onclick = (e) => { const r = g.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / (r.width / 16)), row = Math.floor((e.clientY - r.top) / 22); D.ch = clamp(row * 16 + c + 1, 1, 512); render(); };
  if (dmxFrame) { const v = dmxFrame.values[D.ch - 1] || 0; $("#dVal", el).textContent = v; $("#dSl", el).value = v; drawDmx(); }
};
ENTER.dmx = async () => { if (!WSH.includes(dmxWs)) WSH.push(dmxWs); ws.send(JSON.stringify({ watch: U.dmx.u })); const r = await api("/api/simple/lines", {}); U.lines = r.ports || []; render(); };
LEAVE.dmx = () => { ws.send(JSON.stringify({ watch: null })); dmxFrame = null; };

// ------------------------------------------------------------ Abbau: alle Lampen eines Typs zurücksetzen
SCREENS.abbau = () => {
  const head = header("Abbau");
  if (!U.types) return head + `<div class="card center"><div class="spin"></div><p>Lampen werden gelesen …</p></div>`;
  if (!U.types.length) return head + `<div class="card"><p>Keine Lampe per RDM gefunden.</p></div>`;
  return head + `<p class="muted">Setzt alle Lampen eines Typs auf eine Startadresse und einen Modus – z. B. bevor sie ins Lager gehen. Die Lampen müssen dafür noch am Node hängen.</p>
    ${U.status.busy && /Abbau/.test(U.status.busy) ? `<div class="card center"><div class="spin"></div><p>${esc(U.status.busy)}</p></div>` : ""}
    ${U.types.map((t, i) => { const mk = Object.keys(t.mix); return `<div class="card abrow"><div><b>${esc(t.model)}</b><small class="muted">${t.count} Lampen · ${mk.map((p) => `${t.mix[p]}× ${modeLabel(t, p)}`).join(", ")}</small></div>
      <button class="act amber" data-ab="${i}">Zurücksetzen</button></div>`; }).join("")}`;
};
BIND.abbau = (el) => $$("[data-ab]", el).forEach((b) => (b.onclick = () => {
  const t = U.types[+b.dataset.ab];
  AB = { t, addr: 1, pers: +Object.keys(t.mix).sort((x, y) => t.mix[y] - t.mix[x])[0], clear: true };
  abbauSheet();
}));
let AB = null;
function abbauSheet() {
  const { t } = AB;
  sheet(`<h2>${esc(t.model)} zurücksetzen</h2><p class="muted">Alle ${t.count} Lampen dieses Typs bekommen:</p>
    <div class="card list"><div class="srow"><span class="slabel">Adresse</span><button class="valbtn" id="abAddr">${AB.addr} ✎</button></div></div>
    <div class="label">Modus</div><div class="modes mgrid">${t.modes.map((m) => `<button class="mchip ${m.personality === AB.pers ? "cur" : ""}" data-abp="${m.personality}"><span>${modeLabel(t, m.personality)}</span><small>${esc(m.description)}</small></button>`).join("")}</div>
    <label class="check"><input type="checkbox" id="abL" ${AB.clear ? "checked" : ""}><span>Label löschen</span></label>
    <button class="big amber" id="abGo">Alle ${t.count} zurücksetzen</button><button class="big dark" id="abNo">Abbrechen</button>`, (b) => {
    $("#abAddr", b).onclick = async () => { const a = await askNumber("Startadresse für alle", "meist 1", AB.addr, 512); if (a) AB.addr = a; abbauSheet(); };
    $$("[data-abp]", b).forEach((x) => (x.onclick = () => { AB.pers = +x.dataset.abp; $$("[data-abp]", b).forEach((y) => y.classList.toggle("cur", y === x)); }));
    $("#abL", b).onchange = (e) => (AB.clear = e.target.checked);
    $("#abNo", b).onclick = closeSheet;
    $("#abGo", b).onclick = async () => {
      const { addr, pers, clear } = AB;
      closeSheet(); render();
      const r = await api("/api/simple/reset_type", { model: t.model, address: addr, personality: pers, clear_label: clear });
      vib(r.ok ? "done" : "err");
      toast(r.ok ? `${r.done} Lampen auf Adresse ${addr}, ${modeLabel(t, pers)}` : r.error || `Fehler bei ${(r.failed || []).length} Lampen`, !r.ok);
      U.types = null; render(); loadTypesAbbau();
    };
  });
}
async function loadTypesAbbau() { const r = await api("/api/simple/types", {}); U.types = r.types || []; if (U.screen === "abbau") render(); }
ENTER.abbau = () => { U.types = null; render(); loadTypesAbbau(); };
REFRESH.abbau = (w) => { if (w === "status") { if (!U.status.busy) return; later("ab", render, 200); } };

// ------------------------------------------------------------ Einstellungen
SCREENS.settings = () => {
  const s = U.settings || {}, seg = (key, opts, cur) => `<div class="seg plain">${opts.map(([v, n]) => `<button data-${key}="${v}" class="${String(cur) === String(v) ? "sel" : ""}">${n}</button>`).join("")}</div>`;
  const tog = (id, on, title, sub) => `<label class="check card"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span>${title}${sub ? `<small>${sub}</small>` : ""}</span></label>`;
  return header("Einstellungen") + `<div class="label">Darstellung</div>${seg("th", [["auto", "Automatisch"], ["light", "Hell"], ["dark", "Dunkel"]], PREF.theme)}
    <p class="muted small">Hell ist in hellen Hallen und in der Sonne besser lesbar.</p>
    ${tog("sVib", PREF.vibrate, "Vibration", "kurz bei Erfolg, doppelt bei Fehlern")}
    ${tog("sVol", PREF.volkeys, "Lautstärketasten zum Weiterschalten", "beim Adressieren, in der Sichtprüfung und im Chaser von Hand")}
    ${tog("sLive", PREF.live, "Live-Prüfen", "sucht im Prüfen-Bildschirm laufend nach Lampen")}
    ${tog("s3d", PREF.simple3d, "Einfache 3D-Ansicht", "Traversen und Objekte aus dem MVR nur als Quader – für schwache Geräte und große Pläne")}
    <div class="label">DMX-Ausgabe</div>${seg("pr", [["artnet", "Art-Net"], ["sacn", "sACN"], ["both", "Beide"]], s.protocol || "artnet")}
    ${(s.protocol || "artnet") !== "artnet" ? `<div class="card list"><div class="srow"><span class="slabel">sACN-Ziel</span><button class="valbtn" id="sSt">${esc(s.sacn_targets ? s.sacn_targets : "Multicast (alle im Netz)")} ✎</button></div>
      <div class="srow"><span class="slabel">Priorität</span><button class="valbtn" id="sSp">${s.sacn_priority ?? 100} ✎</button></div></div>
      <p class="muted small">Universum 1 im Plan ist sACN-Universum 1. Über sACN laufen Testen und das Anschalten im Plan. Prüfen und Adressieren brauchen RDM und damit einen Art-Net-Node.</p>` : `<p class="muted small">Art-Net geht an alle gefundenen Nodes gleichzeitig.</p>`}
    <div class="label">Netz</div>
    <div class="card list"><div class="srow"><span class="slabel">Broadcast</span><button class="valbtn" id="sBc">${esc(s.broadcast === "auto" || !s.broadcast ? "automatisch (WLAN)" : s.broadcast)} ✎</button></div></div>
    <div class="label">RDM-Wartezeit je Anfrage</div>${seg("rt", [[1, "1 s"], [1.5, "1,5 s"], [3, "3 s"]], s.rdm_timeout)}
    <div class="label">Dauer der Lampensuche</div>${seg("dw", [[2, "2 s"], [4, "4 s"], [8, "8 s"]], s.discovery_wait)}
    ${tog("sCk", s.rdm_include_checksum !== false, "RDM mit Prüfsumme senden", "nur ausschalten, wenn ein Node das verlangt")}`;
};
BIND.settings = (el) => {
  const set = async (b) => { U.settings = (await api("/api/settings", b)).settings; render(); };
  $$("[data-th]", el).forEach((b) => (b.onclick = () => { PREF.theme = b.dataset.th; savePref(); applyTheme(); render(); }));
  $("#sVib", el).onchange = (e) => { PREF.vibrate = e.target.checked; savePref(); vib("ok"); };
  $("#sVol", el).onchange = (e) => { PREF.volkeys = e.target.checked; savePref(); };
  $("#sLive", el).onchange = (e) => { PREF.live = e.target.checked; savePref(); };
  $("#s3d", el).onchange = (e) => { PREF.simple3d = e.target.checked; savePref(); };
  $$("[data-pr]", el).forEach((b) => (b.onclick = () => set({ protocol: b.dataset.pr })));
  const st2 = $("#sSt", el); if (st2) st2.onclick = () => sheet(`<h2>sACN-Ziel</h2><p class="muted">Leer lassen für Multicast – das erreicht alle sACN-Geräte im WLAN. Wenn der Router Multicast nicht durchlässt, hier die IP-Adressen der Nodes eintragen, mehrere mit Komma getrennt.</p>
    <input class="text" id="stIn" value="${esc((U.settings || {}).sacn_targets || "")}" placeholder="z. B. 192.168.1.50, 192.168.1.51" autocapitalize="off" inputmode="decimal"><button class="big amber" id="stOk">Speichern</button>`, (b) => {
    $("#stOk", b).onclick = () => { const v = $("#stIn", b).value.split(/[\s,;]+/).filter(Boolean); if (v.some((x) => !/^\d+\.\d+\.\d+\.\d+$/.test(x))) return toast("Bitte IP-Adressen wie 192.168.1.50 eintragen", true); closeSheet(); set({ sacn_targets: v.join(", ") }); };
  });
  const sp = $("#sSp", el); if (sp) sp.onclick = async () => { const n = await askNumber("sACN-Priorität", "0 bis 200. Standard ist 100; das Pult gewinnt, wenn es höher sendet.", (U.settings || {}).sacn_priority ?? 100, 200); if (n !== null && n !== "") set({ sacn_priority: Math.min(200, +n) }); };
  $$("[data-rt]", el).forEach((b) => (b.onclick = () => set({ rdm_timeout: +b.dataset.rt })));
  $$("[data-dw]", el).forEach((b) => (b.onclick = () => set({ discovery_wait: +b.dataset.dw })));
  $("#sCk", el).onchange = (e) => set({ rdm_include_checksum: e.target.checked });
  $("#sBc", el).onclick = () => sheet(`<h2>Broadcast-Adresse</h2><p class="muted">„auto“ nimmt das WLAN-Netz. Feste Adresse z. B. 2.255.255.255, wenn der Node im 2.x-Netz bleiben soll und der Router dieses Netz verteilt.</p>
    <input class="text" id="bcIn" value="${esc((U.settings || {}).broadcast || "auto")}" autocapitalize="off"><button class="big amber" id="bcOk">Speichern</button>`, (b) => {
    $("#bcOk", b).onclick = async () => { const v = $("#bcIn", b).value.trim() || "auto"; if (v !== "auto" && !/^\d+\.\d+\.\d+\.\d+$/.test(v)) return toast("Bitte eine IP-Adresse oder auto", true); closeSheet(); await set({ broadcast: v }); api("/api/poll", {}); };
  });
};
ENTER.settings = async () => { U.settings = (await api("/api/simple/settings", {})).settings; render(); };

// ------------------------------------------------------------ Meldungen
SCREENS.log = () => header("Meldungen", `<button class="icon" id="lgShare" aria-label="Teilen">${ICON.share}</button>`) + `<div class="card loglist">${U.log.slice(-150).reverse().map((e) =>
  `<div class="logrow ${e.level}"><span>${new Date(e.t * 1000).toLocaleTimeString("de-DE")}</span><span>${esc(e.msg)}</span></div>`).join("") || "<p class='muted'>Noch keine Meldungen.</p>"}</div>`;
BIND.log = (el) => {
  $("#lgShare", el).onclick = () => {
    const t = U.log.map((e) => `${new Date(e.t * 1000).toLocaleString("de-DE")}  ${e.level.toUpperCase()}  ${e.msg}`).join("\n");
    if (NAPP && NAPP.shareText) NAPP.shareText(t, "RDM-Tool Meldungen"); else shareFile("rdm-tool-meldungen.txt", enc8(t), "text/plain", "RDM-Tool Meldungen");
  };
};

// ------------------------------------------------------------ Über die App
SCREENS.lic = () => header("Über die App") + `<div class="card"><b>RDM-Tool ${esc(appVersion())}</b><p class="muted">Testen, Adressieren und Prüfen von Licht-Rigs über Art-Net und RDM. Läuft komplett auf dem Handy, ohne Internet.</p></div>
  <div class="card"><b>Fremde Bestandteile</b><p class="muted"><b>Open Fixture Library</b> – Lampen-Bibliothek, MIT-Lizenz.<br><b>pdf.js</b> (Mozilla) – PDF-Pläne lesen, Apache-Lizenz 2.0.</p>
    <div class="two"><button class="btn" data-lic="OFL-LICENSE.txt">OFL-Lizenz</button><button class="btn" data-lic="lib/PDFJS-LICENSE.txt">pdf.js-Lizenz</button></div></div>`;
BIND.lic = (el) => $$("[data-lic]", el).forEach((b) => (b.onclick = async () => {
  let t = ""; try { t = await (await fetch(b.dataset.lic)).text(); } catch (e) { t = "Lizenztext nicht gefunden."; }
  sheet(`<h2>Lizenz</h2><pre class="lic">${esc(t)}</pre>`);
}));

// ------------------------------------------------------------ Selbst-Update (nur in der App)
function updInfo() { try { return UPD ? JSON.parse(UPD.info()) : null; } catch (e) { return null; } }
window.__update = (o) => {
  const u = U.upd;
  if (o.state === "available") { Object.assign(u, o); UPD.download(o.url); u.state = "downloading"; u.pct = 0; if (u.manual) toast(`Update ${o.latest} gefunden – wird geladen …`); }
  else if (o.state === "current") { u.state = "current"; u.latest = o.latest; if (u.manual) toast(`Aktuell – Version ${updInfo()?.version || o.latest}`); }
  else if (o.state === "downloading") { u.state = "downloading"; u.pct = o.pct; }
  else if (o.state === "ready") { const was = u.state; u.state = "ready"; if (was !== "ready") readySheet(); }
  else if (o.state === "installing") { u.state = "installing"; }
  else if (o.state === "done") { u.state = "done"; }
  else if (o.state === "error") { u.state = u.state === "installing" || u.state === "ready" ? "ready" : "error"; u.message = o.message; if (u.manual || u.state === "ready") toast(o.message, true); }
  if (o.state !== "available") u.manual = false;
  $$("#upd").forEach((b) => (b.outerHTML = updCard())); bindUpd();
};
function updCard() {
  const u = U.upd;
  if (!UPD || !["downloading", "ready", "installing"].includes(u.state)) return `<div id="upd"></div>`;
  const txt = u.state === "downloading" ? `wird geladen … ${u.pct >= 0 ? u.pct + " %" : ""}` : u.state === "installing" ? "wird installiert …" : "bereit";
  return `<div class="card upd" id="upd"><div><b>Update ${esc(u.latest || "")}</b><span class="muted">${txt}</span></div>
    ${u.state === "ready" ? `<button class="act amber" id="updGo">Installieren</button>` : `<div class="spin sm"></div>`}</div>`;
}
function installNow() {
    const r = UPD.install();
    if (r === "permission") toast("Einmalig erlauben: „Apps aus dieser Quelle installieren“ für RDM-Tool – dann zurück und nochmal tippen");
    else if (r === "missing") { U.upd.state = "none"; checkUpdate(true); }
}
function bindUpd() { $$("#updGo").forEach((g) => (g.onclick = installNow)); }
// Update fertig geladen: gleich fragen, egal auf welchem Bildschirm
function readySheet() {
  if (typeof sheetOpen === "function" && sheetOpen()) return;
  sheet(`<h2>Update ${esc(U.upd.latest || "")} ist da</h2><p class="muted">Pläne und Einstellungen bleiben erhalten.</p>
    <button class="big amber" id="rsGo">Jetzt installieren</button><button class="btn wide" id="rsLater">Später</button>`, (b) => {
    $("#rsGo", b).onclick = () => { closeSheet(); installNow(); };
    $("#rsLater", b).onclick = closeSheet;
  });
}
function checkUpdate(manual) {
  if (!UPD) return;
  const u = U.upd;
  if (manual && u.state === "downloading") return toast(`Update ${u.latest || ""} wird schon geladen … ${u.pct >= 0 ? u.pct + " %" : ""}`);
  if (manual && u.state === "ready") return readySheet();
  u.manual = !!manual; if (manual) toast("Suche nach Updates …"); UPD.check();
}
if (UPD) {
  setTimeout(() => checkUpdate(false), 5000);
  setInterval(() => { if (["none", "current", "error"].includes(U.upd.state)) checkUpdate(false); }, 6 * 3600 * 1000);
}

// ------------------------------------------------------------ Prüfprotokoll als PDF (eigener kleiner PDF-Schreiber, offline)
const PW = 595.28, PH = 841.89;
// Zeichenbreiten Helvetica / Helvetica-Bold (Standard-PDF-Schriften, Zeichen 32–126, in 1/1000 em)
const HELV = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number);
const HELVB = "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584".split(" ").map(Number);
const WINX = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };
const WBASE = { 0xC4: 65, 0xD6: 79, 0xDC: 85, 0xE4: 97, 0xF6: 111, 0xFC: 117, 0xE0: 97, 0xE1: 97, 0xE2: 97, 0xE8: 101, 0xE9: 101, 0xEA: 101, 0xF2: 111, 0xF3: 111, 0xF4: 111, 0xF9: 117, 0xFA: 117, 0xC9: 69, 0xC0: 65, 0xE7: 99, 0xF1: 110 };
const WFIX = { 0xDF: 611, 0xB7: 278, 0xB0: 400, 0xD7: 584, 0x96: 556, 0x97: 1000, 0x84: 333, 0x93: 333, 0x94: 333, 0x91: 222, 0x92: 222, 0x85: 1000, 0x95: 350, 0x80: 556 };
function winBytes(s) {
  s = String(s ?? "").replace(/→/g, "->").replace(/✓/g, "OK").replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/\s+/g, " ");
  const o = [];
  for (const ch of s) { const c = ch.codePointAt(0); o.push(c < 128 ? c : WINX[ch] || (c >= 0xA0 && c <= 0xFF ? c : 63)); }
  return o;
}
function charW(c, bold) {
  const T = bold ? HELVB : HELV;
  if (c >= 32 && c <= 126) return T[c - 32];
  if (WBASE[c]) return T[WBASE[c] - 32];
  return WFIX[c] || 556;
}
const textW = (s, size, bold) => winBytes(s).reduce((a, c) => a + charW(c, bold), 0) * size / 1000;
function fitText(s, w, size, bold) {
  s = String(s ?? ""); if (textW(s, size, bold) <= w) return s;
  while (s.length > 1 && textW(s + "…", size, bold) > w) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}
function wrapText(s, w, size, bold) {
  const out = []; let line = "";
  String(s ?? "").split(" ").forEach((word) => { const t = line ? line + " " + word : word; if (textW(t, size, bold) <= w || !line) line = t; else { out.push(line); line = word; } });
  if (line) out.push(line);
  return out.map((l) => fitText(l, w, size, bold));
}
const pdfStr = (s) => winBytes(s).map((c) => (c === 40 || c === 41 || c === 92 ? "\\" + String.fromCharCode(c) : String.fromCharCode(c))).join("");
const nf = (v) => (Math.round(v * 100) / 100).toString();
const rgbOp = (c, op) => `${nf(c[0])} ${nf(c[1])} ${nf(c[2])} ${op}`;
class PdfDoc {
  constructor() { this.pages = []; this.images = []; }
  page() { this.p = []; this.pages.push(this.p); return this.p; }
  // y wird von oben gemessen
  text(x, y, s, o = {}) { const size = o.size || 10; this.p.push(`BT /${o.bold ? "F2" : "F1"} ${nf(size)} Tf ${rgbOp(o.color || [0.07, 0.08, 0.09], "rg")} ${nf(x)} ${nf(PH - y)} Td (${pdfStr(s)}) Tj ET`); }
  textR(xr, y, s, o = {}) { this.text(xr - textW(s, o.size || 10, o.bold), y, s, o); }
  rect(x, y, w, h, fill, stroke, lw = 0.6) {
    const r = `${nf(x)} ${nf(PH - y - h)} ${nf(w)} ${nf(h)} re`;
    if (fill && stroke) this.p.push(`${rgbOp(fill, "rg")} ${rgbOp(stroke, "RG")} ${nf(lw)} w ${r} B`);
    else if (fill) this.p.push(`${rgbOp(fill, "rg")} ${r} f`);
    else this.p.push(`${rgbOp(stroke, "RG")} ${nf(lw)} w ${r} S`);
  }
  line(x1, y1, x2, y2, c = [0.7, 0.7, 0.7], lw = 0.6) { this.p.push(`${rgbOp(c, "RG")} ${nf(lw)} w ${nf(x1)} ${nf(PH - y1)} m ${nf(x2)} ${nf(PH - y2)} l S`); }
  dot(x, y, r, c) { const k = 0.5523 * r, X = x, Y = PH - y; this.p.push(`${rgbOp(c, "rg")} ${nf(X + r)} ${nf(Y)} m ${nf(X + r)} ${nf(Y + k)} ${nf(X + k)} ${nf(Y + r)} ${nf(X)} ${nf(Y + r)} c ${nf(X - k)} ${nf(Y + r)} ${nf(X - r)} ${nf(Y + k)} ${nf(X - r)} ${nf(Y)} c ${nf(X - r)} ${nf(Y - k)} ${nf(X - k)} ${nf(Y - r)} ${nf(X)} ${nf(Y - r)} c ${nf(X + k)} ${nf(Y - r)} ${nf(X + r)} ${nf(Y - k)} ${nf(X + r)} ${nf(Y)} c f`); }
  jpeg(dataUrl, w, h) { this.images.push({ bin: atob(dataUrl.split(",")[1]), w, h }); return this.images.length - 1; }
  image(i, x, y, w, h) { this.p.push(`q ${nf(w)} 0 0 ${nf(h)} ${nf(x)} ${nf(PH - y - h)} cm /Im${i} Do Q`); }
  build(title) {
    const objs = [null, null], add = (s) => { objs.push(s); return objs.length; };
    const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const im = this.images.map((m) => add(`<< /Type /XObject /Subtype /Image /Width ${m.w} /Height ${m.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.bin.length} >>\nstream\n${m.bin}\nendstream`));
    const xo = im.length ? ` /XObject << ${im.map((id, i) => `/Im${i} ${id} 0 R`).join(" ")} >>` : "";
    const kids = this.pages.map((ops) => {
      const c = ops.join("\n"), cid = add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${xo} >> /Contents ${cid} 0 R >>`);
    });
    objs[0] = "<< /Type /Catalog /Pages 2 0 R >>";
    objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0");
    const info = add(`<< /Title (${pdfStr(title)}) /Creator (RDM-Tool) /Producer (RDM-Tool) /CreationDate (D:${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}) >>`);
    let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const u8 = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 255;
    return u8;
  }
}

// Bild des Plans für das Protokoll (weißer Hintergrund, Farben nach Zustand, FID-Nummern)
async function planImage() {
  if (!hasPos()) return null;
  await loadPV(null);
  for (let i = 0; i < 30 && PV.bgFor && !PV.bgImg; i++) await sleep(100);
  const F = (PV.data && PV.data.fixtures) || []; if (!F.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  F.forEach((f) => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x); y1 = Math.max(y1, f.y); });
  const asp = clamp((x1 - x0 + 1) / (y1 - y0 + 1), 1.1, 2.6), W = 1800, H = Math.round(W / asp);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const view = { v: {}, ensure(w, h) {
    if (this.v.s) return; const m = 60, bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0), s = Math.min((w - 2 * m) / bw, (h - 2 * m) / bh);
    Object.assign(this.v, { s, fitS: s, tx: (w - bw * s) / 2 - x0 * s, ty: (h - bh * s) / 2 - y0 * s });
  } };
  drawPlan(cv.getContext("2d"), W, H, view, { mode: "check", print: true });
  return { data: cv.toDataURL("image/jpeg", 0.86), w: W, h: H };
}
const PCOL = { green: [0.07, 0.63, 0.31], red: [0.85, 0.19, 0.15], amber: [0.89, 0.58, 0], gray: [0.54, 0.57, 0.61], text: [0.07, 0.08, 0.09], muted: [0.36, 0.39, 0.43], line: [0.82, 0.84, 0.87], band: [0.95, 0.96, 0.97] };
const pcolOf = (s) => (goodSt(s) ? PCOL.green : s === "unknown" ? PCOL.gray : s === "address" || s === "mode" ? PCOL.amber : PCOL.red);
const strip = (h) => { const d = document.createElement("div"); d.innerHTML = h; return d.textContent; };
function hintOf(r) {
  if (r.status === "address") return `steht auf ${at(r.dev_universe, r.dev_address)}`;
  if (r.status === "mode") return `an der Lampe: ${r.dev_mode || "?"}`;
  if (r.status === "conflict") return `${(r.devices || []).length} Lampen auf dieser Adresse`;
  if (r.status === "missing") return r.cause === "universe" ? "ganzes Universum ohne Antwort" : r.cause === "line" ? "ganze Datenlinie ohne Antwort" : r.suggest ? "vermutlich falsch adressiert" : "Strom/Daten prüfen";
  if (r.status === "fail") return r.check_note || "bei der Sichtprüfung";
  if (r.status === "unknown") return "kein RDM";
  if (r.status === "visual_ok") return "angesehen";
  return r.dev_mode || "";
}
async function protocolPdf() {
  const c = await api("/api/check"); U.check = c;
  const P = problems(c), doc = new PdfDoc(), M = 42, W = PW - 2 * M, name = planName();
  const s = c.summary, ok = (s.ok || 0) + (s.visual_ok || 0), vis = s.unknown || 0, bad = c.total - ok - vis;
  let y = 0;
  const newPage = () => { doc.page(); y = M; };
  const need = (h) => { if (y + h > PH - 56) { newPage(); return true; } return false; };
  newPage();
  const when = new Date().toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  doc.text(M, y + 20, "Prüfprotokoll Licht", { size: 21, bold: true });
  doc.textR(M + W, y + 20, when, { size: 10, color: PCOL.muted });
  y += 40; doc.text(M, y, fitText(name, W, 13, true), { size: 13, bold: true });
  const nodes = realNodes().map((n) => `${n.short_name || n.ip} (${n.ip})`).join(", ");
  y += 16; doc.text(M, y, fitText(`${c.total} Lampen im Plan${nodes ? " · Node " + nodes : ""} · RDM-Tool ${appVersion()}`, W, 9), { size: 9, color: PCOL.muted });
  y += 16;
  const boxes = [["OK", ok, PCOL.green], ["mit Fehler", bad, PCOL.red], ["ohne RDM, offen", vis, PCOL.gray], ["Lampen gesamt", c.total, PCOL.text]], bw = (W - 3 * 8) / 4;
  boxes.forEach(([l, n, col], i) => { const x = M + i * (bw + 8); doc.rect(x, y, bw, 54, PCOL.band, PCOL.line); doc.text(x + 10, y + 28, String(n), { size: 22, bold: true, color: col }); doc.text(x + 10, y + 44, fitText(l, bw - 16, 8.5), { size: 8.5, color: PCOL.muted }); });
  y += 70;
  const img = await planImage();
  if (img) {
    let ih = Math.min(320, W * img.h / img.w), iw = ih * img.w / img.h;
    const idx = doc.jpeg(img.data, img.w, img.h), ix = M + (W - iw) / 2;
    doc.image(idx, ix, y, iw, ih); doc.rect(ix, y, iw, ih, null, PCOL.line); y += ih + 12;
    let lx = M; [["OK", PCOL.green], ["Adresse/Modus falsch", PCOL.amber], ["fehlt/doppelt/Fehler", PCOL.red], ["ohne RDM", PCOL.gray]].forEach(([l, col]) => { doc.dot(lx + 4, y - 3, 3.5, col); doc.text(lx + 11, y, l, { size: 8.5, color: PCOL.muted }); lx += 22 + textW(l, 8.5); });
    y += 22;
  }
  need(40);
  doc.text(M, y + 4, `Offene Punkte (${P.length})`, { size: 12.5, bold: true }); y += 20;
  if (!P.length) { doc.text(M, y + 4, "Keine offenen Punkte – alle Lampen mit RDM antworten und stehen auf der Adresse aus dem Plan.", { size: 9.5, color: PCOL.green }); y += 18; }
  P.forEach((p) => {
    const lines = wrapText(strip(p.sub), W - 16, 8.5);
    need(16 + lines.length * 11 + 6);
    doc.rect(M, y + 1, 7, 7, p.sev === "err" ? PCOL.red : PCOL.amber);
    doc.text(M + 14, y + 8, fitText(strip(p.title), W - 16, 10, true), { size: 10, bold: true });
    lines.forEach((l, i) => doc.text(M + 14, y + 20 + i * 11, l, { size: 8.5, color: PCOL.muted }));
    y += 20 + lines.length * 11 + 4;
  });
  // Tabelle aller Lampen
  const cols = [["FID", 34], ["Lampe", 150], ["Adresse", 48], ["Kanäle", 40], ["Zustand", 104], ["Hinweis", W - 376]];
  const head = () => { doc.rect(M, y, W, 16, PCOL.band); let x = M + 4; cols.forEach(([t, w]) => { doc.text(x, y + 11, t, { size: 8, bold: true, color: PCOL.muted }); x += w; }); y += 18; };
  if (y + 120 > PH - 56) newPage(); else y += 10;
  doc.text(M, y + 4, "Alle Lampen", { size: 12.5, bold: true }); y += 14; head();
  const rows = c.fixtures.slice().sort((a, b) => (a.fid ?? 1e9) - (b.fid ?? 1e9) || a.universe - b.universe || a.address - b.address);
  rows.forEach((r, i) => {
    if (need(14)) head();
    if (i % 2) doc.rect(M, y - 1, W, 14, [0.975, 0.98, 0.985]);
    let x = M + 4; const v = [r.fid ?? "–", r.model, at(r.universe, r.address), r.footprint ? r.footprint + "ch" : "", "", hintOf(r)];
    cols.forEach(([t, w], k) => {
      if (k === 4) { doc.rect(x, y + 2.5, 6, 6, pcolOf(r.status)); doc.text(x + 10, y + 9, fitText(ST_TXT[r.status] || r.status, w - 14, 8), { size: 8 }); }
      else doc.text(x, y + 9, fitText(String(v[k]), w - 6, 8), { size: 8, color: k === 5 ? PCOL.muted : PCOL.text });
      x += w;
    });
    y += 14;
  });
  // Übergabe
  need(96); y += 26;
  doc.text(M, y, "Übergabe", { size: 12.5, bold: true }); y += 36;
  [["Geprüft von", 0], ["Datum", 0.42], ["Unterschrift", 0.64]].forEach(([l, f]) => { const x = M + W * f, w = f === 0 ? W * 0.38 : f === 0.42 ? W * 0.18 : W * 0.36; doc.line(x, y, x + w, y, PCOL.text, 0.7); doc.text(x, y + 12, l, { size: 8, color: PCOL.muted }); });
  // Fußzeilen
  doc.pages.forEach((pg, i) => { doc.p = pg; doc.line(M, PH - 38, M + W, PH - 38, PCOL.line); doc.text(M, PH - 26, fitText(`RDM-Tool · Prüfprotokoll · ${name}`, W - 80, 7.5), { size: 7.5, color: PCOL.muted }); doc.textR(M + W, PH - 26, `Seite ${i + 1} von ${doc.pages.length}`, { size: 7.5, color: PCOL.muted }); });
  return { bytes: doc.build(`Prüfprotokoll ${name}`), pages: doc.pages.length };
}
async function protocolSheet() {
  sheet(`<h2>Prüfprotokoll</h2>${spinner("wird erstellt …")}`);
  let pdf;
  try { pdf = await protocolPdf(); } catch (e) { console.error(e); closeSheet(); return toast("Protokoll nicht erstellt: " + (e.message || e), true); }
  const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const file = `Prüfprotokoll ${planName().replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "Plan"} ${stamp}.pdf`;
  sheet(`<h2>Prüfprotokoll</h2><p class="muted">${pdf.pages} ${pdf.pages === 1 ? "Seite" : "Seiten"} · ${Math.max(1, Math.round(pdf.bytes.length / 1024))} KB · ${esc(file)}</p>
    <div class="pdfprev" id="pdfPrev"><div class="spin"></div></div>
    <button class="big amber" id="prShare">${ICON.share} Teilen …</button><button class="big dark" id="prSave">In Downloads speichern</button>`, (b) => {
    $("#prShare", b).onclick = () => shareFile(file, pdf.bytes, "application/pdf", `Prüfprotokoll ${planName()}`);
    $("#prSave", b).onclick = () => shareFile(file, pdf.bytes, "application/pdf", "", true);
    pdfPreview(pdf.bytes, $("#pdfPrev", b));
  });
}
async function pdfPreview(bytes, box) {
  try {
    const lib = await window.PdfPlan.lib("lib/"), doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    box.innerHTML = "";
    for (let p = 1; p <= Math.min(doc.numPages, 3); p++) {
      const page = await doc.getPage(p), w = box.clientWidth || 320, vp0 = page.getViewport({ scale: 1 }), sc = (w * (window.devicePixelRatio || 1)) / vp0.width;
      const vp = page.getViewport({ scale: sc }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.className = "pdfpage";
      box.appendChild(cv);
      await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
    }
    if (doc.numPages > 3) box.insertAdjacentHTML("beforeend", `<p class="muted small centertext">… und ${doc.numPages - 3} weitere Seiten</p>`);
  } catch (e) { box.innerHTML = `<p class="muted">Vorschau nicht möglich (${esc(e.message || e)}) – die Datei lässt sich trotzdem teilen.</p>`; }
}

// ------------------------------------------------------------ Start
function mount() {
  document.body.insertAdjacentHTML("beforeend", `<div id="app"><div class="wrap" id="main"></div></div>
    <div class="litbar hidden" id="litbar"><span id="litText"></span><button id="litOff">Aus</button></div>
    <div class="pvfull hidden" id="pvfull"></div>
    <div class="pvfull hidden" id="viewer"></div>
    <div class="sheet hidden" id="sheet"><div class="sheetin" id="sheetIn"><button class="icon close" id="sheetClose" aria-label="Schließen">${ICON.x}</button><div id="sheetBody"></div></div></div>
    <div class="toast hidden" id="toast"></div>
    <input type="file" id="file" class="hidden">`);
  $("#sheetClose").onclick = closeSheet;
  $("#sheet").onclick = (e) => { if (e.target.id === "sheet") closeSheet(); };
  $("#litOff").onclick = () => api("/api/simple/stop", {});
  $("#file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) loadPlanFile(f); };
  applyTheme();
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
window.__ui = { U, go, render, back, PREF, applyTheme, PV, PlanView, protocolPdf, problems, savePref, VW, TP, openViewer, fixtureSheet };

})();
