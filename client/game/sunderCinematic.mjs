// A great Sunder (shared/src/greatSunder.mjs), as a short film of the knight doing it; greatSunderView.mjs plays it in the game.
// One performance in ten beats, and several cuts of it: a cut is how long each beat lasts and where the camera is.
// Pure: seconds in; the knight's pose and the camera out, both in the knight's own frame (he faces -z, his right is +x).

import { THIRD_PERSON_SWORD_ARM, solveArm } from './swordArmIK.mjs';
import { CREST, GREAT_BEATS, OVERHEAD, turned } from '../../shared/src/greatSunder.mjs';
export { OVERHEAD, turned };

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

export const BEATS = Object.freeze(['lift', 'lower', 'plant', 'wind', 'spin', 'raise', 'hang', 'strike', 'hold', 'recover']); // (raise: the second round, climbing)
// seconds for each beat
export const CUTS = Object.freeze({
  swift: Object.freeze({ label: 'THE SWIFT ONE', beats: GREAT_BEATS }),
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
  return { ...turn, wrist: [lerp(TOP[0], DRIVEN[0], down), lerp(TOP[1], DRIVEN[1], down) + 0.14 * over, lerp(TOP[2], DRIVEN[2], down) - 0.36 * over] };
}

/** { clip, time, sword, off (the other hand on the hilt), weight, crouch, bow (head and chest), heavy, hand (where his other hand is until then: { ...a target, weight }), fist (how shut it is) } */
export function performanceAt(cut, t) {
  const { beat, u } = beatAt(cut, t), idle = { clip: 'Idle', time: 0.4, crouch: 0, bow: 0, off: 0, weight: 1, heavy: 0, hand: null, fist: 0 };
  if (beat === 'lift') return { ...idle, sword: SALUTE, weight: smooth(u / 0.7), hand: { ...READY, weight: smooth(u) }, fist: 0.35 * smooth(u) };
  if (beat === 'lower') { const s = u * u * (2.2 - 1.2 * u); return { ...idle, sword: s < 0.45 ? between(SALUTE, OUT, smooth(s / 0.45)) : between(OUT, PLANTED, smooth((s - 0.45) / 0.55)), crouch: 0.16 * smooth((s - 0.6) / 0.4), bow: 0.2 * smooth(s), hand: { ...READY, weight: 1 }, fist: 0.35 * (1 - smooth((u - 0.5) / 0.4)) }; }
  // (it shuts hard, all at once, and comes up with it)
  if (beat === 'plant') return { ...idle, hand: { ...between(READY, FIST, smooth(u / 0.4)), roll: unit(mix(READY.roll, FIST.roll, smooth(u / 0.4))), weight: 1 }, fist: smooth(u / 0.22), sword: PLANTED, crouch: 0.16 + 0.1 * Math.sin(Math.PI * clamp01(u / 0.4)), bow: 0.2 * (1 - smooth((u - 0.45) / 0.5)), heavy: 1 };
  if (beat === 'wind') return { clip: 'Technique_Whirl_Enter', time: 0.2 * smooth(u), sword: between(PLANTED, rolling(0), smooth(u)), hand: { ...FIST, weight: 1 }, fist: 1, off: 0, weight: 1, crouch: 0.16 + 0.24 * smooth(u), bow: 0, lean: smooth(u), feet: smooth(u / 0.7), heavy: 1 };
  const own = { hand: null, fist: 1, sword: null, off: 0, weight: 0, crouch: 0, bow: 0, heavy: 1 };
  if (beat === 'spin' || beat === 'raise') { // (his body goes round with it, and is round to face them again as it comes over)
    const [spin, raise] = [CUTS[cut].beats[4], CUTS[cut].beats[5]], v = (beat === 'spin' ? u * spin : spin + u * raise) / (spin + raise), a = turned(v), low = 1 - smooth((a - 0.75 * Math.PI) / (1.5 * Math.PI)), body = a / (2 * Math.PI);
    return { ...own, clip: 'Technique_Whirl_Revolution', time: 0.5999 * (body < 1 ? body : (body - 1) * 1.2), sword: rolling(a), weight: 1, hand: { ...FIST, weight: 1 }, off: bothHands(a), crouch: low * (0.36 + 0.46 * Math.exp(-(((body - 0.29) / 0.12) ** 2))), bow: 0, lean: low, drag: dragging(a), feet: 1, lands: clamp01((a - 2.9 * Math.PI) / (0.6 * Math.PI)) };
  }
  if (beat === 'strike' || beat === 'hang') { const s = beat === 'hang' ? 0 : u; return { ...own, clip: 'Chop_From_Left', time: 0.262 + 0.208 * (0.6 * s + 0.4 * s * s), sword: driven(s), weight: 1, off: 1, crouch: 0.3 * s * s, bow: 0.3 * s * s, feet: 1 - smooth((s - 0.6) / 0.4), lands: 1 }; }
  if (beat === 'hold') return { ...own, clip: 'Chop_From_Left', time: 0.47 + 0.02 * u, sword: driven(1), weight: 1, off: 1, crouch: 0.3, bow: 0.3 };
  const up = 1 - smooth(u / 0.8);
  return { ...own, clip: 'Chop_From_Left', time: 0.49 + 0.15 * smooth(u), sword: driven(1), fist: 1 - smooth((u - 0.2) / 0.5), weight: up, off: 1 - smooth(u / 0.45), crouch: 0.3 * (1 - smooth(u / 0.7)), bow: 0.3 * (1 - smooth(u / 0.7)) };
}

// the other hand on the hilt under the first, from its own side: found from the sword as it lies this moment
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], along = (p, v, k) => p.map((x, i) => x + v[i] * k);
export const HILT = { below: 0.13, aside: 0, back: 0, flip: 1 };
const OTHER_ARM = { shoulder: 'upper_arm.L', elbow: 'forearm.L', wrist: 'hand.L', grip: 'hand.L', aim: [0, 1, 0], roll: [0, 0, 1], pole: [-0.6, -0.7, 0.2], exactRoll: true };
const LEAN_IN = [0.1, 0, -0.08], BLADE = 0.94; // (his other shoulder, brought in to it; the length of the sword)
// An arm near its whole length gives a little and never locks: how far the hand may be from the shoulder, of the arm's own length.
const SCORES = 0; // (how deep its point goes as it is dragged)
const FREE = 0.84, MOST = 0.975, within = (d, length) => { const s = d / length; return length * (s <= FREE ? s : FREE + (MOST - FREE) * (1 - Math.exp(-(s - FREE) / (MOST - FREE)))); };
const less = (a, b) => a.map((v, i) => v - b[i]), size = (v) => Math.hypot(...v), nearer = (shoulder, goal, length) => { const way = less(goal, shoulder), d = size(way); return along(shoulder, way, within(d, length) / (d || 1)); };
const armOf = (bones, arm) => size(less(bones.position(arm.elbow), bones.position(arm.shoulder))) + size(less(bones.position(arm.wrist), bones.position(arm.elbow)));
// His feet while he goes round: he steps the turn, never on one leg. Each boot stands where it was put while his hips go on
// over it, and is picked up and set down ahead of them again, the one and then the other: STEPS to a round.
const STEPS = 3, STANDS = 0.62, LEGS = { L: { side: -1, wide: 0.27, ahead: 0.07 }, R: { side: 1, wide: 0.27, ahead: -0.07 } }, ANKLE = 0.185, PICKED = 0.1;
// the boot's own way forward and its own right side
const BOOT = { L: { aim: [-0.0297, 0.9176, 0.3965], roll: [0.9972, 0, 0.0748] }, R: { aim: [0.0297, 0.9176, 0.3965], roll: [0.9972, 0, -0.0748] } };
// where the blow has them (the clip it is dealt with stands so)
const DEALT = { L: { x: -0.24, z: -0.49, turn: 0 }, R: { x: 0.35, z: 0.02, turn: 0.2 } };
/** One boot, his hips turned `hips` (radians to his right): { ahead (how much further round it is than they are), up (0..1: picked up) }. */
export function stepping(hips, leg) {
  const round = 2 * Math.PI / STEPS, at = hips / round + (leg === 'R' ? 0 : 0.5), f = at - Math.floor(at), s = clamp01((f - STANDS) / (1 - STANDS));
  return { ahead: round * STANDS * (f < STANDS ? 0.5 - f / STANDS : smooth(s) - 0.5), up: f < STANDS ? 0 : Math.sin(Math.PI * s) };
}
/** His legs under him at that moment of the turning. feet: how much they are this; lands (0..1): how far they are on the way to where the blow has them. */
export function solveFeet(bones, { feet, lands = 0 }) {
  if (!(feet > 0)) return;
  const l = bones.position('thigh.L'), r = bones.position('thigh.R'), hips = Math.atan2(r[2] - l[2], r[0] - l[0]);
  for (const leg of ['L', 'R']) {
    const { side, wide, ahead } = LEGS[leg], step = stepping(hips, leg), turn = hips + step.ahead, c = Math.cos(turn), s = Math.sin(turn);
    const u = clamp01(lands * 1.7 - (leg === 'L' ? 0.7 : 0)), k = smooth(u), up = lerp(step.up, 0, k) + Math.sin(Math.PI * u), set = DEALT[leg];
    const wrist = [lerp(side * wide * c + ahead * s, set.x, k), ANKLE + PICKED * up, lerp(side * wide * s - ahead * c, set.z, k)];
    // (the last step is the nearer way round)
    const toes = turn + side * 0.22, way = toes + k * Math.atan2(Math.sin(set.turn - toes), Math.cos(set.turn - toes)), f = [Math.sin(way), 0, -Math.cos(way)], a = [-f[2], 0, f[0]], front = [Math.sin(hips), 0, -Math.cos(hips)];
    solveArm(bones, { shoulder: `thigh.${leg}`, elbow: `shin.${leg}`, wrist: `foot.${leg}`, grip: `foot.${leg}`, ...BOOT[leg], pole: [front[0] + f[0] + a[0] * side * 0.3, 0.2, front[2] + f[2] + a[2] * side * 0.3], exactRoll: true }, { wrist, aim: f, roll: a }, feet);
  }
}

