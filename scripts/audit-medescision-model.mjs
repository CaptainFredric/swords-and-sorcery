#!/usr/bin/env node
// Audits a Medescision GLB the way the game uses it, measuring surfaces and distances, never bounding boxes:
//   - the operator's cushion and the patient's mattress, cast straight down at their locators, and the mattress along
//     its whole length (where the bed starts and ends);
//   - every carriage part against the two seated knights (their skinned vertices exported from the game, model space,
//     --knights file; or the brief's boxes when there is none);
//   - the launcher (everything the elevation mount carries) against the carriage and both knights at every aim the game
//     allows, and from that the lowest clear pitch at each yaw (the rig's rearPitch table).
// Usage: node scripts/audit-medescision-model.mjs <model.glb> [--length 0.85] [--knights knights.json] [--json out.json]
// --length shortens the carriage as MedescisionRenderer #shorten does (z ×L, the launcher only moved), for models
// supplied longer than they play.
import fs from 'node:fs';
import * as THREE from 'three';

const args = process.argv.slice(2), file = args[0];
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const L = Number(opt('--length', 1)), knightsFile = opt('--knights', null), jsonOut = opt('--json', null);
const STEP_DEG = Number(opt('--step', 2));
if (!file) { console.error('usage: audit-medescision-model.mjs <model.glb> [--length L] [--knights file] [--json out]'); process.exit(1); }

