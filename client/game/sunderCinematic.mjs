// A great Sunder (shared/src/greatSunder.mjs), as a short film of the knight doing it; greatSunderView.mjs plays it in the game.
// One performance in ten beats, and several cuts of it: a cut is how long each beat lasts and where the camera is.
// Pure: seconds in; the knight's pose and the camera out, both in the knight's own frame (he faces -z, his right is +x).

import { THIRD_PERSON_SWORD_ARM, solveArm } from './swordArmIK.mjs';
import { GREAT_BEATS, OVERHEAD, turned } from '../../shared/src/greatSunder.mjs';
export { OVERHEAD, turned };

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

export const BEATS = Object.freeze(['lift', 'lower', 'plant', 'wind', 'spin', 'raise', 'hang', 'strike', 'hold', 'recover']); // (raise: the second round, climbing)
// seconds for each beat
export const CUTS = Object.freeze({
  swift: Object.freeze({ label: 'THE SWIFT ONE', beats: GREAT_BEATS, camera: 'jolt' }),
  above: Object.freeze({ label: 'ABOVE', beats: GREAT_BEATS, camera: 'above' }),
  glide: Object.freeze({ label: 'GLIDE', beats: GREAT_BEATS, camera: 'glide' }),
});
export const cutSeconds = (cut) => CUTS[cut].beats.reduce((a, b) => a + b, 0);

/** Which beat it is at `t`: { beat, u (0..1 through it), at (the start of any beat by name) }. */
export function beatAt(cut, t) {
  const lengths = CUTS[cut].beats, starts = {}; let from = 0, beat = 'recover', u = 1, found = false;
  BEATS.forEach((name, i) => { starts[name] = from; if (!found && t < from + lengths[i]) { beat = name; u = clamp01((t - from) / lengths[i]); found = true; } from += lengths[i]; });
  return { beat, u, starts, ends: from };
}

// the sword by the hand (swordArmIK targets), before his own spin and chop take it
const SALUTE = { wrist: [0.1, 1.3, -0.36], aim: unit([0.02, 1, -0.06]), roll: [1, 0, 0] };
const OUT = { wrist: [0.36, 1.24, -0.5], aim: unit([0.55, 0.1, -0.8]), roll: [1, 0, 0] };
const PLANTED = { wrist: [0.04, 1.06, -0.42], aim: unit([0, -1, -0.06]), roll: [1, 0, 0] };
const between = (a, b, t) => ({ wrist: mix(a.wrist, b.wrist, t), aim: unit(mix(a.aim, b.aim, t)), roll: a.roll });

// The turning, all one (how far round it is and when: greatSunder.mjs, whose blade it is that cuts).
const LOW = 0.56, LEVEL = [0.23, 1.3, -0.6], BOTH = [0.05, 1.24, -0.52], TOP = [0.04, 2.0, -0.1], DOWN = -0.86;
/** How much of the hilt is in his other hand too: taken as soon as it has begun to drag, and kept until it is in the ground again. */
export const bothHands = (a) => smooth(a / (0.3 * Math.PI));
// his other hand until then: opened low at his side as the sword goes down, and shut on it as the ground gives
const READY = { wrist: [-0.44, 0.98, -0.2], aim: unit([-0.1, 0.35, -0.9]), roll: unit([0.35, 0.9, 0.3]) };
const FIST = { wrist: [-0.36, 1.16, -0.36], aim: unit([0.12, 0.86, -0.5]), roll: unit([0.45, 0.45, 0.8]) };
// The point is dragged along the ground, trailing his hand; it comes up out of it little by little through the first round
// and into the second; and behind him there the circle itself tips up on its side, so the same turn goes on over his head.
export const dragging = (a) => 1 - smooth((a - 0.75 * Math.PI) / (0.55 * Math.PI)); // (1: its point is in the ground)
function rolling(a) {
  const lift = smooth((a - 0.75 * Math.PI) / (1.5 * Math.PI)), b = a - 0.5 * (1 - lift), c = Math.cos(b), n = Math.sin(b), hc = Math.cos(a), hn = Math.sin(a), last = a - 2 * Math.PI;
  const tilt = (Math.PI / 2) * smooth((last - 0.72 * Math.PI) / (0.68 * Math.PI)), up = smooth((last - 0.7 * Math.PI) / (0.8 * Math.PI)), down = DOWN * (1 - lift), flat = Math.cos(down), held = mix(LEVEL, BOTH, bothHands(a));
  return { wrist: mix([held[0] * hc - held[2] * hn, lerp(LOW, held[1], lift), held[0] * hn + held[2] * hc], TOP, up), aim: unit([n * Math.cos(tilt) * flat, -n * Math.sin(tilt) + Math.sin(down), -c * flat]), roll: [c, 0, n] };
}

