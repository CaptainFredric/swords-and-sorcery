// The crawling slam: the All-Natural Disaster's rarest wind-up. The knight drops flat like a wounded soldier, drags
// himself a little way on one arm, lifts his sword by the hilt, and pats it on the ground; the whole disaster answers.
// Authored here, by where the hands, knees, feet and hilt are, and solved onto the shipped skeleton (two-bone arms and
// legs), so that what should touch the floor does and nothing goes through it. The clip joins the motion sidecar
// (spellblade-motion.glb), which the client lays over the model by bone name; the model itself is not touched.
//
//   node tools/assets/build-disaster-crawl.mjs [--check]     (--check: say what the clip does, write nothing)
//
// The knight faces -z, +x is his right, metres, the floor at y = 0. Contact (CONTACT, the hilt on the ground) is the
// server's commit; shared/src/disasterGags.mjs holds the times and server/tests/disaster-crawl.test.mjs holds the two together.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGlb, localPose, worldMatrices, apply, multiply } from '../../scripts/lib/glbPose.mjs';
import { skinnedHeights, skinnedMeshes } from '../../scripts/lib/glbSkin.mjs';
import { CRAWL } from '../../shared/src/disasterGags.mjs';

const dir = fileURLToPath(new URL('../../client/assets/characters/spellblade/', import.meta.url));
const FPS = 30, CLIP = CRAWL.clip;
const model = loadGlb(`${dir}spellblade.glb`);
const nodes = model.gltf.nodes, id = (name) => model.byName.get(name);

// ---- small vector and quaternion tools
const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), len = (a) => Math.hypot(...a), unit = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const off = (v, axis) => unit(sub(v, mul(axis, dot(v, axis)))); // the part of v square to an axis
const qmul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
const qinv = ([x, y, z, w]) => [-x, -y, -z, w];
const turnX = (deg) => { const h = deg * Math.PI / 360; return [Math.sin(h), 0, 0, Math.cos(h)]; };
const turnY = (deg) => { const h = deg * Math.PI / 360; return [0, Math.sin(h), 0, Math.cos(h)]; };
const turnZ = (deg) => { const h = deg * Math.PI / 360; return [0, 0, Math.sin(h), Math.cos(h)]; };
const qrot = (q, v) => qmul(qmul(q, [...v, 0]), qinv(q)).slice(0, 3);
function qbasis(x, y, z) { // from three unit columns
  const t = x[0] + y[1] + z[2]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return unit(q);
}
function slerp(a, b, w) {
  let d = dot(a, b); const bb = d < 0 ? mul(b, -1) : b; d = Math.abs(d);
  if (d > 0.9995) return unit(a.map((v, i) => v + (bb[i] - v) * w));
  const th = Math.acos(d), s = Math.sin(th);
  return a.map((v, i) => v * Math.sin((1 - w) * th) / s + bb[i] * Math.sin(w * th) / s);
}
const lerp = (a, b, w) => (typeof a === 'number' ? a + (b - a) * w : a.map((v, i) => v + (b[i] - v) * w));
const smooth = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };
const EASE = { smooth, line: (t) => t, fall: (t) => t * t, land: (t) => 1 - (1 - t) * (1 - t) };

