// The Spellblade posed by where his hands, hilt, feet and body are: two-bone arms and legs solved onto the shipped
// skeleton, and the clip written into the motion sidecar (spellblade-motion.glb), which the client lays over the model
// by bone name. Shared by the clips authored here (build-disaster-crawl.mjs, build-chivalry-chain.mjs).
//
// The knight faces -z, +x is his right, metres, the floor at y = 0.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGlb, localPose, worldMatrices, apply, multiply } from '../../../scripts/lib/glbPose.mjs';
import { skinnedHeights, skinnedMeshes } from '../../../scripts/lib/glbSkin.mjs';

export const dir = fileURLToPath(new URL('../../../client/assets/characters/spellblade/', import.meta.url));
export const FPS = 30;
export const model = loadGlb(`${dir}spellblade.glb`);
const nodes = model.gltf.nodes;
export const id = (name) => model.byName.get(name);

// ---- small vector and quaternion tools
export const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, s) => a.map((v) => v * s);
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), len = (a) => Math.hypot(...a), unit = (a) => mul(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const off = (v, axis) => unit(sub(v, mul(axis, dot(v, axis)))); // the part of v square to an axis
export const qmul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
export const qinv = ([x, y, z, w]) => [-x, -y, -z, w];
export const turnX = (deg) => { const h = deg * Math.PI / 360; return [Math.sin(h), 0, 0, Math.cos(h)]; };
export const turnY = (deg) => { const h = deg * Math.PI / 360; return [0, Math.sin(h), 0, Math.cos(h)]; };
export const turnZ = (deg) => { const h = deg * Math.PI / 360; return [0, 0, Math.sin(h), Math.cos(h)]; };
export const qrot = (q, v) => qmul(qmul(q, [...v, 0]), qinv(q)).slice(0, 3);
export function qbasis(x, y, z) { // from three unit columns
  const t = x[0] + y[1] + z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return unit(q);
}
export function slerp(a, b, w) {
  let d = dot(a, b); const bb = d < 0 ? mul(b, -1) : b; d = Math.abs(d);
  if (d > 0.9995) return unit(a.map((v, i) => v + (bb[i] - v) * w));
  const th = Math.acos(d), s = Math.sin(th);
  return a.map((v, i) => v * Math.sin((1 - w) * th) / s + bb[i] * Math.sin(w * th) / s);
}
export const lerp = (a, b, w) => (typeof a === 'number' ? a + (b - a) * w : a.map((v, i) => v + (b[i] - v) * w));
export const smooth = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };
export const EASE = { smooth, line: (t) => t, fall: (t) => t * t, land: (t) => 1 - (1 - t) * (1 - t) };

// ---- the standing knight, and where the sword is in his hand
export const poseAt = (clip, time) => localPose(model, [{ clip, time, weight: 1 }]);
export const idle = poseAt('Idle', 0), idleWorld = worldMatrices(model, idle);
export const place = (world, name) => apply(world[id(name)], [0, 0, 0]), column = (world, name, c) => world[id(name)].slice(c * 4, c * 4 + 3);
export const quatOf = (m) => qbasis(m.slice(0, 3), m.slice(4, 7), m.slice(8, 11));
export const socketInHand = idle[id('socket_sword')];
// the blade in the socket's frame: its way from the grip to the point, and the flat's normal (its thinnest way)
export const { BLADE, FLAT, TIP } = (() => {
  const prim = model.gltf.meshes[nodes[id('HeroSword')].mesh].primitives[0], pos = model.accessor(prim.attributes.POSITION);
  const skin = model.gltf.skins[nodes[id('HeroSword')].skin], ibm = model.accessor(skin.inverseBindMatrices), k = skin.joints.indexOf(id('socket_sword'));
  const bind = Array.from(ibm.data.subarray(k * 16, k * 16 + 16)), blade = []; let tip = [0, 0, 9];
  for (let i = 0; i < pos.count; i += 1) { const p = apply(bind, Array.from(pos.data.subarray(i * 3, i * 3 + 3))); if (p[2] < -0.42) blade.push(p); if (p[2] < tip[2]) tip = p; }
  const mid = mul(blade.reduce(add, [0, 0, 0]), 1 / blade.length), along = unit(sub(tip, mul([0, 0, 0], 1)));
  let best = null;
  for (let a = 0; a < 180; a += 2) {
    const u = off([1, 0, 0], along), v = cross(along, u), r = a * Math.PI / 180, n = add(mul(u, Math.cos(r)), mul(v, Math.sin(r)));
    const spread = Math.sqrt(blade.reduce((s, p) => s + dot(sub(p, mid), n) ** 2, 0) / blade.length);
    if (!best || spread < best.spread) best = { spread, n };
  }
  return { BLADE: along, FLAT: best.n, TIP: tip };
})();