// down, in both hands, before the middle of him: the hilt comes over and forward as the blade swings through; and it stays in the ground
const DRIVEN = [0.04, 0.74, -0.74], THROUGH = 2.28;
function driven(s) {
  const b = OVERHEAD + THROUGH * s, turn = rolling(b), over = Math.sin(Math.PI * clamp01(s)), down = smooth(s ** 1.15);
  return { ...turn, wrist: [lerp(TOP[0], DRIVEN[0], down), lerp(TOP[1], DRIVEN[1], down) + 0.06 * over, lerp(TOP[2], DRIVEN[2], down) - 0.16 * over] };
}

/** { clip, time, sword, off (the other hand on the hilt), weight, crouch, bow (head and chest), heavy, hand (where his other hand is until then: { ...a target, weight }), fist (how shut it is) } */
export function performanceAt(cut, t) {
  const { beat, u } = beatAt(cut, t), idle = { clip: 'Idle', time: 0.4, crouch: 0, bow: 0, off: 0, weight: 1, heavy: 0, hand: null, fist: 0 };
  if (beat === 'lift') return { ...idle, sword: SALUTE, weight: smooth(u / 0.7), hand: { ...READY, weight: smooth(u) }, fist: 0.35 * smooth(u) };
  if (beat === 'lower') { const s = u * u * (2.2 - 1.2 * u); return { ...idle, sword: s < 0.45 ? between(SALUTE, OUT, smooth(s / 0.45)) : between(OUT, PLANTED, smooth((s - 0.45) / 0.55)), crouch: 0.16 * smooth((s - 0.6) / 0.4), bow: 0.2 * smooth(s), hand: { ...READY, weight: 1 }, fist: 0.35 * (1 - smooth((u - 0.5) / 0.4)) }; }
  // (it shuts hard, all at once, and comes up with it)
  if (beat === 'plant') return { ...idle, hand: { ...between(READY, FIST, smooth(u / 0.4)), roll: unit(mix(READY.roll, FIST.roll, smooth(u / 0.4))), weight: 1 }, fist: smooth(u / 0.22), sword: PLANTED, crouch: 0.16 + 0.1 * Math.sin(Math.PI * clamp01(u / 0.4)), bow: 0.2 * (1 - smooth((u - 0.45) / 0.5)), heavy: 1 };
  if (beat === 'wind') return { clip: 'Technique_Whirl_Enter', time: 0.2 * smooth(u), sword: between(PLANTED, rolling(0), smooth(u)), hand: { ...FIST, weight: 1 }, fist: 1, off: 0, weight: 1, crouch: 0.16 + 0.16 * u, bow: 0.12 * u, heavy: 1 };
  const own = { hand: null, fist: 1, sword: null, off: 0, weight: 0, crouch: 0, bow: 0, heavy: 1 };
  if (beat === 'spin' || beat === 'raise') { // (his body goes round with it, and is round to face them again as it comes over)
    const [spin, raise] = [CUTS[cut].beats[4], CUTS[cut].beats[5]], v = (beat === 'spin' ? u * spin : spin + u * raise) / (spin + raise), a = turned(v), low = 1 - smooth((a - 0.75 * Math.PI) / (1.5 * Math.PI)), body = a / (2 * Math.PI);
    return { ...own, clip: 'Technique_Whirl_Revolution', time: 0.5999 * (body < 1 ? body : (body - 1) * 1.2), sword: rolling(a), weight: 1, hand: { ...FIST, weight: 1 }, off: bothHands(a), crouch: 0.32 * low, bow: 0.12 * low, drag: dragging(a) };
  }
  if (beat === 'strike' || beat === 'hang') { const s = beat === 'hang' ? 0 : u; return { ...own, clip: 'Chop_From_Left', time: 0.262 + 0.208 * (0.6 * s + 0.4 * s * s), sword: driven(s), weight: 1, off: 1, crouch: 0.3 * s * s, bow: 0.3 * s * s }; }
  if (beat === 'hold') return { ...own, clip: 'Chop_From_Left', time: 0.47 + 0.02 * u, sword: driven(1), weight: 1, off: 1, crouch: 0.3, bow: 0.3 };
  const up = 1 - smooth(u / 0.8);
  return { ...own, clip: 'Chop_From_Left', time: 0.49 + 0.15 * smooth(u), sword: driven(1), fist: 1 - smooth((u - 0.2) / 0.5), weight: up, off: 1 - smooth(u / 0.45), crouch: 0.3 * (1 - smooth(u / 0.7)), bow: 0.3 * (1 - smooth(u / 0.7)) };
}

