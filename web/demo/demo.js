/* Demo-Start: schnellere Suche, Beispiel-Plan laden, einfache Zeichnung als Plan-Hintergrund
   (in der echten App kommt die Zeichnung aus dem PDF des Lichtplans). */
(() => {
  const post = (p, b) => fetch(p, { method: "POST", body: JSON.stringify(b || {}) }).then((r) => r.json());
  function demoDrawing() {
    const F = window.__sim.fixtures;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    F.forEach((f) => { x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x); y1 = Math.max(y1, f.y); });
    const mx = (x1 - x0) * 0.08 + 600, my = (y1 - y0) * 0.08 + 600;
    x0 -= mx; y0 -= my; x1 += mx; y1 += my;
    const w = x1 - x0, h = y1 - y0, sc = 2200 / Math.max(w, h), cv = document.createElement("canvas");
    cv.width = Math.round(w * sc); cv.height = Math.round(h * sc);
    const c = cv.getContext("2d"), X = (x) => (x - x0) * sc, Y = (y) => (y - y0) * sc;
    c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height);
    for (let g = Math.ceil(x0 / 1000) * 1000; g < x1; g += 1000) { c.strokeStyle = g % 5000 ? "#eceff2" : "#d5d9de"; c.lineWidth = 1; c.beginPath(); c.moveTo(X(g), 0); c.lineTo(X(g), cv.height); c.stroke(); }
    for (let g = Math.ceil(y0 / 1000) * 1000; g < y1; g += 1000) { c.strokeStyle = g % 5000 ? "#eceff2" : "#d5d9de"; c.lineWidth = 1; c.beginPath(); c.moveTo(0, Y(g)); c.lineTo(cv.width, Y(g)); c.stroke(); }
    c.strokeStyle = "#1c1f23"; c.lineWidth = 4; c.strokeRect(X(x0 + mx * 0.55), Y(y0 + my * 0.55), (w - mx * 1.1) * sc, (h - my * 1.1) * sc);
    // Traversen: Lampen gleichen Typs in einer Reihe verbinden
    const rows = {};
    F.forEach((f) => { const k = f.planModel + "|" + Math.round(f.y / 500); (rows[k] ||= []).push(f); });
    c.lineCap = "round";
    Object.values(rows).filter((l) => l.length >= 3).forEach((l, i) => {
      l.sort((a, b) => a.x - b.x);
      const yy = l.reduce((a, f) => a + f.y, 0) / l.length;
      c.strokeStyle = "#5c6470"; c.lineWidth = Math.max(5, 160 * sc);
      c.beginPath(); c.moveTo(X(l[0].x - 300), Y(yy)); c.lineTo(X(l[l.length - 1].x + 300), Y(yy)); c.stroke();
      c.fillStyle = "#2b3138"; c.font = `${Math.max(16, 260 * sc)}px sans-serif`; c.fillText(`T${i + 1}`, X(l[0].x - 300), Y(yy) - Math.max(10, 220 * sc));
    });
    F.forEach((f) => { c.strokeStyle = "#1c1f23"; c.lineWidth = 2; c.fillStyle = "#fff"; c.beginPath(); c.arc(X(f.x), Y(f.y), Math.max(6, 120 * sc), 0, 7); c.fill(); c.stroke(); });
    c.fillStyle = "#4f5761"; c.font = "bold 26px sans-serif"; c.fillText("Beispiel-Messestand · vereinfachte Demo-Zeichnung", 30, cv.height - 30);
    return { data: cv.toDataURL("image/jpeg", 0.8), x0, y0, w, h };
  }
  window.__demoBg = () => post("/api/simple/plan_bg", demoDrawing());
  (async () => {
    await post("/api/settings", { discovery_wait: 1.2 });
    await post("/api/simple/import", { csv: window.DEMO_CSV, name: "Beispiel Messestand", universe_offset: -1 });
    await window.__demoBg();
    const S = window.__ui;
    S.U.patch = await (await fetch("/api/patch")).json();
    S.render();
  })();
})();
