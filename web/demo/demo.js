/* Demo-Start: schnellere Discovery, Messestand-Plan laden */
(async () => {
  const post = (p, b) => fetch(p, { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
  await post("/api/settings", { discovery_wait: 1.2 });
  await post("/api/patch/import", { csv: window.DEMO_CSV, universe_offset: -1, replace: true });
  await post("/api/simple/plan_source", { source: "Beispiel Messestand" });
  const S = window.__simple;
  S.U.patch = await (await fetch("/api/patch")).json();
  S.render();
})();
