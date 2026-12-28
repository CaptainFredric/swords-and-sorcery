// The Spellblade's armour, audited the way a player sees it: every key clip posed offline on the shipped model (the
// same sampler as the client, glbPose.mjs), its plates skinned, and two faults looked for that a still in the Armory
// can miss and a playtest finds:
//   tears: an edge of a rigid plate pulled long, because its vertices follow different bones (the breastplate's
//          armpit vertices that went up with the arm; the greaves' seam at the knee);
//   holes: lines of sight that pass clean through the body (the open-sided cuirass under a raised arm, before the
//          core filled it);
//   pokes: what is worn beneath coming out through the plate over it (the undersuit through the cuirass in a cut);
//   the helmet: closed plates, left the mirror of right, its light a thin line and not a lamp (a sculpted one was all
//          three at fault), and held level by the clips a knight stands and walks in.
// Cloth (the tabards, the cape) is never counted as torn (the client moves it itself) but does count as cover; the
// props (the sword, the flag) are left out.
import { loadGlb, localPose, worldMatrices, multiply, apply } from './glbPose.mjs';
import { readAccessor } from './glbSkin.mjs';
import { facingPitch, LEVELLED } from './spellbladeHeadLevel.mjs';
import { pauldronFollow } from '../../client/game/pauldronFollow.mjs';
import { cuffAngle } from '../../client/game/swordFist.mjs';

// the game sets each pauldron itself every frame (SpellbladeAnimator #followPauldrons): its upper arm's rest turn, slerped
// toward the arm's turn by pauldronFollow, at the arm's position; the clips' own pauldron keys are never seen
const slerp = (a, b, t) => {
  let d = a.reduce((x, v, i) => x + v * b[i], 0); const bb = d < 0 ? b.map((x) => -x) : b; d = Math.abs(d);
  if (d > 0.9995) { const v = a.map((x, i) => x + (bb[i] - x) * t); const l = Math.hypot(...v); return v.map((x) => x / l); }
  const th = Math.acos(d), sn = Math.sin(th), wa = Math.sin((1 - t) * th) / sn, wb = Math.sin(t * th) / sn;
  return a.map((x, i) => x * wa + bb[i] * wb);
};
function gamePauldrons(model, pose) {
  const { gltf } = model;
  for (const side of ['L', 'R']) {
    const p = gltf.nodes.findIndex((n) => n.name === `pauldron.${side}`), u = gltf.nodes.findIndex((n) => n.name === `upper_arm.${side}`);
    if (p < 0 || u < 0) continue;
    const rest = gltf.nodes[p].rotation ?? [0, 0, 0, 1], q = pose[u].r;
    const turn = (2 * Math.acos(Math.min(1, Math.abs(rest.reduce((x, v, i) => x + v * q[i], 0))))) * 180 / Math.PI;
    pose[p] = { ...pose[p], r: slerp(rest, q, pauldronFollow(turn)), t: pose[u].t };
  }
  return pose;
}

// and the sword fist slid round its grip to the cuff, the same way (client/game/swordFist.mjs)
function gameFist(model, pose) {
  const { nodes } = model.gltf, ix = (name) => nodes.findIndex((n) => n.name === name), f = ix('fist.R');
  if (f < 0) return pose;
  const { axis, zero, cuff } = nodes[f].extras, world = worldMatrices(model, pose), hand = world[ix('hand.R')];
  const p = apply(world[ix('forearm.R')], cuff).map((x, i) => x - hand[12 + i]);
  const { angle } = cuffAngle([0, 1, 2].map((c) => hand[c * 4] * p[0] + hand[c * 4 + 1] * p[1] + hand[c * 4 + 2] * p[2]), { centre: nodes[f].translation, axis, zero });
  pose[f] = { ...pose[f], r: [...axis.map((x) => x * Math.sin(angle / 2)), Math.cos(angle / 2)] };
  return pose;
}

export const AUDIT_CLIPS = Object.freeze(['Idle', 'Walk', 'Run', 'Sprint', 'Guard', 'Stagger', 'Cast', 'Slash_1', 'Slash_2', 'Slash_3', 'GuardCut_1', 'GuardCut_2', 'GuardCut_3', 'Sunder_Strike', 'Overhead_Raise_Test']);
export const RIGID_MESHES = /^(Boot|Breastplate|Gauntlet|Greave|Helmet|Pauldron|Visor|InnerSkeletonCore)/;
// an edge is torn when it grows by this much (metres) in some frame
export const TEAR = 0.06;
const FRAMES = 10;

