// The greater Spells & Chivalry (shared/src/champion.mjs) as it is performed: what his body does while he becomes the
// champion, and where it is watched from. championView.mjs puts it into the game. Pure: seconds in, a pose and a camera
// out, both in the knight's own frame (he faces -z, his right is +x).
//
// He stands with the point of the sword to the ground before him and his head down, for as long as it takes to say one
// thing. Then he draws it aside, on a rising diagonal, and lifts it: up past his knees, his heart, his face; and under it, as
// it goes, he is somebody else (crossing()), for everybody there is and wherever they stand. It clears his head after the
// bell sounds, and comes round and down to his side. The camera has been going slowly round before him all this while, and
// goes on round, in one line, to where the player has him.
import { CHAMPION } from '../../shared/src/champion.mjs';
import { THIRD_PERSON_SWORD_ARM, solveArm } from './swordArmIK.mjs';
import { hand } from './disasterpieceFilm.mjs';
import { spellHandTurns } from './spellHand.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

const { freeSec } = CHAMPION, TAU = Math.PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU);
/** When the blade is lifted past him, from his feet up: by the end of it he has changed for everyone. (The bell is as it passes his eyes) */
export const PASS = Object.freeze({ from: 1.08, to: 2.28 });
// Armour follows the entire lift. The wrist only flips at the top,
// completing the turn as the enhanced sword comes down.
export const FLIP = Object.freeze({ from: 2.11, to: 2.71 });
export function passRoll(since) {
  const t = clamp01((since - FLIP.from) / (FLIP.to - FLIP.from));
  // Constant angular velocity between the two short wrist eases.
  const ramp = 0.15, u = Math.min(t, 1 - t);
  const distance = (u < ramp ? u * u / (2 * ramp) : u - ramp / 2) / (1 - ramp);
  return TAU * (t < 0.5 ? distance : 1 - distance);
}

// --- the sword -------------------------------------------------------------------------------------------------------
// seconds, where the wrist is, which way the blade points, which way its edge leads (in his own frame)
const SWORD = [
  [0, [0.36, 0.98, -0.22], [0.1, 0.35, -0.93], [0, 0.93, 0.35]],
  [0.24, [0.24, 1.16, -0.4], [0.02, -0.55, -0.83], [-0.5, 0.7, -0.45]],
  [0.5, [0.06, 1.2, -0.44], [0, -1, -0.03], [-1, 0, 0]],
  [0.86, [0.06, 1.19, -0.44], [0, -1, -0.03], [-1, 0, 0]],
  [1.08, [0.31, 1.01, -0.45], [-0.72, -0.67, -0.18], [-0.67, 0.72, 0]],
  [1.38, [0.42, 0.94, -0.46], [-0.94, 0.04, -0.29], [0.04, 0.94, 0]],
  [1.68, [0.47, 1.06, -0.46], [-0.81, 0.47, -0.34], [0.47, 0.81, 0]],
  [2, [0.43, 1.38, -0.41], [-0.77, 0.54, -0.34], [0.54, 0.77, 0]],
  [2.28, [0.34, 1.89, -0.23], [-0.68, 0.7, -0.19], [0.7, 0.68, 0]],
  [2.43, [0.42, 1.78, -0.16], [0.02, 0.99, 0.12], [1, 0, -0.1]],
  [2.56, [0.56, 1.42, -0.3], [0.72, 0.42, -0.5], [0.4, -0.9, -0.1]],
  [2.74, [0.52, 1.04, -0.28], [0.52, -0.2, -0.83], [-0.1, -0.98, 0.18]],
  [freeSec, [0.42, 0.98, -0.24], [0.25, 0.1, -0.96], [0, -0.99, -0.1]],
];
const meet = (p, q) => (p * q <= 0 ? 0 : (2 * p * q) / (p + q));
/** Where the sword is at `t` along such a list: { wrist, aim, roll }. */
export function swordAlong(keys, t) {
  let i = 0; while (i + 2 < keys.length && keys[i + 1][0] <= t) i += 1;
  const a = keys[i], b = keys[i + 1], d = b[0] - a[0], u = clamp01((t - a[0]) / d), u2 = u * u, u3 = u2 * u;
  const rate = (p, q, k, n) => (q[0] > p[0] ? (q[k][n] - p[k][n]) / (q[0] - p[0]) : 0);
  // Monotone Hermite tangents prevent overshoot/wobble across unequal keyframe gaps.
  const through = (k) => a[k].map((from, n) => {
    const here = rate(a, b, k, n), before = i > 0 ? rate(keys[i - 1], a, k, n) : here, after = i + 2 < keys.length ? rate(b, keys[i + 2], k, n) : 0;
    const m0 = (i > 0 ? meet(before, here) : here * 0.6) * d, m1 = (i + 2 < keys.length ? meet(here, after) : 0) * d;
    return (2 * u3 - 3 * u2 + 1) * from + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[k][n] + (u3 - u2) * m1;
  });
  const aim = unit(through(2)), rawRoll = through(3), rd = rawRoll[0] * aim[0] + rawRoll[1] * aim[1] + rawRoll[2] * aim[2];
  const roll = unit(rawRoll.map((v, n) => v - rd * aim[n]));
  return { wrist: through(1), aim, roll };
}
// Exact roll locks the blade's edge continuously along the curve so solveArm never flips 180° mid-raise.
const CHAMPION_SWORD_ARM = Object.freeze({ ...THIRD_PERSON_SWORD_ARM, exactRoll: true });
// his other hand: at his side; upon the one that holds the sword; under the flat of the blade as it is lifted; and shut before his chest
export const REST = hand([-0.36, -0.42, -0.1], [-0.05, -1, -0.15], [0.9, 0, 0.4]), OUT = hand([-0.46, -0.3, -0.2], [-0.35, -0.8, -0.4], [0.8, -0.2, 0.4]), HEART = hand([-0.1, -0.12, -0.3], [0.85, 0.35, -0.1], [0, 0.1, 1]), UPON = hand([-0.08, -0.12, -0.4], [0.8, -0.5, -0.2], [0, -0.2, 1]);
const OTHER = Object.freeze({ shoulder: 'upper_arm.L', elbow: 'forearm.L', wrist: 'hand.L', grip: 'hand.L', aim: [0, 1, 0], roll: [0, 0, 1], pole: [-0.75, -0.6, 0.25], exactRoll: true });
export const held = (a, b, t) => ({ at: mix(a.at, b.at, t), aim: unit(mix(a.aim, b.aim, t)), roll: unit(mix(a.roll, b.roll, t)) });

