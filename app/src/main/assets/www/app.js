"use strict";
/* DMX/RDM-Tool – Weboberfläche (ohne externe Abhängigkeiten, läuft offline) */

const S = {
  settings: {}, nodes: [], devices: [], status: {}, patch: { fixtures: [], model_presets: {} }, log: [],
  frame: null, validation: null, tab: "net", dmxUni: 0, faderPage: 0, rdmUni: "all",
  selected: new Set(), details: {}, walkUni: "all", walkMode: "preset", walkLevel: 255,
  walkInterval: 0, walkIdentify: false, foreignWatch: null, dragging: new Set(),
  progType: "all", progOpen: true, progUid: null, progAutoLocate: true, progLabel: true,
  chFrom: "", chTo: "", chColor: "#ffffff", chSpeed: 0.5, chStyle: "single",
  prog: null, library: null, selExpr: "", ctlKey: "", holdSec: 5,
};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (v) => Math.round((v / 255) * 100);

async function api(path, body) {
  const opt = body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  try {
    const r = await fetch(path, opt);
    let j = {};
    try { j = await r.json(); } catch (e) { /* leer */ }
    if (!r.ok || j.ok === false) toast(j.error || "Fehler " + r.status, true);
    return j;
  } catch (e) {
    toast("Interner Fehler – App neu starten", true);
    return { ok: false, error: String(e) };
  }
}

let toastTimer;
function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast" + (err ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), err ? 4500 : 2200);
}

function openSheet(html, onClose) {
  $("#sheetBody").innerHTML = html;
  $("#sheet").classList.remove("hidden");
  S.sheetClose = onClose;
}
function closeSheet() {
  $("#sheet").classList.add("hidden");
  if (S.sheetClose) S.sheetClose();
  S.sheetClose = null;
  S.openDevice = null;
}
$("#sheetClose").onclick = closeSheet;
$("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeSheet(); });

// ------------------------------------------------------------------ WebSocket
let ws;
function connect() {
  ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  ws.onopen = () => { $("#conn").className = "dot good"; watch(); };
  ws.onclose = () => { $("#conn").className = "dot bad"; setTimeout(connect, 1500); };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    const d = m.data;
    switch (m.type) {
      case "snapshot":
        Object.assign(S, { settings: d.settings, nodes: d.nodes, devices: d.devices, status: d.status, patch: d.patch, log: d.log, prog: d.prog, library: d.library });
        renderHeader(); render();
        break;
      case "nodes": S.nodes = d; if (S.tab === "net") renderNet(); break;
      case "devices": S.devices = d; if (["rdm", "patch", "prog"].includes(S.tab)) render(); if (S.tab === "rig") refreshCheckSoon(); break;
      case "device": {
        const i = S.devices.findIndex((x) => x.uid === d.uid);
        if (i >= 0) S.devices[i] = d; else S.devices.push(d);
        if (S.tab === "rdm") renderRdm();
        if (S.tab === "rig") refreshCheckSoon();
        if (S.tab === "prog" && !progBusy) renderProg();
        break;
      }
      case "status": {
        const fxKey = (e) => (e ? JSON.stringify({ ...e, index: 0, fixture: null, text: "" }) : "");
        const before = S.status.effect;
        S.status = d; renderHeader();
        if (S.tab === "net") renderNetForeign();
        if (S.tab === "rig") {
          const e = d.effect;
          if (fxKey(before) !== fxKey(e)) renderRig();
          else if (e && e.title === "FID-Chaser") updateChNow();
          else if (JSON.stringify(before) !== JSON.stringify(e)) renderRig();
        }
        if (S.tab === "dmx") renderFxState();
        if (S.tab === "rdm") renderRdmBusy();
        break;
      }
      case "log":
        S.log.push(d); if (S.log.length > 300) S.log.shift();
        if (S.tab === "more") renderMore();
        break;
      case "patch": S.patch = d; if (S.tab === "patch") render(); if (S.tab === "rig") refreshCheckSoon(); if (S.tab === "prog" && !progBusy) renderProg(); break;
      case "frame": S.frame = d; if (S.tab === "dmx") updateDmxValues(); break;
      case "prog": S.prog = d; if (S.tab === "ctl") renderCtl(); break;
      case "foreign_frame": updateForeignMonitor(d); break;
    }
  };
}
function watch() {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ watch: S.tab === "dmx" ? S.dmxUni : null, watch_foreign: S.foreignWatch }));
  }
}

// ------------------------------------------------------------------ Kopfzeile
$("#btnOutput").onclick = async () => {
  const on = !S.status.output_on;
  if (on && (S.status.foreign || []).some((f) => f.active)) {
    if (!confirm("Im Netz senden bereits andere Art-Net-Quellen (z. B. das Pult). Der Node merged dann beide Signale. Trotzdem senden?")) return;
  }
  S.status = (await api("/api/output", { on })) || S.status; renderHeader();
};
$("#btnBlackout").onclick = async () => { S.status = await api("/api/output", { blackout: !S.status.blackout }); renderHeader(); };

function renderHeader() {
  const st = S.status || {};
  const b = $("#btnOutput");
  b.textContent = st.output_on ? "AUSGABE AN" : "AUSGABE AUS";
  b.className = "pill " + (st.output_on ? "on" : "off");
  $("#btnBlackout").className = "pill" + (st.blackout ? " bo" : "");
  const conflicts = (st.foreign || []).filter((f) => f.conflict);
  const ban = $("#banner");
  if (conflicts.length) {
    ban.textContent = "⚠ Merge-Konflikt: " + conflicts.map((c) => `${c.ip} sendet auch U${c.universe}`).join(", ");
    ban.classList.remove("hidden");
  } else ban.classList.add("hidden");
}

// ------------------------------------------------------------------ Tabs
function gotoTab(t) {
  S.tab = t;
  $$("#tabs button").forEach((x) => x.classList.toggle("active", x.dataset.tab === t));
  $$(".tab").forEach((x) => x.classList.toggle("active", x.id === "tab-" + t));
  render(); watch(); window.scrollTo(0, 0);
}
$$("#tabs button").forEach((b) => (b.onclick = () => { if (b.dataset.tab === "rig") S._ckLoaded = false; gotoTab(b.dataset.tab); }));
function render() {
  ({ net: renderNet, dmx: renderDmx, rdm: renderRdm, prog: renderProg, ctl: () => renderCtl(true), patch: renderPatch, rig: renderRig, more: renderMore })[S.tab]();
}

function universes() {
  const u = new Set([S.dmxUni]);
  S.nodes.forEach((n) => n.ports.forEach((p) => u.add(p)));
  (S.status.active || []).forEach((p) => u.add(p));
  S.devices.forEach((d) => u.add(d.universe));
  S.patch.fixtures.forEach((f) => u.add(f.universe));
  return [...u].sort((a, b) => a - b);
}
const devByUid = (uid) => S.devices.find((d) => d.uid === uid);
const devName = (d) => d.label || d.model || d.uid;
const devType = (d) => [d.manufacturer, d.model].filter(Boolean).join(" ") || "Unbekannt (Infos fehlen)";
const fixByUid = (uid) => S.patch.fixtures.find((f) => f.uid === uid);
const hasFids = () => S.patch.fixtures.some((f) => f.fid != null);
const ua = (u, a) => `${u}.${a ?? "–"}`;

// ------------------------------------------------------------------ Netz
function renderNet() {
  const el = $("#tab-net");
  const nodes = S.nodes.filter((n) => !n.is_controller);
  const ctrls = S.nodes.filter((n) => n.is_controller);
  el.innerHTML = `
    ${(() => { const n = S.status.net || {}; return `<div class="card ${n.ip ? "" : "warn"}"><b>${n.ip ? "WLAN verbunden" : "Kein WLAN"}</b>
      <div class="small muted">${n.ip ? `Handy-IP ${esc(n.ip)} · Broadcast ${esc(n.broadcast || "?")} · ${esc(n.iface || "")}` : "Mit dem WLAN des Routers verbinden, an dem der EP4 hängt."}</div></div>`; })()}
    <h2>Art-Net-Nodes</h2>
    <div class="row" style="margin-bottom:10px">
      <button class="primary" id="btnPoll">Nodes suchen</button>
      <button id="btnDiscAll">RDM-Discovery (alle)</button>
    </div>
    <div class="card list">${nodes.length ? nodes.map((n) => `
      <div class="item">
        <div class="main">
          <div class="title">${esc(n.short_name || n.long_name || "Node")} <span class="muted small">${esc(n.ip)}</span></div>
          <div class="small muted">${esc(n.long_name)} · MAC ${esc(n.mac)}</div>
          <div class="small">Ports → Universen: ${n.ports.map((p) => `<span class="badge acc">U${p}</span>`).join(" ") || "–"}
            ${n.rdm_capable ? '<span class="badge ok">RDM</span>' : '<span class="badge">kein RDM gemeldet</span>'}</div>
          ${n.report ? `<div class="small muted mono">${esc(n.report)}</div>` : ""}
        </div>
        <button data-scan="${esc(n.ip)}">RDM-Scan</button>
      </div>`).join("") : `<div class="muted">Noch kein Node gefunden. Handy und EP4 müssen im selben IP-Netz sein – z. B. EP4 per DHCP am Router
        oder feste IP im Router-Netz. Broadcast „auto“ nimmt das WLAN-Netz (Log → Einstellungen).</div>`}
    </div>
    ${ctrls.length ? `<h2>Andere Controller im Netz</h2><div class="card list">${ctrls.map((n) => `
      <div class="item"><div class="main"><div class="title">${esc(n.short_name || n.long_name)}</div>
      <div class="small muted">${esc(n.ip)} · ${esc(n.long_name)}</div></div></div>`).join("")}</div>` : ""}
    <h2>Empfangene Art-Net-Quellen</h2>
    <div class="card list" id="foreignList"></div>
    <h2>Hinweis</h2>
    <div class="card small muted">Beim Start sendet das Tool nichts. Erst „AUSGABE AN“ oben schickt DMX an den Node.
      Läuft parallel ein Pult auf dasselbe Universum, merged der EP4 – im Zweifel das Pult-Universum am Node trennen.
      Im WLAN: Bei „Kein Internet“ verbunden bleiben; die App nutzt das WLAN automatisch auch ohne Internet.
      RDM funktioniert nur, wenn der EP4-Port auf Art-Net steht (nicht sACN).</div>`;
  $("#btnPoll").onclick = async () => { const r = await api("/api/poll", {}); if (r.nodes) { S.nodes = r.nodes; renderNet(); } };
  $("#btnDiscAll").onclick = () => startDiscovery({});
  $$("[data-scan]", el).forEach((b) => (b.onclick = () => startDiscovery({ node_ip: b.dataset.scan })));
  renderNetForeign();
}
function renderNetForeign() {
  const el = $("#foreignList");
  if (!el) return;
  const f = S.status.foreign || [];
  el.innerHTML = f.length ? f.map((x) => `
    <div class="item clickable" data-fw="${esc(x.ip)}|${x.universe}">
      <div class="main"><div class="title">${esc(x.ip)} → U${x.universe}</div>
      <div class="small muted">${x.rate} Pakete/s · zuletzt vor ${x.age}s</div></div>
      ${x.conflict ? '<span class="badge err">Konflikt</span>' : x.active ? '<span class="badge ok">aktiv</span>' : '<span class="badge">still</span>'}
    </div>`).join("") : '<div class="muted small">Keine fremden ArtDmx-Pakete empfangen (Pulte senden oft unicast direkt an den Node – dann sieht die App sie nicht).</div>';
  $$("[data-fw]", el).forEach((it) => (it.onclick = () => openForeignMonitor(...it.dataset.fw.split("|"))));
}
function openForeignMonitor(ip, u) {
  S.foreignWatch = [ip, +u]; watch();
  openSheet(`<h3>Monitor ${esc(ip)} · U${u}</h3><div class="muted small">Live-Werte der fremden Quelle</div>
    <div class="chgrid" id="fmon" style="margin-top:10px"></div>`, () => { S.foreignWatch = null; watch(); });
}
function updateForeignMonitor(d) {
  const el = $("#fmon");
  if (!el) return;
  el.innerHTML = d.values.map((v, i) => `<div class="ch"><div class="fill" style="height:${pct(v)}%"></div><div class="n">${i + 1}</div><div class="v">${v}</div></div>`).join("");
}

async function startDiscovery(body) {
  const r = await api("/api/rdm/discover", body);
  if (r.started) toast("RDM-Discovery läuft – das dauert einige Sekunden …");
}

