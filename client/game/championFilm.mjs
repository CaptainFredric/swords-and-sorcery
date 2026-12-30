// The greater Spells & Chivalry (shared/src/champion.mjs) as it is performed: what his body does while he becomes the
// champion, and where it is watched from. championView.mjs puts it into the game. Pure: seconds in, a pose and a camera
// out, both in the knight's own frame (he faces -z, his right is +x).
//
// The sword is drawn back past his hip, and he coils after it; then he goes once round on the spot with it held out
// upright, so that it passes between him and everybody there is, wherever they stand: and behind it, as each of them sees
// it go by, he is somebody else (crossing()). It is brought up before his face, and held; and the camera, which had him from
// his right, goes round behind him, past his cape, to where the player has him.
import { CHAMPION } from '../../shared/src/champion.mjs';
import { THIRD_PERSON_SWORD_ARM, solveArm } from './swordArmIK.mjs';
import { hand } from './disasterpieceFilm.mjs';
import { spellHandTurns } from './spellHand.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

const { freeSec } = CHAMPION, TAU = Math.PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU);
/** When he goes round, and is still again: by then he has changed for everyone. */
export const PASS = Object.freeze({ from: 0.5, to: 1.36 });
/** How far round he has gone (radians, to his left): slow out of the coil, over in a rush, and settled into. */
export function spinAt(since) { const t = clamp01((since - PASS.from) / (PASS.to - PASS.from)); return TAU * (t < 0.62 ? 0.7705 * (t / 0.62) ** 1.75 : 1 - 0.2295 * (1 - (t - 0.62) / 0.38) ** 3.6); }

// --- the sword -------------------------------------------------------------------------------------------------------
// seconds, where the wrist is, which way the blade points, which way its edge leads (in his own frame, which goes round with him)
const SWORD = [
  [0, [0.36, 0.98, -0.22], [0.1, 0.35, -0.93], [0, 0.93, 0.35]],
  [0.3, [0.52, 0.94, 0.12], [0.42, -0.06, 0.9], [0.9, 0.1, -0.4]],
  [0.5, [0.55, 0.9, 0.26], [0.3, -0.16, 0.94], [0.94, 0, -0.3]],
  [0.68, [0.69, 1.0, 0.02], [0.5, 0.66, 0.3], [0.3, 0, -0.95]],
  [0.84, [0.66, 1.08, -0.26], [0.2, 0.97, 0.02], [-0.4, 0, -0.9]],
  [1.02, [0.5, 1.12, -0.47], [0.1, 0.99, -0.04], [-0.75, 0, -0.65]],
  [1.2, [0.24, 1.14, -0.5], [-0.06, 0.99, -0.06], [-1, 0, -0.2]],
  [1.42, [0.06, 1.24, -0.43], [-0.05, 1, -0.05], [-1, 0, 0]],
  [1.66, [0.08, 1.32, -0.36], [0.0, 1, -0.05], [-1, 0, 0]],
  [freeSec, [0.1, 1.31, -0.35], [0.0, 1, -0.04], [-1, 0, 0]],
];
/** Where the sword is at `t` along such a list: { wrist, aim, roll }. */
export function swordAlong(keys, t) {
  let i = 0; while (i + 2 < keys.length && keys[i + 1][0] <= t) i += 1;
  const a = keys[i], b = keys[i + 1], u = clamp01((t - a[0]) / (b[0] - a[0])), before = keys[Math.max(0, i - 1)], after = keys[Math.min(keys.length - 1, i + 2)];
  // (one line through all of them, with no stop at any)
  const through = (k) => a[k].map((_, n) => {
    const d = b[0] - a[0], slope = (p, q) => (q[0] > p[0] ? (q[k][n] - p[k][n]) / (q[0] - p[0]) : 0), m0 = slope(before, b) * d * (i === 0 ? 0 : 1), m1 = slope(a, after) * d * (i + 2 >= keys.length ? 0 : 1), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a[k][n] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k][n] + (u3 - u2) * m1;
  });
  return { wrist: through(1), aim: unit(through(2)), roll: unit(through(3)) };
}
// his other hand: open at his side, put out a little for balance as the sword goes back, and shut before his chest after
export const REST = hand([-0.36, -0.42, -0.1], [-0.05, -1, -0.15], [0.9, 0, 0.4]), OUT = hand([-0.46, -0.3, -0.2], [-0.35, -0.8, -0.4], [0.8, -0.2, 0.4]), HEART = hand([-0.1, -0.12, -0.3], [0.85, 0.35, -0.1], [0, 0.1, 1]);
const OTHER = Object.freeze({ shoulder: 'upper_arm.L', elbow: 'forearm.L', wrist: 'hand.L', grip: 'hand.L', aim: [0, 1, 0], roll: [0, 0, 1], pole: [-0.75, -0.6, 0.25], exactRoll: true });
export const held = (a, b, t) => ({ at: mix(a.at, b.at, t), aim: unit(mix(a.aim, b.aim, t)), roll: unit(mix(a.roll, b.roll, t)) });

