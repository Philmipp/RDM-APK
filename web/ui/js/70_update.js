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