/** Both arms of that moment of it, as the animator's bones allow (swordArmIK.mjs). His elbows are where his own sides are,
 * whichever way he has turned; and the sword is no further off than both his hands can hold it. */
export function solveHands(bones, { sword, weight, off, hand = null, drag = 0 }) {
  const across = less(bones.position('upper_arm.R'), bones.position('upper_arm.L')), wide = Math.hypot(across[0], across[2]) || 1, [rx, rz] = [across[0] / wide, across[2] / wide];
  const his = ([x, y, z]) => [rx * x - rz * z, y, rz * x + rx * z], mine = { ...THIRD_PERSON_SWORD_ARM, pole: his(THIRD_PERSON_SWORD_ARM.pole) }, other = { ...OTHER_ARM, pole: his(OTHER_ARM.pole) }, lean = his(LEAN_IN), length = armOf(bones, OTHER_ARM);
  // where his other hand goes, from the sword as it lies this moment
  const hilt = () => {
    const wrist = bones.position('hand.R'), blade = bones.direction('socket_sword', THIRD_PERSON_SWORD_ARM.aim), about = (v) => { const d = v[0] * blade[0] + v[1] * blade[1] + v[2] * blade[2]; return HILT.flip > 0 ? v : v.map((x, i) => 2 * d * blade[i] - x); };
    const grip = bones.position('socket_sword'), side = about(less(wrist, grip)), hold = along(grip, blade, -HILT.below);
    return { wrist: hold.map((x, i) => x + side[i]), aim: about(bones.direction('hand.R', [0, 1, 0])), roll: about(bones.direction('hand.R', [0, 0, 1])) };
  };
  if (sword) {
    const arm = armOf(bones, mine), shoulder = bones.position(mine.shoulder), point = Math.max(lerp(-9, SCORES, drag), sword.wrist[1] + BLADE * sword.aim[1]); let held = sword;
    // (its point stays as deep in the ground as it was, wherever the hilt has come to)
    const at = (wrist) => { const y = Math.max(-0.97, Math.min(0.97, lerp(sword.aim[1], (point - wrist[1]) / BLADE, drag))), flat = Math.hypot(sword.aim[0], sword.aim[2]) || 1, k = Math.sqrt(1 - y * y) / flat; return { ...sword, wrist, aim: drag > 0 ? [sword.aim[0] * k, y, sword.aim[2] * k] : sword.aim }; };
    held = at(nearer(shoulder, sword.wrist, arm)); solveArm(bones, mine, held, weight);
    if (off > 0 && weight >= 1) for (let n = 0; n < 3; n += 1) {
      const goal = hilt().wrist, short = less(nearer(bones.position(other.shoulder).map((v, i) => v + lean[i] * off), goal, length), goal);
      held = at(nearer(shoulder, along(held.wrist, short, off), arm)); solveArm(bones, mine, held, weight);
    }
  }
  if (hand?.weight > 0 && off < 1) solveArm(bones, other, { ...hand, wrist: nearer(bones.position(other.shoulder), hand.wrist, length), shoulder: [0, 0, 0] }, hand.weight);
  if (off > 0) solveArm(bones, other, { ...hilt(), shoulder: lean }, off);
}