/** What he is doing `since` it began: { weight (how much of him it has), sword, other, twist, bow, tall, fist, wide, crouch } */
export function performanceAt(since) {
  const still = smooth(since / 0.5) * (1 - smooth((since - 1.3) / 0.6)), lifts = smooth((since - 1.5) / 0.5) * (1 - smooth((since - 2.3) / 0.35)), down = smooth((since - 2.3) / 0.4), sword = swordAlong(SWORD, since);
  // (it goes up with the blade, as far along it as he can reach; and is thrown out as the blade comes round)
  const under = { ...UPON, at: [-0.3, sword.wrist[1] - 1.42, -0.42], aim: [-0.55, 0.5, -0.67], roll: [0.2, 0.85, 0.45] };
  const other = since < 0.6 ? held(REST, UPON, smooth(since / 0.5)) : since < 2.16 ? held(UPON, under, smooth((since - 1.26) / 0.4)) : held(under, OUT, smooth((since - 2.16) / 0.4));
  return {
    weight: smooth(since / 0.22), sword, other, fist: 0.75 * still,
    // (his head goes down and he breathes once; then up, and to his whole height, with the blade)
    twist: 0.12 * lifts - 0.34 * smooth((since - 2.2) / 0.2) * (1 - smooth((since - 2.4) / 0.3)), ahead: 0, bow: 0.44 * still + 0.03 * still * Math.sin(since * 3), tall: 0.05 * lifts, wide: 0.13 * smooth(since / 0.4), trail: 0,
    crouch: 0.05 * still + 0.06 * smooth((since - 1.24) / 0.32) * (1 - smooth((since - 1.66) / 0.48)) + 0.13 * Math.sin(Math.PI * clamp01((since - 2.4) / 0.6)) * down,
  };
}
/** That laid over whatever his body was to do (a plan for SpellbladeAnimator.apply). left: seconds until his body is his own. */
export function championPose(plan, since) {
  const p = performanceAt(since); layOver(plan, p, p.weight * (1 - smooth((since - freeSec + 0.16) / 0.16)), 0.4 + since * 0.3);
}
/** Any such pose, `w` of it, over what his body was to do. */
export function layOver(plan, p, w, time = 0.4) {
  const turn = (bone, axis, angle) => ({ bone, axis, angle: angle * w }), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  Object.assign(plan, { clip: 'Idle', time, loop: false, layers: null, concurrent: null, planted: true, turn: 0 });
  Object.assign(plan.motion, {
    crouch: p.crouch * w, airFlex: 0,
    extra: [turn('spine', Y, p.twist * 0.5), turn('chest', Y, p.twist * 0.5), turn('head', Y, -p.twist * 0.8 + p.ahead), turn('head', X, -p.bow + p.tall * 1.1), turn('chest', X, -p.bow * 0.3 + p.tall), turn('thigh.L', Z, -p.wide), turn('thigh.R', Z, p.wide), turn('foot.L', Z, p.wide * 0.9), turn('foot.R', Z, -p.wide * 0.9),
      turn('thigh.L', X, -0.42 * p.trail), turn('shin.L', X, 1.15 * p.trail), turn('foot.L', X, 0.5 * p.trail), turn('foot.R', X, 0.22 * p.trail),
      ...spellHandTurns({ fist: p.fist * w })],
    solve: w > 0.01 ? (bones) => { const c = bones.position('chest'); solveArm(bones, CHAMPION_SWORD_ARM, p.sword, w); solveArm(bones, OTHER, { wrist: p.other.at.map((v, i) => v + c[i]), aim: p.other.aim, roll: p.other.roll }, w); } : null,
  });
}