// ---- the standing knight, and where the sword is in his hand
const poseAt = (clip, time) => localPose(model, [{ clip, time, weight: 1 }]);
const idle = poseAt('Idle', 0), idleWorld = worldMatrices(model, idle);
const place = (world, name) => apply(world[id(name)], [0, 0, 0]), column = (world, name, c) => world[id(name)].slice(c * 4, c * 4 + 3);
const quatOf = (m) => qbasis(m.slice(0, 3), m.slice(4, 7), m.slice(8, 11));
const socketInHand = idle[id('socket_sword')];
// the blade in the socket's frame: its way from the grip to the point, and the flat's normal (its thinnest way)
const { BLADE, FLAT, TIP } = (() => {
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
function limb(root, a, b, target, pole) {
  const way = sub(target, root), d = Math.min(len(way), (a + b) * 0.998), u = unit(way), side = off(pole, u);
  const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  const joint = add(root, add(mul(u, x), mul(side, h)));
  return { joint, end: add(root, mul(u, d)), normal: unit(cross(sub(joint, root), sub(target, joint))) };
}
const armFrame = (y, n) => { const Y = unit(y), Z = off(n, Y); return qbasis(cross(Y, Z), Y, Z); };
const legFrame = (y, n) => { const Y = unit(y), X = off(mul(n, -1), Y); return qbasis(X, Y, cross(X, Y)); };

// ---- the performance. Body: pelvis place, its pitch (0 upright, 90 face down) and turn, then how far spine, chest,
// neck and head are turned from the one below (negative: back, up). Hands, feet: where the joint is.
const T = CRAWL;
const up = (world, name) => { const y = column(world, name, 1); return Math.atan2(-y[2], y[1]) * 180 / Math.PI; };
const p0 = { pelvis: up(idleWorld, 'pelvis'), spine: up(idleWorld, 'spine'), chest: up(idleWorld, 'chest'), neck: up(idleWorld, 'neck'), head: up(idleWorld, 'head') };
const stand = {
  at: place(idleWorld, 'pelvis'), pitch: p0.pelvis, yaw: 0, roll: 0, spine: p0.spine - p0.pelvis, chest: p0.chest - p0.spine, neck: p0.neck - p0.chest, head: p0.head - p0.neck, look: 0,
  handL: place(idleWorld, 'hand.L'), poleL: [-1, -0.6, 0.6], fingersL: column(idleWorld, 'hand.L', 1), palmL: column(idleWorld, 'hand.L', 2),
  hilt: place(idleWorld, 'socket_sword'), poleR: [1, -0.2, 1], blade: qrot(quatOf(idleWorld[id('socket_sword')]), BLADE), flat: qrot(quatOf(idleWorld[id('socket_sword')]), FLAT),
  footL: place(idleWorld, 'foot.L'), kneeL: [-0.3, 0, -1], toesL: column(idleWorld, 'foot.L', 1), soleL: column(idleWorld, 'foot.L', 2),
  footR: place(idleWorld, 'foot.R'), kneeR: [0.4, 0, -1], toesR: column(idleWorld, 'foot.R', 1), soleR: column(idleWorld, 'foot.R', 2),
};
// lying: flat on his belly, chest up off the ground on his left arm, looking ahead; insteps on the floor
const flatFoot = { toes: [0, -0.3, 0.95], sole: [0, 0.95, 0.3] };
const lying = {
  ...stand, at: [0, 0.285, 0.2], pitch: 83, yaw: 0, roll: 0, spine: -9, chest: -16, neck: -12, head: -34, look: 0,
  handL: [-0.3, 0.1, -0.88], poleL: [-1, 0.1, 0.2], fingersL: [0.1, 0.12, -1], palmL: [0.15, -1, -0.12],
  hilt: [0.5, 0.2, -0.85], poleR: [1, 0.15, 0.3], blade: [0.18, -0.13, -1], flat: [0, 1, -0.13],
  footL: [-0.3, 0.17, 1.05], kneeL: [-1, 0.1, 0], toesL: flatFoot.toes, soleL: flatFoot.sole,
  footR: [0.31, 0.17, 1.05], kneeR: [1, 0.1, 0], toesR: flatFoot.toes, soleR: flatFoot.sole,
};
const feet = { footL: [-0.3, 0.17, 0.88], footR: [0.31, 0.17, 0.88] }, reach = { handL: [-0.27, 0.1, -1.02] };
const side = { blade: [0.95, 0.12, -0.35], flat: [0, 1, 0] }; // (the blade carried round level, not through the floor)
const KEYS = [
  { t: 0, ...stand },
  // the knees go, a hand goes out
  { t: 0.08, ease: 'fall', ...stand, at: [0, 0.82, 0.02], pitch: 28, spine: 8, chest: 2, head: -14, handL: [-0.3, 0.62, -0.62], poleL: [-1, -0.2, 0.3], fingersL: [0, -0.3, -0.95], palmL: [1, -0.2, 0],
    hilt: [0.6, 0.78, -0.3], poleR: [1, 0, 0.6], ...side, footL: [-0.25, 0.22, 0.25], footR: [0.3, 0.22, 0.28], kneeL: [-0.4, 0, -1], kneeR: [0.5, 0, -1] },
  { t: 0.16, ease: 'line', ...lying, at: [0, 0.5, 0.12], pitch: 60, spine: 0, chest: -4, head: -30, handL: [-0.3, 0.11, -0.78], hilt: [0.54, 0.4, -0.68], blade: [0.45, -0.1, -1], flat: [0, 1, -0.1],
    footL: [-0.28, 0.18, 0.72], footR: [0.3, 0.18, 0.75], kneeL: [-0.7, -0.4, -0.7], kneeR: [0.7, -0.4, -0.7] },
  // flat on the floor (and a small bounce of the armour)
  { t: 0.23, ease: 'land', ...lying, spine: -4, chest: -6, head: -26 },
  // one pull: the left hand planted out ahead, the body dragged up to it, the right knee drawn up and pushing
  { t: 0.33, ease: 'smooth', ...lying, ...reach, look: 14, footR: [0.42, 0.17, 0.8] },
  { t: 0.5, ease: 'smooth', ...lying, at: [0.01, 0.295, 0.03], roll: -5, ...reach, ...feet, look: -8, hilt: [0.5, 0.2, -0.95] },
  // the hilt is raised, not very far, with some effort: the point never leaves the floor
  { t: 0.56, ease: 'smooth', ...lying, at: [0.01, 0.29, 0.03], ...reach, ...feet, hilt: [0.5, 0.2, -0.95] },
  { t: T.raised, ease: 'smooth', ...lying, at: [0, 0.295, 0.03], roll: 7, chest: -20, head: -36, look: -12, ...reach, ...feet, hilt: [0.48, 0.68, -0.84], poleR: [1, 0, 0.5], blade: [0.18, -0.61, -1], flat: [0, 1, -0.61] },
  // and brought down
  { t: T.contact, ease: 'fall', ...lying, at: [0, 0.28, 0.03], roll: -2, chest: -13, head: -30, look: -4, ...reach, ...feet, hilt: [0.5, 0.19, -0.95] },
  { t: T.contact + 0.07, ease: 'land', ...lying, at: [0, 0.29, 0.03], chest: -14, head: -34, ...reach, ...feet, hilt: [0.5, 0.225, -0.95] },
  // he watches it go, exactly as he meant it to
  { t: T.contact + 0.2, ease: 'smooth', ...lying, at: [0, 0.285, 0.03], chest: -18, neck: -15, head: -40, look: 4, ...reach, ...feet, hilt: [0.5, 0.195, -0.95] },
  { t: T.contact + 0.42, ease: 'smooth', ...lying, at: [0, 0.285, 0.03], chest: -18, neck: -15, head: -40, look: 9, ...reach, ...feet, hilt: [0.5, 0.195, -0.95] },
  // up: hands under him, the chest first, then a knee, then a foot
  { t: T.contact + 0.6, ease: 'smooth', ...lying, at: [0, 0.44, 0.1], pitch: 64, spine: -6, chest: -10, neck: -4, head: -22, handL: [-0.32, 0.1, -0.68], poleL: [-1, 0.1, 0.5], hilt: [0.52, 0.22, -0.72], poleR: [1, 0.1, 0.5],
    footL: [-0.28, 0.17, 0.68], kneeL: [-0.6, -0.5, -0.7], footR: [0.3, 0.17, 0.62], kneeR: [0.6, -0.5, -0.7] },
  { t: T.contact + 0.8, ease: 'smooth', ...lying, at: [0, 0.66, 0.06], pitch: 36, spine: 2, chest: -4, neck: -4, head: -18, handL: [-0.34, 0.45, -0.42], poleL: [-1, 0, 0.5], fingersL: [0, -0.4, -0.9], palmL: [1, -0.2, 0],
    hilt: [0.58, 0.55, -0.48], poleR: [1, 0, 0.6], ...side, footL: [-0.25, 0.24, 0.5], toesL: [0, -0.8, 0.3], soleL: [0, 0.3, 0.8], kneeL: [-0.3, -0.3, -1],
    footR: [0.29, 0.2, -0.1], toesR: stand.toesR, soleR: stand.soleR, kneeR: [0.35, 0.1, -1] },
  { t: T.contact + 0.98, ease: 'smooth', ...stand, at: [0, 0.94, -0.01], pitch: 12, head: stand.head - 6, hilt: [0.58, 0.88, -0.2], blade: [0.95, -0.3, 0.05], flat: stand.flat, footL: [-0.26, 0.24, 0.1] },
  { t: T.duration, ease: 'smooth', ...stand },
];
const FIELDS = Object.keys(KEYS[0]).filter((k) => k !== 't' && k !== 'ease');
function keyed(time) {
  let i = 0; while (i < KEYS.length - 2 && time > KEYS[i + 1].t) i += 1;
  const a = KEYS[i], b = KEYS[i + 1], w = EASE[b.ease ?? 'smooth'](Math.max(0, Math.min(1, (time - a.t) / (b.t - a.t))));
  return Object.fromEntries(FIELDS.map((k) => [k, lerp(a[k], b[k], w)]));
}

// ---- one frame: the body turned, then each limb solved in the world and written back as local turns
const prone = poseAt('AllNatural_Lightning_Faceplant_PopUp', 0.4); // (how its tabards lie: this clip's lie the same)
function solve(k, down) {
  const pose = idle.map((x) => ({ t: [...x.t], r: [...x.r], s: [...x.s] }));
  const set = (name, r, t = null) => { pose[id(name)] = { ...pose[id(name)], r: unit(r), ...(t ? { t } : {}) }; };
  const world = (name) => quatOf(worldMatrices(model, pose)[id(name)]);
  const setWorld = (name, q) => set(name, qmul(qinv(world(nodes[model.parent[id(name)]].name)), q));
  const at = (name) => place(worldMatrices(model, pose), name);
  set('pelvis', qmul(turnY(k.yaw), qmul(turnX(-k.pitch), turnY(-k.roll))), k.at);
  for (const b of ['spine', 'chest', 'neck']) set(b, turnX(-k[b]));
  set('head', qmul(turnX(-k.head), turnZ(0)));
  pose[id('head')].r = unit(qmul(turnY(k.look), pose[id('head')].r));
  for (const b of ['tabard_front_01', 'tabard_front_02', 'tabard_back_01', 'tabard_back_02', 'tabard_root', 'crest_01']) set(b, slerp(idle[id(b)].r, prone[id(b)].r, down));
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
const meshes = skinnedMeshes(model);
const lowest = (pose, names) => { const h = skinnedHeights(model, meshes, pose, names); return Math.min(...names.map((n) => h[n][0])); };
export function crawlPose(time) {
  const down = smooth(time / 0.24) * (1 - smooth((time - T.contact - 0.42) / 0.5)), k = keyed(time);
  let pose = solve(k, down);
  // whatever still goes into the floor is lifted out of it: a foot by its foot, a knee or the chest by the body
  for (let pass = 0; pass < 5 && time > 0.03 && time < T.duration - 0.03; pass += 1) {
    const sink = (names) => Math.max(0, 0.004 - lowest(pose, names));
    const L = sink(['Boot.L']), R = sink(['Boot.R']), body = sink(['Breastplate', 'Greave.L', 'Greave.R', 'HelmetJaw']), hand = sink(['Gauntlet.L']), sword = sink(['HeroSword']);
    if (Math.max(L, R, body, hand, sword) < 0.002) break;
    const lift = (v, by) => [v[0], v[1] + by, v[2]];
    k.footL = lift(k.footL, L); k.footR = lift(k.footR, R); k.at = lift(k.at, body * 0.8); k.handL = lift(k.handL, hand); k.hilt = lift(k.hilt, sword * 0.7); k.blade = lift(k.blade, sword * 0.5);
    pose = solve(k, down);
  }
  // the stance itself at both ends, bone for bone (the solve's elbows and knees are its own)
  const w = Math.min(smooth(time / 0.09), smooth((T.duration - time) / 0.22));
  return w >= 1 ? pose : pose.map((x, i) => ({ t: lerp(idle[i].t, x.t, w), r: slerp(idle[i].r, x.r, w), s: x.s }));
}

// ---- what it does, measured on the model
const BODY = ['Boot.L', 'Boot.R', 'Greave.L', 'Greave.R', 'Breastplate', 'Gauntlet.L', 'Gauntlet.R', 'HelmetShell', 'HelmetJaw', 'HeroSword'].filter((n) => meshes.has(n));
// (30 frames a second, and one more on the beat itself: the hilt is down exactly when the server says)
const TIMES = [...new Set([...Array.from({ length: Math.ceil(T.duration * FPS) + 1 }, (_, f) => Math.min(T.duration, f / FPS)), T.contact])].sort((a, b) => a - b);
const poses = TIMES.map(crawlPose);
export function measure() {
  return poses.map((pose, f) => {
    const w = worldMatrices(model, pose), h = skinnedHeights(model, meshes, pose, BODY);
    const crown = Math.max(...BODY.filter((n) => n !== 'HeroSword').map((n) => h[n][1]));
    const bend = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(column(w, a, 1), column(w, b, 1))))) * 180 / Math.PI;
    return { t: +TIMES[f].toFixed(3), low: Object.fromEntries(BODY.map((n) => [n, +h[n][0].toFixed(3)])), crown: +crown.toFixed(2), tip: apply(w[id('socket_sword')], TIP).map((v) => +v.toFixed(3)),
      wristR: +bend('forearm.R', 'hand.R').toFixed(0), wristL: +bend('forearm.L', 'hand.L').toFixed(0), elbowR: +bend('upper_arm.R', 'forearm.R').toFixed(0), elbowL: +bend('upper_arm.L', 'forearm.L').toFixed(0) };
  });
}

