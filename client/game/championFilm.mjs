// The greater Spells & Chivalry (shared/src/champion.mjs) as it is performed: what his body does while he becomes the
// champion, and where it is watched from. championView.mjs puts it into the game. Pure: seconds in, a pose and a camera
// out, both in the knight's own frame (he faces -z, his right is +x).
//
// He is seen from his right side, as he was. The sword is drawn back past his hip; then it comes over, upright, from
// behind him to before him, between him and whoever is looking: and behind it as it goes by he is somebody else. It is
// brought up before his face, and held; and the camera goes round behind him, past his cape, to where the player has him.
import { CHAMPION } from '../../shared/src/champion.mjs';
import { THIRD_PERSON_SWORD_ARM, solveArm } from './swordArmIK.mjs';
import { hand } from './disasterpieceFilm.mjs';
import { spellHandTurns } from './spellHand.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** From when the blade reaches him, seen from there, until it has left him; and how long it takes in all. */
export const PASS = Object.freeze({ from: 0.74, to: 1.3 });
const { freeSec } = CHAMPION;

// --- the sword -------------------------------------------------------------------------------------------------------
// seconds, where the wrist is, which way the blade points, which way its edge leads
const SWORD = [
  [0, [0.36, 0.98, -0.22], [0.1, 0.35, -0.93], [0, 0.93, 0.35]],
  [0.44, [0.5, 0.96, 0.2], [0.34, -0.1, 0.93], [0, -1, -0.1]],
  [0.68, [0.54, 0.98, 0.24], [0.42, 0.04, 0.9], [0, -1, 0]],
  [0.88, [0.68, 1.06, 0.08], [0.48, 0.66, 0.58], [0, 0.6, -0.8]],
  [1.05, [0.7, 1.12, -0.14], [0.42, 0.9, -0.02], [0, 0, -1]],
  [1.22, [0.58, 1.16, -0.38], [0.24, 0.84, -0.48], [0.2, -0.45, -0.87]],
  [1.42, [0.3, 1.2, -0.44], [0.02, 0.97, -0.24], [0.9, 0, -0.3]],
  [1.62, [0.1, 1.3, -0.36], [0.0, 1, -0.06], [1, 0, 0]],
  [freeSec, [0.1, 1.31, -0.35], [0.0, 1, -0.04], [1, 0, 0]],
];
function swordAt(t) {
  let i = 0; while (i + 2 < SWORD.length && SWORD[i + 1][0] <= t) i += 1;
  const a = SWORD[i], b = SWORD[i + 1], u = clamp01((t - a[0]) / (b[0] - a[0])), before = SWORD[Math.max(0, i - 1)], after = SWORD[Math.min(SWORD.length - 1, i + 2)];
  // (one line through all of them, with no stop at any)
  const through = (k) => a[k].map((_, n) => {
    const d = b[0] - a[0], slope = (p, q) => (q[0] > p[0] ? (q[k][n] - p[k][n]) / (q[0] - p[0]) : 0), m0 = slope(before, b) * d * (i === 0 ? 0 : 1), m1 = slope(a, after) * d * (i + 2 >= SWORD.length ? 0 : 1), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a[k][n] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k][n] + (u3 - u2) * m1;
  });
  return { wrist: through(1), aim: unit(through(2)), roll: unit(through(3)) };
}
// his other hand: open at his side, put out a little for balance as the sword goes back, and shut before his chest after
const REST = hand([-0.36, -0.42, -0.1], [-0.05, -1, -0.15], [0.9, 0, 0.4]), OUT = hand([-0.46, -0.3, -0.2], [-0.35, -0.8, -0.4], [0.8, -0.2, 0.4]), HEART = hand([-0.1, -0.12, -0.3], [0.85, 0.35, -0.1], [0, 0.1, 1]);
const OTHER = Object.freeze({ shoulder: 'upper_arm.L', elbow: 'forearm.L', wrist: 'hand.L', grip: 'hand.L', aim: [0, 1, 0], roll: [0, 0, 1], pole: [-0.75, -0.6, 0.25], exactRoll: true });
const held = (a, b, t) => ({ at: mix(a.at, b.at, t), aim: unit(mix(a.aim, b.aim, t)), roll: unit(mix(a.roll, b.roll, t)) });