// ---- the GLB, as nodes with rest transforms and meshes in their own space
const buf = fs.readFileSync(file), jlen = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + jlen).toString()), bin = 20 + jlen + 8;
const parent = {}; g.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => { parent[c] = i; }));
const byName = Object.fromEntries(g.nodes.map((n, i) => [n.name, i]));
const rest = g.nodes.map((n) => ({ p: new THREE.Vector3(...(n.translation ?? [0, 0, 0])), q: new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), s: new THREE.Vector3(...(n.scale ?? [1, 1, 1])) }));
// the game's shortening (MedescisionRenderer #shorten): root children's parts moved and scaled along z; wheels moved
if (L !== 1) {
  const root = byName.MEDESCISION_Root;
  for (const c of g.nodes[root].children ?? []) {
    const name = g.nodes[c].name;
    if (/Wheels_And_Steering/.test(name)) { for (const w of g.nodes[c].children ?? []) rest[w].p.z *= L; continue; }
    if (/Chassis_Suspension_Body/.test(name)) { for (const part of g.nodes[c].children ?? []) { rest[part].p.z *= L; if (!/Harpoon_Turntable/.test(g.nodes[part].name)) rest[part].s.z *= L; } continue; }
    rest[c].p.z *= L; rest[c].s.z *= L;
  }
}
const ints = (acc) => { const a = g.accessors[acc], bv = g.bufferViews[a.bufferView], off = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), [w, f] = { 5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'] }[a.componentType]; return Array.from({ length: a.count }, (_, k) => buf[f](off + k * w)); };
const localTris = {}; // node index -> Float32Array of triangles (9 floats each), node space
g.nodes.forEach((n, i) => {
  if (n.mesh == null) return; const out = [];
  for (const prim of g.meshes[n.mesh].primitives) {
    const a = g.accessors[prim.attributes.POSITION], bv = g.bufferViews[a.bufferView], st = bv.byteStride ?? 12, off = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const P = (k) => [buf.readFloatLE(off + k * st), buf.readFloatLE(off + k * st + 4), buf.readFloatLE(off + k * st + 8)];
    const idx = prim.indices != null ? ints(prim.indices) : Array.from({ length: a.count }, (_, k) => k);
    for (let t = 0; t < idx.length; t += 3) out.push(...P(idx[t]), ...P(idx[t + 1]), ...P(idx[t + 2]));
  }
  localTris[i] = new Float32Array(out);
});
const worldOf = (i, extra = {}) => {
  const m = new THREE.Matrix4();
  for (let k = i; k != null; k = parent[k]) {
    const r = rest[k], q = extra[k] ? r.q.clone().multiply(extra[k]) : r.q;
    m.premultiply(new THREE.Matrix4().compose(r.p, q, r.s));
  }
  return m;
};
const node = (name) => new THREE.Vector3().setFromMatrixPosition(worldOf(byName[name]));
const descendants = (i) => [i, ...(g.nodes[i].children ?? []).flatMap(descendants)];
const trisOf = (indices, extra) => indices.filter((i) => localTris[i]).map((i) => {
  const W = worldOf(i, extra), src = localTris[i], out = new Float32Array(src.length), v = new THREE.Vector3();
  for (let k = 0; k < src.length; k += 3) { v.set(src[k], src[k + 1], src[k + 2]).applyMatrix4(W); out[k] = v.x; out[k + 1] = v.y; out[k + 2] = v.z; }
  return { name: g.nodes[i].name, tris: out };
});

// ---- surfaces: cast straight down
const rayDown = (parts, x, z) => {
  const o = new THREE.Vector3(x, 5, z), d = new THREE.Vector3(0, -1, 0), ray = new THREE.Ray(o, d), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  let best = null;
  for (const { tris } of parts) for (let k = 0; k < tris.length; k += 9) {
    a.fromArray(tris, k); b.fromArray(tris, k + 3); c.fromArray(tris, k + 6);
    if (ray.intersectTriangle(a, b, c, false, hit) && (best == null || hit.y > best)) best = hit.y;
  }
  return best;
};
const all = Object.keys(localTris).map(Number);
const launcherIdx = descendants(byName.Harpoon_Elevation_Mount);
let staticTris = trisOf(all.filter((i) => !launcherIdx.includes(i)));
// parts the game changes at runtime (the straps laid over a patient), as the knights file gives them (model space)
const runtimeParts = knightsFile ? (JSON.parse(fs.readFileSync(knightsFile, 'utf8')).runtimeParts ?? {}) : {};
staticTris = staticTris.map((t) => (runtimeParts[t.name] ? { name: t.name, tris: new Float32Array(runtimeParts[t.name]) } : t));
const seat = node('seat_operator'), bed = node('seat_patient_cradle');
const cushion = rayDown(trisOf([byName.Operator_Seat]), seat.x, seat.z);
const cradleTris = trisOf(descendants(byName.Patient_Cradle).filter((i) => !/Rail|Strap/.test(g.nodes[i].name)));
const mattress = rayDown(cradleTris, bed.x, bed.z);
const profile = [];
for (let z = -1.6; z <= 1.6; z += 0.02) profile.push([+z.toFixed(2), rayDown(cradleTris, 0, z)]);
const bedZ = profile.filter(([, y]) => y != null && y > mattress - 0.2).map(([z]) => z);
const report = { file, lengthScale: L, locators: {}, surfaces: { cushion, mattress, cushionBelowMattress: mattress - cushion, bedFrom: Math.min(...bedZ), bedTo: Math.max(...bedZ) } };
for (const n of ['seat_operator', 'seat_patient_cradle', 'Harpoon_Turntable', 'Harpoon_Elevation_Mount', 'fx_tether_origin', 'fx_harpoon_muzzle', 'patient_release_left', 'exit_operator_rear', 'entry_operator_rear', 'Wheel_RL', 'Steer_Knuckle_FL', 'fp_camera'])
  if (byName[n] != null) report.locators[n] = node(n).toArray().map((v) => +v.toFixed(3));
report.surfaces.profile = profile.filter(([, y]) => y != null).map(([z, y]) => [z, +y.toFixed(3)]);

// ---- the knights: points in model space
let knights;
if (knightsFile) { const k = JSON.parse(fs.readFileSync(knightsFile, 'utf8')); knights = { operator: k.operator, patient: k.patient }; } // { operator: [[x,y,z,part],...], patient: [...] }
else {
  // the brief's boxes (docs/design/medescision-v32-brief.md section 3), moved with the seat (brief seat z −1.33)
  const dz = seat.z - -1.33, box = (x0, x1, y0, y1, z0, z1, step = 0.04) => { const p = []; for (let x = x0; x <= x1 + 1e-9; x += step) for (let y = y0; y <= y1 + 1e-9; y += step) for (let z = z0; z <= z1 + 1e-9; z += step) p.push([x, y, z]); return p; };
  knights = {
    operator: [...box(-0.25, 0.25, 1.12, 1.55, -1.5 + dz, -1.15 + dz), ...box(-0.22, 0.22, 1.55, 1.92, -1.40 + dz, -1.01 + dz), // pelvis/torso, helmet
      ...box(-0.3, 0.3, 1.1, 1.21, -1.25 + dz, -0.82 + dz), ...box(-0.49, 0.49, 0.49, 1.1, -0.95 + dz, -0.67 + dz)],            // thighs, shins and boots
    patient: [...box(-0.5, 0.5, 1.16, 1.45, -0.6, 0.8), ...box(-0.2, 0.2, 1.57, 1.93, -0.73, -0.24), ...box(-0.3, 0.3, 1.4, 1.8, 0.1, 0.4), ...box(-0.9, -0.5, 1.24, 1.4, -0.3, 0.1)],
  };
  report.knightsFrom = 'brief boxes';
}

// ---- distances: triangles binned on a grid, exact point-to-triangle distance near a point
const H = 0.06;
const binTris = (parts) => {
  const grid = new Map(), list = [];
  for (const { name, tris } of parts) for (let k = 0; k < tris.length; k += 9) {
    const id = list.length; list.push({ name, a: new THREE.Vector3().fromArray(tris, k), b: new THREE.Vector3().fromArray(tris, k + 3), c: new THREE.Vector3().fromArray(tris, k + 6) });
    const t = list[id], lo = t.a.clone().min(t.b).min(t.c), hi = t.a.clone().max(t.b).max(t.c);
    for (let x = Math.floor(lo.x / H); x <= Math.floor(hi.x / H); x++) for (let y = Math.floor(lo.y / H); y <= Math.floor(hi.y / H); y++) for (let z = Math.floor(lo.z / H); z <= Math.floor(hi.z / H); z++) {
      const key = `${x},${y},${z}`; let cell = grid.get(key); if (!cell) grid.set(key, cell = []); cell.push(id);
    }
  }
  return { grid, list };
};
const tri = new THREE.Triangle(), closest = new THREE.Vector3();
const nearest = (B, p, within = H) => { // nearest triangle within `within` (≤ H), or null
  const cx = Math.floor(p.x / H), cy = Math.floor(p.y / H), cz = Math.floor(p.z / H); let best = null, seen = new Set();
  for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) {
    for (const id of B.grid.get(`${x},${y},${z}`) ?? []) {
      if (seen.has(id)) continue; seen.add(id); const t = B.list[id];
      tri.set(t.a, t.b, t.c).closestPointToPoint(p, closest); const d = closest.distanceTo(p);
      if (d < within && (!best || d < best.d)) best = { d, name: t.name };
    }
  }
  return best;
};
const binPoints = (pts) => { const grid = new Map(); pts.forEach((p) => { p = p.slice(0, 3); const key = `${Math.floor(p[0] / H)},${Math.floor(p[1] / H)},${Math.floor(p[2] / H)}`; let c = grid.get(key); if (!c) grid.set(key, c = []); c.push(p); }); return grid; };
const nearestPoint = (grid, p) => {
  const cx = Math.floor(p.x / H), cy = Math.floor(p.y / H), cz = Math.floor(p.z / H); let best = Infinity;
  for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++)
    for (const q of grid.get(`${x},${y},${z}`) ?? []) { const d = Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z); if (d < best) best = d; }
  return best;
};