// --- where it is watched from ----------------------------------------------------------------------------------------
export const BEHIND = Object.freeze({ at: [0.55, 2.35, 3.7], look: [0.1, 1.15, -3.2], fov: 62 }); // where the game's own third-person view is
// round him: [seconds, angle (0 before him, 90 at his right hand, 180 behind), how far, how high, what it looks at: how far to his right, its height, how far behind his middle; fov]
const HOME = [Math.PI - Math.atan2(BEHIND.at[0], BEHIND.at[2]), Math.hypot(BEHIND.at[0], BEHIND.at[2]), BEHIND.at[1], ...BEHIND.look, BEHIND.fov], turnOf = 180 / Math.PI;
const KEYS = [
  [0, [-30, 3.3, 0.5, 0, 1.12, 0, 42]], [1.0, [-15, 2.75, 0.72, 0, 1.28, 0, 41]], [1.7, [1, 2.68, 1.17, 0, 1.38, -0.45, 46]], [2.0, [13, 2.85, 1.52, 0, 1.74, -0.45, 48]],
  [2.36, [40, 3.25, 1.58, 0.02, 2.02, -0.1, 57]], [2.7, [116, 3.75, 1.8, 0.06, 1.45, -1.5, 63]], [freeSec, [HOME[0] * turnOf, ...HOME.slice(1)]],
];
/** The camera at `since`: { at, look, fov } in his own frame. calm: for whoever would have the camera move less (it does not go round: it is behind him the next moment, as any cut is). */
export function cameraAt(since, { calm = false } = {}) {
  if (calm && since < freeSec - 0.2) return { at: [-0.48, 1.24, -3.65], look: [0, 1.38, -0.3], fov: 52 };
  const t = calm ? freeSec : Math.max(0, Math.min(freeSec, since));
  // (one line through all of them, with no stop at any: it only ever goes faster, and then is let settle)
  let i = 0; while (i + 2 < KEYS.length && KEYS[i + 1][0] <= t) i += 1;
  const a = KEYS[i], b = KEYS[i + 1], d = b[0] - a[0], u = clamp01((t - a[0]) / d), u2 = u * u, u3 = u2 * u, rate = (p, q, n) => (q[1][n] - p[1][n]) / (q[0] - p[0]);
  const v = a[1].map((from, n) => {
    const here = rate(a, b, n), before = i > 0 ? rate(KEYS[i - 1], a, n) : here, after = i + 2 < KEYS.length ? rate(b, KEYS[i + 2], n) : 0;
    // (never past where it is going: the gentler of the two either side, and none where it turns back)
    const meet = (p, q) => (p * q <= 0 ? 0 : 2 * p * q / (p + q)), m0 = (i > 0 ? meet(before, here) : here * 0.6) * d, m1 = (i + 2 < KEYS.length ? meet(here, after) : 0) * d;
    return (2 * u3 - 3 * u2 + 1) * from + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[1][n] + (u3 - u2) * m1;
  });
  const r = v[0] / turnOf; return { at: [Math.sin(r) * v[1], v[2], -Math.cos(r) * v[1]], look: [v[3], v[4], v[5]], fov: v[6] };
}
/** Where such a list has the camera at `since`; still: it moves no more from then. */
export function shotAlong(keys, since, still = Infinity) {
  let i = 0; while (i + 2 < keys.length && keys[i + 1][0] <= since) i += 1;
  const a = keys[i], b = keys[i + 1], u = since > still ? 0 : smooth((since - a[0]) / (b[0] - a[0])), v = (k) => lerp(a[k], b[k], u), r = v(1) * Math.PI / 180;
  return { at: [Math.sin(r) * v(2), v(3), -Math.cos(r) * v(2)], look: [0, v(4), v(5)], fov: v(6) };
}
/** ...and from there to where the player has him, between `from` and `free`. */
export function goingHome(shot, since, begins, free, calm = false) {
  const t = clamp01((since - begins) / (free - begins)), home = calm ? (since >= free - 0.2 ? 1 : 0) : t * t * t * (t * (6 * t - 15) + 10); if (home <= 0) return shot;
  // (round him, not through him; and the short way round)
  const from = Math.atan2(shot.at[0], -shot.at[2]), to = Math.PI - Math.atan2(BEHIND.at[0], BEHIND.at[2]), angle = from + wrap(to - from) * home, far = lerp(Math.hypot(shot.at[0], shot.at[2]), Math.hypot(BEHIND.at[0], BEHIND.at[2]), home);
  return { at: [Math.sin(angle) * far, lerp(shot.at[1], BEHIND.at[1], home), -Math.cos(angle) * far], look: mix(shot.look, BEHIND.look, home ** 1.4), fov: lerp(shot.fov, BEHIND.fov, home) };
}
/** Something in his frame, in the world's: he stands at `feet`, facing `yaw`. */
export const inWorld = ([x, y, z], feet, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [feet.x + x * c + z * s, feet.y + y, feet.z - x * s + z * c]; };