// the other hand on the hilt under the first, from its own side: found from the sword as it lies this moment
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], along = (p, v, k) => p.map((x, i) => x + v[i] * k);
export const HILT = { below: 0.13, aside: 0, back: 0, flip: 1 };
const OTHER_ARM = { shoulder: 'upper_arm.L', elbow: 'forearm.L', wrist: 'hand.L', grip: 'hand.L', aim: [0, 1, 0], roll: [0, 0, 1], pole: [-0.6, -0.7, 0.2], exactRoll: true };
/** Both arms of that moment of it, as the animator's bones allow (swordArmIK.mjs). */
export function solveHands(bones, { sword, weight, off, hand = null }) {
  if (sword) solveArm(bones, THIRD_PERSON_SWORD_ARM, sword, weight);
  if (hand?.weight > 0 && off < 1) solveArm(bones, OTHER_ARM, { ...hand, shoulder: [0, 0, 0] }, hand.weight);
  if (!(off > 0)) return;
  const wrist = bones.position('hand.R'), blade = bones.direction('socket_sword', THIRD_PERSON_SWORD_ARM.aim), fingers = bones.direction('hand.R', [0, 1, 0]), palm = bones.direction('hand.R', [0, 0, 1]);
  const about = (v) => { const d = v[0] * blade[0] + v[1] * blade[1] + v[2] * blade[2]; return HILT.flip > 0 ? v : v.map((x, i) => 2 * d * blade[i] - x); };
  const grip = bones.position('socket_sword'), out = wrist.map((x, i) => x - grip[i]), hold = along(grip, blade, -HILT.below), side = about(out);
  solveArm(bones, OTHER_ARM, { wrist: hold.map((x, i) => x + side[i]), aim: about(fingers), roll: about(palm), shoulder: [0.1, 0, -0.08] }, off);
}

// round him: angle 0 is in front of him, +90 at his right hand, 180 behind; [angle, distance, height], what it looks at (height, or the sword)
const round = (deg, far, high) => { const a = deg * Math.PI / 180; return [Math.sin(a) * far, high, -Math.cos(a) * far]; };
export const BEHIND = Object.freeze({ at: [0.55, 2.35, 3.7], look: [0.1, 1.15, -3.2], fov: 62 }); // where the game's own third-person view is