// ------------------------------------------------------------------ DMX
function patchLabelMap(u) {
  const m = {};
  S.patch.fixtures.filter((f) => f.universe === u).forEach((f) => {
    for (let i = 0; i < f.footprint; i++) m[f.address + i] = i === 0 ? f.name : `${f.name} +${i + 1}`;
  });
  return m;
}
function renderDmx() {
  const el = $("#tab-dmx");
  const u = S.dmxUni;
  const sending = (S.status.active || []).includes(u);
  const start = S.faderPage * 12 + 1;
  const labels = patchLabelMap(u);
  el.innerHTML = `
    <div class="row">
      <label class="field">Universum (Art-Net, ab 0)
        <select id="uniSel">${universes().map((x) => `<option value="${x}" ${x === u ? "selected" : ""}>U${x}</option>`).join("")}</select></label>
      <label class="field">anderes<input type="number" id="uniNum" min="0" max="32767" value="${u}"></label>
      <label style="margin-top:16px"><input type="checkbox" id="uniSend" ${sending ? "checked" : ""}> senden</label>
      <button style="margin-top:16px" id="uniClear">Leeren</button>
    </div>
    <h2>Befehlszeile</h2>
    <div class="cmd"><input id="cmd" placeholder="1-24@255 · 1+5+9@50% · alle@0" autocomplete="off" autocapitalize="off"><button class="primary" id="cmdGo">Los</button></div>
    <div class="row" style="margin-top:8px">
      <button data-q="alle@0">Alle 0</button><button data-q="alle@50%">Alle 50%</button><button data-q="alle@255">Alle voll</button>
    </div>
    <h2>Fader <span class="muted">${start}–${start + 11}</span></h2>
    <div class="row" style="margin-bottom:8px">
      <button id="pgPrev">◀</button><button id="pgNext">▶</button>
      <label>Kanal <input type="number" id="pgJump" min="1" max="512" value="${start}"></label>
    </div>
    <div class="faders">${Array.from({ length: 12 }, (_, i) => start + i).filter((c) => c <= 512).map((c) => `
      <div class="fader"><div class="fv" id="fv${c}">0</div>
        <input type="range" min="0" max="255" value="0" data-ch="${c}" id="fd${c}">
        <div class="fn">${c}</div><div class="fl" title="${esc(labels[c] || "")}">${esc(labels[c] || "")}</div>
        <button data-full="${c}">FL</button><button data-zero="${c}">0</button></div>`).join("")}</div>
    <h2>Testmuster</h2>
    <div class="card">
      <div class="small muted" id="fxState"></div>
      <div class="grid3" style="margin-top:8px">
        <label class="field">von Kanal<input type="number" id="fxStart" value="1" min="1" max="512"></label>
        <label class="field">bis Kanal<input type="number" id="fxEnd" value="24" min="1" max="512"></label>
        <label class="field">Pegel<input type="number" id="fxLevel" value="255" min="0" max="255"></label>
        <label class="field">Schritt (s)<input type="number" id="fxStep" value="0.5" step="0.1" min="0.05"></label>
        <label class="field">Kanäle je Schritt<input type="number" id="fxWidth" value="1" min="1" max="64"></label>
        <label class="field">Art<select id="fxMode"><option value="single">Lauflicht</option><option value="pingpong">Ping-Pong</option><option value="fill">Auffüllen</option></select></label>
      </div>
      <div class="row" style="margin-top:10px">
        <button class="go" id="fxChase">Lauflicht starten</button>
        <button id="fxPulse">Pulsieren</button>
        <button class="danger" id="fxStop">Stop</button>
      </div>
      <div class="small muted" style="margin-top:6px">Testmuster werden per HTP mit den Fadern gemischt – z. B. Shutter per Fader öffnen, Dimmer durchklingeln.</div>
    </div>
    <h2>Alle 512 Kanäle</h2>
    <div class="chgrid" id="chgrid">${Array.from({ length: 512 }, (_, i) => `<div class="ch" data-c="${i + 1}"><div class="fill"></div><div class="n">${i + 1}</div><div class="v">0</div></div>`).join("")}</div>`;

  const setUni = (x) => { S.dmxUni = +x; S.faderPage = 0; S.frame = null; renderDmx(); watch(); };
  $("#uniSel").onchange = (e) => setUni(e.target.value);
  $("#uniNum").onchange = (e) => setUni(e.target.value);
  $("#uniSend").onchange = async (e) => { S.status = (await api("/api/universe", { universe: u, enabled: e.target.checked })); renderHeader(); };
  $("#uniClear").onclick = () => api("/api/dmx/clear", { universe: u });
  const runCmd = async (c) => {
    const r = await api("/api/dmx/set", { universe: u, command: c });
    if (r.ok) toast(`${r.count} Kanäle auf ${r.value} (${pct(r.value)}%)`);
  };
  $("#cmdGo").onclick = () => runCmd($("#cmd").value);
  $("#cmd").onkeydown = (e) => { if (e.key === "Enter") runCmd(e.target.value); };
  $$("[data-q]", el).forEach((b) => (b.onclick = () => runCmd(b.dataset.q)));
  $("#pgPrev").onclick = () => { S.faderPage = Math.max(0, S.faderPage - 1); renderDmx(); };
  $("#pgNext").onclick = () => { S.faderPage = Math.min(42, S.faderPage + 1); renderDmx(); };
  $("#pgJump").onchange = (e) => { S.faderPage = Math.floor((Math.max(1, Math.min(512, +e.target.value)) - 1) / 12); renderDmx(); };
  $$(".fader input", el).forEach((f) => {
    const ch = +f.dataset.ch;
    f.addEventListener("pointerdown", () => S.dragging.add(ch));
    f.addEventListener("pointerup", () => setTimeout(() => S.dragging.delete(ch), 300));
    f.addEventListener("input", () => { $("#fv" + ch).textContent = f.value; sendFader(ch, +f.value); });
  });
  $$("[data-full]", el).forEach((b) => (b.onclick = () => sendFader(+b.dataset.full, 255)));
  $$("[data-zero]", el).forEach((b) => (b.onclick = () => sendFader(+b.dataset.zero, 0)));
  $$("#chgrid .ch").forEach((c) => (c.onclick = () => { S.faderPage = Math.floor((+c.dataset.c - 1) / 12); renderDmx(); }));
  const fxp = () => ({ universe: u, start: +$("#fxStart").value, end: +$("#fxEnd").value, level: +$("#fxLevel").value });
  $("#fxChase").onclick = () => api("/api/effect", { kind: "chase", ...fxp(), step_time: +$("#fxStep").value, width: +$("#fxWidth").value, mode: $("#fxMode").value });
  $("#fxPulse").onclick = () => api("/api/effect", { kind: "pulse", ...fxp(), period: Math.max(0.5, +$("#fxStep").value * 8) });
  $("#fxStop").onclick = () => api("/api/effect", { kind: "stop" });
  renderFxState();
  updateDmxValues();
}
let pendingFaders = {}, faderRaf = 0;
function sendFader(ch, v) {
  pendingFaders[ch] = v;
  if (!(S.status.active || []).includes(S.dmxUni)) { S.status.active = [...(S.status.active || []), S.dmxUni]; }
  if (!faderRaf) faderRaf = requestAnimationFrame(() => {
    faderRaf = 0;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ set: { universe: S.dmxUni, values: pendingFaders } }));
    pendingFaders = {};
  });
}
function renderFxState() {
  const el = $("#fxState");
  if (!el) return;
  const fx = S.status.effect;
  el.innerHTML = fx ? `<span class="badge acc">läuft</span> ${esc(fx.text || fx.kind)}` : "Kein Testmuster aktiv.";
}
function updateDmxValues() {
  const fr = S.frame;
  if (!fr || fr.universe !== S.dmxUni) return;
  const cells = $("#chgrid");
  if (!cells) return;
  const start = S.faderPage * 12 + 1;
  const kids = cells.children;
  for (let i = 0; i < 512; i++) {
    const v = fr.values[i];
    const c = kids[i];
    if (c._v !== v) {
      c._v = v;
      c.children[0].style.height = pct(v) + "%";
      c.children[2].textContent = v;
    }
    const fx = v !== fr.manual[i];
    if (c._fx !== fx) { c._fx = fx; c.classList.toggle("fx", fx); }
    const inPage = i + 1 >= start && i + 1 < start + 12;
    if (c._p !== inPage) { c._p = inPage; c.classList.toggle("page", inPage); }
  }
  for (let ch = start; ch < start + 12 && ch <= 512; ch++) {
    if (S.dragging.has(ch)) continue;
    const f = $("#fd" + ch);
    if (f && +f.value !== fr.manual[ch - 1]) { f.value = fr.manual[ch - 1]; $("#fv" + ch).textContent = fr.manual[ch - 1]; }
  }
}

// ------------------------------------------------------------------ RDM
function renderRdmBusy() {
  const el = $("#rdmBusy");
  if (el) el.innerHTML = S.status.busy ? `<span class="spinner"></span> ${esc(S.status.busy)}` : "";
}
function groupByType(list) {
  const g = new Map();
  list.forEach((d) => { const t = devType(d); if (!g.has(t)) g.set(t, []); g.get(t).push(d); });
  return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0], "de"));
}
function rdmList() {
  return S.devices.filter((d) => S.rdmUni === "all" || d.universe === +S.rdmUni);
}
function renderRdm() {
  const el = $("#tab-rdm");
  const list = rdmList();
  const unis = [...new Set(S.devices.map((d) => d.universe))].sort((a, b) => a - b);
  const sel = [...S.selected].filter((u) => list.some((d) => d.uid === u));
  el.innerHTML = `
    <div class="row">
      <button class="primary" id="rdmDisc">RDM-Discovery</button>
      <button id="rdmIdOff">Identify alle aus</button>
      <label class="field" style="margin-left:auto">Universum
        <select id="rdmUni"><option value="all">alle</option>${unis.map((u) => `<option value="${u}" ${String(u) === String(S.rdmUni) ? "selected" : ""}>U${u}</option>`).join("")}</select></label>
    </div>
    <div class="small" id="rdmBusy" style="margin:6px 0"></div>
    <div class="card row spread small">
      <span>${list.length} Gerät(e) · ${list.filter((d) => d.missing).length} fehlen · <b>${sel.length}</b> ausgewählt</span>
      <span class="row">
        <button id="rdmSelAll">alle wählen</button>
        <button id="rdmAuto" ${sel.length ? "" : "disabled"}>Auto-Adressieren …</button>
        <button id="rdmToPatch" ${list.length ? "" : "disabled"}>→ Patch</button>
      </span>
    </div>
    ${list.length ? groupByType(list).map(([type, devs]) => `
      <div class="group-h"><span>${esc(type)} <span class="badge">${devs.length}</span>
        <span class="badge ${devs.every((d) => fixByUid(d.uid)) ? "ok" : "warn"}">${devs.filter((d) => fixByUid(d.uid)).length} mit FID</span></span>
        <span class="row"><button data-seltype="${esc(type)}">wählen</button><button data-progtype="${esc(type)}">adressieren ▶</button></span></div>
      <div class="card list">${devs.map((d) => {
      const i = d.info || {};
      const end = i.start_address ? i.start_address + (i.footprint || 1) - 1 : null;
      return `<div class="item">
        <input type="checkbox" data-sel="${d.uid}" ${S.selected.has(d.uid) ? "checked" : ""}>
        <div class="main clickable" data-open="${d.uid}">
          <div class="title">${fixByUid(d.uid) ? `<span class="badge acc">FID ${fixByUid(d.uid).fid ?? "–"}</span> ` : ""}${esc(devName(d))}</div>
          <div class="small muted">${esc(d.manufacturer)} ${esc(d.model)} · ${esc(d.personality_name || (i.personality ? "Modus " + i.personality : ""))}</div>
          <div class="small mono muted">${esc(d.uid)}</div>
          <div>${d.missing ? '<span class="badge err">fehlt</span>' : ""}${d.error ? `<span class="badge warn">${esc(d.error)}</span>` : ""}
            ${!d.info && !d.error ? '<span class="badge">lese …</span>' : ""}</div>
        </div>
        <div style="text-align:right">
          <div class="addr">${ua(d.universe, i.start_address)}</div>
          <div class="small muted">${end ? "bis " + end + " · " : ""}${i.footprint ?? "?"} ch</div>
          <button data-id="${d.uid}" class="${d.identify ? "sel" : ""}" style="margin-top:4px">${d.identify ? "💡 an" : "Identify"}</button>
        </div></div>`;
      }).join("")}</div>`).join("") : '<div class="card muted">Noch keine RDM-Geräte. „RDM-Discovery“ startet die Suche an allen Node-Ports.</div>'}`;
  renderRdmBusy();
  $("#rdmDisc").onclick = () => startDiscovery(S.rdmUni === "all" ? {} : { universe: +S.rdmUni });
  $("#rdmIdOff").onclick = () => api("/api/rdm/identify_all_off", {});
  $("#rdmUni").onchange = (e) => { S.rdmUni = e.target.value; renderRdm(); };
  $("#rdmSelAll").onclick = () => { const all = list.every((d) => S.selected.has(d.uid)); list.forEach((d) => all ? S.selected.delete(d.uid) : S.selected.add(d.uid)); renderRdm(); };
  $("#rdmAuto").onclick = () => openAutoAddress(list.filter((d) => S.selected.has(d.uid)));
  $$("[data-seltype]", el).forEach((b) => (b.onclick = () => {
    const devs = list.filter((d) => devType(d) === b.dataset.seltype);
    const all = devs.every((d) => S.selected.has(d.uid));
    devs.forEach((d) => (all ? S.selected.delete(d.uid) : S.selected.add(d.uid))); renderRdm();
  }));
  $$("[data-progtype]", el).forEach((b) => (b.onclick = () => { S.progType = b.dataset.progtype; S.progUid = null; gotoTab("prog"); }));
  $("#rdmToPatch").onclick = async () => {
    const r = await api("/api/patch/from_rdm", { universe: S.rdmUni === "all" ? null : +S.rdmUni });
    if (r.ok) toast(`${r.count} Gerät(e) in den Patch übernommen`);
  };
  $$("[data-sel]", el).forEach((c) => (c.onchange = () => { c.checked ? S.selected.add(c.dataset.sel) : S.selected.delete(c.dataset.sel); renderRdm(); }));
  $$("[data-open]", el).forEach((c) => (c.onclick = () => openDevice(c.dataset.open)));
  $$("[data-id]", el).forEach((b) => (b.onclick = () => { const d = devByUid(b.dataset.id); api("/api/rdm/identify", { uid: d.uid, on: !d.identify }); }));
}

function openAutoAddress(devs) {
  const u = devs[0]?.universe;
  const sameUni = devs.every((d) => d.universe === u);
  openSheet(`<h3>Auto-Adressieren</h3>
    <div class="small muted">Die ${devs.length} gewählten Geräte bekommen fortlaufende Adressen in der Reihenfolge unten (Footprint wird berücksichtigt).
    ${sameUni ? "" : '<br><span class="warn">Achtung: Geräte aus verschiedenen Universen gewählt.</span>'}</div>
    <div class="grid2" style="margin:10px 0">
      <label class="field">Startadresse<input type="number" id="aaStart" value="1" min="1" max="512"></label>
      <label class="field">Lücke zwischen Geräten<input type="number" id="aaGap" value="0" min="0" max="100"></label>
    </div>
    <div class="row" style="margin-bottom:8px"><span class="small muted">Reihenfolge:</span>
      <button id="aaSortAddr">nach akt. Adresse</button><button id="aaSortLabel">nach Label</button><button id="aaSortUid">nach UID</button></div>
    <div class="card list" id="aaList"></div>
    <button class="primary big" id="aaGo">Adressen schreiben</button>`);
  let order = [...devs];
  const draw = () => {
    let a = +$("#aaStart").value; const gap = +$("#aaGap").value;
    $("#aaList").innerHTML = order.map((d, i) => {
      const fp = d.info?.footprint || 1; const here = a; a += fp + gap;
      return `<div class="item"><div class="main"><div class="title">${esc(devName(d))}</div><div class="small muted">${d.uid} · jetzt ${ua(d.universe, d.info?.start_address)}</div></div>
        <div class="addr ${here + fp - 1 > 512 ? "err" : ""}">→ ${here}</div>
        <button data-up="${i}">▲</button></div>`;
    }).join("");
    $$("[data-up]").forEach((b) => (b.onclick = () => { const i = +b.dataset.up; if (i > 0) { [order[i - 1], order[i]] = [order[i], order[i - 1]]; draw(); } }));
  };
  const by = (f) => () => { order.sort(f); draw(); };
  $("#aaSortAddr").onclick = by((x, y) => (x.info?.start_address || 999) - (y.info?.start_address || 999));
  $("#aaSortLabel").onclick = by((x, y) => devName(x).localeCompare(devName(y), "de", { numeric: true }));
  $("#aaSortUid").onclick = by((x, y) => x.uid.localeCompare(y.uid));
  $("#aaStart").oninput = draw; $("#aaGap").oninput = draw;
  draw();
  $("#aaGo").onclick = async () => {
    if (!confirm(`${order.length} Geräte per RDM neu adressieren?`)) return;
    $("#aaGo").disabled = true; $("#aaGo").innerHTML = '<span class="spinner"></span> schreibe …';
    const r = await api("/api/rdm/auto_address", { uids: order.map((d) => d.uid), start: +$("#aaStart").value, gap: +$("#aaGap").value });
    const bad = (r.results || []).filter((x) => !x.ok);
    toast(bad.length ? `${bad.length} Fehler – siehe Log` : "Alle Adressen geschrieben", !!bad.length);
    closeSheet();
  };
}

