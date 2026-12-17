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