// keys: [beat, share of it, angle, distance, height, look height, how much the sword's point is followed, fov, how far ahead of him it looks]
const WATCHED = 62;
const OPENING = [['lift', 0, 24, 2.3, 1.35, 1.35, 0, 42, 0], ['lift', 1, 26, 2.2, 1.2, 1.25, 0.1, 42, 0], ['lower', 1, 30, 1.95, 0.62, 0.9, 0.35, 46, 0], ['plant', 1, 40, 2.3, 0.7, 1.05, 0.15, 48, 0], ['wind', 1, 56, 2.7, 0.8, 1.05, 0.2, 50, 0]];
const KEYS = Object.fromEntries(['above', 'glide', 'jolt'].map((end) => [end, [...OPENING, ['spin', 0.5, WATCHED, 3.0, 0.75, 1.05, 0.3, 52, 0],
  // from here it is dragged round by the sword (hauled): close, low and wide, and rising with it
  ['spin', 1, WATCHED, 2.8, 1.7, 1.15, 0.3, 62, 0], ['raise', 0.5, WATCHED, 2.65, 2.2, 1.3, 0.35, 68, 0],
  ...(end === 'above' ? [['strike', 0.3, WATCHED, 1.5, 3.7, 1.5, 0.35, 64, 0.5], ['strike', 1, WATCHED, 1.15, 3.35, 0.2, 0.15, 62, 0.9]]
    : end === 'glide' ? [['strike', 0, WATCHED, 3.0, 2.0, 1.4, 0.25, 64, 0.8], ['strike', 1, WATCHED, 3.3, 2.15, 1.2, 0.1, 62, 2]]
      : [['strike', 0, WATCHED, 2.5, 1.9, 1.55, 0.35, 68, 0.6], ['strike', 1, WATCHED, 2.1, 1.6, 0.9, 0.15, 60, 1.4]])]]));

// The sword pulls the camera round after it, as on a rope: nothing until the slack is out of it, then a heave, always a
// good way behind the blade, leaning with the turn; and it is square behind him as the blow lands. (Worked out once.)
const SLACK = 64, BEHIND_HIM = 540, STEPS = 240, hauls = new Map();
function hauled(cut, t) {
  const { starts } = beatAt(cut, 0), from = starts.spin, secs = starts.hold - from;
  if (!hauls.has(cut)) {
    const turning = CUTS[cut].beats[4] + CUTS[cut].beats[5], angles = [WATCHED], speeds = [0], dt = secs / STEPS; let at = WATCHED, speed = 0;
    for (let i = 1; i <= STEPS; i += 1) {
      const blade = turned((i * dt) / turning) * 180 / Math.PI, rope = Math.max(WATCHED, Math.min(BEHIND_HIM, blade - SLACK)), pull = 260 * (rope - at) - 26 * speed;
      speed += pull * dt; at += speed * dt; angles.push(at); speeds.push(speed);
    }
    // (what is left to go is shared over the turn, so that it ends just behind him)
    const short = BEHIND_HIM - at; hauls.set(cut, { angles: angles.map((v, i) => v + short * smooth((i / STEPS - 0.45) / 0.55)), speeds });
  }
  const { angles, speeds } = hauls.get(cut), k = clamp01((t - from) / secs) * STEPS, i = Math.min(STEPS - 1, Math.floor(k));
  return { angle: lerp(angles[i], angles[i + 1], k - i), speed: lerp(speeds[i], speeds[i + 1], k - i) };
}