// what can block a line of sight: everything worn, the cloth too (not the sword, the palm's rune or the flag)
// (the backplate, the cuirass's side plates and the gorget drawn with them are worn plates too)
export const COVER_MESHES = /^(Boot|Breastplate|Backplate|Cuirass|Gauntlet|Greave|Helmet|Pauldron|Visor|InnerSkeletonCore|Undersuit|Tabard|Crest)/;

function meshParts(model) {
  const { gltf } = model;
  const parts = [];
  for (const node of gltf.nodes) {
    if (node.mesh == null || node.skin == null) continue;
    const mesh = gltf.meshes[node.mesh];
    if (!COVER_MESHES.test(mesh.name)) continue;
    for (const prim of mesh.primitives) {
      const pos = readAccessor(model, prim.attributes.POSITION).data;
      const joints = readAccessor(model, prim.attributes.JOINTS_0).data;
      const weights = readAccessor(model, prim.attributes.WEIGHTS_0).data;
      const index = readAccessor(model, prim.indices).data;
      const seen = new Set(), edges = [];
      for (let t = 0; t < index.length; t += 3) {
        for (const [a, b] of [[index[t], index[t + 1]], [index[t + 1], index[t + 2]], [index[t + 2], index[t]]]) {
          const key = a < b ? a * 1e7 + b : b * 1e7 + a;
          if (seen.has(key)) continue;
          seen.add(key);
          const rest = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
          if (rest > 1e-5) edges.push(a, b, rest);
        }
      }
      parts.push({ mesh: mesh.name, rigid: RIGID_MESHES.test(mesh.name), pos, joints, weights, index, edges });
    }
  }
  return parts;
}

function skin(part, palette) {
  const { pos, joints, weights } = part, n = pos.length / 3, out = new Float32Array(n * 3);
  for (let v = 0; v < n; v += 1) {
    const q = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 4; k += 1) {
      const w = weights[v * 4 + k];
      if (!w) continue;
      const r = apply(palette[joints[v * 4 + k]], q);
      x += r[0] * w; y += r[1] * w; z += r[2] * w;
    }
    out[v * 3] = x; out[v * 3 + 1] = y; out[v * 3 + 2] = z;
  }
  return out;
}

// Möller–Trumbore, both faces: the distance along the ray, or Infinity (a hair of slack at the edges, so a line
// running exactly along a seam between two triangles is not counted as passing between them)
const EDGE = 1e-4;
function hit(o, d, p, a, b, c) {
  const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
  const e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
  const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
  const det = e1x * hx + e1y * hy + e1z * hz;
  if (Math.abs(det) < 1e-12) return Infinity;
  const f = 1 / det, sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2];
  const u = f * (sx * hx + sy * hy + sz * hz);
  if (u < -EDGE || u > 1 + EDGE) return Infinity;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = f * (d[0] * qx + d[1] * qy + d[2] * qz);
  if (v < -EDGE || u + v > 1 + EDGE) return Infinity;
  const t = f * (e2x * qx + e2y * qy + e2z * qz);
  return t > 0 ? t : Infinity;
}

// ---- what is worn beneath coming out through what is worn over it ----
const PLATES = /^(Breastplate|Greave|Gauntlet)/, BENEATH = /^(Undersuit|InnerSkeletonCore)/;
const CELL = 0.05, POKE_REACH = 0.02, INNER_REACH = 0.12;     // (a face with the body this near in front of it at rest is a plate's inner one)