async function openDevice(uid) {
  const d = devByUid(uid);
  S.openDevice = uid;
  openSheet(`<h3>${esc(devName(d))}</h3><div class="muted small">${esc(d.manufacturer)} ${esc(d.model)} · ${d.uid}</div>
    <div style="margin-top:14px"><span class="spinner"></span> Lese Gerätedaten per RDM …</div>`);
  const r = await api("/api/rdm/details", { uid });
  if (S.openDevice !== uid || !r.details) return;
  S.details[uid] = r.details;
  drawDevice(uid);
}
function parsePreset(txt) {
  const p = {};
  String(txt || "").split(/[,;\s]+/).forEach((t) => {
    const m = t.match(/^(\d+)\s*[=@:]\s*(\d+)(%?)$/);
    if (m) p[m[1]] = m[3] ? Math.round(+m[2] * 2.55) : Math.min(255, +m[2]);
  });
  return p;
}
const presetText = (p) => Object.entries(p || {}).sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}=${v}`).join(", ");

function drawDevice(uid) {
  const d = devByUid(uid); const det = S.details[uid]; const i = d.info || {};
  const inPatch = S.patch.fixtures.find((f) => f.uid === uid);
  const flags = [["pan_invert", "Pan invertiert"], ["tilt_invert", "Tilt invertiert"], ["pan_tilt_swap", "Pan/Tilt getauscht"], ["display_invert", "Display gedreht"]]
    .filter(([k]) => det[k] !== undefined);
  $("#sheetBody").innerHTML = `
    <h3>${esc(devName(d))}</h3>
    <div class="muted small">${esc(d.manufacturer)} ${esc(d.model)} · <span class="mono">${d.uid}</span> · Node ${esc(d.node_ip)} · U${d.universe}</div>
    <div class="row" style="margin:12px 0">
      <button class="big ${d.identify ? "sel" : ""}" id="dvId">${d.identify ? "💡 Identify AN" : "Identify"}</button>
    </div>
    <div class="grid2">
      <label class="field">DMX-Startadresse<div class="row"><input type="number" id="dvAddr" min="1" max="512" value="${i.start_address ?? ""}" class="grow"><button class="primary" id="dvAddrSet">Setzen</button></div></label>
      <label class="field">Modus / Personality<div class="row"><select id="dvPers" class="grow">${det.personalities.map((p) => `<option value="${p.personality}" ${p.personality === i.personality ? "selected" : ""}>${p.personality}: ${esc(p.description)}${p.footprint ? ` (${p.footprint} ch)` : ""}</option>`).join("")}</select><button class="primary" id="dvPersSet">Setzen</button></div></label>
      <label class="field" style="grid-column:1/-1">Geräte-Label<div class="row"><input id="dvLabel" maxlength="32" value="${esc(d.label)}" class="grow"><button class="primary" id="dvLabelSet">Setzen</button></div></label>
    </div>
    <h2>Info</h2>
    <table>
      <tr><th>Kategorie</th><td>${esc(i.category_name)}</td><th>Footprint</th><td>${i.footprint} ch (bis ${i.start_address ? i.start_address + i.footprint - 1 : "–"})</td></tr>
      <tr><th>Software</th><td>${esc(d.software)}</td><th>RDM</th><td>${esc(i.rdm_protocol)}</td></tr>
      <tr><th>Modell-ID</th><td class="mono">0x${(i.model_id ?? 0).toString(16).padStart(4, "0")}</td><th>Sub-Devices</th><td>${i.sub_devices}</td></tr>
      ${Object.entries(det.hours).map(([k, v]) => `<tr><th>${esc(k)}</th><td colspan="3">${esc(v)}</td></tr>`).join("")}
    </table>
    ${det.sensors.length ? `<h2>Sensoren</h2><table><tr><th>Sensor</th><th>Wert</th><th>Min/Max</th><th>Normal</th></tr>
      ${det.sensors.map((s) => `<tr><td>${esc(s.description || "Sensor " + s.sensor)}</td><td class="${s.alarm ? "err" : ""}"><b>${s.value ?? "?"}</b> ${esc(s.unit_name || "")}</td>
      <td>${s.lowest ?? ""} / ${s.highest ?? ""}</td><td class="muted">${s.normal ? s.normal.join("…") : ""}</td></tr>`).join("")}</table>` : ""}
    ${det.status.length ? `<h2>Statusmeldungen</h2>${det.status.map((s) => `<div class="issue warn small">${esc(s.type)} · ID ${s.status_id} · Daten ${s.data.join(", ")}</div>`).join("")}` : ""}
    ${flags.length ? `<h2>Einstellungen</h2><div class="row">${flags.map(([k, n]) => `<label><input type="checkbox" data-flag="${k}" ${det[k] ? "checked" : ""}> ${n}</label>`).join("")}</div>` : ""}
    ${det.slots.length ? `<h2>Kanalbelegung (SLOT_INFO)</h2><table><tr><th>Kanal</th><th>Funktion</th><th>Beschreibung</th></tr>
      ${det.slots.map((s) => `<tr><td>${s.offset + 1}${i.start_address ? ` <span class="muted">(${i.start_address + s.offset})</span>` : ""}</td><td>${esc(s.label)}</td><td class="muted">${esc(s.description || "")}</td></tr>`).join("")}</table>` : ""}
    <h2>Testwerte für den Rig-Check</h2>
    <div class="small muted">Kanal=Wert relativ zum Gerät, z. B. „1=255, 12=255“ (Dimmer + Shutter auf). Vorschlag aus SLOT_INFO: <span class="mono">${esc(presetText(det.auto_preset)) || "–"}</span></div>
    <div class="row" style="margin-top:6px"><input id="dvPreset" class="grow mono" value="${esc(presetText(S.patch.model_presets[d.model] || det.auto_preset))}">
      <button id="dvPresetSave">Für Modell „${esc(d.model)}“ speichern</button></div>
    <div class="row" style="margin-top:12px">
      ${inPatch ? `<span class="badge ok">im Patch: ${esc(inPatch.name)}</span>` : '<button id="dvToPatch">Zum Patch hinzufügen</button>'}
      <button id="dvRefresh">Neu lesen</button>
      <button class="danger" id="dvReset">Reset …</button>
    </div>
    <h2>RDM-Konsole</h2>
    <div class="row"><select id="rwCc"><option value="get">GET</option><option value="set">SET</option></select>
      <input id="rwPid" placeholder="PID z. B. 0x0060" style="width:130px" class="mono">
      <input id="rwPd" placeholder="Daten (Hex)" class="grow mono"><button id="rwGo">Senden</button></div>
    <pre id="rwOut" class="small mono" style="white-space:pre-wrap"></pre>
    <details><summary class="muted small">Unterstützte Parameter (${det.supported.length})</summary>
      <table>${det.supported.map((p) => `<tr><td class="mono">${p.pid}</td><td>${esc(p.name)}</td></tr>`).join("")}</table></details>`;
  const reload = async () => { const r = await api("/api/rdm/details", { uid }); if (r.details) { S.details[uid] = r.details; drawDevice(uid); } };
  $("#dvId").onclick = async () => { await api("/api/rdm/identify", { uid, on: !devByUid(uid).identify }); drawDevice(uid); };
  $("#dvAddrSet").onclick = async () => { const r = await api("/api/rdm/address", { uid, address: +$("#dvAddr").value }); if (r.ok) { toast("Adresse gesetzt"); drawDevice(uid); } };
  $("#dvPersSet").onclick = async () => { const r = await api("/api/rdm/personality", { uid, personality: +$("#dvPers").value }); if (r.ok) { toast("Modus gesetzt"); reload(); } };
  $("#dvLabelSet").onclick = async () => { const r = await api("/api/rdm/label", { uid, label: $("#dvLabel").value }); if (r.ok) toast("Label gesetzt"); };
  $$("[data-flag]").forEach((c) => (c.onchange = () => api("/api/rdm/flag", { uid, flag: c.dataset.flag, value: c.checked ? 1 : 0 })));
  $("#dvPresetSave").onclick = async () => {
    const mp = { ...S.patch.model_presets, [d.model]: parsePreset($("#dvPreset").value) };
    S.patch = await api("/api/patch", { fixtures: S.patch.fixtures, model_presets: mp }); toast("Testwerte gespeichert");
  };
  const tp = $("#dvToPatch");
  if (tp) tp.onclick = async () => {
    const f = { name: d.label || d.model, universe: d.universe, address: i.start_address, footprint: i.footprint, model: d.model, mode: i.personality, uid };
    S.patch = await api("/api/patch", { fixtures: [...S.patch.fixtures, f], model_presets: S.patch.model_presets });
    toast("Zum Patch hinzugefügt"); drawDevice(uid);
  };
  $("#dvRefresh").onclick = () => { $("#dvRefresh").innerHTML = '<span class="spinner"></span>'; reload(); };
  $("#dvReset").onclick = () => {
    const c = prompt("Reset: „warm“ (Neustart) oder „kalt“ (je nach Gerät Werkseinstellung!) eingeben:", "warm");
    if (c === "warm" || c === "kalt") api("/api/rdm/reset", { uid, cold: c === "kalt" }).then((r) => r.ok && toast("Reset gesendet"));
  };
  $("#rwGo").onclick = async () => {
    const r = await api("/api/rdm/raw", { uid, cc: $("#rwCc").value, pid: $("#rwPid").value, pd: $("#rwPd").value });
    $("#rwOut").textContent = r.ok ? `ACK\nHex:   ${r.pd_hex || "(leer)"}\nASCII: ${r.pd_ascii || ""}` : `Fehler: ${r.error}`;
  };
}


// ------------------------------------------------------------------ Adressieren (eine Lampe nach der anderen)
let progBusy = false;
function progList() {
  return S.devices.filter((d) => !d.missing && (S.progType === "all" || devType(d) === S.progType))
    .sort((a, b) => devType(a).localeCompare(devType(b), "de") || a.uid.localeCompare(b.uid));
}
function progVisible() {
  const l = progList();
  return S.progOpen ? l.filter((d) => !fixByUid(d.uid) || d.uid === S.progUid) : l;
}
function fidPreview(v, uid) {
  if (v === "") return '<span class="muted">Fixture-Nummer eingeben</span>';
  const f = S.patch.fixtures.find((x) => x.fid === +v);
  if (!f) return `<span class="err">FID ${esc(v)} steht nicht im Patch</span>`;
  const other = f.uid && f.uid !== uid ? devByUid(f.uid) : null;
  return `<b>${esc(f.name)}</b> · ${esc(f.model)}${f.mode ? " · Mode „" + esc(f.mode) + "“" : ""} · <span class="addr">${ua(f.universe, f.address)}</span>
    ${other && !other.missing ? `<br><span class="warn">schon vergeben an ${esc(devName(other))}</span>` : ""}
    ${f.uid === uid ? '<br><span class="ok">diese Lampe ist schon FID ' + f.fid + "</span>" : ""}`;
}
async function setLocate(uid, on) {
  const d = devByUid(uid);
  if (!d) return;
  await api("/api/rdm/identify", { uid, on });
}
async function progSelect(uid) {
  S.progUid = uid;
  renderProg();
}
function progAutoLocate() {
  // beim Wechsel der angezeigten Lampe: alte Locate aus, neue an
  if (S.progUid === S._progShown) return;
  const old = S._progShown;
  S._progShown = S.progUid;
  if (!S.progAutoLocate) return;
  if (old && devByUid(old)?.identify) setLocate(old, false);
  if (S.progUid && !devByUid(S.progUid)?.identify) setLocate(S.progUid, true);
}
function renderProg() {
  const el = $("#tab-prog");
  const all = S.devices.filter((d) => !d.missing);
  const groups = groupByType(all);
  const vis = progVisible();
  if (!vis.some((d) => d.uid === S.progUid)) S.progUid = vis[0]?.uid || null;
  const d = S.progUid ? devByUid(S.progUid) : null;
  const i = d?.info || {};
  const f = d ? fixByUid(d.uid) : null;
  const idx = vis.findIndex((x) => x.uid === S.progUid);
  const fidVal = $("#pgFid") ? $("#pgFid").value : "";
  el.innerHTML = `
    <div class="chips">
      <button data-pt="all" class="${S.progType === "all" ? "sel" : ""}">Alle (${all.filter((x) => !fixByUid(x.uid)).length} offen)</button>
      ${groups.map(([t, ds]) => `<button data-pt="${esc(t)}" class="${S.progType === t ? "sel" : ""}">${esc(t)} · ${ds.filter((x) => !fixByUid(x.uid)).length}/${ds.length}</button>`).join("")}
    </div>
    <div class="row small" style="margin:6px 0 10px">
      <label><input type="checkbox" id="pgOpen" ${S.progOpen ? "checked" : ""}> nur Lampen ohne FID</label>
      <label><input type="checkbox" id="pgAuto" ${S.progAutoLocate ? "checked" : ""}> Locate automatisch</label>
      <label><input type="checkbox" id="pgLbl" ${S.progLabel ? "checked" : ""}> Label ins Gerät</label>
    </div>
    ${!S.patch.fixtures.some((x) => x.fid != null) ? '<div class="card warn small">Im Patch gibt es noch keine Fixture-Nummern. Erst im Tab „Patch“ die Liste hochladen (Spalten z. B. Fixture Nr;Lampe;Mode;Adresse).</div>' : ""}
    ${d ? `<div class="card">
      <div class="row spread"><span class="muted small">${idx + 1} / ${vis.length}</span>
        <span>${f ? `<span class="badge ok">FID ${f.fid ?? "–"}</span>` : '<span class="badge warn">ohne FID</span>'}</span></div>
      <div style="font-size:20px;font-weight:800;margin-top:4px">${esc(devType(d))}</div>
      <div class="small muted mono">${d.uid}${d.label ? " · „" + esc(d.label) + "“" : ""}</div>
      <div class="row" style="margin:6px 0 12px">
        <span>Jetzt: <span class="addr">${ua(d.universe, i.start_address)}</span></span>
        <span class="muted">· ${esc(d.personality_name || "Mode " + (i.personality ?? "?"))} (${i.footprint ?? "?"} ch)</span>
      </div>
      <button class="locate ${d.identify ? "on" : ""}" id="pgLoc">${d.identify ? "💡 LOCATE AN" : "LOCATE"}</button>
      <div style="margin-top:14px"><input id="pgFid" class="fidin" type="number" inputmode="numeric" placeholder="FID" value="${esc(fidVal)}"></div>
      <div class="preview" id="pgPrev">${fidPreview(fidVal, d.uid)}</div>
      <button class="big go" id="pgGo" style="width:100%">Übernehmen &amp; weiter</button>
      <div id="pgRes" class="small" style="margin-top:8px">${S.progMsg || ""}</div>
      <div class="row" style="margin-top:12px">
        <button class="big" id="pgPrevBtn">◀</button>
        <button class="big" id="pgDev">Alle RDM-Einstellungen</button>
        <button class="big" id="pgNextBtn">▶</button>
      </div>
    </div>` : `<div class="card ${all.length ? "ok" : "muted"}">${all.length ? "✔ Alle Lampen dieser Auswahl haben eine FID." : "Keine RDM-Lampen gefunden – im Tab „RDM“ die Discovery starten."}</div>`}
    <h2>Lampen ${S.progType === "all" ? "" : "· " + esc(S.progType)}</h2>
    <div class="card list">${progList().map((x) => {
      const fx = fixByUid(x.uid);
      return `<div class="item clickable" data-pu="${x.uid}" style="${x.uid === S.progUid ? "background:#1d2530" : ""}">
        <div class="main"><div class="title">${fx ? `<span class="badge ok">FID ${fx.fid ?? "–"}</span> ` : ""}${esc(devName(x))}</div>
        <div class="small muted mono">${x.uid}</div></div>
        ${x.identify ? "💡" : ""}<div class="addr">${ua(x.universe, x.info?.start_address)}</div></div>`;
    }).join("") || '<div class="muted">–</div>'}</div>`;

  $$("[data-pt]", el).forEach((b) => (b.onclick = () => { S.progMsg = ""; S.progType = b.dataset.pt; S.progUid = null; renderProg(); }));
  $("#pgOpen").onchange = (e) => { S.progOpen = e.target.checked; renderProg(); };
  $("#pgAuto").onchange = (e) => { S.progAutoLocate = e.target.checked; };
  $("#pgLbl").onchange = (e) => { S.progLabel = e.target.checked; };
  $$("[data-pu]", el).forEach((it) => (it.onclick = () => { progSelect(it.dataset.pu); window.scrollTo(0, 0); }));
  if (S.tab === "prog") progAutoLocate();
  if (!d) return;
  const fidIn = $("#pgFid");
  fidIn.oninput = () => { $("#pgPrev").innerHTML = fidPreview(fidIn.value, d.uid); };
  fidIn.onkeydown = (e) => { if (e.key === "Enter") $("#pgGo").click(); };
  $("#pgLoc").onclick = () => setLocate(d.uid, !d.identify);
  $("#pgDev").onclick = () => openDevice(d.uid);
  const move = (delta) => { if (!vis.length) return; const n = vis[(idx + delta + vis.length) % vis.length]; fidIn.value = ""; S.progMsg = ""; progSelect(n.uid); };
  $("#pgPrevBtn").onclick = () => move(-1);
  $("#pgNextBtn").onclick = () => move(1);
  $("#pgGo").onclick = async () => {
    if (fidIn.value === "") { fidIn.focus(); return; }
    const go = $("#pgGo");
    progBusy = true; go.disabled = true; go.innerHTML = '<span class="spinner"></span> schreibe per RDM …';
    const body = { uid: d.uid, fid: +fidIn.value, label: S.progLabel };
    let r = await fetch("/api/program", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ ok: false, error: "Keine Verbindung" }));
    if (r.conflict && confirm(r.error)) {
      r = await api("/api/program", { ...body, force: true });
    }
    progBusy = false;
    if (!r.ok) {
      go.disabled = false; go.textContent = "Übernehmen & weiter";
      S.progMsg = `<div class="issue error">${esc(r.error)}</div>`;
      $("#pgRes").innerHTML = S.progMsg;
      return;
    }
    const msg = `<div class="issue info">✔ FID ${r.fixture.fid}: ${r.steps.map(esc).join(" · ")}</div>` +
      r.warnings.map((w) => `<div class="issue warn">${esc(w)}</div>`).join("");
    toast(`FID ${r.fixture.fid} programmiert`);
    S.progMsg = msg;
    // nächste Lampe ohne FID (gleicher Typ-Filter), sonst bleiben
    const list = progList();
    const pos = list.findIndex((x) => x.uid === d.uid);
    const nxt = list.slice(pos + 1).concat(list.slice(0, pos)).find((x) => !fixByUid(x.uid) && x.uid !== d.uid);
    if ($("#pgFid")) $("#pgFid").value = "";
    if (nxt) { S.progUid = null; await progSelect(nxt.uid); } else renderProg();
  };
  if (S.progUid && document.activeElement !== fidIn && !("ontouchstart" in window)) fidIn.focus();
}

// ------------------------------------------------------------------ Steuerung (Programmer für Test & Einrichtung)
let ctlSendT = {}, ctlPending = {};
function ctlSet(attr, value, immediate = false) {
  ctlPending[attr] = value;
  if (immediate) { delete ctlPending[attr]; return api("/api/prog/set", { attr, value }).then((r) => { if (r.selection) S.prog = r; }); }
  if (ctlSendT[attr]) return;
  ctlSendT[attr] = setTimeout(async () => {
    ctlSendT[attr] = null;
    if (!(attr in ctlPending)) return;
    const v = ctlPending[attr]; delete ctlPending[attr];
    const r = await api("/api/prog/set", { attr, value: v });
    if (r.selection) S.prog = r;
  }, 70);
}
async function progCall(action, body = {}) {
  const r = await api("/api/prog/" + action, body);
  if (r.selection) { S.prog = r; renderCtl(); }
  return r;
}
function ctlSlider(attr, label, val) {
  const v = val == null ? "" : Math.round(val * 100);
  return `<div class="slider"><span>${esc(label)}</span><input type="range" min="0" max="100" value="${v === "" ? 0 : v}" data-sl="${attr}"><span class="v" id="slv-${attr}">${v === "" ? "–" : v + "%"}</span></div>`;
}
function renderCtl(force = false) {
  const el = $("#tab-ctl");
  const p = S.prog;
  if (!p) { el.innerHTML = '<div class="muted">lade …</div>'; return; }
  const key = JSON.stringify([p.selection, p.single, p.highlight, p.caps, p.looks, p.groups, p.auto_groups, p.test, S.status.output_on]);
  if (!force && key === S.ctlKey) { ctlUpdateValues(); return; }
  S.ctlKey = key;
  const c = p.caps, A = new Set(c.attrs), v = p.values || {};
  const cur = p.single != null ? p.selection[p.single] : null;
  const count = {};
  p.selection.forEach((f) => (count[f.model || "?"] = (count[f.model || "?"] || 0) + 1));
  const has = (...a) => a.some((x) => A.has(x));
  const COLS = [["#ffffff", "Weiß"], ["#ff0000", "Rot"], ["#00ff00", "Grün"], ["#0000ff", "Blau"], ["#ffaa00", "Amber"], ["#00ffff", "Cyan"], ["#ff00ff", "Magenta"], ["#ffff00", "Gelb"]];
  el.innerHTML = `
    ${S.status.output_on ? "" : '<div class="card warn small">Ausgabe ist AUS – oben „AUSGABE AN“, damit die Lampen reagieren.</div>'}
    <div class="card">
      <div class="selin"><input id="selExpr" placeholder="FID z. B. 101 thru 104 + 201" value="${esc(S.selExpr)}" autocomplete="off" inputmode="text">
        <button class="primary" id="selGo">Wählen</button></div>
      <div class="keys">${["thru", "+", "−", "alle"].map((k) => `<button data-key="${k}">${k}</button>`).join("")}<button id="selAdd">+ dazu</button></div>
      <div class="chips" style="margin-top:8px">${p.auto_groups.filter((g) => g.kind === "type").map((g) => `<button data-grp="${esc(g.name)}">${esc(g.name)} · ${g.count}</button>`).join("")}
        ${p.groups.map((g) => `<button data-grp="${esc(g.name)}" class="sel">${esc(g.name)} · ${g.count}</button>`).join("")}</div>
      ${p.auto_groups.some((g) => g.kind !== "type") ? `<select id="grpSel" style="margin-top:6px;width:100%"><option value="">Gruppe nach Strom / Universum / Position …</option>
        ${p.auto_groups.filter((g) => g.kind !== "type").map((g) => `<option value="${esc(g.name)}">${esc(g.name)} (${g.count})</option>`).join("")}</select>` : ""}
      <div class="small" style="margin-top:8px">${p.selection.length ? `<b>${p.selection.length} gewählt</b> · ${Object.entries(count).map(([m, n]) => `${esc(m)} ×${n}`).join(", ")}` : '<span class="muted">Nichts gewählt</span>'}</div>
      ${cur ? `<div class="cur-fix" style="margin-top:6px">Einzeln ${p.single + 1}/${p.selection.length}: FID ${esc(cur.fid ?? "–")} · ${esc(cur.name)}</div>` : ""}
      <div class="row" style="margin-top:10px">
        <button id="hlBtn" class="${p.highlight ? "sel" : ""}">${p.highlight ? "💡 Highlight an" : "Highlight"}</button>
        <button id="stPrev">◀</button><button id="stNext">▶</button>
        ${p.single != null ? '<button id="stAll">alle</button>' : ""}
        <button id="clrSel">Auswahl löschen</button><button class="danger" id="clrAll">Clear</button>
      </div>
      ${c.missing_profile ? `<div class="small warn" style="margin-top:8px">${c.missing_profile} Lampe(n) ohne Profil – nur Dimmer auf Kanal 1. Profil im Tab „Patch → Fixture-Profile“ zuordnen.</div>` : ""}
      ${c.profiles.length ? `<div class="small muted" style="margin-top:6px">${c.profiles.map((x) => `<span class="badge ${x.source === "RDM" ? "warn" : "acc"}">${esc(x.source)}</span> ${esc(x.model)} · ${esc(x.mode)}`).join("<br>")}</div>` : ""}
    </div>
    ${p.selection.length ? `
    ${has("intensity") || c.missing_profile ? `<div class="card ctl-card"><h4>Dimmer</h4>${ctlSlider("intensity", "Dimmer", v.intensity)}
      <div class="row">${[0, 0.25, 0.5, 1].map((x) => `<button data-int="${x}">${x === 1 ? "Full" : x * 100 + "%"}</button>`).join("")}</div></div>` : ""}
    ${c.color_mode || c.colors.length ? `<div class="card ctl-card"><h4>Farbe <span>${esc({ rgb: "RGB-Mischung", cmy: "CMY", wheel: "Farbrad", white: "nur Weiß" }[c.color_mode] || "")}</span></h4>
      ${c.color_mode && c.color_mode !== "wheel" ? `<div class="row">${COLS.map(([h, n]) => `<button class="swatch" data-col="${h}" title="${n}" style="background:${h}"></button>`).join("")}
        <input type="color" id="colPick" value="${typeof v.color === "string" ? v.color : "#ffffff"}" style="width:46px;height:40px;padding:2px"></div>` : ""}
      ${c.colors.length ? `<div class="small muted" style="margin:8px 0 4px">Farbrad</div><div class="stopbtns">${c.colors.map((s, i) => `<button data-cw="${i}" class="${v.color_wheel_slot === i ? "sel" : ""}"><i style="background:${s.color || "#555"}"></i>${esc(s.label)}</button>`).join("")}</div>` : ""}
    </div>` : ""}
    ${has("pan", "tilt") ? `<div class="card ctl-card"><h4>Position <span id="ptVal">${v.pan != null ? `Pan ${Math.round(v.pan * 100)}% · Tilt ${Math.round(v.tilt * 100)}%` : "Mitte"}</span></h4>
      <div class="xy" id="xyPad"><span class="lbl" style="left:6px;top:4px">Tilt ↑</span><span class="lbl" style="right:6px;bottom:4px">Pan →</span><div class="dot" id="xyDot"></div></div>
      ${ctlSlider("pan", "Pan fein", v.pan)}${ctlSlider("tilt", "Tilt fein", v.tilt)}
      <div class="row"><button id="ptHome">Mitte</button></div></div>` : ""}
    ${has("shutter", "zoom", "focus", "iris", "frost", "gobo", "prism") ? `<div class="card ctl-card"><h4>Beam</h4>
      ${has("shutter") ? `<div class="row" style="margin-bottom:6px"><button data-sh="open" class="${v.shutter === "open" ? "sel" : ""}">Shutter offen</button><button data-sh="closed" class="${v.shutter === "closed" ? "sel" : ""}">zu</button>
        <label class="small">Strobe <input type="range" min="0" max="100" value="${v.shutter && v.shutter.strobe != null ? Math.round(v.shutter.strobe * 100) : 0}" id="strobe" style="width:120px;accent-color:var(--amber)"></label></div>` : ""}
      ${["zoom", "focus", "iris", "frost"].filter((a) => A.has(a)).map((a) => ctlSlider(a, c.names[a] || a, v[a])).join("")}
      ${c.gobos.length ? `<div class="small muted" style="margin:8px 0 4px">Gobos</div><div class="stopbtns">${c.gobos.map((s, i) => `<button data-gobo="${i}" class="${v.gobo === i ? "sel" : ""}">${s.wheel ? `<span class="muted small">${esc(s.wheel.split(" ")[0])}</span> ` : ""}${esc(s.label)}</button>`).join("")}</div>` : ""}
      ${has("prism") ? `<div class="row" style="margin-top:8px"><button data-pr="0" class="${!v.prism ? "sel" : ""}">Prisma aus</button><button data-pr="1" class="${v.prism ? "sel" : ""}">Prisma ein</button></div>` : ""}
    </div>` : ""}
    <div class="card ctl-card"><h4>Funktionstest <span>${p.test ? `<span class="badge acc">${esc(p.test)}</span>` : ""}</span></h4>
      <div class="small muted">Fährt automatisch Dimmer, Farben, Pan/Tilt, Gobos, Zoom/Fokus … der Auswahl durch.</div>
      <div class="row" style="margin-top:8px">${p.test ? '<button class="danger" id="tstOff">Test stoppen</button>' : '<button class="go" id="tstOn">Funktionstest starten</button>'}</div></div>
    ${c.controls.length ? `<div class="card ctl-card"><h4>Steuerbefehle <span><select id="holdSec">${[3, 5, 8].map((x) => `<option ${x === S.holdSec ? "selected" : ""}>${x}</option>`).join("")}</select> s halten</span></h4>
      <div class="small muted" style="margin-bottom:6px">z. B. Lampe an/aus, Reset – Wert wird für die eingestellte Zeit gesendet.</div>
      <div class="stopbtns">${c.controls.map((s, i) => `<button data-ctrl="${i}">${esc(s.label)}</button>`).join("")}</div></div>` : ""}
    ` : ""}
    <div class="card ctl-card"><h4>Looks &amp; Gruppen</h4>
      <div class="row"><input id="lookName" placeholder="Name" class="grow"><button id="lookSave">Look speichern</button><button id="grpSave" ${p.selection.length ? "" : "disabled"}>Gruppe speichern</button></div>
      <div class="list" style="margin-top:6px">${p.looks.map((l) => `<div class="item"><div class="main title">${esc(l)}</div><button data-lr="${esc(l)}">Abrufen</button><button data-ld="${esc(l)}">✕</button></div>`).join("") || '<div class="small muted">Noch keine Looks – z. B. „Fokus Bühne“ oder „Alles weiß“.</div>'}</div>
      ${p.groups.length ? `<div class="small muted" style="margin-top:8px">Eigene Gruppen: ${p.groups.map((g) => `${esc(g.name)} <button data-gd="${esc(g.name)}" style="padding:2px 6px">✕</button>`).join(" ")}</div>` : ""}
    </div>`;

  const runSel = (add = false) => { S.selExpr = $("#selExpr").value; return progCall("select", { expr: S.selExpr, add }); };
  $("#selGo").onclick = () => runSel(false);
  $("#selAdd").onclick = () => runSel(true);
  $("#selExpr").onkeydown = (e) => { if (e.key === "Enter") runSel(false); };
  $$("[data-key]", el).forEach((b) => (b.onclick = () => {
    const k = b.dataset.key, i = $("#selExpr");
    if (k === "alle") { i.value = "alle"; runSel(false); return; }
    i.value = (i.value.trim() + " " + (k === "−" ? "-" : k) + " ").replace(/^\s+/, ""); i.focus();
  }));
  $$("[data-grp]", el).forEach((b) => (b.onclick = () => progCall("select", { group: b.dataset.grp })));
  if ($("#grpSel")) $("#grpSel").onchange = (e) => e.target.value && progCall("select", { group: e.target.value });
  $("#hlBtn").onclick = () => progCall("highlight", { on: !p.highlight });
  $("#stPrev").onclick = () => progCall("step", { delta: -1 });
  $("#stNext").onclick = () => progCall("step", { delta: 1 });
  if ($("#stAll")) $("#stAll").onclick = () => progCall("step", { off: true });
  $("#clrSel").onclick = () => progCall("clear", { selection: true });
  $("#clrAll").onclick = () => progCall("clear", {});
  $$("[data-sl]", el).forEach((r) => (r.oninput = () => {
    const a = r.dataset.sl, x = +r.value / 100;
    $("#slv-" + a).textContent = r.value + "%";
    if (a === "pan" || a === "tilt") { const o = { pan: p.values.pan ?? 0.5, tilt: p.values.tilt ?? 0.5, ...S.ptLocal, [a]: x }; S.ptLocal = o; ctlSet("position", [o.pan, o.tilt]); moveDot(o.pan, o.tilt); }
    else ctlSet(a, x);
  }));
  $$("[data-int]", el).forEach((b) => (b.onclick = () => ctlSet("intensity", +b.dataset.int, true).then(() => renderCtl(true))));
  $$("[data-col]", el).forEach((b) => (b.onclick = () => ctlSet("color", b.dataset.col, true).then(() => renderCtl(true))));
  if ($("#colPick")) $("#colPick").oninput = (e) => ctlSet("color", e.target.value);
  $$("[data-cw]", el).forEach((b) => (b.onclick = () => ctlSet("color_wheel_slot", +b.dataset.cw, true).then(() => renderCtl(true))));
  $$("[data-sh]", el).forEach((b) => (b.onclick = () => ctlSet("shutter", b.dataset.sh, true).then(() => renderCtl(true))));
  if ($("#strobe")) $("#strobe").oninput = (e) => ctlSet("shutter", +e.target.value ? { strobe: +e.target.value / 100 } : "open");
  $$("[data-gobo]", el).forEach((b) => (b.onclick = () => ctlSet("gobo", +b.dataset.gobo, true).then(() => renderCtl(true))));
  $$("[data-pr]", el).forEach((b) => (b.onclick = () => ctlSet("prism", b.dataset.pr === "1" ? true : null, true).then(() => renderCtl(true))));
  if ($("#tstOn")) $("#tstOn").onclick = () => progCall("test", { on: true });
  if ($("#tstOff")) $("#tstOff").onclick = () => progCall("test", { on: false });
  if ($("#holdSec")) $("#holdSec").onchange = (e) => (S.holdSec = +e.target.value);
  $$("[data-ctrl]", el).forEach((b) => (b.onclick = () => {
    const s = c.controls[+b.dataset.ctrl];
    if (!confirm(`„${s.label}“ für ${S.holdSec}s an ${p.single != null ? "die aktuelle Lampe" : p.selection.length + " Lampe(n)"} senden?`)) return;
    progCall("control", { off: s.off, value: Math.round(s.value), seconds: S.holdSec }).then(() => toast(`„${s.label}“ gesendet`));
  }));
  $("#lookSave").onclick = () => progCall("look_save", { name: $("#lookName").value.trim() }).then(() => toast("Look gespeichert"));
  $("#grpSave").onclick = () => progCall("group_save", { name: $("#lookName").value.trim() }).then(() => toast("Gruppe gespeichert"));
  $$("[data-lr]", el).forEach((b) => (b.onclick = () => progCall("look_recall", { name: b.dataset.lr })));
  $$("[data-ld]", el).forEach((b) => (b.onclick = () => confirm(`Look „${b.dataset.ld}“ löschen?`) && progCall("look_delete", { name: b.dataset.ld })));
  $$("[data-gd]", el).forEach((b) => (b.onclick = () => progCall("group_delete", { name: b.dataset.gd })));
  // XY-Pad
  const pad = $("#xyPad");
  S.ptLocal = null;
  const moveDot = (pan, tilt) => { const d = $("#xyDot"); if (d) { d.style.left = pan * 100 + "%"; d.style.top = (1 - tilt) * 100 + "%"; } if ($("#ptVal")) $("#ptVal").textContent = `Pan ${Math.round(pan * 100)}% · Tilt ${Math.round(tilt * 100)}%`; };
  if (pad) {
    moveDot(v.pan ?? 0.5, v.tilt ?? 0.5);
    const at = (e) => { const r = pad.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height))]; };
    pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); S.dragXY = true; const [x, y] = at(e); moveDot(x, y); S.ptLocal = { pan: x, tilt: y }; ctlSet("position", [x, y]); };
    pad.onpointermove = (e) => { if (!S.dragXY) return; const [x, y] = at(e); moveDot(x, y); S.ptLocal = { pan: x, tilt: y }; ctlSet("position", [x, y]); };
    pad.onpointerup = pad.onpointercancel = () => { S.dragXY = false; };
    $("#ptHome").onclick = () => { moveDot(0.5, 0.5); ctlSet("position", [0.5, 0.5], true); };
  }
}
function ctlUpdateValues() {
  const v = (S.prog && S.prog.values) || {};
  $$("[data-sl]").forEach((r) => {
    if (document.activeElement === r) return;
    const x = v[r.dataset.sl]; if (x == null) return;
    r.value = Math.round(x * 100); const l = $("#slv-" + r.dataset.sl); if (l) l.textContent = Math.round(x * 100) + "%";
  });
}

// ------------------------------------------------------------------ Fixture-Profile (im Patch-Tab)
async function renderProfiles() {
  const box = $("#profBox");
  if (!box) return;
  const r = await api("/api/profiles/models");
  if (!r.models) return;
  const st = r.stats;
  box.innerHTML = `<div class="small muted" style="margin-bottom:6px">Bibliothek: ${st.count} Profile von ${st.manufacturers} Herstellern (${Object.entries(st.by_source).map(([k, n]) => `${k} ${n}`).join(", ")})</div>
    <div class="card list">${r.models.map((m) => `<div class="item clickable" data-prof="${esc(m.model)}">
      <div class="main"><div class="title">${esc(m.model || "(ohne Typ)")} <span class="muted small">×${m.count}</span></div>
      <div class="small muted">${m.active ? `${esc(m.active.model)} · ${esc(m.active.mode)}` : "kein Profil – nur Dimmer"}</div></div>
      ${m.active ? `<span class="badge ${m.active.source === "RDM" ? "warn" : "ok"}">${esc(m.active.source)}</span>` : '<span class="badge err">fehlt</span>'}</div>`).join("") || '<div class="muted">Patch ist leer.</div>'}</div>`;
  $$("[data-prof]", box).forEach((it) => (it.onclick = () => openProfileSheet(it.dataset.prof)));
}
async function openProfileSheet(model) {
  openSheet(`<h3>Profil für „${esc(model)}“</h3><div><span class="spinner"></span> suche passende Profile …</div>`);
  const r = await api("/api/profiles/suggest", { model });
  const info = r.info || {};
  let chosen = info.assigned ? info.assigned.profile : (r.suggestions[0] && r.suggestions[0].score >= 90 ? r.suggestions[0].id : null);
  let modesMap = { ...((info.assigned && info.assigned.modes) || {}) };
  const draw = async (results) => {
    let prev = null;
    const list = results || r.suggestions;
    const sg = list.find((x) => x.id === chosen) || r.suggestions.find((x) => x.id === chosen);
    const pm0 = (info.modes || [""])[0];
    const autoMode = (info.assigned && info.assigned.profile === chosen && info.assigned.modes[pm0]) || (sg && sg.mode) || "";
    if (chosen) prev = await api("/api/profiles/get?id=" + encodeURIComponent(chosen) + "&mode=" + encodeURIComponent(modesMap[pm0] || autoMode));
    $("#sheetBody").innerHTML = `<h3>Profil für „${esc(model)}“</h3>
      <div class="small muted">${info.count} Lampe(n) · Mode im Patch: ${(info.modes || []).map((x) => `„${esc(x || "–")}“`).join(", ")}${info.rdm_model ? ` · RDM meldet: ${esc(info.rdm_manufacturer)} ${esc(info.rdm_model)} (${info.footprint} ch)` : ""}</div>
      <div class="row" style="margin:10px 0"><input id="pfQ" class="grow" placeholder="Bibliothek durchsuchen, z. B. robe spot"><button id="pfSearch">Suchen</button></div>
      <div class="small muted">${results ? "Suchergebnisse" : "Vorschläge"}</div>
      <div class="card list" style="max-height:240px;overflow:auto">${list.map((x) => `<div class="item clickable" data-pid="${esc(x.id)}" style="${x.id === chosen ? "background:#1d2530" : ""}">
        <div class="main"><div class="title">${esc(x.manufacturer)} ${esc(x.model)}</div><div class="small muted">${x.modes.map((m) => esc(m.name) + " (" + m.fp + ")").join(" · ")}</div></div>
        <span class="badge ${x.source === "GDTF" ? "acc" : "ok"}">${esc(x.source)}</span>${x.score != null ? `<span class="small muted">${x.score}</span>` : ""}</div>`).join("") || '<div class="muted">Nichts gefunden.</div>'}</div>
      <div class="row small" style="margin:8px 0"><span class="muted">Nicht dabei?</span>
        <label class="btn" style="cursor:pointer">GDTF/OFL-Datei hochladen<input type="file" id="pfUp" accept=".gdtf,.json" class="hidden"></label></div>
      ${prev && prev.id ? `<h2>${esc(prev.manufacturer)} ${esc(prev.model)}</h2>
        ${(info.modes || [""]).map((pm) => `<label class="field" style="margin-bottom:6px">Patch-Mode „${esc(pm || "–")}“ →
          <select data-pm="${esc(pm)}"><option value="">automatisch${pm === pm0 && autoMode ? " (" + esc(autoMode) + ")" : ""}</option>${prev.modes.map((m) => `<option value="${esc(m.name)}" ${modesMap[pm] === m.name ? "selected" : ""}>${esc(m.name)} (${m.fp} ch)</option>`).join("")}</select></label>`).join("")}
        <details><summary class="small muted">Kanalbelegung ${esc(prev.mode)} (${prev.channels.length} ch)</summary>
          <table>${prev.channels.map((c, i) => `<tr><td>${i + 1}</td><td>${c ? esc(c.n) : "–"}</td><td class="muted">${c ? esc(c.a) : ""}</td></tr>`).join("")}</table></details>
        <div class="row" style="margin-top:12px"><button class="primary big" id="pfSave">Zuordnen</button>${info.assigned ? '<button class="danger" id="pfDel">Entfernen</button>' : ""}</div>` :
        `${info.assigned ? '<button class="danger" id="pfDel">Zuordnung entfernen</button>' : '<div class="small muted">Profil antippen, um es auszuwählen.</div>'}`}`;
    $("#pfSearch").onclick = async () => { const q = $("#pfQ").value; const s = await api("/api/profiles/search?q=" + encodeURIComponent(q)); draw(s.results || []); };
    $("#pfQ").onkeydown = (e) => { if (e.key === "Enter") $("#pfSearch").click(); };
    $$("[data-pid]").forEach((it) => (it.onclick = () => { chosen = it.dataset.pid; modesMap = {}; draw(results); }));
    $$("[data-pm]").forEach((sel) => (sel.onchange = () => { modesMap[sel.dataset.pm] = sel.value; draw(results); }));
    $("#pfUp").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const buf = new Uint8Array(await f.arrayBuffer()); let bin = ""; for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
      const u = await api("/api/profiles/upload", { name: f.name, data: btoa(bin) });
      if (u.ok) { toast(`${u.profile.manufacturer} ${u.profile.model} geladen`); chosen = u.profile.id; modesMap = {}; draw([{ ...u.profile, score: null }]); }
    };
    if ($("#pfSave")) $("#pfSave").onclick = async () => {
      const a = await api("/api/profiles/assign", { model, profile: chosen, modes: modesMap });
      if (a.ok) { toast("Profil zugeordnet"); closeSheet(); renderProfiles(); }
    };
    if ($("#pfDel")) $("#pfDel").onclick = async () => { await api("/api/profiles/assign", { model, profile: null }); toast("Zuordnung entfernt"); closeSheet(); renderProfiles(); };
  };
  draw(null);
}

// ------------------------------------------------------------------ Aufbau-Check (Messe)
const ST = {
  ok: ["OK", "#3ccf7a"], visual_ok: ["Sicht OK", "#2a9d5c"], unknown: ["Sichtprüfung", "#7b8594"], missing: ["fehlt", "#ff5a5a"],
  address: ["Adresse", "#f2b33d"], mode: ["Mode", "#f2b33d"], conflict: ["doppelt", "#ff6bd6"], fail: ["Fehler", "#ff5a5a"],
};
let checkT = 0;
function refreshCheckSoon() { clearTimeout(checkT); checkT = setTimeout(loadCheck, 700); }
async function loadCheck() {
  const r = await api("/api/check");
  if (r.fixtures) { S.check = r; if (S.tab === "rig") renderCheck(); }
}
const uPlan = (u) => u - ((S.check && S.check.plan && S.check.plan.universe_offset) || 0);
const fxLabel = (f) => `${f.fid != null ? "FID " + f.fid : f.name}`;
async function lightUp(ids, label) {
  if (!S.status.output_on) { await api("/api/output", { on: true }); toast("Ausgabe eingeschaltet"); }
  await api("/api/prog/select", { ids });
  const r = await api("/api/prog/highlight", { on: true });
  if (r.selection) S.prog = r;
  S.lit = label; renderCheck();
}
async function lightOff() { await api("/api/prog/highlight", { on: false }); await api("/api/prog/select", { ids: [] }); S.lit = null; renderCheck(); }
function renderCheck() {
  const box = $("#checkBox");
  if (!box) return;
  const c = S.check;
  if (!c) { box.innerHTML = '<div class="card"><span class="spinner"></span> lade Check …</div>'; loadCheck(); return; }
  if (!c.total) { box.innerHTML = '<div class="card muted">Noch kein Plan geladen – im Tab „Patch“ eine CSV oder MVR importieren.</div>'; return; }
  const n = (k) => c.summary[k] || 0;
  const seg = Object.keys(ST).filter((k) => n(k)).map((k) => `<i style="flex:${n(k)};background:${ST[k][1]}" title="${ST[k][0]} ${n(k)}"></i>`).join("");
  const probs = c.fixtures.filter((f) => ["missing", "address", "mode", "conflict", "fail"].includes(f.status));
  const diag = c.diagnosis.filter((d) => d.level !== "ok" && d.kind !== "layer");
  const vis = {};
  c.fixtures.filter((f) => f.status === "unknown" || f.status === "visual_ok").forEach((f) => { const k = f.power || "ohne Stromkreis"; (vis[k] ||= []).push(f); });
  const hasPlan = c.fixtures.some((f) => f.x != null && f.y != null);
  box.innerHTML = `
    <div class="card">
      <div class="row spread"><b style="font-size:18px">${n("ok") + n("visual_ok")} / ${c.total} OK</b>
        <span class="row"><button class="primary" id="ckScan">${c.busy ? '<span class="spinner"></span> sucht …' : "Prüfen (RDM)"}</button><button id="ckReload">↻</button></span></div>
      <div class="ckbar">${seg}</div>
      <div class="small" style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px 12px">${Object.keys(ST).filter((k) => n(k)).map((k) => `<span><i class="dotc" style="background:${ST[k][1]}"></i>${ST[k][0]} ${n(k)}</span>`).join("")}</div>
      ${S.lit ? `<div class="row" style="margin-top:8px"><span class="badge acc">leuchtet: ${esc(S.lit)}</span><button id="ckOff">Anleuchten aus</button></div>` : ""}
    </div>
    ${diag.length ? `<h2>Diagnose</h2>${diag.map((d) => `<div class="issue ${d.level === "error" ? "error" : "warn"}"><div class="row spread"><div class="grow">
        <b>${esc(d.label)} ${esc(d.kind === "universe" ? d.key + " (Plan " + uPlan(+d.key) + ")" : d.key)}</b> – ${esc(d.msg)}${d.missing_fids.length ? `<div class="small muted">fehlt: FID ${d.missing_fids.join(", ")}</div>` : ""}</div>
        <button data-lit="${d.ids.join(",")}" data-lbl="${esc(d.label + " " + d.key)}">Anleuchten</button></div></div>`).join("")}` : ""}
    ${hasPlan ? `<h2>Plan <span class="muted">tippen = Details</span></h2>
      <div class="row small" style="margin-bottom:6px"><button id="zIn">＋</button><button id="zOut">－</button>
        <select id="ckFilter"><option value="">alle Lampen</option><option value="prob" ${S.ckFilter === "prob" ? "selected" : ""}>nur Probleme</option>
          ${[...new Set(c.fixtures.map((f) => f.power).filter(Boolean))].sort().map((p) => `<option value="p:${esc(p)}" ${S.ckFilter === "p:" + p ? "selected" : ""}>Strom ${esc(p)}</option>`).join("")}</select></div>
      <div class="planwrap"><div id="plan" style="width:${100 * (S.zoom || 1)}%"></div></div>` : ""}
    ${probs.length ? `<h2>Probleme (${probs.length})</h2><div class="card list">${probs.map((f) => `<div class="item clickable" data-ck="${f.id}">
        <i class="dotc big" style="background:${ST[f.status][1]}"></i><div class="main"><div class="title">${esc(fxLabel(f))} · ${esc(f.model)}</div>
        <div class="small muted">${esc(f.msg)}</div></div><div class="addr">${uPlan(f.universe)}.${f.address}</div></div>`).join("")}</div>` : ""}
    ${Object.keys(vis).length ? `<h2>Sichtprüfung je Stromkreis</h2><div class="small muted" style="margin-bottom:6px">Für Lampen ohne RDM: Stromkreis anleuchten, hinschauen, abhaken. Einzelne Ausfälle im Plan antippen.</div>
      <div class="card list">${Object.entries(vis).sort().map(([p, l]) => { const done = l.filter((f) => f.status === "visual_ok").length; return `<div class="item">
        <div class="main"><div class="title">${esc(p)}</div><div class="small muted">${l.length} Lampen · ${[...new Set(l.map((f) => f.model))].map(esc).join(", ")} · FID ${l.map((f) => f.fid).join(", ")}</div></div>
        ${done === l.length ? '<span class="badge ok">✔</span>' : `<span class="small muted">${done}/${l.length}</span>`}
        <button data-lit="${l.map((f) => f.id).join(",")}" data-lbl="${esc("Strom " + p)}">Anleuchten</button><button data-allok="${l.map((f) => f.id).join(",")}">alle OK</button></div>`; }).join("")}</div>` : ""}
    ${c.unplanned.length ? `<h2>Im Rig, aber nicht im Plan (${c.unplanned.length})</h2><div class="card list">${c.unplanned.map((d) => `<div class="item"><div class="main"><div class="title">${esc(d.model)}</div><div class="small muted mono">${d.uid}</div></div>
        <div class="addr">${uPlan(d.universe)}.${d.address}</div><button data-loc="${d.uid}">Locate</button></div>`).join("")}</div>` : ""}`;
  $("#ckScan").onclick = async () => { await startDiscovery({}); setTimeout(loadCheck, 1500); };
  $("#ckReload").onclick = loadCheck;
  if ($("#ckOff")) $("#ckOff").onclick = lightOff;
  $$("[data-lit]", box).forEach((b) => (b.onclick = () => lightUp(b.dataset.lit.split(",").map(Number), b.dataset.lbl)));
  $$("[data-allok]", box).forEach((b) => (b.onclick = async () => { for (const id of b.dataset.allok.split(",")) await api("/api/check/mark", { id: +id, check: "ok" }); loadCheck(); }));
  $$("[data-ck]", box).forEach((it) => (it.onclick = () => openCheckFixture(+it.dataset.ck)));
  $$("[data-loc]", box).forEach((b) => (b.onclick = () => api("/api/rdm/identify", { uid: b.dataset.loc, on: true }).then(() => toast("Locate an"))));
  if (hasPlan) {
    $("#zIn").onclick = () => { S.zoom = Math.min(4, (S.zoom || 1) * 1.5); renderCheck(); };
    $("#zOut").onclick = () => { S.zoom = Math.max(1, (S.zoom || 1) / 1.5); renderCheck(); };
    $("#ckFilter").onchange = (e) => { S.ckFilter = e.target.value; drawPlan(); };
    drawPlan();
  }
}
function drawPlan() {
  const el = $("#plan"), c = S.check;
  if (!el || !c) return;
  const pts = c.fixtures.filter((f) => f.x != null && f.y != null);
  const xs = pts.map((f) => f.x), ys = pts.map((f) => f.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const W = Math.max(1, maxX - minX), H = Math.max(1, maxY - minY), pad = Math.max(W, H) * 0.04, r = Math.max(W, H) / 85;
  const flt = S.ckFilter || "";
  const on = (f) => !flt || (flt === "prob" ? !["ok", "visual_ok", "unknown"].includes(f.status) : f.power === flt.slice(2));
  el.innerHTML = `<svg viewBox="${minX - pad} ${-maxY - pad} ${W + 2 * pad} ${H + 2 * pad}" style="width:100%;display:block">
    ${pts.map((f) => { const col = ST[f.status][1], o = on(f) ? 1 : 0.15;
      return `<g data-pf="${f.id}" style="cursor:pointer" opacity="${o}"><circle cx="${f.x}" cy="${-f.y}" r="${r}" fill="${col}" stroke="${f.status === "visual_ok" ? "#fff" : "#0008"}" stroke-width="${r / 5}"/>
        <text x="${f.x}" y="${-f.y + r * 0.38}" font-size="${r * 1.05}" text-anchor="middle" fill="#000" font-weight="700" font-family="system-ui">${f.fid ?? ""}</text>
        <rect x="${f.x - r * 1.6}" y="${-f.y - r * 1.6}" width="${r * 3.2}" height="${r * 3.2}" fill="transparent"/></g>`; }).join("")}</svg>`;
  $$("[data-pf]", el).forEach((g) => (g.onclick = () => openCheckFixture(+g.dataset.pf)));
}
function openCheckFixture(id) {
  const f = S.check.fixtures.find((x) => x.id === id);
  if (!f) return;
  const st = ST[f.status];
  openSheet(`<h3>${esc(fxLabel(f))} · ${esc(f.name)}</h3>
    <div class="muted small">${esc(f.model)}</div>
    <table style="margin:10px 0"><tr><th>Plan</th><td class="addr">${uPlan(f.universe)}.${f.address}</td><th>Status</th><td><span class="badge" style="color:${st[1]};border-color:${st[1]}">${st[0]}</span></td></tr>
      <tr><th>Strom</th><td>${esc(f.power || "–")}</td><th>Linie</th><td>${esc(f.line || "–")}</td></tr>
      ${f.uid ? `<tr><th>Lampe</th><td colspan="3" class="small"><span class="mono">${esc(f.uid)}</span> · ${esc(f.dev_model || "")} · steht auf ${f.dev_universe != null ? uPlan(f.dev_universe) + "." + f.dev_address : "?"} · ${esc(f.dev_mode || "")}</td></tr>` : ""}</table>
    ${f.msg ? `<div class="issue ${["missing", "fail", "conflict"].includes(f.status) ? "error" : f.status === "ok" ? "info" : "warn"}">${esc(f.msg)}${f.warn_model ? "<br>" + esc(f.warn_model) : ""}</div>` : ""}
    <div class="row" style="margin:10px 0">
      <button class="primary" id="cfLit">Anleuchten</button>
      ${f.uid ? '<button id="cfLoc">Locate (RDM)</button>' : ""}
      ${f.fix ? `<button class="go" id="cfFix">Auf Plan setzen (${f.fix.mode ? "Mode + " : ""}Adresse ${f.fix.address})</button>` : ""}
    </div>
    ${f.suggest && f.suggest.length ? `<h2>Welche Lampe ist ${esc(fxLabel(f))}?</h2><div class="small muted" style="margin-bottom:6px">Locate drücken, Lampe suchen – die richtige hier zuordnen. Sie bekommt dann Adresse ${f.address}.</div>
      <div class="card list">${f.suggest.map((s) => `<div class="item"><div class="main"><div class="title">${esc(s.model)} ${s.conflict ? '<span class="badge warn">doppelt</span>' : ""}</div>
        <div class="small muted mono">${esc(s.uid)} · steht auf ${s.address}</div></div><button data-sloc="${s.uid}">Locate</button><button class="go" data-sfix="${s.uid}">ist ${esc(fxLabel(f))}</button></div>`).join("")}</div>` : ""}
    ${f.status === "conflict" && f.devices ? `<h2>Lampen auf ${uPlan(f.universe)}.${f.address}</h2><div class="card list">${f.devices.map((d) => `<div class="item"><div class="main"><div class="title">${esc(d.model)}</div><div class="small muted mono">${esc(d.uid)}</div></div>
        <button data-sloc="${d.uid}">Locate</button><button class="go" data-sfix="${d.uid}">ist ${esc(fxLabel(f))}</button>
        ${(f.lost || []).map((l) => `<button data-lostfix="${d.uid}|${l.id}">ist FID ${l.fid}</button>`).join("")}</div>`).join("")}</div>` : ""}
    <h2>Sichtprüfung</h2>
    <div class="row"><button class="go" id="cfOk">✔ leuchtet richtig</button><button class="danger" id="cfFail">✖ Fehler</button>${f.status === "visual_ok" || f.status === "fail" ? '<button id="cfClr">zurücksetzen</button>' : ""}</div>`);
  $("#cfLit").onclick = () => lightUp([f.id], fxLabel(f));
  if ($("#cfLoc")) $("#cfLoc").onclick = () => api("/api/check/locate", { id: f.id, on: true }).then((r) => r.ok && toast("Locate an"));
  const doFix = async (uid, fid = f.id) => {
    const r = await api("/api/check/fix", { id: fid, uid, label: true });
    if (r.ok) { toast("Geschrieben: " + r.steps.join(", ")); closeSheet(); setTimeout(loadCheck, 400); }
  };
  if ($("#cfFix")) $("#cfFix").onclick = () => doFix(f.fix.uid);
  $$("[data-sloc]").forEach((b) => (b.onclick = () => api("/api/rdm/identify", { uid: b.dataset.sloc, on: true }).then((r) => r.ok && toast("Locate an – Lampe blinkt"))));
  $$("[data-sfix]").forEach((b) => (b.onclick = () => doFix(b.dataset.sfix)));
  $$("[data-lostfix]").forEach((b) => (b.onclick = () => { const [uid, fid] = b.dataset.lostfix.split("|"); doFix(uid, +fid); }));
  const mark = async (check, note = "") => { await api("/api/check/mark", { id: f.id, check, note }); closeSheet(); loadCheck(); };
  $("#cfOk").onclick = () => mark("ok");
  $("#cfFail").onclick = () => { const n = prompt("Was ist falsch? (z. B. „kein Strom“, „falsche Farbe“)", "kein Licht"); if (n !== null) mark("fail", n); };
  if ($("#cfClr")) $("#cfClr").onclick = () => mark(null);
}

// ------------------------------------------------------------------ Patch
function renderPatch() {
  const el = $("#tab-patch");
  const fx = [...S.patch.fixtures].sort((a, b) => a.universe - b.universe || a.address - b.address);
  const v = S.validation;
  const unis = [...new Set(fx.map((f) => f.universe))];
  el.innerHTML = `
    <div class="row">
      <button class="primary" id="ptCheck">Abgleich mit Rig</button>
      <button id="ptAdd">+ Fixture</button>
      <button id="ptImport">CSV/MVR import</button>
      <a class="btn" href="/api/patch/export.csv" download="patch.csv">CSV export</a>
      <button id="ptFromRdm">Aus RDM</button>
      <button class="danger" id="ptClear">Leeren</button>
      <input type="file" id="ptFile" accept=".csv,.txt,.mvr,text/csv" class="hidden">
    </div>
    <div class="row small muted" style="margin-top:6px">
      <label><input type="checkbox" id="ptOne" ${S.ptOne !== false ? "checked" : ""}> Universen in der Datei zählen ab 1 (Plan-U1 = Art-Net 0)</label>
      <label><input type="checkbox" id="ptAppend"> anhängen statt ersetzen</label>
    </div>
    ${v ? `<h2>Abgleich</h2><div class="card">
      <div class="row spread"><span>
        <span class="badge err">${v.summary.error} Fehler</span> <span class="badge warn">${v.summary.warn} Warnungen</span> <span class="badge acc">${v.summary.info} Info</span></span>
        <span class="row">${v.issues.some((x) => x.fix && x.fix.action === "link") ? '<button id="ptLinkAll">Alle verknüpfen</button>' : ""}
        ${v.fixable ? `<button class="go" id="ptFixAll">${v.fixable} Korrektur(en) per RDM schreiben</button>` : ""}</span></div>
      <div style="margin-top:10px">${v.issues.length ? v.issues.map((x, n) => `<div class="issue ${x.level}">
        <div class="row spread"><div class="grow">${x.fixture ? `<b>${esc(x.fixture)}</b> – ` : ""}${esc(x.msg)}</div>
        ${x.fix ? `<button data-fix="${n}">${x.fix.action === "set_address" ? "Adresse → " + x.fix.address : x.fix.action === "set_personality" ? "Modus → " + x.fix.personality : x.fix.action === "set_mode" ? "Modus → " + esc(x.fix.mode) : "Verknüpfen"}</button>` : ""}
        ${x.uid && devByUid(x.uid) ? `<button data-iduid="${x.uid}">Identify</button>` : ""}</div></div>`).join("") : '<div class="ok">Alles passt – Patch und Rig stimmen überein.</div>'}</div>
    </div>` : ""}
    <h2>Fixture-Profile</h2><div id="profBox"><span class="spinner"></span></div>
    <h2>Fixtures (${fx.length})</h2>
    ${unis.map((u) => `<div class="small muted" style="margin:8px 0 4px">Universum ${u}</div><div class="card list">${fx.filter((f) => f.universe === u).map((f) => {
      const d = f.uid ? devByUid(f.uid) : null;
      return `<div class="item clickable" data-edit="${f.id}">
        <div class="main"><div class="title">${f.fid != null ? `<span class="badge acc">FID ${f.fid}</span> ` : ""}${esc(f.name)}</div>
          <div class="small muted">${esc(f.model)}${f.mode ? " · Mode „" + esc(f.mode) + "“" : ""}${f.power ? " · ⚡ " + esc(f.power) : ""}${f.notes ? " · " + esc(f.notes) : ""}</div>
          <div>${f.uid ? (d ? (d.missing ? '<span class="badge err">RDM fehlt</span>' : '<span class="badge ok">RDM</span>') : '<span class="badge warn">UID unbekannt</span>') : ""}
          ${f.check === "ok" ? '<span class="badge ok">✔ geprüft</span>' : f.check === "fail" ? `<span class="badge err">✖ ${esc(f.check_note || "Fehler")}</span>` : ""}</div></div>
        <div style="text-align:right"><div class="addr">${ua(f.universe, f.address)}</div><div class="small muted">bis ${f.address + f.footprint - 1} · ${f.footprint} ch</div></div>
      </div>`;
    }).join("")}</div>`).join("") || '<div class="card muted">Patch ist leer. MVR (mit GDTF) oder CSV importieren – CSV z. B. mit Spalten <span class="mono">FID;Lampe;Mode;Adresse;Strom;X;Y</span>, Adresse gern als „1.101“ (Universum.Adresse). Excel: „Speichern unter → CSV“., Fixtures anlegen oder „Aus RDM“ übernehmen.</div>'}`;

  renderProfiles();
  $("#ptCheck").onclick = async () => { S.validation = await api("/api/patch/validate"); renderPatch(); };
  $("#ptAdd").onclick = () => editFixture(null);
  $("#ptImport").onclick = () => $("#ptFile").click();
  $("#ptFile").onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    S.ptOne = $("#ptOne").checked;
    if (/\.mvr$/i.test(file.name)) {
      toast("MVR wird gelesen …");
      const buf = new Uint8Array(await file.arrayBuffer()); let bin = ""; for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
      const r = await api("/api/patch/import_mvr", { name: file.name, data: btoa(bin), universe_offset: S.ptOne ? -1 : 0, replace: !$("#ptAppend").checked });
      if (r.ok) toast(`${r.count} Lampen, ${r.gdtf} GDTF-Profile importiert${r.with_fid < r.count ? ` (${r.count - r.with_fid} ohne FID)` : ""}${r.errors.length ? " · " + r.errors.length + " Hinweise" : ""}`);
      e.target.value = ""; return;
    }
    const text = await file.text();
    const r = await api("/api/patch/import", { csv: text, universe_offset: $("#ptOne").checked ? -1 : 0, replace: !$("#ptAppend").checked });
    if (r.ok) toast(`${r.count} Fixtures importiert`);
  };
  $("#ptFromRdm").onclick = async () => { const r = await api("/api/patch/from_rdm", {}); if (r.ok) toast(`${r.count} Gerät(e) übernommen`); };
  $("#ptClear").onclick = async () => { if (confirm("Ganzen Patch löschen?")) { S.patch = await api("/api/patch", { fixtures: [], model_presets: S.patch.model_presets }); S.validation = null; renderPatch(); } };
  $$("[data-edit]", el).forEach((it) => (it.onclick = () => editFixture(+it.dataset.edit)));
  $$("[data-iduid]", el).forEach((b) => (b.onclick = () => api("/api/rdm/identify", { uid: b.dataset.iduid, on: !devByUid(b.dataset.iduid).identify })));
  const apply = async (fixes, label) => {
    const r = await api("/api/patch/apply", { fixes });
    if (r.results) {
      const bad = r.results.filter((x) => !x.ok);
      toast(bad.length ? `${bad.length} von ${r.results.length} fehlgeschlagen` : label, !!bad.length);
      S.validation = r.validation; renderPatch();
    }
  };
  $$("[data-fix]", el).forEach((b) => (b.onclick = () => apply([v.issues[+b.dataset.fix].fix], "Erledigt")));
  const fa = $("#ptFixAll");
  if (fa) fa.onclick = () => {
    const prio = { set_personality: 0, set_mode: 0, set_address: 1 };
    const fixes = v.issues.filter((x) => x.fix && x.fix.action !== "link").map((x) => x.fix).sort((a, b) => prio[a.action] - prio[b.action]);
    if (confirm(`${fixes.length} Änderung(en) per RDM an die Geräte schreiben?\n\n` + fixes.map((f) => `${f.uid}: ${f.action === "set_address" ? "Adresse " + f.address : "Modus " + (f.personality ?? f.mode)}`).join("\n")))
      apply(fixes, "Korrekturen geschrieben");
  };
  const la = $("#ptLinkAll");
  if (la) la.onclick = () => apply(v.issues.filter((x) => x.fix && x.fix.action === "link").map((x) => x.fix), "Verknüpft");
}

function editFixture(id) {
  const f = id ? S.patch.fixtures.find((x) => x.id === id) : { fid: null, name: "", universe: S.dmxUni, address: 1, footprint: 1, model: "", mode: null, uid: null, notes: "", preset: {} };
  const devs = S.devices.filter((d) => !d.missing);
  openSheet(`<h3>${id ? "Fixture bearbeiten" : "Neues Fixture"}</h3>
    <div class="grid2" style="margin-top:10px">
      <label class="field">Fixture-Nr. (FID)<input type="number" id="fFid" min="0" value="${f.fid ?? ""}"></label>
      <label class="field">Name<input id="fName" value="${esc(f.name)}"></label>
      <label class="field">Universum<input type="number" id="fUni" min="0" value="${f.universe}"></label>
      <label class="field">Adresse<input type="number" id="fAddr" min="1" max="512" value="${f.address}"></label>
      <label class="field">Kanäle<input type="number" id="fFp" min="1" max="512" value="${f.footprint}"></label>
      <label class="field">Mode (Nr., Name oder „16ch“)<input id="fMode" value="${esc(f.mode ?? "")}" placeholder="z. B. 2 · Extended · 16ch"></label>
      <label class="field" style="grid-column:1/-1">Modell<input id="fModel" value="${esc(f.model)}" list="models"><datalist id="models">${[...new Set([...S.devices.map((d) => d.model), ...S.patch.fixtures.map((x) => x.model)])].filter(Boolean).map((m) => `<option value="${esc(m)}">`).join("")}</datalist></label>
      <label class="field" style="grid-column:1/-1">RDM-Gerät (UID)<select id="fUid"><option value="">— keins —</option>
        ${devs.map((d) => `<option value="${d.uid}" ${d.uid === f.uid ? "selected" : ""}>${esc(devName(d))} · ${ua(d.universe, d.info?.start_address)} · ${d.uid}</option>`).join("")}
        ${f.uid && !devs.some((d) => d.uid === f.uid) ? `<option value="${esc(f.uid)}" selected>${esc(f.uid)} (nicht gefunden)</option>` : ""}</select></label>
      <label class="field" style="grid-column:1/-1">Testwerte nur für dieses Fixture (sonst gilt Modell-Preset)<input id="fPreset" class="mono" placeholder="${esc(presetText(S.patch.model_presets[f.model]) || "z. B. 1=255, 12=255")}" value="${esc(presetText(f.preset))}"></label>
      <label class="field" style="grid-column:1/-1">Notiz / Position<input id="fNotes" value="${esc(f.notes)}"></label>
    </div>
    <div class="row" style="margin-top:14px">
      <button class="primary" id="fSave">Speichern</button>
      ${f.uid ? '<button id="fId">Identify</button><button id="fWrite">Adresse/Modus per RDM schreiben</button>' : ""}
      ${id ? '<button class="danger" id="fDel" style="margin-left:auto">Löschen</button>' : ""}
    </div>`);
  const collect = () => ({ ...f, name: $("#fName").value, universe: +$("#fUni").value, address: +$("#fAddr").value, footprint: +$("#fFp").value,
    mode: $("#fMode").value.trim() || null, fid: $("#fFid").value === "" ? null : +$("#fFid").value, model: $("#fModel").value, uid: $("#fUid").value || null, notes: $("#fNotes").value, preset: parsePreset($("#fPreset").value) });
  $("#fUid").onchange = () => {
    const d = devByUid($("#fUid").value);
    if (d && d.info) {
      if (!$("#fModel").value) $("#fModel").value = d.model;
      if (!$("#fName").value) $("#fName").value = devName(d);
      $("#fFp").value = d.info.footprint;
    }
  };
  const save = async () => {
    const nf = collect();
    const list = id ? S.patch.fixtures.map((x) => (x.id === id ? nf : x)) : [...S.patch.fixtures, nf];
    S.patch = await api("/api/patch", { fixtures: list, model_presets: S.patch.model_presets });
    return S.patch;
  };
  $("#fSave").onclick = async () => { await save(); closeSheet(); renderPatch(); };
  if ($("#fId")) $("#fId").onclick = () => api("/api/rdm/identify", { uid: f.uid, on: !(devByUid(f.uid) || {}).identify });
  if ($("#fWrite")) $("#fWrite").onclick = async () => {
    const nf = collect(); await save();
    const fixes = [];
    if (nf.mode) fixes.push({ action: "set_mode", uid: nf.uid, mode: nf.mode });
    fixes.push({ action: "set_address", uid: nf.uid, address: nf.address });
    const r = await api("/api/patch/apply", { fixes });
    if (r.results) { const bad = r.results.filter((x) => !x.ok); toast(bad.length ? "Fehler: " + bad.map((b) => b.error).join(", ") : "Ins Gerät geschrieben", !!bad.length); S.validation = r.validation; }
  };
  if ($("#fDel")) $("#fDel").onclick = async () => {
    if (!confirm("Fixture löschen?")) return;
    S.patch = await api("/api/patch", { fixtures: S.patch.fixtures.filter((x) => x.id !== id), model_presets: S.patch.model_presets });
    closeSheet(); renderPatch();
  };
}

// ------------------------------------------------------------------ Rig-Test
function walkList() {
  const byFid = hasFids();
  return [...S.patch.fixtures].filter((f) => S.walkUni === "all" || f.universe === +S.walkUni)
    .sort((a, b) => byFid ? ((a.fid ?? 1e9) - (b.fid ?? 1e9) || a.universe - b.universe || a.address - b.address)
      : a.universe - b.universe || a.address - b.address);
}
const COLORS = [["#ffffff", "Weiß"], ["#ff0000", "Rot"], ["#00ff00", "Grün"], ["#0000ff", "Blau"], ["#ffaa00", "Amber"], ["#ff00ff", "Magenta"], ["#00ffff", "Cyan"]];
function updateChNow() {
  const el = $("#chNow"); const fx = S.status.effect;
  if (!el) return;
  el.innerHTML = fx && fx.title === "FID-Chaser" && fx.fixture ? `<div class="walk-now" style="padding:10px">
    <div class="muted small">${fx.index + 1} / ${fx.count}</div><div class="nm">FID ${esc(fx.fixture.fid)}</div>
    <div>${esc(fx.fixture.name)} · <span class="addr">${ua(fx.fixture.universe, fx.fixture.address)}</span></div></div>` : "";
}
function renderRig() {
  if (!S._ckLoaded) { S._ckLoaded = true; loadCheck(); }
  const el = $("#tab-rig");
  const fx = S.status.effect && S.status.effect.kind === "walk" ? S.status.effect : null;
  const list = walkList();
  const cur = fx && fx.fixture ? S.patch.fixtures.find((f) => f.id === fx.fixture.id) || fx.fixture : null;
  const d = cur && cur.uid ? devByUid(cur.uid) : null;
  const done = list.filter((f) => f.check).length;
  const unis = [...new Set(S.patch.fixtures.map((f) => f.universe))].sort((a, b) => a - b);
  const fids = S.patch.fixtures.map((f) => f.fid).filter((x) => x != null).sort((a, b) => a - b);
  const chaserOn = fx && fx.title === "FID-Chaser";
  el.innerHTML = `<div id="checkBox"></div>
    <h2>FID-Chaser – Adressierung &amp; Verkabelung prüfen</h2>
    <div class="card">
      <div class="grid2">
        <label class="field">von FID<input type="number" id="chFrom" inputmode="numeric" value="${esc(S.chFrom || fids[0] || "")}"></label>
        <label class="field">bis FID<input type="number" id="chTo" inputmode="numeric" value="${esc(S.chTo || fids[fids.length - 1] || "")}"></label>
      </div>
      <div class="row colors" style="margin-top:10px">${COLORS.map(([c, n]) => `<button data-col="${c}" title="${n}" style="background:${c}" class="${S.chColor === c ? "sel" : ""}"></button>`).join("")}
        <input type="color" id="chColor" value="${S.chColor}" style="width:46px;height:38px;padding:2px"></div>
      <div class="small muted" style="margin-top:10px">Tempo: <b id="chSpVal" style="color:var(--text)">${S.chSpeed}s</b> pro Lampe</div>
      <input type="range" id="chSpeed" min="0.1" max="3" step="0.1" value="${S.chSpeed}" style="width:100%;accent-color:var(--amber)">
      <div class="row" style="margin-top:8px">
        <label><input type="radio" name="chSt" value="single" ${S.chStyle === "single" ? "checked" : ""}> einzeln</label>
        <label><input type="radio" name="chSt" value="fill" ${S.chStyle === "fill" ? "checked" : ""}> auffüllen</label>
      </div>
      <div class="row" style="margin-top:10px">
        ${chaserOn ? '<button class="big danger" id="chStop">Chaser stoppen</button>' : `<button class="big go" id="chGo" ${fids.length ? "" : "disabled"}>Chaser starten</button>`}
      </div>
      <div id="chNow"></div>
      <div class="small muted" style="margin-top:6px">${fids.length ? "Läuft in FID-Reihenfolge. Farbe wirkt bei Lampen, deren Kanalbelegung per RDM gelernt wurde (passiert beim Adressieren automatisch); sonst Dimmer/Testwerte." : "Noch keine FIDs im Patch."}</div>
    </div>
    <h2>Rig-Check Schritt für Schritt</h2>
    <div class="card">
      <div class="grid3">
        <label class="field">Universum<select id="wkUni"><option value="all">alle</option>${unis.map((u) => `<option value="${u}" ${String(u) === String(S.walkUni) ? "selected" : ""}>U${u}</option>`).join("")}</select></label>
        <label class="field">Was anfahren<select id="wkMode"><option value="preset" ${S.walkMode === "preset" ? "selected" : ""}>Testwerte (Preset)</option><option value="all" ${S.walkMode === "all" ? "selected" : ""}>alle Kanäle auf Pegel</option></select></label>
        <label class="field">Pegel<input type="number" id="wkLevel" min="0" max="255" value="${S.walkLevel}"></label>
        <label class="field">Auto-Weiter (s, 0 = aus)<input type="number" id="wkInt" min="0" step="0.5" value="${S.walkInterval}"></label>
        <label style="margin-top:16px"><input type="checkbox" id="wkIdent" ${S.walkIdentify ? "checked" : ""}> RDM-Identify mitschalten</label>
      </div>
      <div class="row" style="margin-top:10px">
        ${fx && !chaserOn ? '<button class="danger" id="wkStop">Stop</button>' : `<button class="go" id="wkStart" ${list.length ? "" : "disabled"}>Rig-Check starten</button>`}
        <button id="wkAll" ${list.length ? "" : "disabled"}>${fx && fx.all_on ? "Einzeln" : "Alle an"}</button>
        ${S.status.output_on ? "" : '<span class="warn small">Ausgabe ist AUS – oben einschalten!</span>'}
      </div>
      <div class="small muted" style="margin-top:6px">Ohne Testwerte wird nur Kanal 1 (meist Dimmer) angefahren. Testwerte setzt du je Modell im RDM-Detail oder je Fixture im Patch.</div>
    </div>
    ${fx && !fx.all_on && cur && !chaserOn ? `
    <div class="card walk-now">
      <div class="muted">${fx.index + 1} / ${fx.count}</div>
      <div class="nm">${cur.fid != null ? "FID " + esc(cur.fid) + " · " : ""}${esc(cur.name)}</div>
      <div class="addr ad">${ua(cur.universe, cur.address)} <span class="muted small">–${cur.address + cur.footprint - 1}</span></div>
      <div class="muted">${esc(cur.model)}${cur.notes ? " · " + esc(cur.notes) : ""}</div>
      <div style="margin-top:6px">${d ? (d.missing ? '<span class="badge err">RDM: fehlt</span>' : (d.info && d.info.start_address !== cur.address ? `<span class="badge err">RDM-Adresse ${d.info.start_address}!</span>` : '<span class="badge ok">RDM ok</span>')) : '<span class="badge">ohne RDM-Bezug</span>'}
        <span class="mono small muted">${esc(presetText(fx.fixture.preset)) || "Kanal 1 = " + S.walkLevel}</span></div>
      <div class="row" style="margin-top:14px">
        <button class="big" id="wkPrev">◀ Zurück</button><button class="big primary" id="wkNext">Weiter ▶</button>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="big go" id="wkOk">✔ OK</button><button class="big danger" id="wkFail">✖ Fehler</button>
      </div>
    </div>` : ""}
    <h2>Prüfliste <span class="muted">${done}/${list.length} geprüft · ${list.filter((f) => f.check === "fail").length} Fehler</span></h2>
    <div class="row" style="margin-bottom:8px"><button id="wkReport">Prüfprotokoll (CSV)</button><button id="wkReset">Prüfstatus zurücksetzen</button></div>
    <div class="card list">${list.map((f, i) => `
      <div class="item clickable" data-goto="${i}" style="${cur && cur.id === f.id ? "background:#1d2530" : ""}">
        <div class="main"><div class="title">${f.fid != null ? `<span class="badge acc">${f.fid}</span> ` : ""}${esc(f.name)}</div><div class="small muted">${esc(f.model)}</div></div>
        ${f.check === "ok" ? '<span class="badge ok">✔</span>' : f.check === "fail" ? `<span class="badge err">✖ ${esc(f.check_note)}</span>` : ""}
        <div class="addr">${ua(f.universe, f.address)}</div></div>`).join("") || '<div class="muted">Patch ist leer – erst im Tab „Patch“ Fixtures anlegen oder aus RDM übernehmen.</div>'}</div>`;

  const startWalk = (extra = {}) => api("/api/effect", { kind: "walk", universe: S.walkUni, mode: S.walkMode, level: S.walkLevel, interval: S.walkInterval, order: hasFids() ? "fid" : "address", ...extra });
  const startChaser = () => {
    S.chFrom = $("#chFrom").value; S.chTo = $("#chTo").value;
    return api("/api/effect", { kind: "walk", title: "FID-Chaser", order: "fid", fid_from: S.chFrom, fid_to: S.chTo, color: S.chColor,
      interval: S.chSpeed, style: S.chStyle, level: 255, mode: "preset" });
  };
  const chRestart = () => { if (chaserOn) startChaser(); };
  $$("[data-col]", el).forEach((b) => (b.onclick = () => { S.chColor = b.dataset.col; $("#chColor").value = S.chColor; $$("[data-col]", el).forEach((x) => x.classList.toggle("sel", x === b)); chRestart(); }));
  $("#chColor").onchange = (e) => { S.chColor = e.target.value; chRestart(); };
  $("#chSpeed").oninput = (e) => { S.chSpeed = +e.target.value; $("#chSpVal").textContent = S.chSpeed + "s"; };
  $("#chSpeed").onchange = chRestart;
  $$("[name=chSt]", el).forEach((r) => (r.onchange = () => { S.chStyle = r.value; chRestart(); }));
  $("#chFrom").onchange = (e) => { S.chFrom = e.target.value; chRestart(); };
  $("#chTo").onchange = (e) => { S.chTo = e.target.value; chRestart(); };
  if ($("#chGo")) $("#chGo").onclick = async () => { if (!S.status.output_on) toast("Hinweis: Ausgabe ist AUS – oben einschalten", true); await startChaser(); };
  if ($("#chStop")) $("#chStop").onclick = () => api("/api/effect", { kind: "stop" });
  updateChNow();
  renderCheck();
  $("#wkUni").onchange = (e) => { S.walkUni = e.target.value; if (fx) startWalk(); renderRig(); };
  $("#wkMode").onchange = (e) => { S.walkMode = e.target.value; if (fx) startWalk({ index: fx.index, all_on: fx.all_on }); };
  $("#wkLevel").onchange = (e) => { S.walkLevel = +e.target.value; if (fx) startWalk({ index: fx.index, all_on: fx.all_on }); };
  $("#wkInt").onchange = (e) => { S.walkInterval = +e.target.value; if (fx) startWalk({ index: fx.index }); };
  $("#wkIdent").onchange = (e) => { S.walkIdentify = e.target.checked; };
  if ($("#wkStart")) $("#wkStart").onclick = () => startWalk();
  if ($("#wkStop")) $("#wkStop").onclick = () => { api("/api/effect", { kind: "stop" }); if (S.walkIdentify) api("/api/rdm/identify_all_off", {}); };
  $("#wkAll").onclick = () => startWalk({ all_on: !(fx && fx.all_on), index: fx ? fx.index : 0 });
  const step = (delta) => api("/api/effect", { kind: "step", delta, identify: S.walkIdentify });
  if ($("#wkPrev")) {
    $("#wkPrev").onclick = () => step(-1);
    $("#wkNext").onclick = () => step(1);
    const mark = async (check, note = "") => {
      const list2 = S.patch.fixtures.map((f) => (f.id === cur.id ? { ...f, check, check_note: note } : f));
      S.patch = await api("/api/patch", { fixtures: list2, model_presets: S.patch.model_presets });
      if (fx.index + 1 < fx.count) step(1); else { toast("Letztes Fixture – Rig-Check fertig"); renderRig(); }
    };
    $("#wkOk").onclick = () => mark("ok");
    $("#wkFail").onclick = () => { const n = prompt("Was ist kaputt? (z. B. „kein Licht“, „Tilt hängt“)", "kein Licht"); if (n !== null) mark("fail", n); };
  }
  $$("[data-goto]", el).forEach((it) => (it.onclick = () => {
    if (fx) api("/api/effect", { kind: "goto", index: +it.dataset.goto, identify: S.walkIdentify });
    else startWalk({ index: +it.dataset.goto });
  }));
  $("#wkReport").onclick = () => {
    const rows = [["Name", "Universe", "Address", "Model", "UID", "Status", "Notiz"]].concat(list.map((f) =>
      [f.name, f.universe, f.address, f.model, f.uid || "", f.check === "ok" ? "OK" : f.check === "fail" ? "FEHLER" : "nicht geprüft", f.check_note || ""]));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `pruefprotokoll-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
  $("#wkReset").onclick = async () => {
    if (!confirm("Prüfstatus aller Fixtures zurücksetzen?")) return;
    S.patch = await api("/api/patch", { fixtures: S.patch.fixtures.map((f) => ({ ...f, check: null, check_note: "" })), model_presets: S.patch.model_presets });
    renderRig();
  };
}

