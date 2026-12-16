// ---------------------------------------------------------------- ZIP (für GDTF und MVR)
async function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = u8.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("keine ZIP-Datei");
  const n = dv.getUint16(e + 10, true), files = {};
  let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true),
      xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    files[name] = { method, data: u8.subarray(start, start + csize) };
  }
  const lower = {}; Object.keys(files).forEach((k) => (lower[k.toLowerCase()] = k));
  return {
    names: Object.keys(files),
    find: (name) => lower[String(name).toLowerCase()],
    async read(name) {
      const f = files[name] || files[lower[String(name).toLowerCase()]];
      if (!f) throw new Error(name + " fehlt im ZIP");
      if (f.method === 0) return f.data;
      if (f.method === 8) return new Uint8Array(await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      throw new Error("ZIP-Kompression " + f.method + " wird nicht unterstützt");
    },
    async text(name) { return new TextDecoder().decode(await this.read(name)); },
  };
}
const kids = (el, tag) => (el ? [...el.children].filter((c) => c.tagName === tag) : []);
const kid = (el, tag) => kids(el, tag)[0] || null;
const path = (el, ...tags) => tags.reduce((acc, t) => acc.flatMap((x) => kids(x, t)), [el]);

// ---------------------------------------------------------------- GDTF
const GDTF_ATTR = [
  [/^NoFeature$/, "none", "NoFunction"], [/^Dimmer\d*$/, "intensity", "Intensity"], [/^Pan$/, "pan", "Pan"], [/^Tilt$/, "tilt", "Tilt"],
  [/^(Pan|Tilt)Rotate/, "effect", "Effect"], [/^ColorAdd_R$/, "red", "ColorIntensity"], [/^ColorAdd_G$/, "green", "ColorIntensity"],
  [/^ColorAdd_B$/, "blue", "ColorIntensity"], [/^ColorAdd_(W|WW|CW)$/, "white", "ColorIntensity"], [/^ColorAdd_(A|RY)$/, "amber", "ColorIntensity"],
  [/^ColorAdd_UV$/, "uv", "ColorIntensity"], [/^ColorAdd_GY$/, "lime", "ColorIntensity"], [/^ColorAdd_C$/, "cyan", "ColorIntensity"],
  [/^ColorAdd_M$/, "magenta", "ColorIntensity"], [/^ColorAdd_Y$/, "yellow", "ColorIntensity"], [/^ColorSub_C$/, "cyan", "ColorIntensity"],
  [/^ColorSub_M$/, "magenta", "ColorIntensity"], [/^ColorSub_Y$/, "yellow", "ColorIntensity"], [/^Color\d$/, "color_wheel", "WheelSlot"],
  [/^Color\d(WheelSpin|WheelIndex|WheelAudio|Spin)/, "color_wheel", "WheelRotation"], [/^(CTO|CTC|CTB)/, "cto", "ColorTemperature"],
  [/^ColorMacro|^ColorMixMSpeed/, "color_macro", "ColorPreset"], [/^Gobo\d$/, "gobo", "WheelSlot"],
  [/^Gobo\d(SelectShake|SelectSpin|SelectEffects)/, "gobo", "WheelShake"], [/^Gobo\d(Pos|WheelSpin|WheelIndex|PosRotate|PosShake)/, "gobo_rot", "WheelRotation"],
  [/^AnimationWheel/, "effect", "Effect"], [/^Prism\d$/, "prism", "Prism"], [/^Prism\dPos/, "prism_rot", "PrismRotation"], [/^Zoom/, "zoom", "Zoom"],
  [/^Focus\d*($|Adjust|Distance)/, "focus", "Focus"], [/^Iris/, "iris", "Iris"], [/^Frost\d*/, "frost", "Frost"],
  [/^Shutter\d$/, "shutter", "ShutterStrobe"], [/^Shutter\dStrobe/, "shutter", "ShutterStrobe"],
  [/^StrobeFrequency|^StrobeDuration|^StrobeModeShutter/, "shutter", "StrobeSpeed"], [/^Blade|^Shaper/, "blade", "BladeInsertion"],
  [/^PositionMSpeed|^PanTiltMode|^PositionEffectRate|^MSpeed/, "pt_speed", "PanTiltSpeed"],
  [/Reset|^Control\d*|LampControl|^Lamp|^Fans|^Display|^Function|^DimmerCurve|^BlackoutMode|^PanTiltBlackout|Mode$/, "control", "Maintenance"],
  [/^Effects|^Fixture/, "effect", "Effect"],
];
function gdtfVal(s) { if (!s || s.toLowerCase() === "none") return null; const [v, b] = s.split("/"); return +v / 256 ** ((+b || 1) - 1); }
function cieHex(s) {
  try {
    const [x, y] = s.split(",").map(Number); if (!(y > 0)) return null;
    const X = x / y, Z = (1 - x - y) / y;
    let r = 3.2406 * X - 1.5372 - 0.4986 * Z, g = -0.9689 * X + 1.8758 + 0.0415 * Z, b = 0.0557 * X - 0.204 + 1.057 * Z;
    const m = Math.max(r, g, b, 1e-6);
    return "#" + [r, g, b].map((c) => Math.round(255 * Math.max(0, c / m) ** (1 / 2.2)).toString(16).padStart(2, "0")).join("");
  } catch (e) { return null; }
}
function shutterKind(fattr, setName, funcName) {
  if (/Strobe$/.test(fattr)) return "Strobe";
  if (fattr.includes("Strobe")) return "Pulse";
  for (const t of [setName.toLowerCase(), funcName.toLowerCase()]) {
    if (t.includes("open") || / on$/.test(t) || t === "on") return "Open";
    if (t.includes("clos") || / off$/.test(t) || t.includes("blackout")) return "Closed";
  }
  return null;
}
const mapAttr = (a) => { for (const [rx, at, ty] of GDTF_ATTR) if (rx.test(a)) return [at, ty]; return ["other", "Generic"]; };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
async function parseGdtf(u8) {
  const z = await unzip(u8);
  const doc = new DOMParser().parseFromString(await z.text("description.xml"), "application/xml");
  const ft = doc.getElementsByTagName("FixtureType")[0];
  if (!ft) throw new Error("keine FixtureType in der GDTF-Datei");
  const wheels = {};
  path(ft, "Wheels", "Wheel").forEach((w) => {
    const gw = /gobo|animation/i.test(w.getAttribute("Name") || "");
    wheels[w.getAttribute("Name") || ""] = kids(w, "Slot").map((s) => { const nm = s.getAttribute("Name") || "", open = /^(open|offen)$/i.test(nm);
      return { type: open ? "Open" : s.getAttribute("MediaFileName") || gw ? "Gobo" : "Color", name: nm, color: open || /^white$/i.test(nm) ? "#ffffff" : cieHex(s.getAttribute("Color") || "") }; });
  });
  const refs = {};
  [...ft.getElementsByTagName("GeometryReference")].forEach((gr) => { const br = kid(gr, "Break"); (refs[gr.getAttribute("Geometry") || ""] ||= []).push(br ? +(br.getAttribute("DMXOffset") || 1) : 1); });
  const modes = path(ft, "DMXModes", "DMXMode").map((m) => {
    const chans = {};
    path(m, "DMXChannels", "DMXChannel").forEach((dc) => {
      const offs = dc.getAttribute("Offset") || "";
      if (!offs || offs.toLowerCase() === "none") return;
      const olist = offs.split(",").map(Number), geo = dc.getAttribute("Geometry") || "", bases = refs[geo] ? refs[geo].map((o) => o - 1) : [0];
      const lc = kid(dc, "LogicalChannel"); if (!lc) return;
      const an = lc.getAttribute("Attribute") || "", [attr, typ] = mapAttr(an), nb = olist.length, funcs = kids(lc, "ChannelFunction"), caps = [];
      funcs.forEach((cf, i) => {
        const lo = gdtfVal(cf.getAttribute("DMXFrom")) || 0, hi = i + 1 < funcs.length ? gdtfVal(funcs[i + 1].getAttribute("DMXFrom")) - 1 / 256 ** (nb - 1) : 255;
        const fattr = cf.getAttribute("Attribute") || an, ftyp = mapAttr(fattr)[1] === "Generic" ? typ : mapAttr(fattr)[1], wheel = cf.getAttribute("Wheel"), sets = kids(cf, "ChannelSet");
        if (sets.length) sets.forEach((cs, j) => {
          const slo = gdtfVal(cs.getAttribute("DMXFrom")); if (slo == null) return;
          const nxt = sets.slice(j + 1).map((s) => gdtfVal(s.getAttribute("DMXFrom"))).find((v) => v != null);
          const shi = nxt != null ? nxt - 1 / 256 ** (nb - 1) : hi, nm = cs.getAttribute("Name") || "";
          let extra = null;
          if (ftyp === "ShutterStrobe") extra = shutterKind(fattr, nm, cf.getAttribute("Name") || "");
          else if (ftyp === "WheelSlot" && wheel) extra = [wheel, +(cs.getAttribute("WheelSlotIndex") || 0)];
          caps.push([+slo.toFixed(3), +shi.toFixed(3), ftyp, nm || cf.getAttribute("Name") || "", extra]);
        });
        else caps.push([+lo.toFixed(3), +hi.toFixed(3), ftyp, cf.getAttribute("Name") || fattr, ftyp === "ShutterStrobe" ? shutterKind(fattr, "", cf.getAttribute("Name") || "") : null]);
      });
      let dv = gdtfVal(dc.getAttribute("Default"));
      const init = (dc.getAttribute("InitialFunction") || "").split(".").pop();
      if (dv == null && funcs.length) { const f0 = funcs.find((cf) => init && cf.getAttribute("Name") === init) || funcs[0]; dv = gdtfVal(f0.getAttribute("Default")); }
      const hv = gdtfVal(dc.getAttribute("Highlight"));
      bases.forEach((base, bi) => olist.forEach((o, lvl) => {
        chans[base + o] = { n: an + (bases.length > 1 ? " " + (bi + 1) : "") + (lvl ? " fine" : ""), a: attr, f: lvl, g: `${geo}:${bi}:${an}`, dv, hv, caps };
      }));
    });
    const fp = Math.max(0, ...Object.keys(chans).map(Number));
    return { name: m.getAttribute("Name") || "", short: "", fp, ch: Array.from({ length: fp }, (_, i) => chans[i + 1] || null) };
  });
  const man = ft.getAttribute("Manufacturer") || "";
  return { id: "gdtf/" + slug(man + "-" + (ft.getAttribute("Name") || "")), source: "GDTF", manufacturer: man,
    model: ft.getAttribute("LongName") || ft.getAttribute("Name") || "", categories: [], rdm: { esta: null, model_id: null }, wheels, modes };
}

