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