// ------------------------------------------------------------------ Log & Einstellungen
function renderMore() {
  const el = $("#tab-more");
  const s = S.settings;
  if (!el.dataset.built) {
    el.dataset.built = "1";
    el.innerHTML = `
      <h2>Einstellungen</h2>
      <div class="card"><div class="grid2">
        <label class="field">Art-Net-Broadcast (auto = WLAN-Netz)<input id="stBc" value="${esc(s.broadcast)}"></label>
        <label class="field">Weitere Broadcasts (Komma)<input id="stBc2" value="${esc((s.extra_broadcasts || []).join(", "))}"></label>
        <label class="field">DMX-Bildrate (Hz)<input type="number" id="stFps" min="1" max="44" value="${s.fps}"></label>
        <label class="field">RDM-Timeout (s)<input type="number" id="stTo" step="0.1" min="0.2" value="${s.rdm_timeout}"></label>
        <label class="field">RDM-Wiederholungen<input type="number" id="stRe" min="0" max="5" value="${s.rdm_retries}"></label>
        <label class="field">Wartezeit Discovery (s)<input type="number" id="stDw" step="0.5" min="1" value="${s.discovery_wait}"></label>
        <label class="field">Name im Netz<input id="stName" maxlength="17" value="${esc(s.node_name)}"></label>
        <label class="field">Netz<input id="stBind" value="${esc((S.status.net || {}).ip ? "WLAN " + S.status.net.ip : "kein WLAN")}" readonly></label>
      </div>
      <div class="row" style="margin-top:10px">
        <label><input type="checkbox" id="stCk" ${s.rdm_include_checksum ? "checked" : ""}> RDM-Checksumme in ArtRdm mitsenden</label>
        <label><input type="checkbox" id="stAb" ${s.always_broadcast_dmx ? "checked" : ""}> DMX immer zusätzlich broadcasten</label>
        <label><input type="checkbox" id="stAp" ${s.answer_artpoll ? "checked" : ""}> auf ArtPoll antworten</label>
      </div>
      <div class="row" style="margin-top:10px"><button class="primary" id="stSave">Speichern</button>
        <span class="small muted">Eigene RDM-UID: <span class="mono">${esc(S.status.src_uid)}</span></span></div>
      <div class="small muted" style="margin-top:6px">Antwortet ein Gerät nie auf RDM, probier die Checksummen-Option aus oder erhöhe den Timeout.</div></div>
      <h2>Log</h2><div class="card" id="logBox"></div>`;
    $("#stSave").onclick = async () => {
      const r = await api("/api/settings", {
        broadcast: $("#stBc").value.trim(), extra_broadcasts: $("#stBc2").value.split(/[,\s]+/).filter(Boolean),
        fps: +$("#stFps").value, rdm_timeout: +$("#stTo").value, rdm_retries: +$("#stRe").value, discovery_wait: +$("#stDw").value,
        node_name: $("#stName").value, rdm_include_checksum: $("#stCk").checked,
        always_broadcast_dmx: $("#stAb").checked, answer_artpoll: $("#stAp").checked,
      });
      if (r.ok) { S.settings = r.settings; toast(r.restart_needed ? "Gespeichert – Neustart des Dienstes nötig" : "Gespeichert"); }
    };
  }
  const t = (x) => new Date(x * 1000).toLocaleTimeString("de-DE");
  $("#logBox").innerHTML = [...S.log].reverse().map((l) => `<div class="logline ${l.level === "warn" ? "warn" : l.level === "error" ? "err" : ""}">
    <span class="muted mono">${t(l.t)}</span> ${l.uid ? `<span class="mono muted">${esc(l.uid)}</span> ` : ""}${esc(l.msg)}</div>`).join("") || '<span class="muted">leer</span>';
}

connect();