/** The triangles of some posed parts in a grid of cells, for short rays: near(x, y, z, visit(p, a, b, c, tag)). */
function triangleGrid(list) {
  const cells = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  for (const [p, index, tag] of list) for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], lo = [], hi = [];
    for (let k = 0; k < 3; k += 1) { lo[k] = Math.floor(Math.min(p[a + k], p[b + k], p[c + k]) / CELL); hi[k] = Math.floor(Math.max(p[a + k], p[b + k], p[c + k]) / CELL); }
    for (let x = lo[0]; x <= hi[0]; x += 1) for (let y = lo[1]; y <= hi[1]; y += 1) for (let z = lo[2]; z <= hi[2]; z += 1) {
      const k = key(x, y, z); let cell = cells.get(k); if (!cell) cells.set(k, cell = []);
      cell.push([p, a, b, c, tag]);
    }
  }
  /** The nearest triangle's tag along o + d * t, 0 < t < reach (null: nothing). */
  return (o, d, reach) => {
    let best = reach, tag = null;
    const e = o.map((v, k) => v + d[k] * reach), lo = o.map((v, k) => Math.floor(Math.min(v, e[k]) / CELL)), hi = o.map((v, k) => Math.floor(Math.max(v, e[k]) / CELL));
    for (let x = lo[0]; x <= hi[0]; x += 1) for (let y = lo[1]; y <= hi[1]; y += 1) for (let z = lo[2]; z <= hi[2]; z += 1) {
      for (const [p, a, b, c, name] of cells.get(key(x, y, z)) ?? []) { const t = hit(o, d, p, a, b, c); if (t < best) { best = t; tag = name; } }
    }
    return tag;
  };
}

/**
 * The area (cm2) of each plate that something worn beneath it stands in front of: { mesh: cm2 }. `outer` holds the
 * triangles to look at, those with nothing beneath in front of them at rest (a plate's inner face always looks at the
 * suit); called without it, it returns them.
 */
function pokedArea(parts, posed, outer = null, reach = POKE_REACH) {
  const cast = triangleGrid(parts.map((part, i) => [posed[i], part.index, BENEATH.test(part.mesh) ? 'beneath' : 'over']));
  const out = {}, clear = parts.map(() => new Set());
  parts.forEach((part, i) => {
    if (!PLATES.test(part.mesh)) return;
    const p = posed[i], { index } = part;
    for (let t = 0; t < index.length; t += 3) {
      if (outer && !outer[i].has(t)) continue;
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
      if (l < 1e-9) continue;
      const d = n.map((x) => x / l), o = [0, 1, 2].map((k) => (p[a + k] + p[b + k] + p[c + k]) / 3 + d[k] * 5e-4);
      // (a pouch's back looks in at the leg, and is not seen)
      const inward = !outer && part.mesh === 'Breastplate' && d[0] * o[0] + d[2] * (o[2] + 0.03) < -0.5 * Math.hypot(o[0], o[2] + 0.03);
      if (inward || cast(o, d, reach) === 'beneath') out[part.mesh] = (out[part.mesh] ?? 0) + (l / 2) * 1e4;
      else clear[i].add(t);
    }
  });
  return outer ? out : clear;
}

const HELMET = /^(HelmetShell|HelmetJaw|Visor|Crest)$/, EVEN = 1e-3;

/** The helmet as built: { open, uneven, glowCm2 }: edges with nothing on their other side, corners with no twin across
 * the middle (a millimetre allowed), and how much light it shows from the front. */
function helmetFaults(parts) {
  const out = { open: 0, uneven: 0, glowCm2: 0 };
  for (const part of parts) {
    if (!HELMET.test(part.mesh)) continue;
    const { pos: p, index } = part, key = (v) => [0, 1, 2].map((c) => Math.round(p[v * 3 + c] * 1e4)).join();
    const uses = new Map();
    for (let t = 0; t < index.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const k = [key(index[t + a]), key(index[t + b])].sort().join('|');
      uses.set(k, (uses.get(k) ?? 0) + 1);
    }
    for (const [k, n] of uses) { const [a, b] = k.split('|'); if (n % 2 && a !== b) out.open += 1; }
    const corners = [...new Map(Array.from({ length: p.length / 3 }, (_, v) => [key(v), [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]])).values()];
    for (const [x, y, z] of corners) if (!corners.some((q) => Math.hypot(q[0] + x, q[1] - y, q[2] - z) < EVEN)) out.uneven += 1;
    if (part.mesh === 'Visor') for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const n = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]);     // (the knight faces -z)
      if (n < 0) out.glowCm2 -= (n / 2) * 1e4;
    }
  }
  out.glowCm2 = +out.glowCm2.toFixed(1);
  return out;
}

/**
 * Audit a Spellblade GLB. Returns { tears: { "<mesh> <boneA>~<boneB>": { edges, worstCm, clip, time } }, holes: [{ clip,
 * time, rays, through, share }] } — tears grouped by the bones either end of the torn edge, holes as lines of sight
 * through the trunk (between the hips and the shoulders) that touch nothing; pokes: { mesh: { worstCm2, sumCm2, clip, time } };
 * helmet (helmetFaults); headUp: { clip: degrees above the horizon, on average }. `edit(parts, names)` may spoil the
 * model first: how the tests show that the audit sees a fault.
 */