// round him: angle 0 is in front of him, +90 at his right hand, 180 behind; [angle, distance, height], what it looks at (height, or the sword)
const round = (deg, far, high) => { const a = deg * Math.PI / 180; return [Math.sin(a) * far, high, -Math.cos(a) * far]; };
export const BEHIND = Object.freeze({ at: [0.55, 2.35, 3.7], look: [0.1, 1.15, -3.2], fov: 62 }); // where the game's own third-person view is

// keys: [beat, share of it, angle, distance, height, look height, how much the sword's point is followed, fov, how far ahead of him it looks]
// It stands for his first round, ahead of him on his right. As the second begins the sword takes it along: once round him,
// all the way, at the blade's own pace, so that he and the sword are still and the world goes by; then up over him as the
// blade goes up, and down with it to where the blow lands.
const SIDE = 62; // (where it stands for that)
const OPENING = [['lift', 0, 24, 2.3, 1.35, 1.35, 0, 42, 0], ['lift', 1, 26, 2.2, 1.2, 1.25, 0.1, 42, 0], ['lower', 1, 34, 2.45, 0.62, 0.74, 0.35, 46, 0], ['plant', 1, 46, 2.6, 0.7, 0.92, 0.15, 48, 0],
  ['wind', 1, 56, 2.7, 0.8, 1.05, 0.2, 50, 0], ['spin', 0.5, SIDE, 2.9, 0.75, 1.05, 0.3, 52, 0]];
