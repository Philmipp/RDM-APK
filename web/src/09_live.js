// ---------------------------------------------------------------- Live-Prüfen: Lampen laufend abfragen
// Während der Prüf-Bildschirm offen ist: TOD der Nodes regelmäßig holen, fehlende Plan-Lampen ab und zu neu suchen
// und bekannte Lampen anpingen. So wird eine Lampe grün, sobald ihr Kabel steckt – und rot, wenn sie verloren geht.
function livePorts() {
  const out = [];
  Object.values(st.nodes).forEach((n) => { if (n.is_controller) return; new Set(Object.values(n.ports)).forEach((pa) => pa >= 0 && out.push([n.ip, pa])); });
  return out;
}
function liveSet(on) {
  on = !!on;
  if (on === LIVE.on) return;
  LIVE.on = on; clearTimeout(LIVE.timer);
  if (on) {
    livePorts().forEach(([ip, pa]) => udpSend(ip, buildTodControl(pa, 3))); // Nodes um Hintergrundsuche bitten (AtcIncOn)
    LIVE.lastFlush = Date.now(); LIVE.timer = setTimeout(liveTick, 600);
  }
  log("info", on ? "Live-Prüfen an" : "Live-Prüfen aus");
  emit("status", statusJson());
}
function missingUniverses() {
  const c = runCheck(), out = new Set();
  c.fixtures.forEach((r) => { if (r.status === "missing") out.add(r.universe); });
  return out;
}
async function ping(d) {
  const r = await rdmRequest(d.uid, CC.GET, PID.DEVICE_INFO, new Uint8Array(0), { quiet: true, bg: true, timeout: 0.6, retries: 0 });
  if (Date.now() < LIVE.quietUntil || !st.devices[d.uid]) return; // während einer Suche nicht werten
  if (r.ok) {
    LIVE.fails[d.uid] = 0;
    const info = decDeviceInfo(r.pd), old = d.info || {}, back = d.dead || d.missing;
    d.dead = false; d.missing = false; d.last_seen = Date.now() / 1000; d.info = info;
    if (back) log("info", `${d.label || d.model || d.uid} antwortet wieder`, d.uid);
    if (old.personality !== info.personality) fetchBasic(d.uid);
    else if (back || old.start_address !== info.start_address || old.footprint !== info.footprint) emit("device", devPublic(d));
  } else if (!r.nack) {
    const n = (LIVE.fails[d.uid] = (LIVE.fails[d.uid] || 0) + 1);
    if (n >= 2 && !d.dead) { d.dead = true; d.missing = true; log("warn", `${d.label || d.model || d.uid} antwortet nicht mehr`, d.uid); emit("device", devPublic(d)); }
  }
}
async function liveTick() {
  if (!LIVE.on) return;
  try {
    const now = Date.now(), ports = livePorts();
    if (!st.busy && ports.length) {
      ports.forEach(([ip, pa]) => udpSend(ip, buildTodRequest(pa)));
      // fehlen Plan-Lampen: alle 20 s eine volle Suche an diesen Universen (Lampen, die noch nie gefunden wurden)
      if (now - LIVE.lastFlush > 20000) {
        LIVE.lastFlush = now;
        const miss = missingUniverses();
        const todo = ports.filter(([, pa]) => miss.has(pa));
        if (todo.length) {
          LIVE.quietUntil = now + (st.settings.discovery_wait + 2) * 1000;
          todo.forEach(([ip, pa]) => { delete todAcc[ip + "|" + pa]; udpSend(ip, buildTodControl(pa, 1)); });
          setTimeout(() => todo.forEach(([ip, pa]) => udpSend(ip, buildTodRequest(pa))), st.settings.discovery_wait * 1000);
        }
      }
      // anpingen: zuerst ein paar fehlende, dann bekannte – nie während einer Suche oder kurz nach einer Bedienung
      if (Date.now() > LIVE.quietUntil && Date.now() - st.lastFg > 2500) {
        const all = Object.values(st.devices).filter((d) => d.info);
        const gone = all.filter((d) => d.dead || d.missing), here = all.filter((d) => !d.dead && !d.missing), t0 = Date.now();
        for (let k = 0; k < Math.min(2, gone.length); k++) await ping(gone[LIVE.di++ % gone.length]);
        for (let k = 0; k < Math.min(30, here.length); k++) {
          if (!LIVE.on || st.busy || Date.now() - t0 > 1500 || Date.now() - st.lastFg < 2500) break;
          await ping(here[LIVE.ai++ % here.length]);
        }
      }
    }
  } catch (e) { console.warn("Live", e); }
  if (LIVE.on) LIVE.timer = setTimeout(liveTick, 2500);
}
