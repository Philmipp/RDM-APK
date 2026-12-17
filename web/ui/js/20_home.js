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