// ---- two bones to a target, bent toward a pole; frames keep each bone's own hinge axis (arms z, legs x)
export function limb(root, a, b, target, pole) {
  const way = sub(target, root), d = Math.min(len(way), (a + b) * 0.998), u = unit(way), side = off(pole, u);
  const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  const joint = add(root, add(mul(u, x), mul(side, h)));
  return { joint, end: add(root, mul(u, d)), normal: unit(cross(sub(joint, root), sub(target, joint))) };
}
export const armFrame = (y, n) => { const Y = unit(y), Z = off(n, Y); return qbasis(cross(Y, Z), Y, Z); };
export const legFrame = (y, n) => { const Y = unit(y), X = off(mul(n, -1), Y); return qbasis(X, Y, cross(X, Y)); };

// the stance, as the solver takes it: each hand, foot and the hilt where they are at rest
export const up = (world, name) => { const y = column(world, name, 1); return Math.atan2(-y[2], y[1]) * 180 / Math.PI; };
export const p0 = { pelvis: up(idleWorld, 'pelvis'), spine: up(idleWorld, 'spine'), chest: up(idleWorld, 'chest'), neck: up(idleWorld, 'neck'), head: up(idleWorld, 'head') };
export const stand = {
  at: place(idleWorld, 'pelvis'), pitch: p0.pelvis, yaw: 0, roll: 0, spine: p0.spine - p0.pelvis, chest: p0.chest - p0.spine, neck: p0.neck - p0.chest, head: p0.head - p0.neck, look: 0,
  handL: place(idleWorld, 'hand.L'), poleL: [-1, -0.6, 0.6], fingersL: column(idleWorld, 'hand.L', 1), palmL: column(idleWorld, 'hand.L', 2),
  hilt: place(idleWorld, 'socket_sword'), poleR: [1, -0.2, 1], blade: qrot(quatOf(idleWorld[id('socket_sword')]), BLADE), flat: qrot(quatOf(idleWorld[id('socket_sword')]), FLAT),
  footL: place(idleWorld, 'foot.L'), kneeL: [-0.3, 0, -1], toesL: column(idleWorld, 'foot.L', 1), soleL: column(idleWorld, 'foot.L', 2),
  footR: place(idleWorld, 'foot.R'), kneeR: [0.4, 0, -1], toesR: column(idleWorld, 'foot.R', 1), soleR: column(idleWorld, 'foot.R', 2),
};

