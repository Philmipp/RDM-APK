/* RDM-Tool – einfache Oberfläche: Start · Prüfen · Adressieren · Testen (große Flächen, einhändig/Handschuh) */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ICON = {
    back: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    gear: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
    check: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    hash: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/></svg>',
    bulb: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
    x: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    refresh: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  };
  const COLORS = [["Weiß", "#ffffff"], ["Rot", "#ff3b2f"], ["Grün", "#2fd16f"], ["Blau", "#2f6bff"], ["Gelb", "#ffd23f"], ["Magenta", "#e64bd8"]];
  const SPEEDS = [["langsam", 1.2], ["mittel", 0.6], ["schnell", 0.25]];

  const U = {
    screen: "home", status: {}, nodes: [], devices: [], patch: { fixtures: [] }, check: null, checking: false,
    types: null, model: null, pos: {}, num: "", pendingMode: null, nextAddr: {}, located: null,
    test: { by: null, port: 0, color: "#ffffff", speed: 0.6, from: "", to: "" }, lines: [], vis: null, more: false, autoDisc: false,
  };

  // ------------------------------------------------------------ Verbindung zur Engine
  async function api(path, body) {
    try {
      const r = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return await r.json();
    } catch (e) { return { ok: false, error: String(e.message || e) }; }
  }
  const ws = new WebSocket("ws://app/ws");
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data), d = m.data;
    if (m.type === "snapshot") { U.status = d.status; U.nodes = d.nodes; U.devices = d.devices; U.patch = d.patch; refresh("all"); }
    else if (m.type === "status") { const was = U.status.busy; U.status = d; refresh("status"); if (was && !d.busy) busyDone(); }
    else if (m.type === "nodes") { U.nodes = d; refresh("home"); maybeAutoDiscover(); }
    else if (m.type === "devices") { U.devices = d; refresh("home"); }
    else if (m.type === "device") { const i = U.devices.findIndex((x) => x.uid === d.uid); if (i >= 0) U.devices[i] = d; else U.devices.push(d); refresh("home"); if (U.screen === "addr") loadPV(); }
    else if (m.type === "patch") { U.patch = d; }
  };
  let busyWaiters = [];
  function busyDone() { const w = busyWaiters; busyWaiters = []; w.forEach((f) => f()); }
  const waitIdle = () => (U.status.busy ? new Promise((r) => busyWaiters.push(r)) : Promise.resolve());

  const realNodes = () => U.nodes.filter((n) => !n.is_controller);
  const liveDevs = () => U.devices.filter((d) => !d.missing && d.info);
  const hasPlan = () => (U.patch.fixtures || []).length > 0;
  const uNum = (u) => +u + 1; // Art-Net-Universum 0 = Universum/Port 1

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

  // ------------------------------------------------------------ Rahmen: Toast, Sheet, Licht-Leiste
  let toastT;
  function toast(msg, bad = false) {
    const t = $("#sToast"); t.textContent = msg; t.className = "s-toast" + (bad ? " bad" : "");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hidden"), bad ? 5000 : 2800);
  }
  function sheet(html, bind) {
    const s = $("#sSheet"); $("#sSheetBody").innerHTML = html; s.classList.remove("hidden");
    if (bind) bind($("#sSheetBody"));
  }
  function closeSheet() { $("#sSheet").classList.add("hidden"); if (U.onSheetClose) { const f = U.onSheetClose; U.onSheetClose = null; f(); } }
  window.toast = window.toast || toast;

  function effectBar() {
    const e = U.status.effect, el = $("#sLitBar");
    if (!el) return;
    if (!e || U.screen === "test" || U.screen === "visual") { el.classList.add("hidden"); return; }
    el.classList.remove("hidden");
    $("#sLitText").textContent = e.all_on ? (e.title || "Lampen leuchten") : e.text;
  }

  // ------------------------------------------------------------ Navigation
  function go(screen) {
    if (U.screen === "addr" && screen !== "addr") api("/api/rdm/identify_all_off", {});
    if (U.screen === "visual" && screen !== "visual") api("/api/simple/stop", {});
    U.screen = screen; U.more = false; U.pendingMode = null; U.num = ""; U.pvFor = null;
    $("#simple").scrollTop = 0;
    render();
    if (screen === "check" && !U.check && hasPlan()) runCheck(true);
    if (screen === "addr") loadTypes();
    if (screen === "test") loadLines();
  }
  function refresh(what) {
    if (what === "status") {
      effectBar();
      const b = $("#sBusy"); if (b) b.textContent = U.status.busy || "";
      const run = $("#sRun"); if (run) run.innerHTML = runText();
      if (U.screen === "home") renderStatusCard();
      if (U.screen === "test") { const p = $("#sPlay"); if (p) setPlay(p); }
      return;
    }
    if (U.screen === "home") render();
  }
  function render() {
    const el = $("#sMain");
    el.innerHTML = SCREENS[U.screen]();
    BIND[U.screen] && BIND[U.screen](el);
    $$("[data-go]", el).forEach((b) => (b.onclick = () => (b.dataset.go === "pro" ? showPro() : go(b.dataset.go))));
    effectBar();
  }
  const header = (title, right = "") => `<div class="s-head"><button class="s-icon" data-go="home" aria-label="Zurück zum Start">${ICON.back}</button><h1>${title}</h1>${right}</div>`;

  // ------------------------------------------------------------ START
  function statusRows() {
    const net = U.status.net || {}, nodes = realNodes(), live = liveDevs(), busy = U.status.busy;
    const n = nodes[0], ports = n ? Object.values(n.ports || {}).filter((p) => p >= 0).length : 0;
    const row = (ok, label, text, extra = "") => `<div class="s-srow"><span class="s-dot ${ok}"></span><span class="s-slabel">${label}</span><span class="s-sval">${text}</span>${extra}</div>`;
    return row(net.wifi === false ? "bad" : net.ip ? "ok" : "warn", "WLAN", net.ip ? esc(net.ip) : net.wifi === false ? "nicht verbunden" : "…")
      + row(n ? "ok" : "bad", "Node", n ? `${esc(n.short_name || n.ip)} · ${ports} Ports` : "keiner gefunden")
      + row(busy ? "warn" : live.length ? "ok" : "bad", "Lampen", busy ? esc(busy) : `${live.length} per RDM`,
        `<button class="s-mini" id="sDisc" aria-label="Lampen neu suchen">${ICON.refresh}</button>`)
      + row(hasPlan() ? "ok" : "off", "Plan", hasPlan() ? `${U.patch.fixtures.length} Lampen${U.patch.plan?.source ? " · " + esc(U.patch.plan.source) : ""}` : "kein Plan");
  }
  function renderStatusCard() { const c = $("#sStatus"); if (c) { c.innerHTML = statusRows(); bindDisc(); } }
  function bindDisc() { const b = $("#sDisc"); if (b) b.onclick = async () => { if (!realNodes().length) { api("/api/poll", {}); toast("Suche Node …"); return; } await discoverAndWait(); toast(`${liveDevs().length} Lampen gefunden`); }; }
  function problemCount() { return U.check ? problems(U.check).length : null; }
  const SCREENS = {};
  const BIND = {};
  SCREENS.home = () => {
    const pc = problemCount();
    const tile = (go, color, icon, title, sub, badge = "") => `<button class="s-tile" data-go="${go}"><span class="s-ticon" style="background:${color}">${icon}</span>
      <span class="s-ttext"><span class="s-ttitle">${title}</span><span class="s-tsub">${sub}</span></span>${badge}</button>`;
    return `<div class="s-top"><span class="s-brand">RDM-Tool</span><button class="s-icon" data-go="pro" aria-label="Profi-Werkzeuge">${ICON.gear}</button></div>
      ${updCard()}
      <div class="s-card s-status" id="sStatus">${statusRows()}</div>
      ${tile("check", "var(--green)", ICON.check, "Prüfen", hasPlan() ? "Verkabelung &amp; Adressen" : "braucht einen Plan", pc ? `<span class="s-badge">${pc}</span>` : pc === 0 ? `<span class="s-badge ok">✓</span>` : "")}
      ${tile("addr", "var(--amber)", ICON.hash, "Adressieren", hasPlan() ? "Lampe finden, FID tippen" : "Modus &amp; Adresse setzen")}
      ${tile("test", "var(--blue)", ICON.bulb, "Testen", "Chaser, Anleuchten")}
      ${UPD ? `<button class="s-link s-ver" id="sVer">Version ${esc(updInfo()?.version || "?")} · nach Updates suchen</button>` : ""}
      <div class="s-two"><button class="s-btn" id="sPlanBtn">${hasPlan() ? "Plan" : "Plan laden"}</button><button class="s-btn" data-go="pro">Profi-Werkzeuge</button></div>`;
  };
  BIND.home = () => {
    bindDisc(); bindUpd();
    const v = $("#sVer"); if (v) v.onclick = () => checkUpdate(true);
    $("#sPlanBtn").onclick = planSheet;
  };
  function planSheet() {
    const plan = hasPlan();
    sheet(`<h2>Plan</h2><p class="s-muted">${plan ? `${U.patch.fixtures.length} Lampen geladen${U.patch.plan?.source ? " aus " + esc(U.patch.plan.source) : ""}.` : "Kein Plan geladen."}</p>
      <button class="s-big amber" id="pFile">Datei wählen <small>· PDF, CSV oder MVR</small></button>
      <button class="s-big dark" id="pPaste">Liste als Text einfügen</button>
      ${window.DEMO_CSV ? '<button class="s-big dark" id="pDemo">Beispiel: Messestand</button>' : ""}
      ${plan ? '<button class="s-big dark" id="pDel">Plan entfernen</button>' : ""}
      <p class="s-muted small">PDF: Lichtplan mit Beschriftung je Lampe (Typ, Universum/Adresse wie 1/121, FID). CSV-Spalten: FID; Lampe; Mode; Adresse (z. B. 1.121); Kanäle. Ohne Plan: Adressieren setzt Modus und Startadresse direkt, Testen läuft nach Strang.</p>`, (b) => {
      $("#pFile", b).onclick = () => { closeSheet(); $("#sFile").click(); };
      $("#pPaste", b).onclick = pasteSheet;
      const d = $("#pDemo", b); if (d) d.onclick = async () => { closeSheet(); await importCsv(window.DEMO_CSV, "Beispiel Messestand"); };
      const x = $("#pDel", b); if (x) x.onclick = async () => { await api("/api/simple/plan_clear", {}); U.patch = await api("/api/patch"); U.check = null; closeSheet(); toast("Plan entfernt"); render(); };
    });
  }
  function pasteSheet() {
    sheet(`<h2>Liste einfügen</h2><p class="s-muted">Aus Excel, Numbers oder einer Mail kopieren und hier einfügen – erste Zeile mit den Spaltennamen.</p>
      <textarea id="pText" class="s-text" placeholder="FID;Lampe;Mode;Adresse&#10;101;Robe Spiider;Mode 1;1.1&#10;102;Robe Spiider;Mode 1;1.49"></textarea>
      <button class="s-big amber" id="pOk">Übernehmen</button>`, (b) => {
      $("#pOk", b).onclick = async () => { const t = $("#pText", b).value; if (!t.trim()) return toast("Nichts eingefügt", true); if (await importCsv(t.replace(/\t/g, ";"), "eingefügt")) closeSheet(); };
    });
  }
  async function importCsv(text, source) {
    const r = await api("/api/patch/import", { csv: text, universe_offset: -1, replace: true });
    if (r.ok === false) { toast(r.error || "Plan nicht lesbar", true); return false; }
    if (source) await api("/api/simple/plan_source", { source });
    U.patch = await api("/api/patch"); U.check = null;
    toast(`Plan geladen: ${U.patch.fixtures.length} Lampen`);
    render(); return true;
  }
  async function loadPlanFile(file) {
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") return importPdf(file);
    if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) return toast("Tabellen bitte als CSV speichern – oder Zellen kopieren und unter Plan › „Liste als Text einfügen“ einfügen", true);
    if (/\.mvr$/i.test(file.name)) {
      const buf = new Uint8Array(await file.arrayBuffer()); let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      const r = await api("/api/patch/import_mvr", { name: file.name, data: btoa(bin), universe_offset: -1, replace: true });
      if (r.ok === false) return toast(r.error || "MVR nicht lesbar", true);
      U.patch = await api("/api/patch"); U.check = null;
      toast(`Plan geladen: ${U.patch.fixtures.length} Lampen`); return render();
    }
    let text = await file.text();
    if (/^PK/.test(text)) return toast("Diese Datei ist kein CSV – bitte als CSV (Trennzeichen ;) speichern", true);
    await importCsv(text, file.name);
  }

  async function importPdf(file) {
    sheet(`<h2>PDF wird gelesen …</h2><div class="s-center"><div class="s-spin"></div><p class="s-muted">${esc(file.name)}</p></div>`);
    let res;
    try { res = await window.PdfPlan.readPdf(new Uint8Array(await file.arrayBuffer()), "lib/"); }
    catch (e) { closeSheet(); return toast("PDF nicht lesbar: " + (e.message || e), true); }
    if (!res || !res.fixtures.length) { closeSheet(); return toast((res && res.error) || "Im PDF keine Lampen mit DMX-Adresse (z. B. 1/121) gefunden", true); }
    const noFid = res.fixtures.filter((f) => f.fid == null).length;
    const cnt = {}; res.fixtures.forEach((f) => { if (f.fid != null) cnt[f.fid] = (cnt[f.fid] || 0) + 1; });
    const dup = Object.values(cnt).filter((n) => n > 1).length;
    sheet(`<h2>${res.fixtures.length} Lampen im PDF</h2>
      <div class="s-card s-pdftypes">${res.types.sort((a, b) => b.count - a.count).map((t) => `<div class="s-srow"><span class="s-sval s-left"><b>${t.count}×</b> ${esc(t.model)}</span><span class="s-muted">${t.footprint ? t.footprint + "ch" : "?"}</span></div>`).join("")}</div>
      <p class="s-muted small">FID ${Math.min(...res.fixtures.filter((f) => f.fid != null).map((f) => f.fid))}–${Math.max(...res.fixtures.filter((f) => f.fid != null).map((f) => f.fid))} · Universen ${[...new Set(res.fixtures.map((f) => f.universe))].sort((a, b) => a - b).join(", ")}${noFid ? ` · ${noFid} ohne FID` : ""}${dup > 0 ? ` · ${dup} FIDs doppelt` : ""}. Kanalzahl aus den Adressabständen geschätzt.</p>
      <button class="s-big amber" id="pdfOk">Als Plan übernehmen</button><button class="s-big dark" id="pdfNo">Abbrechen</button>`, (b) => {
      $("#pdfOk", b).onclick = async () => { if (await importCsv(window.PdfPlan.toCsv(res), file.name.replace(/\.pdf$/i, ""))) closeSheet(); };
      $("#pdfNo", b).onclick = closeSheet;
    });
  }

  // ------------------------------------------------------------ PRÜFEN
  const uPlan = (u) => +u - ((U.check && U.check.plan && U.check.plan.universe_offset) || 0);
  const at = (u, a) => `${uPlan(u)}.${a}`;
  function problems(c) {
    const rows = c.fixtures, out = [], byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    const dead = c.diagnosis.filter((d) => d.kind !== "power" && d.level === "error"), deadIds = new Set();
    dead.forEach((d) => { d.ids.forEach((i) => deadIds.add(i));
      out.push({ sev: "err", title: d.kind === "universe" ? `Universum ${uPlan(+d.key)}: keine Antwort` : `Linie ${esc(d.key)}: keine Antwort`, sub: `Keine der ${d.rdm} RDM-Lampen antwortet – Datenleitung bzw. Node-Port prüfen`, act: "lit", ids: d.ids }); });
    const lost = new Set(rows.filter((r) => r.status === "conflict").flatMap((r) => (r.lost || []).map((l) => l.id)));
    rows.filter((r) => r.status === "conflict").forEach((r) => out.push({ sev: "err", title: `Doppelt auf ${at(r.universe, r.address)}`, sub: `${(r.devices || []).length} Lampen stehen auf der Adresse von FID ${r.fid}` + ((r.lost || []).length ? ` – eine ist vermutlich FID ${r.lost.map((l) => l.fid).join(", ")}` : ""), act: "resolve", row: r,
      cands: [r].concat((r.lost || []).map((l) => byId[l.id]).filter(Boolean)), devs: r.devices || [] }));
    rows.filter((r) => r.status === "missing" && r.suggest && !lost.has(r.id) && !deadIds.has(r.id)).forEach((r) => out.push({ sev: "err", title: `FID ${r.fid} fehlt`, sub: "Vermutlich falsch adressiert – Lampe per Blinken finden und zuordnen", act: "resolve", row: r, cands: [r], devs: r.suggest }));
    const miss = rows.filter((r) => r.status === "missing" && !r.suggest && !deadIds.has(r.id) && !lost.has(r.id));
    const mg = {}; miss.forEach((r) => (mg[r.universe] ||= []).push(r));
    Object.entries(mg).forEach(([u, l]) => { l.sort((a, b) => a.address - b.address);
      out.push({ sev: "err", title: l.length === 1 ? `FID ${l[0].fid} antwortet nicht` : `${l.length} Lampen antworten nicht`, sub: (l.length > 1 ? `FID ${l.map((r) => r.fid).join(", ")} · ` : `${esc(l[0].model)} · `) + "Strom, Datenkabel und Adresse prüfen", act: "lit", ids: l.map((r) => r.id) }); });
    rows.filter((r) => r.status === "address").forEach((r) => out.push({ sev: "warn", title: `FID ${r.fid} · falsche Adresse`, sub: `steht auf ${at(r.dev_universe, r.dev_address)}, Plan sagt ${at(r.universe, r.address)}`, act: r.fix ? "fix" : "lit", rows: [r], ids: [r.id], btn: r.fix ? `Auf ${r.address} setzen` : null }));
    const mm = {}; rows.filter((r) => r.status === "mode").forEach((r) => (mm[r.model] ||= []).push(r));
    Object.entries(mm).forEach(([model, l]) => out.push({ sev: "warn", title: l.length === 1 ? `FID ${l[0].fid} · falscher Modus` : `${l.length}× ${esc(model)} · falscher Modus`, sub: (l.length > 1 ? `FID ${l.map((r) => r.fid).join(", ")} · ` : "") + esc(l[0].msg), act: "fix", rows: l, btn: l.length === 1 ? "Richtig setzen" : `Alle ${l.length} richtig setzen` }));
    rows.filter((r) => r.status === "fail").forEach((r) => out.push({ sev: "warn", title: `FID ${r.fid} · Sichtprüfung`, sub: esc(r.msg), act: "lit", ids: [r.id] }));
    return out;
  }
  SCREENS.check = () => {
    if (!hasPlan()) return header("Prüfen") + `<div class="s-card"><p>Zum Prüfen braucht die App einen Plan (CSV oder MVR) mit FID, Lampe und Adresse.</p></div>
      <button class="s-big amber" id="sLoad">Plan laden</button>`;
    const c = U.check;
    if (!c || U.checking) return header("Prüfen") + `<div class="s-card s-center"><div class="s-spin"></div><p id="sBusy">${esc(U.status.busy || "Lampen werden abgefragt …")}</p></div>`;
    const P = problems(c), s = c.summary, ok = (s.ok || 0) + (s.visual_ok || 0), vis = s.unknown || 0, bad = c.total - ok - vis;
    const shown = U.more ? P : P.slice(0, 4);
    const card = (p, i) => `<div class="s-card s-prob ${p.sev}"><div class="s-ptitle">${p.title}</div><div class="s-psub">${p.sub}</div>
      <button class="s-act ${p.act === "fix" ? "amber" : p.act === "resolve" ? "amber" : "dark"}" data-p="${i}">${p.btn || (p.act === "resolve" ? "Finden &amp; zuordnen" : "Anleuchten")}</button></div>`;
    return header("Prüfen") + `<div class="s-card s-sum">
        <div class="s-sumrow"><span class="s-sumnum ${P.length ? "bad" : "good"}">${P.length || "✓"}</span><span class="s-sumlbl">${P.length ? (P.length === 1 ? "Problem" : "Probleme") : "Alles gefunden"}</span></div>
        <div class="s-bar"><span style="flex:${ok};background:var(--green)"></span><span style="flex:${vis};background:#5b636d"></span><span style="flex:${bad};background:var(--red)"></span></div>
        <div class="s-legend"><span>${ok} OK</span><span>${bad} mit Fehler</span>${vis ? `<button class="s-link" id="sVis">${vis} ohne RDM ansehen</button>` : ""}</div></div>
      ${pvCard()}
      ${shown.map((p, i) => card(p, i)).join("")}
      ${P.length > 4 && !U.more ? `<button class="s-row" id="sMore"><span>+ ${P.length - 4} weitere</span>${ICON.next}</button>` : ""}
      <div class="s-sticky"><button class="s-big green" id="sRecheck">Neu prüfen</button></div>`;
  };
  BIND.check = (el) => {
    const l = $("#sLoad", el); if (l) l.onclick = planSheet;
    if (!U.check || U.checking) return;
    const P = problems(U.check);
    bindPV(); if (U.pvFor !== "check" || U.pvStamp !== U.check) { U.pvStamp = U.check; loadPV(true); }
    $$("[data-p]", el).forEach((b) => (b.onclick = () => problemAction(P[+b.dataset.p], b)));
    const m = $("#sMore", el); if (m) m.onclick = () => { U.more = true; render(); };
    const v = $("#sVis", el); if (v) v.onclick = () => startVisual();
    $("#sRecheck", el).onclick = () => runCheck(true);
  };
  async function runCheck(scan) {
    U.checking = true; if (U.screen === "check") render();
    if (scan) await discoverAndWait();
    U.check = await api("/api/check");
    U.checking = false; if (U.screen === "check" || U.screen === "home") render();
  }
  async function reloadCheck() { U.check = await api("/api/check"); if (U.screen === "check") render(); }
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
      if (k >= devs.length) { closeSheet(); toast(done ? `${done} Lampe(n) zugeordnet` : "Nichts geändert"); return reloadCheck(); }
      const d = devs[k];
      await api("/api/rdm/identify", { uid: d.uid, on: true });
      sheet(`<h2>Lampe ${k + 1} von ${devs.length} blinkt</h2><p class="s-muted">${esc(d.model)} · steht auf Adresse ${d.address}</p>
        <p>Welche Lampe aus dem Plan ist das?</p>
        ${cands.map((c, i) => `<button class="s-big amber" data-c="${i}">FID ${c.fid} <small>· Plan ${at(c.universe, c.address)}</small></button>`).join("")}
        <button class="s-big dark" id="cSkip">Keine davon / weiter</button>`, (b) => {
        $$("[data-c]", b).forEach((x) => (x.onclick = async () => {
          x.disabled = true; x.textContent = "wird gesetzt …";
          const c = cands[+x.dataset.c], r = await api("/api/check/fix", { id: c.id, uid: d.uid });
          if (r.ok) { done++; toast(`FID ${c.fid}: ${(r.steps || []).join(", ")}`); } else toast(r.error || "Fehler", true);
          k++; step();
        }));
        $("#cSkip", b).onclick = () => { k++; step(); };
      });
    };
    U.onSheetClose = () => api("/api/rdm/identify_all_off", {});
    step();
  }

  // Sichtprüfung der Lampen ohne RDM
  async function startVisual() {
    const rows = U.check.fixtures.filter((r) => r.status === "unknown" || r.status === "visual_ok" || (r.status === "fail" && !r.uid)).sort((a, b) => (a.fid ?? 1e9) - (b.fid ?? 1e9));
    if (!rows.length) return;
    U.vis = { rows, i: Math.max(0, rows.findIndex((r) => r.status === "unknown")) };
    go("visual");
  }
  SCREENS.visual = () => {
    const v = U.vis, r = v.rows[v.i], done = v.rows.filter((x) => x.status === "visual_ok").length;
    return `<div class="s-head"><button class="s-icon" id="vBack" aria-label="Zurück">${ICON.back}</button><h1>Ansehen</h1><span class="s-count">${done} / ${v.rows.length}</span></div>
      <div class="s-card s-lamp big"><span class="s-kicker">LEUCHTET · ${v.i + 1} VON ${v.rows.length}</span>
        <span class="s-lname">FID ${r.fid}</span><span class="s-muted">${esc(r.model)} · ${at(r.universe, r.address)}</span>
        ${r.status === "visual_ok" ? '<span class="s-tag ok">schon abgehakt</span>' : r.status === "fail" ? '<span class="s-tag bad">als Fehler markiert</span>' : ""}</div>
      <p class="s-muted s-centertext">Leuchtet die Lampe richtig?</p>
      <div class="s-two tall"><button class="s-big red" id="vFail">Nein</button><button class="s-big green" id="vOk">Ja</button></div>
      <div class="s-two"><button class="s-btn" id="vPrev">${ICON.back} vorige</button><button class="s-btn" id="vNext">nächste ${ICON.next}</button></div>`;
  };
  BIND.visual = (el) => {
    const v = U.vis, light = () => api("/api/simple/walk", { ids: [v.rows[v.i].id], all_on: true, color: "#ffffff", title: "Sichtprüfung" });
    light();
    const move = (d) => { v.i = (v.i + d + v.rows.length) % v.rows.length; render(); };
    const mark = async (check) => { const r = v.rows[v.i]; await api("/api/check/mark", { id: r.id, check }); r.status = check === "ok" ? "visual_ok" : "fail";
      if (v.rows.every((x) => x.status !== "unknown")) { toast("Alle angesehen"); U.check = await api("/api/check"); return go("check"); } move(1); };
    $("#vOk", el).onclick = () => mark("ok"); $("#vFail", el).onclick = () => mark("fail");
    $("#vPrev", el).onclick = () => move(-1); $("#vNext", el).onclick = () => move(1);
    $("#vBack", el).onclick = async () => { U.check = await api("/api/check"); go("check"); };
  };

  // ------------------------------------------------------------ Planansicht (Positionen aus dem Plan)
  let pvTimer = null;
  function loadPV(now) {
    clearTimeout(pvTimer);
    pvTimer = setTimeout(async () => {
      if (!hasPlan() || !["addr", "check"].includes(U.screen)) return;
      const t = U.screen === "addr" ? curType() : null;
      U.pv = await api("/api/simple/planview", { model: t ? t.model : null });
      U.pvFor = U.screen;
      const c = $("#pvCount"); if (c) c.textContent = pvCountText(); else if ($("#pvSlot")) $("#pvSlot").outerHTML = pvCard();
      bindPV();
    }, now ? 0 : 600);
  }
  function pvCountText() {
    const pv = U.pv; if (!pv || !pv.fixtures) return "…";
    return U.screen === "addr" ? (pv.sel_total ? `${pv.sel_ok} von ${pv.sel_total} eingerichtet` : "Typ nicht im Plan") : `${pv.good} von ${pv.total} OK`;
  }
  function pvCard() {
    if (!hasPlan()) return "";
    const pv = U.pv && U.pvFor === U.screen ? U.pv : null;
    if (!pv) return `<div id="pvSlot"></div>`;
    if (!pv.fixtures.length) return "";
    const open = U.pvOpen !== false, addr = U.screen === "addr";
    const leg = addr ? `<span><i style="background:var(--green)"></i>eingerichtet</span><span><i style="background:var(--red)"></i>fehlt noch</span><span><i class="ring" style="border-color:var(--amber)"></i>getippte FID</span><span><i class="ring" style="border-color:#fff"></i>blinkt</span>`
      : `<span><i style="background:var(--green)"></i>OK</span><span><i style="background:var(--red)"></i>Fehler</span><span><i style="background:#5b636d"></i>ohne RDM</span>`;
    return `<div class="s-card s-pv" id="pvSlot"><button class="s-pvhead" id="pvToggle"><b>Plan</b><span id="pvCount">${pvCountText()}</span><span class="s-pvarrow">${open ? "▾" : "▸"}</span></button>
      ${open ? `<div class="s-pvwrap"><canvas class="s-pvc" id="pvCanvas"></canvas><button class="s-mini s-pvbig" id="pvBig" aria-label="Plan groß anzeigen">⤢</button></div><div class="s-pvleg">${leg}</div>` : ""}</div>`;
  }
  const PV_TXT = { ok: "eingerichtet", visual_ok: "abgehakt", missing: "antwortet nicht", address: "falsche Adresse", mode: "falscher Modus", conflict: "doppelt belegt", unknown: "ohne RDM – nur ansehen", fail: "Fehler (Sichtprüfung)" };
  function drawPV(cv) {
    const pv = U.pv; if (!cv || !pv || !pv.fixtures) return;
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const F = pv.fixtures; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    F.forEach((f) => { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); y0 = Math.min(y0, f.y); y1 = Math.max(y1, f.y); });
    const m = 14, sc = Math.min((W - 2 * m) / (x1 - x0 || 1), (H - 2 * m) / (y1 - y0 || 1)), ox = (W - (x1 - x0) * sc) / 2, oy = (H - (y1 - y0) * sc) / 2;
    const addr = U.screen === "addr", hl = addr && hasPlan() && U.num ? +U.num : null, cur = addr ? (curLamp() || {}).uid : null, blink = Math.floor(Date.now() / 300) % 2 === 0;
    const big = W > 500 || cv.id === "pvCanvasBig", k = big ? 1.4 : 1;
    cv._pts = F.map((f) => ({ f, X: ox + (f.x - x0) * sc, Y: oy + (f.y - y0) * sc }));
    const good = (f) => f.status === "ok" || f.status === "visual_ok";
    const order = cv._pts.slice().sort((a, b) => (a.f.sel ? 1 : 0) - (b.f.sel ? 1 : 0));
    order.forEach(({ f, X, Y }) => {
      let c, r;
      if (addr) { c = f.sel ? (good(f) ? "#3dd68c" : "#ff6b5e") : "#343a42"; r = (f.sel ? 5.5 : 3.2) * k; }
      else { c = good(f) ? "#3dd68c" : f.status === "unknown" ? "#5b636d" : "#ff6b5e"; r = 4.6 * k; }
      ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fillStyle = c; ctx.fill();
      if (big && (f.sel || !addr)) { ctx.fillStyle = "#a3aab3"; ctx.font = "10px system-ui"; ctx.textAlign = "center"; ctx.fillText(f.fid ?? "", X, Y + r + 11); }
    });
    cv._pts.forEach(({ f, X, Y }) => {
      if (hl != null && f.fid === hl) { ctx.beginPath(); ctx.arc(X, Y, 12 * k, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = "#f5a524"; ctx.stroke(); }
      if (cur && f.uid === cur && blink) { ctx.beginPath(); ctx.arc(X, Y, 9 * k, 0, 7); ctx.lineWidth = 2.5; ctx.strokeStyle = "#ffffff"; ctx.stroke(); }
    });
  }
  function pvTap(cv, e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 22;
    (cv._pts || []).forEach((p) => { const d = Math.hypot(p.X - x, p.Y - y); if (d < bd) { bd = d; best = p.f; } });
    if (best) toast(`FID ${best.fid ?? "–"} · ${best.model} · ${best.u}.${best.address} · ${PV_TXT[best.status] || best.status}`);
  }
  function bindPV() {
    const t = $("#pvToggle"); if (t) t.onclick = () => { U.pvOpen = U.pvOpen === false; const s = $("#pvSlot"); if (s) { s.outerHTML = pvCard(); bindPV(); } };
    const cv = $("#pvCanvas"); if (cv) { drawPV(cv); cv.onclick = (e) => pvTap(cv, e); }
    const b = $("#pvBig"); if (b) b.onclick = () => {
      sheet(`<h2>Plan · <span class="s-muted">${pvCountText()}</span></h2><canvas class="s-pvc big" id="pvCanvasBig"></canvas><p class="s-muted small">Auf eine Lampe tippen zeigt FID, Adresse und Zustand.</p>`, (bd) => {
        const c2 = $("#pvCanvasBig", bd); requestAnimationFrame(() => drawPV(c2)); c2.onclick = (e) => pvTap(c2, e); });
    };
  }
  setInterval(() => { if (U.screen === "addr" || U.screen === "check") { const c = $("#pvCanvas"); if (c) drawPV(c); const c2 = $("#pvCanvasBig"); if (c2 && !$("#sSheet").classList.contains("hidden")) drawPV(c2); } }, 300);
  window.addEventListener("resize", () => { const c = $("#pvCanvas"); if (c) { c.width = 0; drawPV(c); } });

  // ------------------------------------------------------------ ADRESSIEREN
  async function loadTypes(refresh = false) {
    const r = await api("/api/simple/types", { refresh });
    U.types = r.types || [];
    if (!U.types.find((t) => t.model === U.model)) U.model = U.types[0]?.model || null;
    if (U.screen === "addr") { render(); locate(); }
  }
  const curType = () => (U.types || []).find((t) => t.model === U.model);
  const curLamp = () => { const t = curType(); if (!t) return null; const i = Math.min(U.pos[t.model] || 0, t.lamps.length - 1); return t.lamps[i]; };
  async function locate() {
    const l = curLamp(); if (!l || U.located === l.uid) return;
    const prev = U.located; U.located = l.uid;
    if (prev) await api("/api/rdm/identify", { uid: prev, on: false });
    await api("/api/rdm/identify", { uid: l.uid, on: true });
  }
  const modeLabel = (t, p) => { const m = t.modes.find((x) => x.personality === +p); return m ? `${m.footprint}ch` : `Mode ${p}`; };
  SCREENS.addr = () => {
    const badge = `<button class="s-pill ${hasPlan() ? "on" : ""}" id="aPlan">${hasPlan() ? "Plan an" : "ohne Plan"}</button>`;
    if (!U.types) return header("Adressieren", badge) + `<div class="s-card s-center"><div class="s-spin"></div><p>Lampen werden gelesen …</p></div>`;
    if (!U.types.length) return header("Adressieren", badge) + `<div class="s-card"><p>Keine Lampe per RDM gefunden. Prüfe, ob der Node gefunden wurde und RDM an den Ports aktiv ist.</p></div>
      <button class="s-big amber" id="aDisc">Lampen suchen</button><p class="s-muted" id="sBusy">${esc(U.status.busy || "")}</p>`;
    const t = curType(), l = curLamp(), i = U.pos[t.model] || 0, plan = hasPlan();
    const mixKeys = Object.keys(t.mix), uniform = mixKeys.length === 1 ? +mixKeys[0] : null;
    const major = +mixKeys.sort((a, b) => t.mix[b] - t.mix[a])[0];
    const stateOk = uniform != null && (!plan || t.plan_mode == null || uniform === t.plan_mode);
    const mixText = uniform != null ? `alle ${modeLabel(t, uniform)}` + (plan && t.plan_mode != null && uniform !== t.plan_mode ? ` · Plan ${modeLabel(t, t.plan_mode)}` : "")
      : Object.keys(t.mix).sort((a, b) => t.mix[b] - t.mix[a]).map((p) => `${t.mix[p]}× ${modeLabel(t, p)}`).join(", ");
    const busy = U.status.busy && /Modus/.test(U.status.busy);
    const shortName = (m) => m.replace(/^(SGM|Robe|Martin|GLP|Ayrton|Clay Paky|Chauvet( Professional)?|ADJ|Cameo)\s+/i, "");
    const fp = l.footprint || 1, sugg = U.nextAddr[l.universe] || 1;
    const num = U.num, n = +num;
    let preview;
    if (plan) {
      const f = (U.patch.fixtures || []).find((x) => x.fid === n);
      preview = !num ? "FID tippen, OK setzt alles" : f ? `→ ${uNum(f.universe)}.${f.address} · ${esc(f.model)}` : `FID ${num} steht nicht im Plan`;
    } else {
      const a = +(num || sugg), end = a + fp - 1;
      preview = end > 512 ? "Passt nicht mehr ins Universum" : `Kanal ${a}–${end} · ${fp}ch` + (num ? "" : " · OK = Vorschlag");
    }
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"];
    return header("Adressieren", badge) + `
      <div class="s-chips">${U.types.map((x) => `<button class="s-chip ${x.model === t.model ? "sel" : ""}" data-t="${esc(x.model)}"><b>${esc(shortName(x.model))}</b><small>${x.count} Lampen</small></button>`).join("")}</div>
      ${pvCard()}
      <div class="s-card s-mode ${stateOk ? "" : "bad"}">
        <div class="s-modehead"><b>Modus für alle ${t.count}</b><span class="${stateOk ? "good" : "badtext"}">${busy ? esc(U.status.busy) : mixText}</span></div>
        ${U.pendingMode == null ? `<div class="s-modes">${t.modes.map((m) => `<button class="s-mchip ${uniform === m.personality ? "cur" : m.personality === major && !uniform ? "maj" : ""}" data-m="${m.personality}" title="${esc(m.description)}">${m.footprint}ch${plan && m.personality === t.plan_mode ? "<i>P</i>" : ""}</button>`).join("")}</div>`
        : `<div class="s-modes"><button class="s-act amber grow" id="mApply">Alle ${t.count} → ${modeLabel(t, U.pendingMode)}</button><button class="s-act dark sq" id="mCancel" aria-label="Abbrechen">${ICON.x}</button></div>`}
      </div>
      <div class="s-card s-lamp">
        <button class="s-nav" id="aPrev" aria-label="Vorige Lampe dieses Typs">${ICON.back}</button>
        <div class="s-lampinfo"><span class="s-kicker">BLINKT · ${i + 1} VON ${t.count}</span><span class="s-lname">${esc(t.model)}</span>
          <span class="s-muted">${l.fid != null ? "FID " + l.fid + " · " : ""}${uNum(l.universe)}.${l.address} · ${fp}ch${l.label && l.fid == null ? " · " + esc(l.label) : ""}</span></div>
        <button class="s-nav" id="aNext" aria-label="Nächste Lampe dieses Typs">${ICON.next}</button>
      </div>
      <div class="s-card s-entry"><div class="s-entryrow"><span class="s-muted">${plan ? "FID" : "Adresse"}</span><span class="s-num ${num ? "" : "dim"}">${num || (plan ? "–" : sugg)}</span></div>
        <span class="s-prev">${preview}</span></div>
      <div class="s-pad">${keys.map((k) => `<button class="s-key ${k === "OK" ? "ok" : ""}" data-k="${k}" aria-label="${k === "⌫" ? "Löschen" : k === "OK" ? "Setzen und nächste Lampe" : k}">${k}</button>`).join("")}</div>`;
  };
  BIND.addr = (el) => {
    const p = $("#aPlan", el); if (p) p.onclick = planSheet;
    const d = $("#aDisc", el); if (d) d.onclick = async () => { await discoverAndWait(); loadTypes(true); };
    if (!U.types || !U.types.length) return;
    const t = curType();
    bindPV(); if (!U.pv || U.pvFor !== "addr" || U.pvModel !== t.model) { U.pvModel = t.model; loadPV(true); }
    $$("[data-t]", el).forEach((b) => (b.onclick = () => { U.model = b.dataset.t; U.num = ""; U.pendingMode = null; U.pvModel = null; render(); locate(); }));
    $$("[data-m]", el).forEach((b) => (b.onclick = () => { if (U.status.busy) return; U.pendingMode = +b.dataset.m; render(); }));
    const ap = $("#mApply", el); if (ap) ap.onclick = async () => {
      const want = U.pendingMode; U.pendingMode = null; ap.disabled = true;
      render();
      const r = await api("/api/simple/type_mode", { model: t.model, personality: want });
      toast(r.ok ? `${r.changed} Lampen auf ${modeLabel(t, want)} gesetzt` : `Fehler bei ${(r.failed || []).length} Lampen`, !r.ok);
      U.located = null; await loadTypes(); loadPV(true);
    };
    const mc = $("#mCancel", el); if (mc) mc.onclick = () => { U.pendingMode = null; render(); };
    const move = (dd) => { U.pos[t.model] = ((U.pos[t.model] || 0) + dd + t.lamps.length) % t.lamps.length; U.num = ""; render(); locate(); };
    $("#aPrev", el).onclick = () => move(-1); $("#aNext", el).onclick = () => move(1);
    $$("[data-k]", el).forEach((b) => (b.onclick = () => key(b.dataset.k, move)));
  };
  async function key(k, move) {
    const plan = hasPlan(), l = curLamp();
    if (k === "⌫") { U.num = U.num.slice(0, -1); return render(); }
    if (k !== "OK") { if (U.num.length < (plan ? 4 : 3)) U.num += k; return render(); }
    if (plan) {
      if (!U.num) return toast("Erst FID tippen", true);
      let r = await api("/api/program", { fid: U.num, uid: l.uid });
      if (r.conflict) {
        const go = await new Promise((res) => sheet(`<h2>Wirklich?</h2><p>${esc(r.error)}</p><button class="s-big amber" id="cYes">Trotzdem übernehmen</button><button class="s-big dark" id="cNo">Abbrechen</button>`, (b) => {
          $("#cYes", b).onclick = () => { closeSheet(); res(true); }; $("#cNo", b).onclick = () => { closeSheet(); res(false); }; }));
        if (!go) return;
        r = await api("/api/program", { fid: U.num, uid: l.uid, force: true });
      }
      if (!r.ok) return toast(r.error || "Fehler", true);
      toast(`FID ${U.num}: ${(r.steps || []).join(", ")}` + ((r.warnings || []).length ? " · " + r.warnings[0] : ""), !!(r.warnings || []).length);
    } else {
      const a = +(U.num || U.nextAddr[l.universe] || 1);
      if (a + (l.footprint || 1) - 1 > 512) return toast("Adresse passt nicht mehr ins Universum", true);
      const r = await api("/api/rdm/address", { uid: l.uid, address: a });
      if (!r.ok) return toast(r.error || "Fehler", true);
      U.nextAddr[l.universe] = a + (l.footprint || 1);
      toast(`Adresse ${uNum(l.universe)}.${a} gesetzt`);
    }
    U.num = "";
    const t = curType(); const keepPos = U.pos[t.model] || 0;
    await loadTypes();
    const t2 = curType(); if (t2) { U.pos[t2.model] = (keepPos + 1) % t2.lamps.length; U.located = null; render(); locate(); }
    loadPV(true);
  }

  // ------------------------------------------------------------ TESTEN
  async function loadLines() {
    const r = await api("/api/simple/lines", {});
    U.lines = r.ports || [];
    if (U.test.by == null) U.test.by = hasPlan() ? "fid" : "line";
    if (!U.lines[U.test.port] || !U.lines[U.test.port].count) { const i = U.lines.findIndex((p) => p.count); if (i >= 0) U.test.port = i; }
    if (hasPlan() && !U.test.from) { const f = U.patch.fixtures.map((x) => x.fid).filter((x) => x != null); if (f.length) { U.test.from = String(Math.min(...f)); U.test.to = String(Math.max(...f)); } }
    if (U.screen === "test") render();
  }
  function runText() {
    const e = U.status.effect;
    if (!e) return U.test.by === "line" ? "Lampen eines Ports nach Adresse, aufsteigend." : "FID für FID, aufsteigend.";
    if (e.all_on) return `Leuchten: ${esc(e.title || "alle")}`;
    const f = e.fixture || {};
    return `Läuft: ${e.index + 1} von ${e.count} · ${f.fid != null ? "FID " + f.fid + " · " : ""}Adr. ${uNum(f.universe)}.${f.address}`;
  }
  function setPlay(p) { const on = !!(U.status.effect && !U.status.effect.all_on); p.textContent = on ? "Stopp" : "Chaser starten"; p.classList.toggle("red", on); p.classList.toggle("blue", !on); }
  SCREENS.test = () => {
    const T = U.test, plan = hasPlan();
    return header("Testen") + `
      <div class="s-seg"><button data-by="fid" class="${T.by === "fid" ? "sel" : ""}">Nach FID</button><button data-by="line" class="${T.by === "line" ? "sel" : ""}">Nach Strang</button></div>
      ${T.by === "fid" ? (plan ? `<div class="s-two"><label class="s-field">Von FID<input id="tFrom" inputmode="numeric" value="${esc(T.from)}"></label><label class="s-field">Bis FID<input id="tTo" inputmode="numeric" value="${esc(T.to)}"></label></div>`
        : `<div class="s-card"><p>Ohne Plan gibt es keine FIDs – nimm „Nach Strang“ oder lade einen Plan.</p></div>`)
      : `<div class="s-grid2">${(U.lines.length ? U.lines : [{ port: 1, count: 0 }, { port: 2, count: 0 }, { port: 3, count: 0 }, { port: 4, count: 0 }]).map((p, i) => `<button class="s-chip tall ${T.port === i ? "selblue" : ""} ${p.count ? "" : "off"}" data-port="${i}"><b>Port ${p.port}</b><small>${p.count ? p.count + " Lampen" : "keine gefunden"}</small></button>`).join("")}</div>`}
      <div class="s-label">Farbe</div>
      <div class="s-colors">${COLORS.map(([n, c]) => `<button class="s-color ${T.color === c ? "sel" : ""}" data-c="${c}" style="background:${c}" aria-label="${n}"></button>`).join("")}</div>
      <div class="s-label">Tempo</div>
      <div class="s-seg plain">${SPEEDS.map(([n, s]) => `<button data-s="${s}" class="${T.speed === s ? "sel" : ""}">${n}</button>`).join("")}</div>
      <button class="s-big blue" id="sPlay">Chaser starten</button>
      <div class="s-card s-runtext" id="sRun">${runText()}</div>
      <div class="s-two"><button class="s-btn" id="tAll">Alle an</button><button class="s-btn" id="tOff">Alles aus</button></div>`;
  };
  BIND.test = (el) => {
    const T = U.test;
    const sync = () => { const a = $("#tFrom", el), b = $("#tTo", el); if (a) T.from = a.value.trim(); if (b) T.to = b.value.trim(); };
    $$("[data-by]", el).forEach((b) => (b.onclick = () => { sync(); T.by = b.dataset.by; render(); }));
    $$("[data-port]", el).forEach((b) => (b.onclick = () => { T.port = +b.dataset.port; render(); }));
    $$("[data-c]", el).forEach((b) => (b.onclick = () => { sync(); T.color = b.dataset.c; render(); if (U.status.effect) start(!!U.status.effect.all_on); }));
    $$("[data-s]", el).forEach((b) => (b.onclick = () => { sync(); T.speed = +b.dataset.s; render(); if (U.status.effect && !U.status.effect.all_on) start(false); }));
    const params = () => {
      sync();
      if (T.by === "line") { const p = U.lines[T.port]; if (!p) return null; return { source: "line", universe: p.universe, title: `Port ${p.port}` }; }
      if (!hasPlan()) return null;
      return { fid_from: T.from, fid_to: T.to, title: `FID ${T.from}–${T.to}` };
    };
    const start = async (allOn) => {
      const p = params(); if (!p) return toast(T.by === "line" ? "Kein Port gewählt" : "Ohne Plan: „Nach Strang“ nehmen", true);
      const r = await api("/api/simple/walk", { ...p, color: T.color, interval: allOn ? 0 : T.speed, all_on: allOn });
      if (r.ok === false) toast(r.error, true);
    };
    const play = $("#sPlay", el); setPlay(play);
    play.onclick = async () => { if (U.status.effect && !U.status.effect.all_on) await api("/api/simple/stop", {}); else await start(false); };
    $("#tAll", el).onclick = () => start(true);
    $("#tOff", el).onclick = () => api("/api/simple/stop", {});
  };

  // ------------------------------------------------------------ Selbst-Update (nur in der App)
  const UPD = window.NativeUpdate || null;
  U.upd = { state: "none" };
  function updInfo() { try { return UPD ? JSON.parse(UPD.info()) : null; } catch (e) { return null; } }
  window.__update = (o) => {
    const u = U.upd;
    if (o.state === "available") { Object.assign(u, o); try { localStorage.setItem("rdm.upd.last", String(Date.now())); } catch (e) {} UPD.download(o.url); u.state = "downloading"; u.pct = 0; }
    else if (o.state === "current") { u.state = "current"; u.latest = o.latest; if (u.manual) toast(`Aktuell – Version ${updInfo()?.version || o.latest}`); }
    else if (o.state === "downloading") { u.state = "downloading"; u.pct = o.pct; }
    else if (o.state === "ready") { u.state = "ready"; }
    else if (o.state === "installing") { u.state = "installing"; }
    else if (o.state === "done") { u.state = "done"; }
    else if (o.state === "error") { u.state = u.state === "installing" || u.state === "ready" ? "ready" : "error"; u.message = o.message; if (u.manual || u.state === "ready") toast(o.message, true); }
    u.manual = false;
    const b = $("#sUpd"); if (b) { b.outerHTML = updCard(); bindUpd(); } else if (U.screen === "home") render();
  };
  function updCard() {
    const u = U.upd;
    if (!UPD || !["downloading", "ready", "installing"].includes(u.state)) return `<div id="sUpd"></div>`;
    const txt = u.state === "downloading" ? `wird geladen … ${u.pct >= 0 ? u.pct + " %" : ""}` : u.state === "installing" ? "wird installiert …" : "bereit";
    return `<div class="s-card s-upd" id="sUpd"><div><b>Update ${esc(u.latest || "")}</b><span class="s-muted">${txt}</span></div>
      ${u.state === "ready" ? `<button class="s-act amber" id="sUpdGo">Installieren</button>` : `<div class="s-spin sm"></div>`}</div>`;
  }
  function bindUpd() {
    const g = $("#sUpdGo"); if (!g) return;
    g.onclick = () => {
      const r = UPD.install();
      if (r === "permission") toast("Einmalig erlauben: „Apps aus dieser Quelle installieren“ für RDM-Tool – dann zurück und nochmal tippen");
      else if (r === "missing") { U.upd.state = "none"; checkUpdate(true); }
    };
  }
  function checkUpdate(manual) { if (!UPD) return; U.upd.manual = !!manual; if (manual) toast("Suche nach Updates …"); UPD.check(); }
  if (UPD) {
    setTimeout(() => checkUpdate(false), 5000);
    setInterval(() => { if (U.upd.state === "none" || U.upd.state === "current" || U.upd.state === "error") checkUpdate(false); }, 6 * 3600 * 1000);
  }

  // ------------------------------------------------------------ Profi-Werkzeuge (bisherige Oberfläche)
  function showPro() { $("#simple").classList.add("hidden"); document.body.classList.remove("simple-on"); }
  function showSimple() { $("#simple").classList.remove("hidden"); document.body.classList.add("simple-on"); go("home"); }

  // ------------------------------------------------------------ Start
  function mount() {
    const root = document.createElement("div");
    root.id = "simple";
    root.innerHTML = `<div class="s-wrap" id="sMain"></div>
      <div class="s-litbar hidden" id="sLitBar"><span id="sLitText"></span><button id="sLitOff">Aus</button></div>
      <div class="s-sheet hidden" id="sSheet"><div class="s-sheetin"><button class="s-icon s-close" id="sSheetClose" aria-label="Schließen">${ICON.x}</button><div id="sSheetBody"></div></div></div>
      <div class="s-toast hidden" id="sToast"></div>
      <input type="file" id="sFile" class="hidden">`;
    document.body.appendChild(root);
    document.body.classList.add("simple-on");
    $("#sSheetClose").onclick = closeSheet;
    $("#sSheet").onclick = (e) => { if (e.target.id === "sSheet") closeSheet(); };
    $("#sLitOff").onclick = () => api("/api/simple/stop", {});
    $("#sFile").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) loadPlanFile(f); };
    const hb = document.querySelector("header");
    if (hb) { const b = document.createElement("button"); b.className = "pill"; b.id = "btnSimple"; b.textContent = "◀ Einfach"; b.onclick = showSimple; hb.insertBefore(b, hb.firstChild); }
    const oldBack = window.__back;
    window.__back = () => {
      if ($("#simple").classList.contains("hidden")) { if (oldBack && oldBack()) return true; showSimple(); return true; }
      if (!$("#sSheet").classList.contains("hidden")) { closeSheet(); return true; }
      if (U.screen === "visual") { go("check"); return true; }
      if (U.screen !== "home") { go("home"); return true; }
      return false;
    };
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.__simple = { U, go, render };
})();