/** What he is doing `since` it began: { weight (how much of him it has), sword, other, twist, bow, tall, fist, wide, crouch } */
export function performanceAt(since) {
  const back = smooth(since / 0.5) * (1 - smooth((since - 0.72) / 0.42)), over = smooth((since - 0.8) / 0.5), up = smooth((since - 1.2) / 0.42);
  return {
    weight: smooth(since / 0.22), sword: swordAt(since), other: since < 1 ? held(REST, OUT, back) : held(REST, HEART, up), fist: smooth((since - 1.25) / 0.3),
    // (wound back to his right, and unwound past the middle; his head down as he gathers it, and lifted as it goes over)
    twist: -0.42 * back + 0.2 * Math.sin(Math.PI * clamp01((since - 0.95) / 0.6)), bow: 0.26 * back, tall: 0.12 * up * (1 - smooth((since - freeSec + 0.3) / 0.3)), wide: 0.13 * smooth(since / 0.4), crouch: 0.2 * back + 0.05 * over * (1 - up),
  };
}
/** That laid over whatever his body was to do (a plan for SpellbladeAnimator.apply). left: seconds until his body is his own. */
export function championPose(plan, since) {
  const p = performanceAt(since), w = p.weight * (1 - smooth((since - freeSec + 0.16) / 0.16)), turn = (bone, axis, angle) => ({ bone, axis, angle: angle * w }), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  Object.assign(plan, { clip: 'Idle', time: 0.4 + since * 0.3, loop: false, layers: null, concurrent: null, planted: true, turn: 0 });
  Object.assign(plan.motion, {
    crouch: p.crouch * w, airFlex: 0,
    extra: [turn('spine', Y, p.twist * 0.5), turn('chest', Y, p.twist * 0.5), turn('head', Y, -p.twist * 0.8), turn('head', X, -p.bow + p.tall * 1.1), turn('chest', X, -p.bow * 0.3 + p.tall), turn('thigh.L', Z, -p.wide), turn('thigh.R', Z, p.wide), turn('foot.L', Z, p.wide * 0.9), turn('foot.R', Z, -p.wide * 0.9),
      ...spellHandTurns({ fist: p.fist * w })],
    solve: w > 0.01 ? (bones) => { const c = bones.position('chest'); solveArm(bones, THIRD_PERSON_SWORD_ARM, p.sword, w); solveArm(bones, OTHER, { wrist: p.other.at.map((v, i) => v + c[i]), aim: p.other.aim, roll: p.other.roll }, w); } : null,
  });
}

// --- where it is watched from ----------------------------------------------------------------------------------------
export const BEHIND = Object.freeze({ at: [0.55, 2.35, 3.7], look: [0.1, 1.15, -3.2], fov: 62 }); // where the game's own third-person view is
// round him: [seconds, angle (0 before him, 90 at his right hand, 180 behind), how far, how high, what it looks at: its height, and how far behind his middle, fov]
const KEYS = [[0, 82, 2.75, 1.12, 1.08, 0.12, 44], [0.72, 86, 2.42, 1.16, 1.14, 0.16, 43], [1.05, 88, 2.32, 1.18, 1.16, 0.16, 43], [1.3, 91, 2.36, 1.2, 1.18, 0.16, 44], [1.62, 122, 2.75, 1.4, 1.2, 0.1, 50]];
/** The camera at `since`: { at, look, fov } in his own frame. calm: for whoever would have the camera move less (it does not go round: it is behind him the next moment, as any cut is). */
export function cameraAt(since, { calm = false } = {}) {
  let i = 0; while (i + 2 < KEYS.length && KEYS[i + 1][0] <= since) i += 1;
  const a = KEYS[i], b = KEYS[i + 1], u = calm && since > PASS.to ? 0 : smooth((since - a[0]) / (b[0] - a[0])), v = (k) => lerp(a[k], b[k], u), r = v(1) * Math.PI / 180;
  const shot = { at: [Math.sin(r) * v(2), v(3), -Math.cos(r) * v(2)], look: [0, v(4), v(5)], fov: v(6) };
  const t = clamp01((since - 1.38) / (freeSec - 1.38)), home = calm ? (since >= freeSec - 0.2 ? 1 : 0) : t * t * t * (t * (6 * t - 15) + 10); if (home <= 0) return shot;
  // (round him, not through him)
  const from = Math.atan2(shot.at[0], -shot.at[2]), to = Math.PI - Math.atan2(BEHIND.at[0], BEHIND.at[2]), angle = lerp(from, to, home), far = lerp(Math.hypot(shot.at[0], shot.at[2]), Math.hypot(BEHIND.at[0], BEHIND.at[2]), home);
  return { at: [Math.sin(angle) * far, lerp(shot.at[1], BEHIND.at[1], home), -Math.cos(angle) * far], look: mix(shot.look, BEHIND.look, home ** 1.4), fov: lerp(shot.fov, BEHIND.fov, home) };
}
/** Something in his frame, in the world's: he stands at `feet`, facing `yaw`. */
export const inWorld = ([x, y, z], feet, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [feet.x + x * c + z * s, feet.y + y, feet.z - x * s + z * c]; };

/**
 * Which side of the blade he has changed on, as it goes by: a plane through where it is watched from and both ends of the
 * blade, [nx, ny, nz, d] with the changed side positive. Everyone sees the same one. eye, foot, tip: in the world.
 */
export function wipePlane(eye, foot, tip, yaw) {
  const a = foot.map((v, i) => v - eye[i]), b = tip.map((v, i) => v - eye[i]); let n = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
  if (n[0] * -Math.sin(yaw) + n[2] * -Math.cos(yaw) > 0) n = n.map((v) => -v);
  return [...n, -(n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2])];
}