// ---------------------------------------------------------------- MVR
function mvrMatrix(txt) {
  if (!txt) return [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0]];
  const g = [...txt.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].split(",").map(Number));
  return g.length === 4 ? [[g[0], g[1], g[2]], g[3]] : [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0]];
}
function mvrCompose([[pu, pv, pw], po], [[cu, cv, cw], co]) {
  const tr = (v) => [0, 1, 2].map((i) => v[0] * pu[i] + v[1] * pv[i] + v[2] * pw[i]);
  const o = tr(co); return [[tr(cu), tr(cv), tr(cw)], [o[0] + po[0], o[1] + po[1], o[2] + po[2]]];
}
async function parseMvr(u8, uoff = -1) {
  const z = await unzip(u8);
  const doc = new DOMParser().parseFromString(await z.text(z.find("GeneralSceneDescription.xml") || "GeneralSceneDescription.xml"), "application/xml");
  const root = doc.documentElement, classes = {};
  [...root.getElementsByTagName("Class")].forEach((c) => (classes[c.getAttribute("uuid")] = c.getAttribute("name") || ""));
  const profiles = {}, errors = [], fixtures = [], trusses = [], inst = [], symdefs = {};
  [...root.getElementsByTagName("Symdef")].forEach((sd) => (symdefs[sd.getAttribute("uuid")] = sd));
  const KIND = { Truss: "truss", SceneObject: "obj", VideoScreen: "screen", Projector: "obj", Support: "obj" };
  async function gdtfFor(spec) {
    if (!spec) return null;
    if (spec in profiles) return profiles[spec];
    const fn = z.find(spec) || z.find(spec + ".gdtf");
    let p = null;
    if (fn) { try { p = await parseGdtf(await z.read(fn)); p.id = "gdtf/" + slug(spec); } catch (e) { errors.push(spec + ": " + e.message); } }
    else errors.push(spec + ": GDTF-Datei fehlt im MVR");
    profiles[spec] = p; return p;
  }
  const txt = (el, t) => { const c = kid(el, t); return c && c.textContent ? c.textContent.trim() : ""; };
  const POWER = /circuit|power|strom|dimmer|abgang|phase|distro/i, LINE = /dmx.?line|data|linie|universe.?name|port/i;
  // Geometrien eines Objekts: Dateien direkt oder über Symbole (Symdef), jeweils mit eigener Lage
  function geoms(el, mat, t, n, l, depth) {
    for (const g of [...el.children]) {
      if (g.tagName === "Geometry3D") { const file = g.getAttribute("fileName"); if (file) inst.push({ file, m: mvrCompose(mat, mvrMatrix(txt(g, "Matrix"))), t, n, l }); }
      else if (g.tagName === "Symbol" && depth < 6) { const sd = symdefs[g.getAttribute("symdef")]; if (sd) geoms(kid(sd, "ChildList") || sd, mvrCompose(mat, mvrMatrix(txt(g, "Matrix"))), t, n, l, depth + 1); }
    }
  }
  // Vectorworks exportiert Traversen oft als normales Objekt: am Namen oder an der Ebene erkennen
  const RX_TRUSS = /^(FD|HD|XD|SD|GP|F|H)\s?\d{2}\b|truss|travers/i, RX_SCREEN = /leinwand|screen|led.?wand|videowall/i;
  const kindOf = (tag, name, layer) => tag === "Truss" || RX_TRUSS.test(name) || /travers|truss/i.test(layer) ? "truss" : tag === "VideoScreen" || RX_SCREEN.test(name) ? "screen" : "obj";
  async function walk(el, mat, layer, group) {
    for (const ch of [...el.children]) {
      const tag = ch.tagName;
      if (!["Fixture", "Truss", "SceneObject", "GroupObject", "FocusPoint", "VideoScreen", "Projector", "Support"].includes(tag)) continue;
      const m = mvrCompose(mat, mvrMatrix(txt(ch, "Matrix")));
      if (tag === "Fixture") {
        const spec = txt(ch, "GDTFSpec"), p = await gdtfFor(spec), addrs = [];
        path(ch, "Addresses", "Address").forEach((a) => { const t = (a.textContent || "").trim(); if (!t) return;
          if (t.includes(".")) { const [u, ad] = t.split("."); addrs.push([+u, +ad]); }
          else { const n = Math.floor(+t); if (n > 0) addrs.push([Math.floor((n - 1) / 512) + 1, ((n - 1) % 512) + 1]); } });
        const [u, a] = addrs[0] || [1 - uoff, 1], fidTxt = txt(ch, "FixtureID"), fidNum = txt(ch, "FixtureIDNumeric");
        let fid = /^\d+$/.test(fidNum) && +fidNum ? +fidNum : (fidTxt.replace(/\D/g, "") ? +fidTxt.replace(/\D/g, "") : null);
        const ud = {}, u0 = kid(ch, "UserData");
        if (u0) [...u0.getElementsByTagName("*")].forEach((e) => { if (!e.children.length && e.textContent.trim()) ud[e.getAttribute("name") || e.getAttribute("key") || e.tagName] = e.textContent.trim(); });
        const mode = txt(ch, "GDTFMode"), model = p ? p.model : (spec.split("@")[1] || ch.getAttribute("name") || ""), pm = p ? getMode(p, mode) : null;
        fixtures.push({ fid: fid || null, name: ch.getAttribute("name") || `${model} ${fidTxt}`, model, mode: mode || null,
          universe: Math.max(0, u + uoff), address: a, footprint: pm ? pm.fp : 1, x: Math.round(m[1][0]), y: Math.round(m[1][1]), z: Math.round(m[1][2]), dir: m[0][2].map((v) => -Math.round(v * 1000) / 1000),
          layer: group || layer, power: Object.entries(ud).find(([k]) => POWER.test(k))?.[1] || "", line: Object.entries(ud).find(([k]) => LINE.test(k))?.[1] || "",
          notes: classes[txt(ch, "Classing")] || "", extra: { ...ud, ...(fidTxt ? { FixtureID: fidTxt } : {}), ...(addrs.length ? {} : { Patch: "nicht gepatcht" }) }, _profile: p ? p.id : null });
      } else if (tag === "Truss") trusses.push({ name: ch.getAttribute("name") || "", x: Math.round(m[1][0]), y: Math.round(m[1][1]), z: Math.round(m[1][2]) });
      if (KIND[tag]) { const gs = kid(ch, "Geometries"), nm = ch.getAttribute("name") || ""; if (gs) geoms(gs, m, kindOf(tag, nm, layer), nm, layer, 0); }
      const cl = kid(ch, "ChildList");
      if (cl) await walk(cl, m, layer, tag === "GroupObject" && ch.getAttribute("name") ? ch.getAttribute("name") : group);
    }
  }
  for (const lay of [...root.getElementsByTagName("Layer")]) { const cl = kid(lay, "ChildList"); if (cl) await walk(cl, mvrMatrix(txt(lay, "Matrix")), lay.getAttribute("name") || "", ""); }
  let g3 = { geo: null, stats: { objects: 0, trusses: 0, models: 0, edges: 0 }, errors: [] };
  if (inst.length) { try { g3 = await mvrGeometry(z, inst); } catch (e) { errors.push("3D-Modelle: " + e.message); } }
  return { fixtures, profiles: Object.values(profiles).filter(Boolean), trusses, errors, geo: g3.geo, geoStats: g3.stats, version: `${root.getAttribute("verMajor")}.${root.getAttribute("verMinor")}` };
}