/** What he is doing `since` it began: { weight (how much of him it has), sword, other, twist, bow, tall, fist, wide, crouch } */
export function performanceAt(since) {
  const back = smooth(since / 0.46) * (1 - smooth((since - 0.54) / 0.3)), round = smooth((since - PASS.from) / 0.16) * (1 - smooth((since - PASS.to + 0.24) / 0.3)), up = smooth((since - 1.24) / 0.42);
  return {
    weight: smooth(since / 0.22), sword: swordAlong(SWORD, since), other: since < 1 ? held(REST, OUT, Math.max(back, round)) : held(OUT, HEART, up), fist: smooth((since - 1.3) / 0.3), turn: spinAt(since),
    // (wound back to his right and low, his head down; then up onto one foot as he goes round, his back arched and his
    // eyes ahead of the rest of him; and down again into it, and up to his whole height)
    twist: -0.62 * back + 0.34 * round, ahead: 0.5 * round, bow: 0.34 * back, tall: 0.1 * round + 0.13 * up * (1 - smooth((since - freeSec + 0.3) / 0.3)), wide: 0.17 * smooth(since / 0.4) * (1 - 0.8 * round), trail: round,
    crouch: 0.32 * back + 0.13 * Math.sin(Math.PI * clamp01((since - PASS.to + 0.16) / 0.42)),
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
    solve: w > 0.01 ? (bones) => { const c = bones.position('chest'); solveArm(bones, THIRD_PERSON_SWORD_ARM, p.sword, w); solveArm(bones, OTHER, { wrist: p.other.at.map((v, i) => v + c[i]), aim: p.other.aim, roll: p.other.roll }, w); } : null,
  });
}

// --- where it is watched from ----------------------------------------------------------------------------------------
export const BEHIND = Object.freeze({ at: [0.55, 2.35, 3.7], look: [0.1, 1.15, -3.2], fov: 62 }); // where the game's own third-person view is
// round him: [seconds, angle (0 before him, 90 at his right hand, 180 behind), how far, how high, what it looks at: its height, and how far behind his middle, fov]
const KEYS = [[0, 74, 3.5, 1.0, 1.2, 0.1, 44], [0.5, 80, 3.05, 1.02, 1.28, 0.08, 44], [1.05, 90, 2.95, 1.06, 1.34, 0.04, 45], [1.36, 100, 3.0, 1.14, 1.34, 0.06, 47], [1.66, 126, 3.1, 1.45, 1.25, 0.1, 52]];
export const HOME_FROM = 1.42;
/** The camera at `since`: { at, look, fov } in his own frame. calm: for whoever would have the camera move less (it does not go round: it is behind him the next moment, as any cut is). */
export function cameraAt(since, { calm = false } = {}) {
  return goingHome(shotAlong(KEYS, since, calm ? PASS.to : Infinity), since, HOME_FROM, freeSec, calm);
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

const angleOf = (x, z) => Math.atan2(-x, -z), WOUND = -110 * Math.PI / 180, SIDE = 52 * Math.PI / 180;
/**
 * How he has changed for whoever is looking from `eye`, with the blade from `foot` to `tip` and him at `feet`: 0 (it has yet
 * to pass before him), 1 (it has), or as it does the plane it has got to, through their own eye and both ends of it:
 * [nx, ny, nz, d], positive where it has been. (Each sees it go by at a moment of their own.)
 */
export function crossing(since, eye, foot, tip, feet, yaw) {
  if (since >= PASS.to) return 1; if (since < PASS.from) return 0;
  const mid = foot.map((v, i) => (v + tip[i]) / 2), { sword } = performanceAt(since), about = yaw + spinAt(since) + angleOf(sword.wrist[0] + sword.aim[0] * 0.6, sword.wrist[2] + sword.aim[2] * 0.6);
  // (how far round it has come in all, and where they are on that same way round)
  const at = about + wrap(angleOf(mid[0] - feet.x, mid[2] - feet.z) - about), first = yaw + WOUND + SIDE, seen = angleOf(eye[0] - feet.x, eye[2] - feet.z), them = seen + TAU * Math.ceil((first - seen) / TAU), past = at - them;
  if (past <= -SIDE) return 0; if (past >= SIDE) return 1;
  const a = foot.map((v, i) => v - eye[i]), b = tip.map((v, i) => v - eye[i]); let n = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
  if (n[0] * -Math.cos(at) + n[2] * Math.sin(at) > 0) n = n.map((v) => -v);
  return [...n, -(n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2])];
}