export function auditSpellblade(file, { clips = AUDIT_CLIPS, frames = FRAMES, edit = null } = {}) {
  const model = loadGlb(file);
  const { gltf } = model, skinDef = gltf.skins[0];
  const names = skinDef.joints.map((j) => gltf.nodes[j].name);
  const ibm = readAccessor(model, skinDef.inverseBindMatrices).data;
  const parts = meshParts(model);
  edit?.(parts, names);
  const nodeOf = (name) => gltf.nodes.findIndex((n) => n.name === name);
  const tears = {}, holes = [], pokes = {};
  const outer = pokedArea(parts, parts.map((part) => part.pos), null, INNER_REACH);
  for (const clip of clips) {
    const c = model.clips.get(clip);
    if (!c) continue;
    for (let f = 0; f < frames; f += 1) {
      const time = (c.duration * f) / (frames - 1);
      const world = worldMatrices(model, gameFist(model, gamePauldrons(model, localPose(model, [{ clip, time, weight: 1 }]))));
      const palette = skinDef.joints.map((node, k) => multiply(world[node], Array.from(ibm.subarray(k * 16, k * 16 + 16))));
      const posed = parts.map((part) => skin(part, palette));
      // tears
      parts.forEach((part, i) => {
        if (!part.rigid) return;
        const p = posed[i], { edges, joints, weights } = part;
        const owner = (v) => { let best = 0, w = -1; for (let k = 0; k < 4; k += 1) if (weights[v * 4 + k] > w) { w = weights[v * 4 + k]; best = joints[v * 4 + k]; } return names[best]; };
        for (let e = 0; e < edges.length; e += 3) {
          const a = edges[e], b = edges[e + 1];
          const grown = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) - edges[e + 2];
          if (grown < TEAR) continue;
          const key = `${part.mesh} ${[owner(a), owner(b)].sort().join('~')}`;
          const row = tears[key] ?? (tears[key] = { edges: 0, worstCm: 0, clip, time: 0 });
          row.edges += 1;
          if (grown * 100 > row.worstCm) Object.assign(row, { worstCm: +(grown * 100).toFixed(1), clip, time: +time.toFixed(2) });
        }
      });
      // pokes: what is worn beneath, out through its plate
      if (f % 3 === 0) for (const [mesh, cm2] of Object.entries(pokedArea(parts, posed, outer))) {
        const row = pokes[mesh] ?? (pokes[mesh] = { worstCm2: 0, sumCm2: 0, clip, time: 0 });
        row.sumCm2 += cm2;
        if (cm2 > row.worstCm2) Object.assign(row, { worstCm2: cm2, clip, time: +time.toFixed(2) });
      }
      // holes: lines of sight across the trunk, from all round, level and tilted
      const at = (name) => { const m = world[nodeOf(name)]; return [m[12], m[13], m[14]]; };
      const hips = at('pelvis'), neck = at('neck');
      // (only triangles near the trunk can block a line across it: the rest are skipped)
      const tris = [];
      const lo = Math.min(hips[1], neck[1]) - 0.35, hi = Math.max(hips[1], neck[1]) + 0.35;
      const mid = [(hips[0] + neck[0]) / 2, (hips[2] + neck[2]) / 2];
      parts.forEach((part, i) => {
        const p = posed[i], index = part.index, near = [];
        for (let t = 0; t < index.length; t += 3) {
          const a = index[t] * 3;
          if (p[a + 1] < lo || p[a + 1] > hi || Math.hypot(p[a] - mid[0], p[a + 2] - mid[1]) > 0.75) continue;
          near.push(index[t], index[t + 1], index[t + 2]);
        }
        if (near.length) tris.push([p, near]);
      });
      let rays = 0, through = 0; const lines = [];
      for (let h = 1; h <= 6; h += 1) {
        const s = 0.15 + (0.75 * h) / 7;
        const centre = hips.map((x, k) => x + (neck[k] - x) * s);
        for (let a = 0; a < 16; a += 1) {
          for (const tilt of [-0.75, -0.35, 0, 0.35, 0.75]) {
            const yaw = (2 * Math.PI * a) / 16;
            const d = [Math.cos(yaw), tilt, Math.sin(yaw)], l = Math.hypot(...d);
            const dir = d.map((x) => x / l);
            const origin = centre.map((x, k) => x - dir[k] * 0.8);
            rays += 1;
            let touched = false;
            for (const [p, index] of tris) {
              for (let t = 0; t < index.length && !touched; t += 3) {
                if (hit(origin, dir, p, index[t] * 3, index[t + 1] * 3, index[t + 2] * 3) < 1.6) touched = true;
              }
              if (touched) break;
            }
            if (!touched) { through += 1; lines.push({ from: origin.map((x) => +x.toFixed(3)), dir: dir.map((x) => +x.toFixed(3)) }); }
          }
        }
      }
      if (through) holes.push({ clip, time: +time.toFixed(2), rays, through, share: +(through / rays).toFixed(3), lines });
    }
  }
  for (const row of Object.values(pokes)) { row.worstCm2 = +row.worstCm2.toFixed(1); row.sumCm2 = +row.sumCm2.toFixed(0); }
  const headUp = {};
  for (const clip of LEVELLED) if (model.clips.has(clip)) {
    const length = model.clips.get(clip).duration;
    headUp[clip] = +(Array.from({ length: 8 }, (_, k) => facingPitch(model, clip, (length * k) / 8)).reduce((a, b) => a + b) / 8).toFixed(1);
  }
  return { tears, holes, pokes, helmet: helmetFaults(parts), headUp };
}