const KEYS = [...OPENING, ['spin', 1, SIDE, 2.95, 0.8, 1.15, 0.2, 54, 0], ['raise', 0.45, SIDE, 2.8, 1.2, 1.3, 0.2, 56, 0],
  ['raise', 0.75, SIDE, 2.4, 2.5, 1.5, 0.2, 60, 0.1], ['strike', 0, SIDE, 1.7, 3.6, 1.4, 0.2, 64, 0.5], ['strike', 1, SIDE, 2.05, 1.6, 0.6, 0.1, 62, 1.05]];
// (for whoever would have it move less: only up past his side to above and behind him, and out over his right shoulder)
const CALM = [...OPENING, ['spin', 0.75, 72, 3.0, 1.05, 1.1, 0.4, 54, 0], ['raise', 0.1, 112, 3.0, 1.75, 1.25, 0.4, 58, 0],
  ['raise', 0.6, 152, 2.9, 2.7, 1.4, 0.3, 62, 0.4], ['strike', 0, 158, 2.4, 3.1, 1.15, 0.2, 62, 1.0], ['strike', 1, 98, 1.25, 2.45, 0.25, 0.1, 62, 1.55]];
// once round, all the way, in degrees: off with a tug, then as steadily as it can go, and in gently
const OFF = 0.18, IN = 0.22, circled = (u) => { const s = clamp01(u), all = 1 - (OFF + IN) / 2; return (360 / all) * (s < OFF ? s * s / (2 * OFF) : s < 1 - IN ? s - OFF / 2 : all - (1 - s) ** 2 / (2 * IN)); };
const LANDS = 0.2; // (it is taken along at the CREST, the blade gone by before it and out on its left; and is round again as the blow lands)
const THROWN = [0.7, 2.6, 3.4]; // how much further than third person the blow throws it: across, up, back