// ---- one frame: the body turned, then each limb solved in the world and written back as local turns
// tabards: a pose to lay the tabards and crest as, and how much of it (none: as they hang at rest)
export function solve(k, tabards = null, down = 0) {
  const pose = idle.map((x) => ({ t: [...x.t], r: [...x.r], s: [...x.s] }));
  const set = (name, r, t = null) => { pose[id(name)] = { ...pose[id(name)], r: unit(r), ...(t ? { t } : {}) }; };
  const world = (name) => quatOf(worldMatrices(model, pose)[id(name)]);
  const setWorld = (name, q) => set(name, qmul(qinv(world(nodes[model.parent[id(name)]].name)), q));
  const at = (name) => place(worldMatrices(model, pose), name);
  set('pelvis', qmul(turnY(k.yaw), qmul(turnX(-k.pitch), turnY(-k.roll))), k.at);
  // (twist: the chest turned on the hips, + to his left, shared up the back)
  for (const b of ['spine', 'chest', 'neck']) set(b, k.twist && b !== 'neck' ? qmul(turnY(k.twist / 2), turnX(-k[b])) : turnX(-k[b]));
  set('head', qmul(turnX(-k.head), turnZ(0)));
  pose[id('head')].r = unit(qmul(turnY(k.look), pose[id('head')].r));
  for (const b of ['tabard_front_01', 'tabard_front_02', 'tabard_back_01', 'tabard_back_02', 'tabard_root', 'crest_01']) if (tabards) set(b, slerp(idle[id(b)].r, tabards[id(b)].r, down));
  // the sword arm: the sword's frame first, the hand from it, the arm to the hand
  const bladeWay = unit(k.blade), flat = off(k.flat, bladeWay);
  const own = qbasis(BLADE, FLAT, cross(BLADE, FLAT)), want = qbasis(bladeWay, flat, cross(bladeWay, flat));
  const socket = qmul(want, qinv(own)), handQ = unit(qmul(socket, qinv(socketInHand.r)));
  const handAt = sub(k.hilt, qrot(handQ, socketInHand.t));
  const arm = (side, target, pole, hand) => {
    const S = side === 'R' ? 1 : -1, a = len(nodes[id(`forearm.${side}`)].translation), b = len(nodes[id(`hand.${side}`)].translation);
    // (a reach past the arm's length takes the shoulder with it, as a shrug does)
    const from = at(`upper_arm.${side}`), far = len(sub(target, from)) - (a + b) * 0.97;
    if (far > 0) { const c = at(`clavicle.${side}`), y = unit(add(sub(from, c), mul(unit(sub(target, from)), Math.min(0.11, far * 1.6)))), now = column(worldMatrices(model, pose), `clavicle.${side}`, 1);
      const axis = cross(now, y), s = len(axis); if (s > 1e-6) { const h = Math.asin(Math.min(1, s)) / 2, u = unit(axis); setWorld(`clavicle.${side}`, qmul([...mul(u, Math.sin(h)), Math.cos(h)], world(`clavicle.${side}`))); } }
    const root = at(`upper_arm.${side}`), r = limb(root, a, b, target, pole), n = mul(r.normal, S);
    setWorld(`upper_arm.${side}`, armFrame(sub(r.joint, root), n));
    setWorld(`forearm.${side}`, armFrame(sub(r.end, r.joint), n));
    setWorld(`hand.${side}`, hand);
    for (const cop of [`elbow.${side}`]) set(cop, slerp(nodes[id(cop)].rotation ?? [0, 0, 0, 1], pose[id(`forearm.${side}`)].r, 0.5));
    set(`pauldron.${side}`, slerp(nodes[id(`pauldron.${side}`)].rotation ?? [0, 0, 0, 1], pose[id(`upper_arm.${side}`)].r, 0.8));
  };
  arm('R', handAt, k.poleR, handQ);
  const fingers = unit(k.fingersL), palm = off(k.palmL, fingers);
  arm('L', k.handL, k.poleL, qbasis(cross(fingers, palm), fingers, palm));
  for (const side of ['L', 'R']) {
    const root = at(`thigh.${side}`), a = len(nodes[id(`shin.${side}`)].translation), b = len(nodes[id(`foot.${side}`)].translation);
    const r = limb(root, a, b, k[`foot${side}`], k[`knee${side}`]);
    setWorld(`thigh.${side}`, legFrame(sub(r.joint, root), r.normal));
    setWorld(`shin.${side}`, legFrame(sub(r.end, r.joint), r.normal));
    const toes = unit(k[`toes${side}`]), sole = off(k[`sole${side}`], toes);
    setWorld(`foot.${side}`, qbasis(cross(toes, sole), toes, sole));
    for (const [cop, of] of [[`knee.${side}`, `shin.${side}`], [`ankle.${side}`, `foot.${side}`]]) set(cop, slerp(nodes[id(cop)].rotation ?? [0, 0, 0, 1], pose[id(of)].r, 0.5));
  }
  return pose;
}
export const meshes = skinnedMeshes(model);
export const lowest = (pose, names) => { const h = skinnedHeights(model, meshes, pose, names); return Math.min(...names.map((n) => h[n][0])); };