// carriage parts against each knight (the chair under the operator and the mattress under the patient excepted)
const supports = { operator: /^Operator_Seat$/, patient: /^Patient_Cradle$/ };
report.knights = {};
for (const [who, pts] of Object.entries(knights)) {
  const B = binTris(staticTris.filter((t) => !supports[who].test(t.name)));
  const hits = {}; let worst = null; const v = new THREE.Vector3();
  // (each point may carry its knight part as a fourth entry: hits are listed by carriage part and knight part)
  for (const p of pts) { const n = nearest(B, v.set(p[0], p[1], p[2])); if (n) { const key = `${n.name} ← ${p[3] ?? 'knight'}`, h = hits[key];
    if (!h || n.d < h.d) hits[key] = { d: +n.d.toFixed(3), at: p.slice(0, 3).map((x) => +x.toFixed(2)), touching: (h?.touching ?? 0) }; hits[key].touching = (hits[key].touching ?? 0) + (n.d < 0.015 ? 1 : 0);
    if (!worst || n.d < worst.d) worst = { ...n, part: p[3], at: p.slice(0, 3).map((x) => +x.toFixed(2)) }; } }
  report.knights[who] = { points: pts.length, within6cm: hits, closest: worst && { ...worst, d: +worst.d.toFixed(3) } };
}