/** The camera at `t`: { at, look, fov, follow (0..1 toward the sword's point), roll }. calm: for whoever would have the camera move less, not round him, no further back than it is going, and no lean. */
export function cameraAt(cut, t, { calm = false } = {}) {
  const { beat, u, starts } = beatAt(cut, t), lengths = CUTS[cut].beats, when = ([b, s]) => starts[b] + s * lengths[BEATS.indexOf(b)];
  const keys = calm ? CALM : KEYS, turning = lengths[4] + lengths[5], carried = calm ? 0 : circled((t - starts.spin - CREST) / (turning - CREST + LANDS));
  let i = 0; while (i + 1 < keys.length && when(keys[i + 1]) <= t) i += 1;
  const point = (n) => keys[Math.max(0, Math.min(keys.length - 1, n))], a = point(i), b = point(i + 1), t0 = when(a), t1 = when(b), s = t1 > t0 ? clamp01((t - t0) / (t1 - t0)) : 1;
  // (a smooth line through the keys, in time: no stop at each one)
  const through = (k) => { const v = (n) => point(n)[k], T = (n) => when(point(n)), slope = (n) => (T(n + 1) - T(n - 1) > 1e-6 && n > i - 1 + (i === 0 ? 1 : 0) ? (v(n + 1) - v(n - 1)) / (T(n + 1) - T(n - 1)) : 0);
    const d = t1 - t0, m0 = i === 0 ? 0 : slope(i) * d, m1 = i + 1 >= keys.length - 1 ? 0 : slope(i + 1) * d, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v(i) + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * v(i + 1) + (s3 - s2) * m1; };
  let shot = { at: round(through(2) + carried, through(3), Math.max(0.3, through(4))), look: [0, through(5), -through(8)], follow: clamp01(through(6)), fov: through(7), roll: 0 };
  if (beat === 'hold' || beat === 'recover') {
    // the blow throws it (a breath after: it is seen to land) up and back, further than third person, looking at the broken ground all the way; and it comes down to where the player has him again
    const since = Math.max(0, t - starts.hold - 0.08), back = 1 - Math.exp(-since * 8.5), over = calm ? 0 : Math.sin(Math.PI * clamp01(since / 0.7)) * Math.exp(-since * 1.6);
    shot = { at: mix(shot.at, BEHIND.at, back).map((v, k) => v + THROWN[k] * over), look: mix(shot.look, BEHIND.look, smooth(since / 0.65)), follow: shot.follow * (1 - back), fov: lerp(shot.fov, BEHIND.fov, back) + 10 * over, roll: -0.1 * over };
  }
  return shot;
}
/** Whether the blade leaves its light in the air: from when it is up off the ground until it is back in it. */
export const trailing = (cut, t) => { const { beat, u } = beatAt(cut, t), [spin, raise] = [CUTS[cut].beats[4], CUTS[cut].beats[5]]; return beat === 'strike' || beat === 'hang' || ((beat === 'spin' || beat === 'raise') && dragging(turned((beat === 'spin' ? u * spin : spin + u * raise) / (spin + raise))) < 0.35); };

/** How much darker the world is (0..1): it holds its breath until the blow. */
export const hush = (cut, t) => { const { starts } = beatAt(cut, t); return smooth(t / 0.4) * (1 - smooth((t - starts.hold) / 0.35)); };