// ---- written into the sidecar: its other clips kept byte for byte, this one appended, or put back in its own place
export function writeSidecarClip({ clip: CLIP, duration, times: TIMES, poses, source }) {
  const path = `${dir}spellblade-motion.glb`, raw = readFileSync(path), jl = raw.readUInt32LE(12), doc = JSON.parse(raw.subarray(20, 20 + jl).toString('utf8'));
  // (each authored clip's data was appended whole: one already there is cut out, and any after it closed up over the gap)
  const bin = raw.subarray(28 + jl, 28 + jl + doc.buffers[0].byteLength), old = doc.animations.findIndex((a) => a.name === CLIP), after = [];
  let end = doc.buffers[0].byteLength;
  if (old >= 0) {
    const first = (a) => Math.min(...a.samplers.flatMap((s) => [s.input, s.output]));
    for (const a of doc.animations.slice(old + 1)) after.push({ animation: a, first: first(a) });
    const cut = first(doc.animations[old]), copies = after.map(({ animation, first: from }, i) => {
      const to = after[i + 1]?.first ?? doc.accessors.length;
      return { animation, from, items: doc.accessors.slice(from, to).map((acc) => { const v = doc.bufferViews[acc.bufferView]; return { acc, data: bin.subarray(v.byteOffset, v.byteOffset + v.byteLength) }; }) };
    });
    end = doc.bufferViews[doc.accessors[cut].bufferView].byteOffset;
    doc.bufferViews.length = doc.accessors[cut].bufferView; doc.accessors.length = cut; doc.animations.length = old;
    after.length = 0; after.push(...copies);
  }
  const blobs = [bin.subarray(0, end)]; let at = end;
  for (const { animation, from, items } of after) {
    const by = doc.accessors.length - from;
    for (const { acc, data } of items) { doc.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: data.length }); doc.accessors.push({ ...acc, bufferView: doc.bufferViews.length - 1 }); blobs.push(data); at += data.length; }
    for (const s of animation.samplers) { s.input += by; s.output += by; }
    doc.animations.push(animation);
  }
  const accessor = (values, type, extra = {}) => {
    const data = Buffer.from(new Float32Array(values).buffer);
    doc.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: data.length }); blobs.push(data); at += data.length;
    return doc.accessors.push({ bufferView: doc.bufferViews.length - 1, componentType: 5126, count: values.length / { SCALAR: 1, VEC3: 3, VEC4: 4 }[type], type, ...extra }) - 1;
  };
  if (at % 4) throw new Error('unaligned sidecar');
  const input = accessor(TIMES, 'SCALAR', { min: [0], max: [Math.fround(duration)] });
  const still = accessor([0, duration], 'SCALAR', { min: [0], max: [Math.fround(duration)] });
  const samplers = [], channels = [];
  const track = (node, name, rows) => {
    const fixed = rows.every((r) => r.every((v, i) => Math.abs(v - rows[0][i]) < 1e-6)), used = fixed ? [rows[0], rows[0]] : rows;
    samplers.push({ input: fixed ? still : input, output: accessor(used.flat(), name === 'rotation' ? 'VEC4' : 'VEC3'), interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node, path: name } });
  };
  const mine = new Map(doc.nodes.map((n, i) => [n.name, i]));
  // every bone the stance keys, and the ones this clip turns
  const keys = new Map(model.clips.get('Idle').channels.filter((c) => c.path !== 'weights').map((c) => [`${c.node}/${c.path}`, [c.node, c.path]]));
  for (const n of ['clavicle.L', 'clavicle.R', 'elbow.L', 'elbow.R', 'pauldron.L', 'pauldron.R', 'knee.L', 'knee.R', 'ankle.L', 'ankle.R']) keys.set(`${id(n)}/rotation`, [id(n), 'rotation']);
  const missing = [];
  for (const [node, path] of keys.values()) {
    const target = mine.get(nodes[node].name); if (target == null) { missing.push(nodes[node].name); continue; }
    const part = { rotation: 'r', translation: 't', scale: 's' }[path]; let last = null;
    track(target, path, poses.map((p) => { let v = p[node][part]; if (part === 'r' && last && dot(v, last) < 0) v = mul(v, -1); last = v; return v; }));
  }
  doc.animations.push({ name: CLIP, samplers, channels });
  doc.buffers[0].byteLength = at;
  const json = Buffer.from(JSON.stringify(doc)), jsonPad = Buffer.alloc((4 - json.length % 4) % 4, 0x20), body = Buffer.concat(blobs);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + jsonPad.length + body.length, 8); head.writeUInt32LE(json.length + jsonPad.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8); binHead.writeUInt32LE(body.length, 0); binHead.writeUInt32LE(0x004e4942, 4);
  const glb = Buffer.concat([head, json, jsonPad, binHead, body]);
  writeFileSync(path, glb);
  const recordPath = `${dir}spellblade-motion.json`, record = JSON.parse(readFileSync(recordPath, 'utf8'));
  record.sha256 = createHash('sha256').update(glb).digest('hex'); record.bytes = glb.length;
  record.clips = [...record.clips.filter((c) => c.name !== CLIP), { name: CLIP, durationSec: duration, frames: poses.length, source }];
  writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`${CLIP}: ${poses.length} frames, sidecar ${glb.length} bytes, sha256 ${record.sha256}${missing.length ? `; not in the sidecar: ${missing.join(' ')}` : ''}`);
}