// ---- the launcher at every aim: sample its surface, find what it comes within 1 cm of
const samplesOf = (idx) => {
  const out = []; // [nodeIndex, local point]
  for (const i of idx) {
    const tris = localTris[i]; if (!tris) continue;
    // node-local samples (in the node's own frame; transformed per pose)
    for (let k = 0; k < tris.length; k += 9) {
      const a = new THREE.Vector3().fromArray(tris, k), b = new THREE.Vector3().fromArray(tris, k + 3), c = new THREE.Vector3().fromArray(tris, k + 6);
      const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / Number(opt('--sample', 0.035))));
      for (let u = 0; u <= n; u++) for (let w = 0; w <= n - u; w++) out.push([i, a.clone().multiplyScalar(1 - (u + w) / n).addScaledVector(b, u / n).addScaledVector(c, w / n)]);
    }
  }
  return out;
};
// the elevation mount's own trunnion sits in the turntable by design; the launcher is tested from the housing out
const moving = launcherIdx.filter((i) => i !== byName.Harpoon_Elevation_Mount);
const samples = samplesOf(moving); console.error(`launcher samples: ${samples.length}`);
const Bcarriage = binTris(staticTris.filter((t) => t.name !== 'Harpoon_Turntable'));
const kGrids = Object.fromEntries(Object.entries(knights).map(([k, pts]) => [k, binPoints(pts)]));
// a coarse occupancy of everything the launcher could meet, so a sample far from all of it costs one lookup
const near = new Set(), cellKey = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
for (const key of [...Bcarriage.grid.keys(), ...Object.values(kGrids).flatMap((gr) => [...gr.keys()])]) {
  const [x, y, z] = key.split(',').map(Number);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) near.add(cellKey(x + a, y + b, z + c));
}
const nearAny = (v) => near.has(cellKey(Math.floor(v.x / H), Math.floor(v.y / H), Math.floor(v.z / H)));
const yawNode = byName.Harpoon_Turntable, pitchNode = byName.Harpoon_Elevation_Mount;
const YAW_MAX = 2.45 * 180 / Math.PI, PITCH_MIN = -0.35 * 180 / Math.PI, PITCH_MAX = 1.25 * 180 / Math.PI, CLEAR = 0.01;
const sweep = [];
for (let yaw = 0; yaw <= YAW_MAX + 1e-6; yaw += STEP_DEG) {
  const row = { yaw: +yaw.toFixed(1), blocked: [] };
  for (const side of [1, -1]) for (let pitch = PITCH_MIN; pitch <= PITCH_MAX + 1e-6; pitch += STEP_DEG) {
    const extra = { [yawNode]: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * yaw * Math.PI / 180), [pitchNode]: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -pitch * Math.PI / 180) };
    const W = {}; for (const i of moving) W[i] = worldOf(i, extra);
    let hit = null; const v = new THREE.Vector3();
    for (const [i, lp] of samples) {
      v.copy(lp).applyMatrix4(W[i]);
      if (!nearAny(v)) continue;
      const n = nearest(Bcarriage, v, CLEAR); if (n) { hit = { what: n.name, d: n.d, part: g.nodes[i].name }; break; }
      for (const [k, gr] of Object.entries(kGrids)) { const d = nearestPoint(gr, v); if (d < 0.03) { hit = { what: `knight:${k}`, d, part: g.nodes[i].name }; break; } }
      if (hit) break;
    }
    if (hit) row.blocked.push({ side, pitch: +pitch.toFixed(1), ...hit, d: +hit.d.toFixed(3) });
  }
  sweep.push(row);
}
// the lowest clear pitch at each yaw (either side): above the highest blocked pitch below the top of the range
report.pitchFloor = sweep.map((r) => {
  const highest = Math.max(-Infinity, ...r.blocked.map((b) => b.pitch));
  return [r.yaw, highest === -Infinity ? null : +(highest + STEP_DEG).toFixed(1), [...new Set(r.blocked.map((b) => `${b.part}→${b.what}`))].join(', ')];
});
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(report, null, 1));
const { profile: _, ...surf } = report.surfaces;
console.log(JSON.stringify({ ...report, surfaces: surf, pitchFloor: report.pitchFloor.filter((r) => r[1] != null) }, null, 1));
