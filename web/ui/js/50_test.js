// ------------------------------------------------------------ TESTEN: Chaser nach FID, Strang oder Adresse
async function loadLines() {
  const r = await api("/api/simple/lines", {});
  U.lines = r.ports || []; U.lineNodes = r.nodes || 0;
  const T = U.test;
  if (T.by == null) T.by = hasPlan() ? "fid" : "line";
  if (!U.lines[T.port] || !(U.lines[T.port].count || U.lines[T.port].plan)) { const i = U.lines.findIndex((p) => p.count || p.plan); if (i >= 0) T.port = i; }
  if (hasPlan() && !T.from) { const f = U.patch.fixtures.map((x) => x.fid).filter((x) => x != null); if (f.length) { T.from = String(Math.min(...f)); T.to = String(Math.max(...f)); } }
  if (U.screen === "test") render();
}
const walking = () => !!(U.status.effect && U.status.effect.kind === "walk" && !U.status.effect.all_on);
const manualRun = () => walking() && !U.status.effect.interval;
function runText() {
  const e = U.status.effect, T = U.test;
  if (!e) return T.by === "line" ? "Alle Lampen eines Ports nach Adresse, aufsteigend – auch Lampen ohne RDM aus dem Plan." : T.by === "block" ? "Schritt für Schritt durch Adressblöcke – für Lampen ohne RDM und ohne Plan." : "FID für FID, aufsteigend.";
  if (e.all_on) return `Leuchten: ${esc(e.title || "alle")}`;
  const f = e.fixture || {};
  return `<b>${e.index + 1} von ${e.count}</b> · ${f.fid != null ? "FID " + f.fid + " · " : ""}${f.name && f.fid == null && !/^Adr\./.test(f.name) ? esc(f.name) + " · " : ""}Adr. ${uNum(f.universe)}.${f.address}${f.footprint > 1 ? "–" + (f.address + f.footprint - 1) : ""}${U.test.by === "line" && !f.rdm ? " · ohne RDM" : ""}`;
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
  return header("Testen") + `
    <div class="seg"><button data-by="fid" class="${T.by === "fid" ? "sel" : ""}">Nach FID</button><button data-by="line" class="${T.by === "line" ? "sel" : ""}">Nach Strang</button><button data-by="block" class="${T.by === "block" ? "sel" : ""}">Nach Adresse</button></div>
    ${src}
    ${T.by === "block" ? `<p class="muted small">Setzt alle Kanäle eines Blocks auf voll. Bei Lampen mit Strobe-Kanal lieber „Nach Strang“ mit Plan nehmen.</p>` : `<div class="label">Farbe</div>
    <div class="colors">${COLORS.map(([n, c]) => `<button class="color ${T.color === c ? "sel" : ""}" data-c="${c}" style="background:${c}" aria-label="${n}"></button>`).join("")}</div>`}
    <div class="label">Tempo</div>
    <div class="seg plain">${SPEEDS.map(([n, s]) => `<button data-s="${s}" class="${T.speed === s ? "sel" : ""}">${n}</button>`).join("")}</div>
    ${run && manualRun() ? `<div class="two tall"><button class="big dark" id="tPrev">${ICON.back} vorige</button><button class="big blue" id="tNext">nächste ${ICON.next}</button></div>` : ""}
    <button class="big ${run ? "red" : "blue"}" id="tPlay">${run ? "Stopp" : T.speed === 0 ? "Start (von Hand)" : "Chaser starten"}</button>
    <div class="card runtext" id="tRun">${runText()}</div>
    <div class="two"><button class="btn" id="tAll">Alle an</button><button class="btn" id="tOff">Alles aus</button></div>
    ${PREF.volkeys && T.speed === 0 ? `<p class="muted small centertext">Von Hand: Lautstärke + / − = nächste / vorige Lampe</p>` : ""}`;
};
function testParams() {
  const T = U.test;
  const g = (id) => { const e = $("#" + id); return e ? e.value.trim() : null; };
  if (g("tFrom") != null) T.from = g("tFrom"); if (g("tTo") != null) T.to = g("tTo");
  if (g("bFrom") != null) T.bFrom = g("bFrom"); if (g("bTo") != null) T.bTo = g("bTo"); if (g("bSize") != null) T.bSize = g("bSize");
  const p = U.lines[T.port];
  if (T.by === "line") return p ? { source: "line", universe: p.universe, node_ip: U.lineNodes > 1 ? p.ip : null, title: `Port ${p.port}` } : null;
  if (T.by === "block") return p ? { source: "block", universe: p.universe, from: +T.bFrom || 1, to: +T.bTo || 512, size: +T.bSize || 1, title: `Port ${p.port} · je ${+T.bSize || 1} Kanäle` } : null;
  if (!hasPlan()) return null;
  return { fid_from: T.from, fid_to: T.to, title: `FID ${T.from}–${T.to}` };
}
async function testStart(allOn) {
  const p = testParams(), T = U.test;
  if (!p) { vib("err"); return toast(T.by === "fid" ? "Ohne Plan: „Nach Strang“ oder „Nach Adresse“ nehmen" : "Kein Port – ist der Node verbunden?", true); }
  const r = await api("/api/simple/walk", { ...p, color: T.color, interval: allOn ? 0 : T.speed, all_on: allOn });
  if (r.ok === false) { vib("err"); toast(r.error, true); }
}
async function testStep(d) { if (!manualRun()) return; await api("/api/simple/step", { delta: d }); }
BIND.test = (el) => {
  const T = U.test;
  $$("[data-by]", el).forEach((b) => (b.onclick = () => { testParams(); T.by = b.dataset.by; render(); }));
  $$("[data-port]", el).forEach((b) => (b.onclick = () => { testParams(); T.port = +b.dataset.port; render(); if (walking()) testStart(false); }));
  $$("[data-bs]", el).forEach((b) => (b.onclick = () => { testParams(); T.bSize = +b.dataset.bs; render(); }));
  $$("[data-c]", el).forEach((b) => (b.onclick = () => { testParams(); T.color = b.dataset.c; render(); if (U.status.effect) testStart(!!U.status.effect.all_on); }));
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
