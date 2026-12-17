// ------------------------------------------------------------ Start
function mount() {
  document.body.insertAdjacentHTML("beforeend", `<div id="app"><div class="wrap" id="main"></div></div>
    <div class="litbar hidden" id="litbar"><span id="litText"></span><button id="litOff">Aus</button></div>
    <div class="pvfull hidden" id="pvfull"></div>
    <div class="pvfull hidden" id="viewer"></div>
    <div class="sheet hidden" id="sheet"><div class="sheetin" id="sheetIn"><button class="icon close" id="sheetClose" aria-label="Schließen">${ICON.x}</button><div id="sheetBody"></div></div></div>
    <div class="toast hidden" id="toast"></div>
    <input type="file" id="file" class="hidden">`);
  $("#sheetClose").onclick = closeSheet;
  $("#sheet").onclick = (e) => { if (e.target.id === "sheet") closeSheet(); };
  $("#litOff").onclick = () => api("/api/simple/stop", {});
  $("#file").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) loadPlanFile(f); };
  applyTheme();
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
window.__ui = { U, go, render, back, PREF, applyTheme, PV, PlanView, protocolPdf, problems, savePref, VW, TP, openViewer, fixtureSheet };