/**
 * How he has changed for whoever is looking from `eye`, with the blade from `foot` to `tip` and him at `feet`: 0 (it has yet
 * to be lifted past him), 1 (it has), or as it is the plane it has got to, through both ends of it: [nx, ny, nz, d],
 * positive where it has been, which is under it. (It lies level, but for those before him, who have the blade between them:
 * for them it is through their own eye, so that it is the blade itself that he changes behind)
 */
export function crossing(since, eye, foot, tip, feet, yaw) {
  if (since >= PASS.to) return 1; if (since < PASS.from) return 0;
  const along = tip.map((v, i) => v - foot[i]), mid = foot.map((v, i) => (v + tip[i]) / 2), ahead = [-Math.sin(yaw), 0, -Math.cos(yaw)], away = [eye[0] - mid[0], eye[2] - mid[2]], far = Math.hypot(...away) || 1;
  const before = smooth(((away[0] * ahead[0] + away[1] * ahead[2]) / far - 0.1) / 0.5), v = [ahead[0], Math.max(-0.8, Math.min(0.8, (eye[1] - mid[1]) / far)) * before, ahead[2]];
  let n = unit([along[1] * v[2] - along[2] * v[1], along[2] * v[0] - along[0] * v[2], along[0] * v[1] - along[1] * v[0]]); if (n[1] > 0) n = n.map((x) => -x);
  // (drawn aside from the ground it starts under all of him, and it is over all of him as it ends)
  const lag = 1.35 * (1 - smooth((since - PASS.from) / 0.52)) - 0.3 * smooth((since - PASS.to + 0.12) / 0.12), at = [mid[0], mid[1] - lag, mid[2]];
  return [...n, -(n[0] * at[0] + n[1] * at[1] + n[2] * at[2])];
}