// ---- written into the sidecar: its own clips kept byte for byte, this one appended (or replaced)
function write() {
  const path = `${dir}spellblade-motion.glb`, raw = readFileSync(path), jl = raw.readUInt32LE(12), doc = JSON.parse(raw.subarray(20, 20 + jl).toString('utf8'));
  const old = doc.animations.findIndex((a) => a.name === CLIP);
  if (old >= 0 && old !== doc.animations.length - 1) throw new Error('the crawl is not the last clip: rebuild the sidecar first');
  let end = doc.buffers[0].byteLength;
  if (old >= 0) { // (its data was appended last, so it is cut off the end)
    const firstAccessor = Math.min(...doc.animations[old].samplers.flatMap((s) => [s.input, s.output])), firstView = doc.accessors[firstAccessor].bufferView;
    end = doc.bufferViews[firstView].byteOffset; doc.accessors.length = firstAccessor; doc.bufferViews.length = firstView; doc.animations.pop();
  }
  const blobs = [raw.subarray(28 + jl, 28 + jl + end)]; let at = end;
  const accessor = (values, type, extra = {}) => {
    const data = Buffer.from(new Float32Array(values).buffer);
    doc.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: data.length }); blobs.push(data); at += data.length;
    return doc.accessors.push({ bufferView: doc.bufferViews.length - 1, componentType: 5126, count: values.length / { SCALAR: 1, VEC3: 3, VEC4: 4 }[type], type, ...extra }) - 1;
  };
  if (end % 4) throw new Error('unaligned sidecar');
  const input = accessor(TIMES, 'SCALAR', { min: [0], max: [Math.fround(T.duration)] });
  const still = accessor([0, T.duration], 'SCALAR', { min: [0], max: [Math.fround(T.duration)] });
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
  const json = Buffer.from(JSON.stringify(doc)), jsonPad = Buffer.alloc((4 - json.length % 4) % 4, 0x20), bin = Buffer.concat(blobs);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + jsonPad.length + bin.length, 8); head.writeUInt32LE(json.length + jsonPad.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8); binHead.writeUInt32LE(bin.length, 0); binHead.writeUInt32LE(0x004e4942, 4);
  const glb = Buffer.concat([head, json, jsonPad, binHead, bin]);
  writeFileSync(path, glb);
  const recordPath = `${dir}spellblade-motion.json`, record = JSON.parse(readFileSync(recordPath, 'utf8'));
  record.sha256 = createHash('sha256').update(glb).digest('hex'); record.bytes = glb.length;
  record.clips = [...record.clips.filter((c) => c.name !== CLIP), { name: CLIP, durationSec: T.duration, frames: poses.length, source: 'authored by tools/assets/build-disaster-crawl.mjs' }];
  writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`${CLIP}: ${poses.length} frames, sidecar ${glb.length} bytes, sha256 ${record.sha256}${missing.length ? `; not in the sidecar: ${missing.join(' ')}` : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const m of measure()) {
    const under = Object.entries(m.low).filter(([, y]) => y < -0.01).map(([n, y]) => `${n} ${y}`).join(', ');
    console.log(`${m.t.toFixed(2)}  crown ${m.crown}  hilt/tip ${m.tip.join(' ')}  sword low ${m.low.HeroSword}  chest ${m.low.Breastplate}  elbows R${m.elbowR} L${m.elbowL} wrists R${m.wristR} L${m.wristL}  ${under ? `UNDER ${under}` : ''}`);
  }
  if (!process.argv.includes('--check')) write();
}