/** The camera at `t`: { at, look, fov, follow (0..1 toward the sword's point), roll }. calm: for whoever would have the camera move less, the short way round and no lean. */
export function cameraAt(cut, t, { calm = false } = {}) {
  const { beat, u, starts } = beatAt(cut, t), lengths = CUTS[cut].beats, when = ([b, s]) => starts[b] + s * lengths[BEATS.indexOf(b)], end = CUTS[cut].camera;
  const keys = KEYS[end];
  let i = 0; while (i + 1 < keys.length && when(keys[i + 1]) <= t) i += 1;
  const point = (n) => keys[Math.max(0, Math.min(keys.length - 1, n))], a = point(i), b = point(i + 1), t0 = when(a), t1 = when(b), s = t1 > t0 ? clamp01((t - t0) / (t1 - t0)) : 1;
  // (a smooth line through the keys, in time: no stop at each one)
  const through = (k) => { const v = (n) => point(n)[k], T = (n) => when(point(n)), slope = (n) => (T(n + 1) - T(n - 1) > 1e-6 && n > i - 1 + (i === 0 ? 1 : 0) ? (v(n + 1) - v(n - 1)) / (T(n + 1) - T(n - 1)) : 0);
    const d = t1 - t0, m0 = i === 0 ? 0 : slope(i) * d, m1 = i + 1 >= keys.length - 1 ? 0 : slope(i + 1) * d, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v(i) + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * v(i + 1) + (s3 - s2) * m1; };
  const haul = calm ? { angle: WATCHED + (180 - WATCHED) * smooth((t - starts.raise) / (starts.hold - starts.raise)), speed: 0 } : hauled(cut, t);
  let shot = { at: round(through(2) + haul.angle - WATCHED, through(3), Math.max(0.3, through(4))), look: [0, through(5), -through(8)], follow: clamp01(through(6)), fov: through(7), roll: 0.2 * clamp01(haul.speed / 420) * (1 - smooth((t - starts.strike) / lengths[7])) };
  if (beat === 'hold' || beat === 'recover') {
    const since = t - starts.hold, rest = lengths[8] + lengths[9];
    if (end === 'jolt') {
      // the blow throws the camera off him: back and up, further than it means to go, and it settles where the player has him again
      const flung = 1 - Math.exp(-since * 11), over = Math.sin(Math.PI * clamp01(since / 0.62)) * Math.exp(-since * 2.2), beyond = [0.6, 3.0, 4.6];
      shot = { ...shot, at: mix(shot.at, BEHIND.at, flung).map((v, k) => v + (beyond[k] - BEHIND.at[k]) * over * 1.5), look: mix(shot.look, BEHIND.look, smooth(since / 0.5)), follow: shot.follow * (1 - flung), fov: lerp(shot.fov, BEHIND.fov, flung) + 9 * over, roll: calm ? 0 : -0.07 * over };
    } else {
      // (above: thrown up by it, to see the ground go every way; then down and back, to where the player has him again)
      const linger = end === 'above' ? 0.3 : 0, s2 = smooth((since - linger) / (rest - linger - 0.04)), up = end === 'above' ? 1 - Math.exp(-since * 9) : 0;
      shot = { ...shot, at: mix([shot.at[0], shot.at[1] + 2.1 * up, shot.at[2]], BEHIND.at, s2), look: mix(shot.look, BEHIND.look, s2), follow: shot.follow * (1 - s2), fov: lerp(shot.fov + 6 * up, BEHIND.fov, s2), roll: 0 };
    }
  }
  return shot;
}
/** Whether the blade leaves its light in the air: from when it is up off the ground until it is back in it. */
export const trailing = (cut, t) => { const { beat, u } = beatAt(cut, t), [spin, raise] = [CUTS[cut].beats[4], CUTS[cut].beats[5]]; return beat === 'strike' || beat === 'hang' || ((beat === 'spin' || beat === 'raise') && dragging(turned((beat === 'spin' ? u * spin : spin + u * raise) / (spin + raise))) < 0.35); };

/** How much darker the world is (0..1): it holds its breath until the blow. */
export const hush = (cut, t) => { const { starts } = beatAt(cut, t); return smooth(t / 0.4) * (1 - smooth((t - starts.hold) / 0.35)); };
