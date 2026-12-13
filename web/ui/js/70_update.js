// ------------------------------------------------------------ Selbst-Update (nur in der App)
function updInfo() { try { return UPD ? JSON.parse(UPD.info()) : null; } catch (e) { return null; } }
window.__update = (o) => {
  const u = U.upd;
  if (o.state === "available") { Object.assign(u, o); UPD.download(o.url); u.state = "downloading"; u.pct = 0; }
  else if (o.state === "current") { u.state = "current"; u.latest = o.latest; if (u.manual) toast(`Aktuell – Version ${updInfo()?.version || o.latest}`); }
  else if (o.state === "downloading") { u.state = "downloading"; u.pct = o.pct; }
  else if (o.state === "ready") { u.state = "ready"; }
  else if (o.state === "installing") { u.state = "installing"; }
  else if (o.state === "done") { u.state = "done"; }
  else if (o.state === "error") { u.state = u.state === "installing" || u.state === "ready" ? "ready" : "error"; u.message = o.message; if (u.manual || u.state === "ready") toast(o.message, true); }
  u.manual = false;
  const b = $("#upd"); if (b) { b.outerHTML = updCard(); bindUpd(); }
};
function updCard() {
  const u = U.upd;
  if (!UPD || !["downloading", "ready", "installing"].includes(u.state)) return `<div id="upd"></div>`;
  const txt = u.state === "downloading" ? `wird geladen … ${u.pct >= 0 ? u.pct + " %" : ""}` : u.state === "installing" ? "wird installiert …" : "bereit";
  return `<div class="card upd" id="upd"><div><b>Update ${esc(u.latest || "")}</b><span class="muted">${txt}</span></div>
    ${u.state === "ready" ? `<button class="act amber" id="updGo">Installieren</button>` : `<div class="spin sm"></div>`}</div>`;
}
function bindUpd() {
  const g = $("#updGo"); if (!g) return;
  g.onclick = () => {
    const r = UPD.install();
    if (r === "permission") toast("Einmalig erlauben: „Apps aus dieser Quelle installieren“ für RDM-Tool – dann zurück und nochmal tippen");
    else if (r === "missing") { U.upd.state = "none"; checkUpdate(true); }
  };
}
function checkUpdate(manual) { if (!UPD) return; U.upd.manual = !!manual; if (manual) toast("Suche nach Updates …"); UPD.check(); }
if (UPD) {
  setTimeout(() => checkUpdate(false), 5000);
  setInterval(() => { if (["none", "current", "error"].includes(U.upd.state)) checkUpdate(false); }, 6 * 3600 * 1000);
}
