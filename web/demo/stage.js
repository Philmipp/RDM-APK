/* Demo: Bühnenansicht – zeigt, was die simulierten Lampen gerade machen (aus dem DMX, das die App sendet). */
(() => {
  const sim = window.__sim;
  const box = document.createElement("div");
  box.id = "stage";
  box.innerHTML = `<div class="st-bar"><span><b>Bühne</b> · Simulation Messestand</span><button id="stToggle" aria-label="Bühne ein- oder ausklappen">einklappen</button></div>
    <canvas id="stCanvas"></canvas><div class="st-hint">Fehler im Demo-Rig: kein Signal bei FID 3, 4, 5, 201 und 110 · FID 13 falsch adressiert · FID 21–23 und 204 im falschen Modus · WashX ohne RDM</div>`;
  document.body.appendChild(box);
  document.body.classList.add("with-stage");
  const cv = box.querySelector("canvas"), ctx = cv.getContext("2d");
  box.querySelector("#stToggle").onclick = () => {
    const c = document.body.classList.toggle("stage-min");
    box.querySelector("#stToggle").textContent = c ? "Bühne zeigen" : "einklappen";
    resize();
  };
  let W = 0, H = 0, dpr = 1;
  function resize() {
    const r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
    W = r.width; H = r.height; cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
  }
  window.addEventListener("resize", resize);
  setTimeout(resize, 50);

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
    F.forEach((f) => {
      const X = ox + (f.x - x0) * sc, Y = oy + (f.y - y0) * sc, [w, h] = (SIZE[f.planModel] || [6, 6]).map((v) => v * k);
      let c = sim.color(f);
      const ident = f.alive && f.identify;
      if (ident) c = blink ? [255, 255, 255] : [40, 40, 40];
      const lit = c && c[0] + c[1] + c[2] > 12;
      if (lit) { ctx.shadowColor = `rgb(${c})`; ctx.shadowBlur = 14 * k; ctx.fillStyle = `rgb(${c})`; }
      else { ctx.shadowBlur = 0; ctx.fillStyle = "#1d2126"; }
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X - w / 2, Y - h / 2, w, h, Math.min(w, h) / 2) : ctx.rect(X - w / 2, Y - h / 2, w, h); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = ident ? 2.5 : 1; ctx.strokeStyle = ident ? "#f5a524" : lit ? "rgba(255,255,255,.35)" : "#3a414a"; ctx.stroke();
      if (big) { ctx.fillStyle = lit ? "#e5e7ea" : "#6b737d"; ctx.font = "10px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(f.fid, X, Y + h / 2 + 11); }
    });
  }
  requestAnimationFrame(frame);
})();
