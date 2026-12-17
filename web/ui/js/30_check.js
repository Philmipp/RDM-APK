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
