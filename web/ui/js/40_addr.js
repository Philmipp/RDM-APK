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
