// Spells & Chivalry's chain, one performance from first to last: the long stab, the elemental slash from left to right,
// and the spin the slash rolls on into. Authored by where the hilt, the hands, the hips and the feet are, on the
// server's own clock (shared/src/combat.mjs SWORD_STRIKE_TIMES, CHIVALRY_STRIKES), and solved onto the shipped skeleton.
// And the chain held on into the next (Chivalry_Again): the spin's follow-through drawn straight back into the next stab.
// The clips join the motion sidecar (spellblade-motion.glb); the model itself is not touched.
//
//   node tools/assets/build-chivalry-chain.mjs [--check]     (--check: say what the clip does, write nothing)
//
// The spin's turn is the whole knight's (client/game/chivalryChain.mjs chivalryTurnDegrees), not the clip's: the clip
// has him in his own frame. So the feet are authored in the world, where they stand, and carried back into that frame.
import { fileURLToPath } from 'node:url';
import { apply, worldMatrices } from '../../scripts/lib/glbPose.mjs';
import { skinnedHeights } from '../../scripts/lib/glbSkin.mjs';
import { SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { CHIVALRY_AGAIN, CHIVALRY_CLIP, CHIVALRY_CLIP_SEC, CHIVALRY_CYCLE, HIP_LEAN, HIP_LEAN_AGAIN, HIP_TURN, HIP_TURN_AGAIN, SPIN_TURN, againKeys, chivalryTurnDegrees, keyed, spinHeading } from '../../client/game/chivalryChain.mjs';
import { BLADE, FPS, column, dot, id, idle, lerp, lowest, meshes, model, place, qrot, quatOf, slerp, smooth, solve, stand, writeSidecarClip } from './lib/knightSolver.mjs';

const DEG = Math.PI / 180;
const [C1, C2, C3] = SWORD_STRIKE_TIMES;
const END = CHIVALRY_CLIP_SEC;
// about the vertical, to the right (clockwise from above)
const round = ([x, y, z], deg) => { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [x * c - z * s, y, x * s + z * c]; };
const heading = (v) => Math.atan2(v[0], -v[2]) / DEG, rise = (v) => Math.asin(v[1] / Math.hypot(...v)) / DEG;
const pointing = (deg, up) => [Math.sin(deg * DEG) * Math.cos(up * DEG), Math.sin(up * DEG), -Math.cos(deg * DEG) * Math.cos(up * DEG)];

// Each track is its own run of keys (chivalryChain.mjs `keyed`).
// The hilt and the free hand are from the hips' own axis; the hips and feet are in the world; `yaw` and `twist` (the
// hips, and the chest on them) and `aim` (the blade's heading) are degrees to the right.
const s = stand, hipX = s.at[0], hipZ = s.at[2];
const own = (v) => [v[0] - hipX, v[1], v[2] - hipZ];
const HOME = 2.3;
const TRACKS = {
  hips: [[0, s.at], [0.13, [0.02, 1.0, 0.03]], [0.25, [0.06, 0.945, 0.09], 0.2], [0.33, [0.02, 0.92, -0.1]], [C1, [-0.03, 0.855, -0.33]], [0.48, [-0.03, 0.845, -0.36], 0.3],
    [0.62, [-0.02, 0.9, -0.29]], [0.88, [0.06, 0.91, -0.1], 0.3], [C2, [-0.05, 0.85, -0.38]], [1.24, [-0.1, 0.86, -0.42], 0.4], [1.43, [-0.13, 0.85, -0.38], 0.3], [1.52, [-0.14, 0.99, -0.32]], [1.62, [-0.15, 1.09, -0.27], 0], [1.73, [-0.12, 0.98, -0.21]], [C3, [-0.1, 0.87, -0.18]],
    [1.9, [-0.05, 0.85, -0.14], 0.3], [2.12, [0, 0.96, -0.05]], [HOME, s.at, 0], [END, s.at, 0]],
  lean: HIP_LEAN,
  yaw: HIP_TURN,
  twist: [[0, 0], [0.25, 24, 0.2], [C1, -20], [0.48, -24, 0.3], [0.88, -46, 0.2], [C2, 2], [1.26, 30], [1.44, 45], [1.6, 34], [1.74, 26], [1.86, 26], [1.96, 30, 0.3], [2.12, 12], [HOME, 0, 0], [END, 0, 0]],
  hilt: [[0, own(s.hilt)], [0.12, [0.5, 1.03, -0.02]], [0.25, [0.36, 1.2, 0.08], 0.15], [0.33, [0.3, 1.27, -0.2]], [C1, [0.08, 1.38, -0.7]], [0.48, [0.07, 1.375, -0.72], 0.2],
    [0.6, [0.02, 1.34, -0.6]], [0.74, [-0.12, 1.25, -0.5]], [0.88, [-0.34, 1.3, -0.3], 0.3], [C2 - 0.09, [-0.22, 1.24, -0.52]], [C2, [0.2, 1.34, -0.68]], [C2 + 0.11, [0.62, 1.42, -0.34]],
    [1.3, [0.71, 1.4, -0.08]], [1.44, [0.72, 1.33, 0.02], 0.7], [1.56, [0.71, 1.29, -0.08]], [1.68, [0.68, 1.28, -0.24]], [1.8, [0.67, 1.28, -0.26]], [1.91, [0.7, 1.29, -0.12]], [2.0, [0.68, 1.18, 0.06]], [2.12, [0.56, 1.0, 0.03]], [HOME, own(s.hilt), 0], [END, own(s.hilt), 0]],
  up: [[0, rise(s.blade)], [0.12, -34], [0.25, -1, 0.2], [C1, 0], [0.48, 0], [0.74, 2], [0.88, 14, 0.3], [C2 - 0.09, -6], [C2, 0], [C2 + 0.11, 9], [1.3, 7], [1.46, -3], [1.74, -8], [C3, -8], [1.91, -8], [2.02, -24], [2.14, -46], [HOME, rise(s.blade), 0], [END, rise(s.blade), 0]],
  // (its slope at the slash is the server's blade's, dead on through the window; and it is on the spin's from the
  // moment he can be up to it, going round behind him as much as in front)
  aim: [[0, heading(s.blade)], [0.12, 66], [0.25, 4, 0.3], [0.33, 0, 0], [C1, 0, 0], [0.48, 0, 0], [0.6, -22], [0.74, -74], [0.88, -128, 0.2], [C2 - 0.09, -75], [C2, 0], [C2 + 0.11, 75], [1.29, 94], [1.44, 97, 0.6], ...[1.52, 1.6, SPIN_TURN.whole].map((t) => [t, spinHeading(t) - chivalryTurnDegrees(t)])],
  after: [...[1.8, 1.85, 1.9].map((t) => [t, spinHeading(t) - chivalryTurnDegrees(t)]), [1.97, 117], [2.1, 124], [HOME, heading(s.blade), 0], [END, heading(s.blade), 0]],
  flat: [[0, s.flat], [0.25, [-0.6, -0.8, 0]], [C1, [-0.45, -0.9, 0]], [0.88, [0.1, -1, 0.1]], [C2, [-0.15, -0.98, 0]], [1.3, [0, -0.97, 0.2]], [1.52, [0, -1, -0.1]], [C3, [0, -1, -0.1]], [1.95, [-0.2, -0.95, 0.1]], [HOME, s.flat, 0], [END, s.flat, 0]],
  poleR: [[0, s.poleR], [0.25, [0.7, -0.5, 1]], [C1, [0.7, -1, 0.3]], [0.88, [0.5, -1, -0.1]], [C2, [0.7, -0.9, 0.2]], [1.3, [0.5, -0.9, 0.7]], [1.52, [0.8, -0.9, 0.2]], [C3, [0.8, -0.9, 0.2]], [HOME, s.poleR, 0], [END, s.poleR, 0]],
  // the free hand: out along the aim as he coils, flung back with the thrust, in to his chest to turn
  handL: [[0, own(s.handL)], [0.13, [-0.3, 1.25, -0.42]], [0.25, [-0.24, 1.36, -0.56], 0.3], [C1, [-0.52, 1.16, 0.1]], [0.48, [-0.54, 1.12, 0.2], 0.3], [0.74, [-0.5, 1.08, 0.06]], [0.9, [-0.46, 1.1, -0.12]], [C2, [-0.44, 1.2, -0.22]],
    [1.26, [-0.32, 1.26, -0.34]], [1.44, [-0.3, 1.2, -0.36], 0.4], [1.6, [-0.56, 1.4, -0.06]], [C3, [-0.66, 1.42, 0.06]], [1.92, [-0.6, 1.32, 0.02], 0.4], [HOME, own(s.handL), 0], [END, own(s.handL), 0]],
  poleL: [[0, s.poleL], [0.25, [-1, -0.8, 0.2]], [C1, [-1, -0.3, 0.9]], [0.74, [-1, -0.4, 0.8]], [1.26, [-1, -0.6, 0.4]], [1.95, [-1, -0.5, 0.6]], [HOME, s.poleL, 0], [END, s.poleL, 0]],
  // (its fingers go with the arm as it is thrown wide to turn, or the wrist is bent back on itself)
  fingersL: [[0, s.fingersL], [1.44, s.fingersL, 0], [1.6, [-0.9, 0.35, 0.05]], [1.92, [-0.9, 0.3, 0.05]], [HOME, s.fingersL, 0], [END, s.fingersL, 0]],
  // the feet in the world: the left steps out into the thrust, half back to swing from, and is what he turns on; the
  // right goes round with him and comes down where it began
  footL: [[0, s.footL], [0.2, s.footL, 0], [0.31, [-0.24, 0.29, -0.36]], [C1 - 0.01, [-0.22, 0.193, -0.66], 0], [0.58, [-0.22, 0.193, -0.66], 0], [0.7, [-0.22, 0.27, -0.5]], [0.84, [-0.2, 0.193, -0.36], 0], [0.93, [-0.2, 0.193, -0.36], 0], [1.02, [-0.22, 0.29, -0.52]], [C2 - 0.01, [-0.22, 0.193, -0.68], 0], [1.49, [-0.22, 0.193, -0.68], 0], [1.62, [-0.2, 0.44, -0.4]], [1.74, [-0.2, 0.3, -0.36]], [C3 - 0.01, [-0.2, 0.193, -0.36], 0], [1.96, [-0.2, 0.193, -0.36], 0], [2.08, [-0.24, 0.27, -0.16]], [2.2, s.footL, 0], [END, s.footL, 0]],
  footR: [[0, s.footR], [END, s.footR]],
  // how far the right foot has gone off the ground and round with him
  swing: [[0, 0], [1.44, 0, 0], [1.57, 1, 0], [1.83, 1, 0], [1.98, 0, 0], [END, 0]],
  look: [[0, 0], [1.44, 0, 0], [1.57, 24, 0], [1.76, 24, 0], [1.96, 0, 0], [END, 0]],
};
const RIGHT_ROUND = [0.32, 0.46, 0.24]; // (where it is carried, from the hips)
// The chain held on into the next, on the next one's clock (so the last one's is below nought: its spin lands at
// -0.28): each track is the last chain's keys to the end of its follow-through, then the next one's from its coil. Where
// that is not way enough, what it goes through between. The sword coasts out to the right, sinks a little and is drawn
// back to the hip as its point comes round onto the aim; he sinks back onto his right leg, coiled as the spin left him,
// and the left foot he turned on stays where it is until it steps out into the thrust.
const THROUGH = {
  hips: [[0.05, [0.03, 0.945, 0.01]]],
  hilt: [[-0.07, [0.66, 1.23, 0.03]], [0.08, [0.51, 1.17, 0.13]]],
  up: [[0.02, -14]],
  aim: [[-0.01, 103], [0.12, 52]],
  footL: [[0.2, [-0.2, 0.193, -0.36], 0]],
};
const AGAIN = Object.fromEntries(Object.entries(TRACKS).filter(([name]) => name !== 'after').map(([name, keys]) => [name,
  name === 'aim' ? [...againKeys(TRACKS.after).filter(([t]) => t < 0), ...THROUGH.aim, ...keys.filter(([t]) => t >= 0.24 && t < 1.4)]
    : name === 'lean' ? HIP_LEAN_AGAIN : name === 'yaw' ? HIP_TURN_AGAIN : againKeys(keys, THROUGH[name])]));
AGAIN.footR = TRACKS.footR;
const track = (name, time, again = false) => keyed((again ? AGAIN : TRACKS)[name], time);

/** The blade's heading in the knight's own frame, degrees to the right. */
export function bladeHeading(time, again = false) {
  if (again) return time < 1.9 - CHIVALRY_CYCLE ? bladeHeading(time + CHIVALRY_CYCLE) : track('aim', time, true);
  if (time < SPIN_TURN.whole) return track('aim', time);
  return time < 1.9 ? spinHeading(time) - chivalryTurnDegrees(time) : track('after', time);
}

function posed(time, again = false) {
  const turn = chivalryTurnDegrees(again && time < 0 ? time + CHIVALRY_CYCLE : time), back = (v) => round(v, -turn);
  const hipsWorld = track('hips', time, again), at = back(hipsWorld);
  const from = (v) => [v[0] + at[0], v[1], v[2] + at[2]];
  const swing = track('swing', time, again), planted = track('footR', time, again), carried = round(RIGHT_ROUND, turn);
  const footR = lerp(planted, [hipsWorld[0] + carried[0], carried[1], hipsWorld[2] + carried[2]], swing);
  const yaw = track('yaw', time, again), twist = track('twist', time, again);
  return {
    ...stand, at, pitch: track('lean', time, again), yaw: -yaw, twist: -twist,
    hilt: from(track('hilt', time, again)), blade: pointing(bladeHeading(time, again), track('up', time, again)), flat: track('flat', time, again), poleR: track('poleR', time, again),
    handL: from(track('handL', time, again)), poleL: track('poleL', time, again), fingersL: track('fingersL', time, again),
    footL: back(track('footL', time, again)), footR: back(footR),
    // the head keeps to his man, as far as a neck goes; going round, it leads
    look: Math.max(-58, Math.min(58, 0.85 * (yaw + twist))) - track('look', time, again),
  };
}

export function chainPose(time, again = false) {
  const k = posed(time, again);
  let pose = solve(k);
  for (let pass = 0; pass < 4 && (again || (time > 0.03 && time < HOME)); pass += 1) {
    const L = Math.max(0, 0.003 - lowest(pose, ['Boot.L'])), R = Math.max(0, 0.003 - lowest(pose, ['Boot.R']));
    if (Math.max(L, R) < 0.002) break;
    k.footL = [k.footL[0], k.footL[1] + L, k.footL[2]]; k.footR = [k.footR[0], k.footR[1] + R, k.footR[2]];
    pose = solve(k);
  }
  if (again) return pose;
  // the stance itself at both ends, bone for bone
  const w = Math.min(smooth(time / 0.1), smooth((END - time) / 0.22));
  return w >= 1 ? pose : pose.map((x, i) => ({ t: lerp(idle[i].t, x.t, w), r: slerp(idle[i].r, x.r, w), s: x.s }));
}

// (60 frames a second: the spin turns 13 degrees in one of them, and the contacts fall on their own)
export const TIMES = [...new Set([...Array.from({ length: Math.round(END * FPS * 2) + 1 }, (_, f) => Math.min(END, +(f / FPS / 2).toFixed(5))), C1, C2, C3])].sort((a, b) => a - b);

/** The clip of a chain held on: its frames, from the spin's contact (0) to the next stab's. */
export const AGAIN_SEC = CHIVALRY_AGAIN.to - CHIVALRY_AGAIN.from;
export const AGAIN_TIMES = [...new Set([...Array.from({ length: Math.ceil(AGAIN_SEC * FPS * 2) }, (_, f) => +(f / FPS / 2).toFixed(5)), AGAIN_SEC])];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const held = process.argv.includes('--again'), from = held ? CHIVALRY_AGAIN.from : 0, poses = TIMES.map((t) => chainPose(t)), poses2 = AGAIN_TIMES.map((t) => chainPose(t + CHIVALRY_AGAIN.from, true));
  let last = null;
  const joint = (w, a, b) => Math.acos(Math.max(-1, Math.min(1, dot(column(w, a, 1), column(w, b, 1))))) / DEG;
  (held ? AGAIN_TIMES.map((t) => t + from) : TIMES).forEach((t, i) => {
    const pose = (held ? poses2 : poses)[i], w = worldMatrices(model, pose), blade = qrot(quatOf(w[id('socket_sword')]), BLADE), hilt = place(w, 'socket_sword');
    const world = round(hilt, chivalryTurnDegrees(t < 0 ? t + CHIVALRY_CYCLE : t)), tip = round(apply(w[id('socket_sword')], [0, 0, -1.18]), chivalryTurnDegrees(t < 0 ? t + CHIVALRY_CYCLE : t));
    const speed = last ? Math.hypot(...tip.map((v, c) => v - last.tip[c])) / (t - last.t) : 0;
    last = { tip, t };
    if (i % 3 && !process.argv.includes('--all')) return;
    const h = skinnedHeights(model, meshes, pose, ['Boot.L', 'Boot.R', 'HeroSword', 'Greave.R', 'Greave.L']);
    const f = (v) => v.map((x) => x.toFixed(2).padStart(5)).join(' ');
    const total = (((heading(blade) + chivalryTurnDegrees(t < 0 ? t + CHIVALRY_CYCLE : t) + 540) % 360) - 180);
    console.log(`${t.toFixed(3)} hilt ${f(world)} tip ${f(tip)} ${speed.toFixed(0).padStart(3)} m/s  blade ${total.toFixed(0).padStart(4)}/${rise(blade).toFixed(0)}  elbow R${joint(w, 'upper_arm.R', 'forearm.R').toFixed(0)} L${joint(w, 'upper_arm.L', 'forearm.L').toFixed(0)} wrist R${joint(w, 'forearm.R', 'hand.R').toFixed(0)} L${joint(w, 'forearm.L', 'hand.L').toFixed(0)} knee R${joint(w, 'thigh.R', 'shin.R').toFixed(0)} L${joint(w, 'thigh.L', 'shin.L').toFixed(0)}  low ${['Boot.L', 'Boot.R', 'HeroSword'].map((n) => h[n][0].toFixed(2)).join(' ')}`);
  });
  if (!process.argv.includes('--check')) {
    const source = 'authored by tools/assets/build-chivalry-chain.mjs';
    writeSidecarClip({ clip: CHIVALRY_CLIP, duration: END, times: TIMES, poses, source });
    writeSidecarClip({ clip: CHIVALRY_AGAIN.clip, duration: AGAIN_SEC, times: AGAIN_TIMES, poses: poses2, source });
  }
}