// the limits the shipped model is held to (client/game/spellbladeModelAudit.test.mjs): each torn seam's edges and worst
// stretch, and how many lines of sight pass through the trunk in all, as recorded with --record
export const AUDIT_BASELINE = new URL('../../client/game/spellbladeModelAudit.baseline.json', import.meta.url);
export function auditBaseline({ tears, holes, pokes = {}, helmet = { open: 0, uneven: 0, glowCm2: 0 }, headUp = {} }) {
  return {
    tears: Object.fromEntries(Object.entries(tears).sort(([a], [b]) => a.localeCompare(b)).map(([k, r]) => [k, { edges: r.edges, worstCm: r.worstCm }])),
    throughTotal: holes.reduce((t, h) => t + h.through, 0),
    pokesCm2: Object.fromEntries(Object.entries(pokes).sort(([a], [b]) => a.localeCompare(b)).map(([k, r]) => [k, r.sumCm2])),
    helmet,
    headUp: Math.max(0, ...Object.values(headUp)),
  };
}
/** What got worse against a baseline: [] when nothing did. */
export function auditRegressions(now, baseline, { edgeSlack = 0.1, cmSlack = 3 } = {}) {
  const worse = [];
  const current = auditBaseline(now);
  for (const [key, row] of Object.entries(current.tears)) {
    const was = baseline.tears[key];
    if (!was) worse.push(`${key}: a new tear (${row.edges} edges, worst ${row.worstCm} cm)`);
    else if (row.edges > was.edges * (1 + edgeSlack) + 20 || row.worstCm > was.worstCm + cmSlack) worse.push(`${key}: ${row.edges} edges, worst ${row.worstCm} cm (was ${was.edges}, ${was.worstCm} cm)`);
  }
  if (current.throughTotal > baseline.throughTotal) worse.push(`lines of sight through the trunk: ${current.throughTotal} (was ${baseline.throughTotal})`);
  for (const [mesh, cm2] of Object.entries(current.pokesCm2)) {
    const was = baseline.pokesCm2?.[mesh] ?? 0;
    if (cm2 > was * 1.08 + 150) worse.push(`${mesh}: ${cm2} cm2 with what is worn beneath it standing through (was ${was})`);
  }
  if (current.helmet.open) worse.push(`the helmet is open: ${current.helmet.open} edges with nothing beyond them`);
  if (current.helmet.uneven) worse.push(`the helmet is uneven: ${current.helmet.uneven} corners with no twin across the middle`);
  if (current.helmet.glowCm2 > (baseline.helmet?.glowCm2 ?? 0) * 1.15) worse.push(`the visor shows ${current.helmet.glowCm2} cm2 of light (was ${baseline.helmet?.glowCm2 ?? 0})`);
  if (current.headUp > (baseline.headUp ?? 0) + 2) worse.push(`the head is held ${current.headUp} degrees up (was ${baseline.headUp ?? 0})`);
  return worse;
}
