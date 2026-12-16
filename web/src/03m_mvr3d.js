// ---------------------------------------------------------------- 3D-Modelle aus dem MVR (3DS, glTF) → Kanten fürs Drahtgitter
// Koordinaten wie im MVR: Millimeter, Z nach oben.
function parse3ds(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), V = [], F = [];
  let base = 0;
  const walk = (p, end) => {
    while (p + 6 <= end) {
      const id = dv.getUint16(p, true), len = dv.getUint32(p + 2, true);
      if (len < 6 || p + len > end) break;
      if (id === 0x4d4d || id === 0x3d3d || id === 0x4100) walk(p + 6, p + len);
      else if (id === 0x4000) { let q = p + 6; while (q < p + len && u8[q]) q++; walk(q + 1, p + len); }
      else if (id === 0x4110) { const n = dv.getUint16(p + 6, true); base = V.length / 3; if (8 + n * 12 <= len) for (let i = 0; i < n * 3; i++) V.push(dv.getFloat32(p + 8 + i * 4, true)); }
      else if (id === 0x4120) { const n = dv.getUint16(p + 6, true); if (8 + n * 8 <= len) for (let i = 0; i < n; i++) { const q = p + 8 + i * 8; F.push(base + dv.getUint16(q, true), base + dv.getUint16(q + 2, true), base + dv.getUint16(q + 4, true)); } }
      p += len;
    }
  };
  walk(0, u8.length);
  return { V, F };
}
// glTF (GLB): Meter, Y nach oben → Millimeter, Z nach oben
function parseGlb(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("kein GLB");
  let p = 12, json = null, bin = null;
  while (p + 8 <= u8.length) {
    const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true), data = u8.subarray(p + 8, p + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data)); else if (type === 0x004e4942 && !bin) bin = data;
    p += 8 + len;
  }
  if (!json) throw new Error("GLB ohne Inhalt");
  const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COMP = { SCALAR: 1, VEC3: 3 };
  const acc = (i) => {
    const a = (json.accessors || [])[i]; if (!a || a.bufferView == null || !bin || !COMP[a.type] || !SIZE[a.componentType]) return null;
    const bv = json.bufferViews[a.bufferView]; if ((bv.buffer || 0) !== 0) return null;
    const nc = COMP[a.type], sz = SIZE[a.componentType], stride = bv.byteStride || nc * sz, off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    if (off + (a.count - 1) * stride + nc * sz > bin.length) return null;
    const d = new DataView(bin.buffer, bin.byteOffset, bin.byteLength), out = a.componentType === 5126 ? new Float32Array(a.count * nc) : new Uint32Array(a.count * nc);
    const rd = { 5120: (o) => d.getInt8(o), 5121: (o) => d.getUint8(o), 5122: (o) => d.getInt16(o, true), 5123: (o) => d.getUint16(o, true), 5125: (o) => d.getUint32(o, true), 5126: (o) => d.getFloat32(o, true) }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < nc; c++) out[k * nc + c] = rd(off + k * stride + c * sz);
    return out;
  };
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const local = (n) => {
    if (n.matrix) return n.matrix;
    const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], [x, y, z, w] = q;
    return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
      2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
      2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
  };
  const V = [], F = [], nodes = json.nodes || [];
  const put = (m, x, y, z) => { const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14]; V.push(X * 1000, -Z * 1000, Y * 1000); };
  const visit = (i, pm, depth) => {
    const n = nodes[i]; if (!n || depth > 24) return;
    const m = mul(pm, local(n));
    if (n.mesh != null) ((json.meshes[n.mesh] || {}).primitives || []).forEach((pr) => {
      if ((pr.mode ?? 4) !== 4 || !pr.attributes || pr.attributes.POSITION == null) return;
      const pos = acc(pr.attributes.POSITION), base = V.length / 3;
      if (pos) {
        for (let k = 0; k < pos.length; k += 3) put(m, pos[k], pos[k + 1], pos[k + 2]);
        const idx = pr.indices != null ? acc(pr.indices) : null;
        if (idx) for (let k = 0; k + 2 < idx.length; k += 3) F.push(base + idx[k], base + idx[k + 1], base + idx[k + 2]);
        else for (let k = 0; k + 2 < pos.length / 3; k += 3) F.push(base + k, base + k + 1, base + k + 2);
      } else {                                                   // komprimiert (Draco): wenigstens der Quader aus min/max
        const a = json.accessors[pr.attributes.POSITION]; if (!a || !a.min || !a.max) return;
        for (let c = 0; c < 8; c++) put(m, c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2]);
        [[0, 1, 3], [0, 3, 2], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 3, 7], [1, 7, 5]].forEach((t) => F.push(base + t[0], base + t[1], base + t[2]));
      }
    });
    (n.children || []).forEach((c) => visit(c, m, depth + 1));
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], sc = (json.scenes || [])[json.scene || 0];
  const roots = sc && sc.nodes ? sc.nodes : nodes.map((_, i) => i).filter((i) => !nodes.some((n) => (n.children || []).includes(i)));
  roots.forEach((r) => visit(r, I, 0));
  return { V, F };
}
// Aus den Dreiecken die Kanten, die man sieht: Ränder und Knicke. Zu viele → die längsten behalten.
function meshEdges(V, F, cap = 3000) {
  const nv = V.length / 3; if (!nv) return null;
  const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) { const v = V[i * 3 + c]; if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v; }
  if (!bb.every(Number.isFinite)) return null;
  if (F.length / 3 > 400000) return { bb, v: new Float32Array(0), e: new Uint32Array(0), all: 0 };   // riesiges Modell: nur Quader
  const map = new Map(), id = new Uint32Array(nv), W = [];
  for (let i = 0; i < nv; i++) { const k = Math.round(V[i * 3] * 2) + "," + Math.round(V[i * 3 + 1] * 2) + "," + Math.round(V[i * 3 + 2] * 2); let j = map.get(k); if (j === undefined) { j = W.length / 3; map.set(k, j); W.push(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); } id[i] = j; }
  const nw = W.length / 3, nf = F.length / 3, N = new Float32Array(nf * 3), E = new Map();
  for (let f = 0; f < nf; f++) {
    const a = id[F[f * 3]], b = id[F[f * 3 + 1]], c = id[F[f * 3 + 2]]; if (a === undefined || b === undefined || c === undefined || a === b || b === c || a === c) continue;
    const ux = W[b * 3] - W[a * 3], uy = W[b * 3 + 1] - W[a * 3 + 1], uz = W[b * 3 + 2] - W[a * 3 + 2], vx = W[c * 3] - W[a * 3], vy = W[c * 3 + 1] - W[a * 3 + 1], vz = W[c * 3 + 2] - W[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (!(l > 1e-9)) continue;
    N[f * 3] = nx / l; N[f * 3 + 1] = ny / l; N[f * 3 + 2] = nz / l;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * nw + q : q * nw + p, e = E.get(k); if (!e) E.set(k, [f, -1, 1]); else { if (e[1] < 0) e[1] = f; e[2]++; } }
  }
  const COS = Math.cos(18 * Math.PI / 180); let keep = [];
  E.forEach((e, k) => {
    if (e[2] === 2 && Math.abs(N[e[0] * 3] * N[e[1] * 3] + N[e[0] * 3 + 1] * N[e[1] * 3 + 1] + N[e[0] * 3 + 2] * N[e[1] * 3 + 2]) > COS) return;
    const q = k % nw, p = (k - q) / nw; keep.push([p, q, Math.hypot(W[p * 3] - W[q * 3], W[p * 3 + 1] - W[q * 3 + 1], W[p * 3 + 2] - W[q * 3 + 2])]);
  });
  const all = keep.length;
  keep.sort((a, b) => b[2] - a[2]); if (keep.length > cap) keep = keep.slice(0, cap);
  const used = new Map(), v = [], e = new Uint32Array(keep.length * 2);
  const vid = (i) => { let j = used.get(i); if (j === undefined) { j = v.length / 3; used.set(i, j); v.push(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]); } return j; };
  keep.forEach((k, i) => { e[i * 2] = vid(k[0]); e[i * 2 + 1] = vid(k[1]); });
  return { bb, v: new Float32Array(v), e, all };
}
// Alle Geometrien der Szene laden. inst: [{file, m, t, n}] aus parseMvr
async function mvrGeometry(z, inst) {
  const files = [...new Set(inst.map((i) => i.file))], meshes = {}, errors = [];
  let n = 0;
  for (const file of files) {
    const fn = z.find(file) || z.find(file + ".3ds"); if (!fn) continue;
    try {
      const u8 = await z.read(fn); if (u8.length > 60e6) continue;
      const raw = /\.(glb|gltf)$/i.test(fn) ? parseGlb(u8) : parse3ds(u8), m = meshEdges(raw.V, raw.F);
      if (m) meshes[file] = m;
    } catch (e) { if (errors.length < 5) errors.push(`${file}: ${e.message}`); }
    if (++n % 40 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  // Gesamtmenge begrenzen (Speicher und Zeichenzeit): je Modell die längsten Kanten behalten
  const BUDGET = 160000; let total = 0; Object.values(meshes).forEach((m) => (total += m.e.length / 2));
  if (total > BUDGET) { const k = BUDGET / total; Object.values(meshes).forEach((m) => { const keep = Math.max(12, Math.floor(m.e.length / 2 * k)); if (keep * 2 < m.e.length) { m.e = m.e.slice(0, keep * 2);
    const used = new Map(), v = []; for (let i = 0; i < m.e.length; i++) { let j = used.get(m.e[i]); if (j === undefined) { j = v.length / 3; used.set(m.e[i], j); v.push(m.v[m.e[i] * 3], m.v[m.e[i] * 3 + 1], m.v[m.e[i] * 3 + 2]); } m.e[i] = j; } m.v = new Float32Array(v); } }); }
  const keys = Object.keys(meshes), idx = {}; keys.forEach((k, i) => (idx[k] = i));
  const b64 = (ta) => B64.enc(new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength));
  const r = (v, d) => Math.round(v * d) / d;
  const layers = [...new Set(inst.map((i) => i.l || ""))];
  const out = {
    layers,
    meshes: keys.map((k) => { const m = meshes[k], small = m.v.length / 3 < 65536; return { bb: m.bb.map((v) => r(v, 10)), v: b64(m.v), e: b64(small ? new Uint16Array(m.e) : m.e), w: small ? 16 : 32 }; }),
    inst: inst.filter((i) => i.file in idx).map((i) => ({ k: idx[i.file], t: i.t, n: i.n, l: layers.indexOf(i.l || ""), m: [...i.m[0][0], ...i.m[0][1], ...i.m[0][2]].map((v) => r(v, 100000)).concat(i.m[1].map((v) => r(v, 10))) })),
  };
  let edges = 0; out.inst.forEach((i) => (edges += meshes[keys[i.k]].e.length / 2));
  return { geo: out.inst.length ? out : null, stats: { objects: out.inst.length, trusses: out.inst.filter((i) => i.t === "truss").length, models: keys.length, edges }, errors };
}
