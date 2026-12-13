/* Demo: Bühnenansicht – zeigt, was die simulierten Lampen gerade machen (aus dem DMX, das die App sendet).
   Antippen einer Lampe zieht bzw. steckt ihr Kabel; „Node aus“ trennt den simulierten EP4. */
(() => {
  const sim = window.__sim;
  const box = document.createElement("div");
  box.id = "stage";
  box.innerHTML = `<div class="st-bar"><span><b>Bühne</b> · Simulation</span><span class="st-btns"><button id="stNode">Node aus</button><button id="stToggle" aria-label="Bühne ein- oder ausklappen">einklappen</button></span></div>
    <canvas id="stCanvas"></canvas><div class="st-msg" id="stMsg"></div>
    <div class="st-hint">Lampe antippen = Kabel ziehen oder stecken. Fehler im Demo-Rig: kein Signal bei FID 3, 4, 5, 201 und 110 · FID 13 falsch adressiert · FID 21–23 und 204 im falschen Modus · WashX ohne RDM</div>`;
  document.body.appendChild(box);
  document.body.classList.add("with-stage");
  const cv = box.querySelector("canvas"), ctx = cv.getContext("2d"), msg = box.querySelector("#stMsg");
  let msgT;
  const say = (t) => { msg.textContent = t; msg.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => msg.classList.remove("on"), 2200); };
  box.querySelector("#stToggle").onclick = () => {
    const c = document.body.classList.toggle("stage-min");
    box.querySelector("#stToggle").textContent = c ? "Bühne zeigen" : "einklappen";
    resize();
  };
  box.querySelector("#stNode").onclick = (e) => {
    const on = !sim.nodeOn(); sim.setNode(on);
    e.target.textContent = on ? "Node aus" : "Node an";
    say(on ? "Node wieder verbunden" : "Node getrennt – die App findet ihn nicht mehr");
  };
  let W = 0, H = 0, dpr = 1, pts = [];
  function resize() {
    const r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
    W = r.width; H = r.height; cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
  }
  window.addEventListener("resize", resize);
  setTimeout(resize, 50);
  cv.addEventListener("click", (e) => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 18;
    pts.forEach(([f, X, Y]) => { const d = Math.hypot(X - x, Y - y); if (d < bd) { bd = d; best = f; } });
    if (!best) return;
    const on = sim.toggle(best);
    say(`FID ${best.fid} (${best.planModel}): Kabel ${on ? "gesteckt" : "gezogen"}`);
  });

  const SIZE = { "SGM Q-8 RGBW": [16, 5], "SGM P-6 RGBW": [9, 9], "Roxx E.Show TW": [7, 7], "WashX.432": [5, 5] };
  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (t - last < 45 || !W || document.body.classList.contains("stage-min")) return;
    last = t;
    const F = sim.fixtures; if (!F.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    F.forEach((f) => { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); y0 = Math.min(y0, f.y); y1 = Math.max(y1, f.y); });
    const m = 22, sc = Math.min((W - 2 * m) / (x1 - x0 || 1), (H - 2 * m) / (y1 - y0 || 1));
    const ox = (W - (x1 - x0) * sc) / 2, oy = (H - (y1 - y0) * sc) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#07080a"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#15181c"; ctx.lineWidth = 1;
    for (let gx = 0; gx <= x1; gx += 2000) { const X = ox + (gx - x0) * sc; ctx.beginPath(); ctx.moveTo(X, oy - 10); ctx.lineTo(X, oy + (y1 - y0) * sc + 10); ctx.stroke(); }
    for (let gy = 0; gy <= y1; gy += 2000) { const Y = oy + (gy - y0) * sc; ctx.beginPath(); ctx.moveTo(ox - 10, Y); ctx.lineTo(ox + (x1 - x0) * sc + 10, Y); ctx.stroke(); }
    const blink = Math.floor(t / 160) % 2 === 0, big = W > 520, k = Math.max(0.7, Math.min(1.4, W / 420));
    pts = [];
    F.forEach((f) => {
      const X = ox + (f.x - x0) * sc, Y = oy + (f.y - y0) * sc, [w, h] = (SIZE[f.planModel] || [6, 6]).map((v) => v * k);
      pts.push([f, X, Y]);
      let c = sim.nodeOn() ? sim.color(f) : null;
      const ident = f.alive && f.identify && sim.nodeOn();
      if (ident) c = blink ? [255, 255, 255] : [40, 40, 40];
      const lit = c && c[0] + c[1] + c[2] > 12;
      if (lit) { ctx.shadowColor = `rgb(${c})`; ctx.shadowBlur = 14 * k; ctx.fillStyle = `rgb(${c})`; }
      else { ctx.shadowBlur = 0; ctx.fillStyle = "#1d2126"; }
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X - w / 2, Y - h / 2, w, h, Math.min(w, h) / 2) : ctx.rect(X - w / 2, Y - h / 2, w, h); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = ident ? 2.5 : 1; ctx.strokeStyle = ident ? "#f5a524" : !f.alive ? "#b3261e" : lit ? "rgba(255,255,255,.35)" : "#3a414a"; ctx.stroke();
      if (!f.alive) { ctx.strokeStyle = "#d63a2f"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X - 4, Y - 4); ctx.lineTo(X + 4, Y + 4); ctx.moveTo(X + 4, Y - 4); ctx.lineTo(X - 4, Y + 4); ctx.stroke(); }
      if (big) { ctx.fillStyle = lit ? "#e5e7ea" : "#6b737d"; ctx.font = "10px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(f.fid, X, Y + h / 2 + 11); }
    });
  }
  requestAnimationFrame(frame);
})();
