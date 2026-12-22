// Spells & Chivalry's chain, one performance from first to last: the long stab, the elemental slash from left to right,
// and the spin the slash rolls on into. Authored by where the hilt, the hands, the hips and the feet are, on the
// server's own clock (shared/src/combat.mjs SWORD_STRIKE_TIMES, CHIVALRY_STRIKES), and solved onto the shipped skeleton.
// The clip joins the motion sidecar (spellblade-motion.glb); the model itself is not touched.
//
//   node tools/assets/build-chivalry-chain.mjs [--check]     (--check: say what the clip does, write nothing)
//
// The spin's turn is the whole knight's (client/game/chivalryChain.mjs chivalryTurnDegrees), not the clip's: the clip
// has him in his own frame. So the feet are authored in the world, where they stand, and carried back into that frame.
import { fileURLToPath } from 'node:url';
import { apply, worldMatrices } from '../../scripts/lib/glbPose.mjs';
import { skinnedHeights } from '../../scripts/lib/glbSkin.mjs';
import { SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { CHIVALRY_CLIP, CHIVALRY_CLIP_SEC, SPIN_TURN, chivalryTurnDegrees, spinHeading } from '../../client/game/chivalryChain.mjs';
import { BLADE, FPS, column, dot, id, idle, lerp, lowest, meshes, model, place, qrot, quatOf, slerp, smooth, solve, stand, writeSidecarClip } from './lib/knightSolver.mjs';

const DEG = Math.PI / 180;
const [C1, C2, C3] = SWORD_STRIKE_TIMES;
const END = CHIVALRY_CLIP_SEC;
// about the vertical, to the right (clockwise from above)
const round = ([x, y, z], deg) => { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [x * c - z * s, y, x * s + z * c]; };
const heading = (v) => Math.atan2(v[0], -v[2]) / DEG, rise = (v) => Math.asin(v[1] / Math.hypot(...v)) / DEG;
const pointing = (deg, up) => [Math.sin(deg * DEG) * Math.cos(up * DEG), Math.sin(up * DEG), -Math.cos(deg * DEG) * Math.cos(up * DEG)];

// Each track is its own run of keys [time, value, ease?]: a cubic through them, its slope at each from its neighbours'
// (never overshooting a held one), scaled by `ease` (0: it comes to rest there).
// The hilt and the free hand are from the hips' own axis; the hips and feet are in the world; `yaw` and `twist` (the
// hips, and the chest on them) and `aim` (the blade's heading) are degrees to the right.
const s = stand, hipX = s.at[0], hipZ = s.at[2];
const own = (v) => [v[0] - hipX, v[1], v[2] - hipZ];
const HOME = 2.3;
const TRACKS = {
  hips: [[0, s.at], [0.13, [0.02, 1.0, 0.03]], [0.25, [0.06, 0.945, 0.09], 0.2], [0.33, [0.02, 0.92, -0.1]], [C1, [-0.03, 0.855, -0.33]], [0.48, [-0.03, 0.845, -0.36], 0.3],
    [0.62, [-0.02, 0.9, -0.29]], [0.86, [0.02, 0.945, -0.16], 0.4], [C2, [-0.05, 0.92, -0.24]], [1.24, [-0.1, 0.93, -0.26], 0.4], [1.42, [-0.13, 0.96, -0.24]], [1.6, [-0.15, 0.985, -0.22]], [C3, [-0.1, 0.97, -0.17]],
    [1.95, [-0.04, 0.945, -0.1]], [2.12, [0, 1.0, -0.05]], [HOME, s.at, 0], [END, s.at, 0]],
  lean: [[0, s.pitch], [0.25, 3], [C1, 13], [0.48, 14, 0.3], [0.7, 7], [C2, 6], [1.3, 5], [1.6, 3], [C3, 6], [1.95, 7], [HOME, s.pitch, 0], [END, s.pitch, 0]],
  yaw: [[0, 0], [0.25, 20, 0.2], [C1, -14], [0.48, -17, 0.3], [0.86, -24, 0.2], [C2, 2], [1.24, 22], [1.36, 20], [1.52, 0], [1.74, 0], [1.92, 6], [2.1, 6], [HOME, 0, 0], [END, 0, 0]],
  twist: [[0, 0], [0.25, 24, 0.2], [C1, -20], [0.48, -24, 0.3], [0.86, -40, 0.2], [C2, 2], [1.24, 36], [1.36, 34], [1.52, 2], [1.74, 0], [1.86, 16], [1.96, 30, 0.3], [2.12, 12], [HOME, 0, 0], [END, 0, 0]],
  hilt: [[0, own(s.hilt)], [0.12, [0.5, 1.03, -0.02]], [0.25, [0.36, 1.2, 0.08], 0.15], [0.33, [0.3, 1.27, -0.2]], [C1, [0.08, 1.38, -0.7]], [0.48, [0.07, 1.375, -0.72], 0.2],
    [0.6, [0.02, 1.34, -0.6]], [0.74, [-0.12, 1.25, -0.5]], [0.88, [-0.26, 1.2, -0.38], 0.3], [C2 - 0.09, [-0.22, 1.24, -0.52]], [C2, [0.2, 1.34, -0.68]], [C2 + 0.11, [0.62, 1.42, -0.34]],
    [1.3, [0.7, 1.4, -0.06], 0.4], [1.42, [0.62, 1.34, -0.24]], [1.52, [0.46, 1.29, -0.52]], [1.74, [0.44, 1.28, -0.54]], [1.82, [0.5, 1.29, -0.48]], [1.91, [0.7, 1.3, -0.14]], [2.0, [0.68, 1.18, 0.06]], [2.12, [0.56, 1.0, 0.03]], [HOME, own(s.hilt), 0], [END, own(s.hilt), 0]],
  up: [[0, rise(s.blade)], [0.12, -34], [0.25, -1, 0.2], [C1, 0], [0.48, 0], [0.74, 2], [0.88, -4], [C2 - 0.09, -8], [C2, 0], [C2 + 0.11, 9], [1.3, 8], [1.46, -4], [1.74, -8], [C3, -8], [1.91, -8], [2.02, -24], [2.14, -46], [HOME, rise(s.blade), 0], [END, rise(s.blade), 0]],
  // (its slope at the slash is the server's blade's, dead on through the window)
  aim: [[0, heading(s.blade)], [0.12, 66], [0.25, 4, 0.3], [0.33, 0, 0], [C1, 0, 0], [0.48, 0, 0], [0.6, -22], [0.74, -74], [0.88, -112, 0.2], [C2 - 0.09, -75], [C2, 0], [C2 + 0.11, 75], [1.29, 104, 0.3], [1.4, 82], [1.52, 30]],
  after: [[1.9, 81], [1.98, 118], [2.12, 124], [HOME, heading(s.blade), 0], [END, heading(s.blade), 0]],
  flat: [[0, s.flat], [0.25, [-0.6, -0.8, 0]], [C1, [-0.45, -0.9, 0]], [0.88, [0.1, -1, 0.1]], [C2, [-0.15, -0.98, 0]], [1.3, [0, -0.97, 0.2]], [1.52, [0, -1, -0.1]], [C3, [0, -1, -0.1]], [1.95, [-0.2, -0.95, 0.1]], [HOME, s.flat, 0], [END, s.flat, 0]],
  poleR: [[0, s.poleR], [0.25, [0.7, -0.5, 1]], [C1, [0.7, -1, 0.3]], [0.88, [0.5, -1, -0.1]], [C2, [0.7, -0.9, 0.2]], [1.3, [0.5, -0.9, 0.7]], [1.52, [0.8, -0.9, 0.2]], [C3, [0.8, -0.9, 0.2]], [HOME, s.poleR, 0], [END, s.poleR, 0]],
  // the free hand: out along the aim as he coils, flung back with the thrust, in to his chest to turn
  handL: [[0, own(s.handL)], [0.13, [-0.3, 1.25, -0.42]], [0.25, [-0.24, 1.36, -0.56], 0.3], [C1, [-0.52, 1.16, 0.1]], [0.48, [-0.54, 1.12, 0.2], 0.3], [0.74, [-0.5, 1.08, 0.06]], [0.9, [-0.46, 1.1, -0.12]], [C2, [-0.44, 1.2, -0.22]],
    [1.26, [-0.3, 1.24, -0.36]], [1.44, [-0.3, 1.22, -0.36]], [1.6, [-0.3, 1.2, -0.34]], [C3, [-0.36, 1.18, -0.3]], [1.95, [-0.44, 1.14, -0.2]], [HOME, own(s.handL), 0], [END, own(s.handL), 0]],
  poleL: [[0, s.poleL], [0.25, [-1, -0.8, 0.2]], [C1, [-1, -0.3, 0.9]], [0.74, [-1, -0.4, 0.8]], [1.26, [-1, -0.6, 0.4]], [1.95, [-1, -0.5, 0.6]], [HOME, s.poleL, 0], [END, s.poleL, 0]],
  // the feet in the world: the left steps out into the thrust, half back to swing from, and is what he turns on; the
  // right goes round with him and comes down where it began
  footL: [[0, s.footL], [0.2, s.footL, 0], [0.31, [-0.24, 0.29, -0.36]], [C1 - 0.01, [-0.22, 0.193, -0.66], 0], [0.58, [-0.22, 0.193, -0.66], 0], [0.7, [-0.22, 0.27, -0.5]], [0.84, [-0.2, 0.193, -0.36], 0], [1.96, [-0.2, 0.193, -0.36], 0], [2.08, [-0.24, 0.27, -0.16]], [2.2, s.footL, 0], [END, s.footL, 0]],
  footR: [[0, s.footR], [END, s.footR]],
  // how far the right foot has gone off the ground and round with him
  swing: [[0, 0], [1.38, 0, 0], [1.52, 1, 0], [1.8, 1, 0], [1.94, 0, 0], [END, 0]],
  look: [[0, 0], [1.36, 0, 0], [1.5, 24, 0], [1.74, 24, 0], [1.92, 0, 0], [END, 0]],
};
const RIGHT_ROUND = [0.36, 0.3, 0.12]; // (where it is carried, from the hips)
const list = (v) => (Array.isArray(v) ? v : [v]);
function track(name, time) {
  const keys = TRACKS[name], n = keys.length;
  const flat = (v) => (Array.isArray(keys[0][1]) ? v : v[0]);
  if (time <= keys[0][0]) return flat(list(keys[0][1]));
  if (time >= keys[n - 1][0]) return flat(list(keys[n - 1][1]));
  let i = 0; while (i < n - 2 && time > keys[i + 1][0]) i += 1;
  const slope = (k, c) => {
    const a = keys[Math.max(0, k - 1)], b = keys[Math.min(n - 1, k + 1)], at = list(keys[k][1])[c], ease = keys[k][2] ?? 1;
    if (k === 0 || k === n - 1) return 0;
    const before = (at - list(a[1])[c]) / (keys[k][0] - a[0]), beyond = (list(b[1])[c] - at) / (b[0] - keys[k][0]);
    if (before * beyond <= 0) return 0;
    const mean = (list(b[1])[c] - list(a[1])[c]) / (b[0] - a[0]), most = 3 * Math.min(Math.abs(before), Math.abs(beyond));
    return ease * Math.sign(mean) * Math.min(Math.abs(mean), most);
  };
  const [t0, a] = keys[i], [t1, b] = keys[i + 1], h = t1 - t0, u = (time - t0) / h, u2 = u * u, u3 = u2 * u;
  return flat(list(a).map((v, c) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * slope(i, c) + (-2 * u3 + 3 * u2) * list(b)[c] + (u3 - u2) * h * slope(i + 1, c)));
}

/** The blade's heading in the knight's own frame, degrees to the right. */
export function bladeHeading(time) {
  if (time < SPIN_TURN.whole) return track('aim', time);
  return time < 1.9 ? spinHeading(time) - chivalryTurnDegrees(time) : track('after', time);
}

function keyed(time) {
  const turn = chivalryTurnDegrees(time), back = (v) => round(v, -turn);
  const hipsWorld = track('hips', time), at = back(hipsWorld);
  const from = (v) => [v[0] + at[0], v[1], v[2] + at[2]];
  const swing = track('swing', time), planted = track('footR', time), carried = round(RIGHT_ROUND, turn);
  const footR = lerp(planted, [hipsWorld[0] + carried[0], carried[1], hipsWorld[2] + carried[2]], swing);
  const yaw = track('yaw', time), twist = track('twist', time);
  return {
    ...stand, at, pitch: track('lean', time), yaw: -yaw, twist: -twist,
    hilt: from(track('hilt', time)), blade: pointing(bladeHeading(time), track('up', time)), flat: track('flat', time), poleR: track('poleR', time),
    handL: from(track('handL', time)), poleL: track('poleL', time),
    footL: back(track('footL', time)), footR: back(footR),
    // the head keeps to his man, as far as a neck goes; going round, it leads
    look: Math.max(-58, Math.min(58, 0.85 * (yaw + twist))) - track('look', time),
  };
}

export function chainPose(time) {
  const k = keyed(time);
  let pose = solve(k);
  for (let pass = 0; pass < 4 && time > 0.03 && time < HOME; pass += 1) {
    const L = Math.max(0, 0.003 - lowest(pose, ['Boot.L'])), R = Math.max(0, 0.003 - lowest(pose, ['Boot.R']));
    if (Math.max(L, R) < 0.002) break;
    k.footL = [k.footL[0], k.footL[1] + L, k.footL[2]]; k.footR = [k.footR[0], k.footR[1] + R, k.footR[2]];
    pose = solve(k);
  }
  // the stance itself at both ends, bone for bone
  const w = Math.min(smooth(time / 0.1), smooth((END - time) / 0.22));
  return w >= 1 ? pose : pose.map((x, i) => ({ t: lerp(idle[i].t, x.t, w), r: slerp(idle[i].r, x.r, w), s: x.s }));
}

// (60 frames a second: the spin turns 13 degrees in one of them, and the contacts fall on their own)
export const TIMES = [...new Set([...Array.from({ length: Math.round(END * FPS * 2) + 1 }, (_, f) => Math.min(END, +(f / FPS / 2).toFixed(5))), C1, C2, C3])].sort((a, b) => a - b);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const poses = TIMES.map(chainPose);
  let last = null;
  const joint = (w, a, b) => Math.acos(Math.max(-1, Math.min(1, dot(column(w, a, 1), column(w, b, 1))))) / DEG;
  TIMES.forEach((t, i) => {
    const w = worldMatrices(model, poses[i]), blade = qrot(quatOf(w[id('socket_sword')]), BLADE), hilt = place(w, 'socket_sword');
    const world = round(hilt, chivalryTurnDegrees(t)), tip = round(apply(w[id('socket_sword')], [0, 0, -1.18]), chivalryTurnDegrees(t));
    const speed = last ? Math.hypot(...tip.map((v, c) => v - last.tip[c])) / (t - last.t) : 0;
    last = { tip, t };
    if (i % 3 && !process.argv.includes('--all')) return;
    const h = skinnedHeights(model, meshes, poses[i], ['Boot.L', 'Boot.R', 'HeroSword', 'Greave.R', 'Greave.L']);
    const f = (v) => v.map((x) => x.toFixed(2).padStart(5)).join(' ');
    const total = (((heading(blade) + chivalryTurnDegrees(t) + 540) % 360) - 180);
    console.log(`${t.toFixed(3)} hilt ${f(world)} tip ${f(tip)} ${speed.toFixed(0).padStart(3)} m/s  blade ${total.toFixed(0).padStart(4)}/${rise(blade).toFixed(0)}  elbow R${joint(w, 'upper_arm.R', 'forearm.R').toFixed(0)} L${joint(w, 'upper_arm.L', 'forearm.L').toFixed(0)} wrist R${joint(w, 'forearm.R', 'hand.R').toFixed(0)} L${joint(w, 'forearm.L', 'hand.L').toFixed(0)} knee R${joint(w, 'thigh.R', 'shin.R').toFixed(0)} L${joint(w, 'thigh.L', 'shin.L').toFixed(0)}  low ${['Boot.L', 'Boot.R', 'HeroSword'].map((n) => h[n][0].toFixed(2)).join(' ')}`);
  });
  if (!process.argv.includes('--check')) writeSidecarClip({ clip: CHIVALRY_CLIP, duration: END, times: TIMES, poses, source: 'authored by tools/assets/build-chivalry-chain.mjs' });
}
