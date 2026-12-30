// Disasterpiece (shared/src/disasterpiece.mjs) as it is performed: what his body does at each moment, and where it is
// watched from. disasterpieceView.mjs puts it into the game. Pure: seconds in; a pose and a camera out, both in the
// knight's own frame (he faces -z, his right is +x). Hands are placed from his chest, so they go with him as he sinks.
import { solveArm } from './swordArmIK.mjs';
import { PIECE } from '../../shared/src/disasterpiece.mjs';
import { spellHandTurns } from './spellHand.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** Up quickly, over a little, and settled: a muscle taken up. */
export const snap = (t) => (t <= 0 ? 0 : 1 + Math.exp(-7 * t) * (-Math.cos(9.5 * t)) );

// --- poses -----------------------------------------------------------------------------------------------------------
// hand: { at (from the chest), aim (the way the fist goes on from the forearm), roll (its palm) }; the left is given and
// the right is it mirrored, or its own. lean: bent forward; tilt: over to his right; twist: to his left; nod: the head
// down; look: the head to his left; wide: his feet apart; knee: [left, right] lifted; legs: thigh, shin and foot of the
// left and of the right, each turned forward (radians); crouch: how far he has sunk
export const flip = (h) => ({ at: [-h.at[0], h.at[1], h.at[2]], aim: [-h.aim[0], h.aim[1], h.aim[2]], roll: [-h.roll[0], h.roll[1], h.roll[2]] });
export const hand = (at, aim, roll) => ({ at, aim: unit(aim), roll: unit(roll) });
const STILL = Object.freeze([0, 0, 0, 0, 0, 0]);
export const pose = (L, R, more = {}) => ({ L, R: R ?? flip(L), lean: 0, tilt: 0, twist: 0, nod: 0, look: 0, wide: 0, knee: [0, 0], legs: STILL, crouch: 0, ...more });
const NUMBERS = ['lean', 'tilt', 'twist', 'nod', 'look', 'wide', 'crouch'];
export const between = (a, b, t) => {
  if (t <= 0) return a; if (t === 1) return b;
  const h = (p, q) => ({ at: mix(p.at, q.at, t), aim: unit(mix(p.aim, q.aim, t)), roll: unit(mix(p.roll, q.roll, t)) }), out = { L: h(a.L, b.L), R: h(a.R, b.R), knee: mix(a.knee, b.knee, t), legs: mix(a.legs, b.legs, t) };
  for (const k of NUMBERS) out[k] = lerp(a[k], b[k], t);
  return out;
};

const HANG = hand([-0.36, -0.42, -0.1], [-0.05, -1, -0.15], [0.9, 0, 0.4]);
const BENT = hand([-0.52, -0.06, -0.3], [0.1, 0.95, -0.25], [0.35, 0.2, 1]);        // out from him, and up again from the elbow
export const POSES = Object.freeze({
  stand: pose(HANG),
  stance: pose(BENT, null, { wide: 0.3, crouch: 0.42, lean: 0.12, nod: 0.1 }),
  // each part of him taken up in turn: that part drawn in hard, and the rest of him round it
  'arm.R': pose(hand([-0.5, -0.2, -0.2], [0.05, 0.7, -0.6], [0.4, 0.5, 0.8]), hand([0.3, 0.13, -0.26], [-0.32, 0.9, 0.1], [-0.35, 0.05, 1]), { wide: 0.32, crouch: 0.5, lean: 0.16, tilt: 0.2, twist: 0.26, nod: 0.18, look: -0.62 }),
  'arm.L': pose(hand([-0.3, 0.13, -0.26], [0.32, 0.9, 0.1], [0.35, 0.05, 1]), hand([0.5, -0.2, -0.2], [-0.05, 0.7, -0.6], [-0.4, 0.5, 0.8]), { wide: 0.32, crouch: 0.5, lean: 0.16, tilt: -0.2, twist: -0.26, nod: 0.18, look: 0.62 }),
  'leg.L': pose(hand([-0.44, -0.24, -0.3], [0.2, -0.15, -1], [0.5, 0.8, 0]), null, { wide: 0.38, crouch: 0.62, lean: 0.34, tilt: -0.24, twist: 0.1, nod: 0.3, look: 0.4 }),
  'leg.R': pose(hand([-0.44, -0.24, -0.3], [0.2, -0.15, -1], [0.5, 0.8, 0]), null, { wide: 0.38, crouch: 0.62, lean: 0.34, tilt: 0.24, twist: -0.1, nod: 0.3, look: -0.4 }),
  chest: pose(hand([0.05, -0.02, -0.34], [0.75, 0.65, -0.1], [0, 0.1, 1]), hand([-0.05, 0.06, -0.4], [-0.75, 0.65, -0.1], [0, 0.1, 1]), { wide: 0.34, crouch: 0.62, lean: 0.5, nod: 0.42 }),
  open: pose(hand([-0.6, -0.12, 0.02], [-0.1, 0.8, -0.55], [0.6, 0.3, 0.8]), null, { wide: 0.36, crouch: 0.34, lean: -0.2, nod: -0.3 }),
  tight: pose(hand([-0.1, 0.02, -0.3], [0.5, 0.85, 0], [0.2, 0, 1]), null, { wide: 0.1, crouch: 0.55, lean: 0.2, nod: 0.15 }),
  coil: pose(hand([-0.36, -0.3, 0.1], [0.05, -0.3, -1], [0.8, 0.5, 0]), hand([0.2, -0.12, -0.42], [-0.3, 0.6, -0.6], [-0.6, 0.2, 0.7]), { wide: 0.16, crouch: 0.7, lean: 0.5, nod: -0.24, twist: -0.3 }),
  // down for the start of a race, one fist on the ground; and off the last step of it, a knee driven up
  set: pose(hand([-0.36, -0.2, 0.2], [0.05, -0.2, -1], [0.8, 0.5, 0]), hand([0.16, -0.56, -0.4], [-0.05, -1, -0.1], [-0.8, 0, -0.4]), { crouch: 0.66, lean: 0.86, nod: -0.5, legs: [0.5, -0.5, 0, -0.7, -0.35, 0.35] }),
  spring: pose(hand([-0.5, 0.0, -0.1], [-0.2, 0.7, -0.6], [0.6, 0.5, 0.6]), null, { crouch: 0.1, lean: 0.3, legs: [0.75, -1.1, 0.1, 0.35, -1.0, 0.1] }),
  hurdle: pose(hand([-0.11, 0.58, 0.02], [0.1, 0.5, 0.75], [0.9, 0, 0.1]), null, { lean: -0.34, nod: -0.1, legs: [1.15, -1.5, -0.1, -0.35, -1.2, -0.5] }),
  // two fists up and back over his head, and into the ground
  raised: pose(hand([-0.11, 0.58, 0.02], [0.1, 0.5, 0.75], [0.9, 0, 0.1]), null, { wide: 0.14, crouch: 0.12, lean: -0.34, nod: -0.1 }),
  ground: pose(hand([-0.15, -0.64, -0.42], [0.08, -1, -0.12], [0.85, 0, -0.4]), null, { wide: 0.34, crouch: 0.86, lean: 0.84, nod: -0.2 }),
  // a boot each: thrown out ahead of him, his arms back for balance; and stamped
  kick: pose(hand([-0.62, 0.02, 0.2], [-0.5, 0.3, 0.6], [0.6, 0.6, 0.3]), null, { wide: -0.1, knee: [0.3, 0.3], lean: 0.35, nod: 0.5 }),
  tuck: pose(hand([-0.3, -0.34, -0.36], [0.2, -0.5, -0.8], [0.8, 0.3, 0]), null, { knee: [1.7, 1.7], lean: 0.6, nod: 0.4 }),
  stamped: pose(hand([-0.62, -0.02, 0.06], [-0.3, 0.5, -0.5], [0.6, 0.5, 0.6]), null, { wide: 0.34, crouch: 0.86, lean: 0.4, nod: -0.05 }),
  // a clap: his arms wide open, and together before him
  wide: pose(hand([-0.7, 0.16, 0.08], [-0.75, 0.25, -0.4], [0.3, 0, -1]), null, { lean: -0.3, nod: -0.15, knee: [0.5, 0.2] }),
  clap: pose(hand([-0.045, 0.02, -0.58], [0.1, 0.25, -1], [1, 0, 0]), null, { lean: 0.26, nod: 0, knee: [0.2, 0.7] }),
});

/** A pose as the animator takes it: { crouch, turns, solve }. weight: how much of him it has; fist: how shut his hands are. */
export function posed(p, weight = 1, fist = 1) {
  const w = clamp01(weight), turn = (bone, axis, angle) => ({ bone, axis, angle: angle * w }), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const turns = [
    turn('spine', X, -p.lean * 0.55), turn('chest', X, -p.lean * 0.45), turn('spine', Z, -p.tilt * 0.6), turn('chest', Z, -p.tilt * 0.4), turn('spine', Y, p.twist * 0.5), turn('chest', Y, p.twist * 0.5),
    turn('head', X, p.lean * 0.7 - p.nod), turn('head', Y, p.look - p.twist * 0.6), turn('head', Z, p.tilt * 0.6),
    turn('thigh.L', Z, -p.wide), turn('thigh.R', Z, p.wide), turn('foot.L', Z, p.wide * 0.9), turn('foot.R', Z, -p.wide * 0.9),
    ...['L', 'R'].flatMap((side, i) => (p.knee[i] ? [turn(`thigh.${side}`, X, p.knee[i]), turn(`shin.${side}`, X, -p.knee[i] * (p.straight ? 0.1 : 1.15)), turn(`foot.${side}`, X, p.knee[i] * (p.straight ? 0.1 : 0.2))] : [])),
    ...LEGS.flatMap((bone, i) => (p.legs[i] ? [turn(bone, X, p.legs[i])] : [])),
    ...spellHandTurns({ fist: fist * w }),
  ];
  return { crouch: p.crouch * w, turns, solve: (bones) => { const c = bones.position('chest'); for (const side of ['L', 'R']) { const h = p[side]; solveArm(bones, ARMS[side], { wrist: h.at.map((v, i) => v + c[i]), aim: h.aim, roll: h.roll }, w); } } };
}
const LEGS = Object.freeze(['thigh.L', 'shin.L', 'foot.L', 'thigh.R', 'shin.R', 'foot.R']);
const ARMS = Object.freeze({
  L: Object.freeze({ shoulder: 'upper_arm.L', elbow: 'forearm.L', wrist: 'hand.L', grip: 'hand.L', aim: [0, 1, 0], roll: [0, 0, 1], pole: [-0.75, -0.6, 0.25], exactRoll: true }),
  R: Object.freeze({ shoulder: 'upper_arm.R', elbow: 'forearm.R', wrist: 'hand.R', grip: 'hand.R', aim: [0, 1, 0], roll: [0, 0, 1], pole: [0.75, -0.6, 0.25], exactRoll: true }),
});

// --- the run ---------------------------------------------------------------------------------------------------------
// One leg through a whole stride (0: its boot comes down ahead of him; the other leg is half a stride on): its thigh, shin
// and foot. Down and drawn back under him, pushed off from, the heel up behind, and the knee driven through.
const STRIDE = Object.freeze([[0, 0.62, -0.3, 0.02], [0.16, 0.16, -0.5, 0.3], [0.36, -0.52, -0.22, 0.02], [0.44, -0.55, -0.6, -0.4], [0.58, -0.08, -1.75, -0.4], [0.76, 1.12, -1.75, -0.05], [0.9, 1.0, -0.8, 0.1], [1, 0.62, -0.3, 0.02]]);
function legAt(stride) {
  const s = stride - Math.floor(stride); let i = 1; while (STRIDE[i][0] < s) i += 1;
  const a = STRIDE[i - 1], b = STRIDE[i], u = smooth((s - a[0]) / (b[0] - a[0])), v = (s - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((k) => lerp(a[k], b[k], lerp(v, u, 0.5)));
}
// (his fists go past his hips and up before him, each with the other side's knee, and his shoulders with them)
const DRIVEN = hand([-0.2, 0.0, -0.44], [0.22, 1, -0.3], [0.9, 0.1, 0.3]), DRAWN = hand([-0.42, -0.36, 0.1], [0.12, -0.25, -1], [0.9, 0.35, 0]);
const swung = (t) => { const a = DRAWN, b = DRIVEN; return { at: mix(a.at, b.at, t), aim: unit(mix(a.aim, b.aim, t)), roll: unit(mix(a.roll, b.roll, t)) }; };
/** Him at full run, his left leg `stride` of the way through its own. */
export function runPose(stride) {
  const left = legAt(stride), right = legAt(stride + 0.5), s = Math.cos(2 * Math.PI * (stride - 0.8)); // (1: his left knee up, his right fist up)
  return pose(swung(0.5 - 0.5 * s), flip(swung(0.5 + 0.5 * s)), { legs: [...left, ...right], lean: 0.52, nod: 0.02, twist: 0.3 * s, tilt: 0.05 * s, crouch: 0.05 });
}
const RUN = Object.freeze({ from: -1.45, to: 1.05, first: 0.62, strides: 2.16 }); // (how far; and where in its stride his left leg is as he goes)
const gone = (u) => u * (0.5 + 0.5 * u);  // (he gathers way)
/** When each boot comes down as he runs: [{ at (seconds from the start), side, ahead (metres) }]. */
export function footfalls(beats) {
  const out = [];
  for (let n = Math.ceil(RUN.first * 2); n / 2 < RUN.first + RUN.strides; n += 1) {
    const way = (n / 2 - RUN.first) / RUN.strides, u = -0.5 + Math.sqrt(0.25 + 2 * way);
    out.push({ at: beats.run + u * (beats.leap - beats.run), side: n % 2 ? 'R' : 'L', ahead: lerp(RUN.from, RUN.to, way) });
  }
  return out;
}

/** When he comes through its name (ultimateNames.mjs): his boots at the glass, or his shoulders. */
export const shatterAt = (beats) => beats.leap + (beats.cut - beats.leap) * (beats.all ? 0.78 : 0.55);

// --- the scene -------------------------------------------------------------------------------------------------------
export const FACES = 3.4;            // how far in front of him the camera stands, about; he comes through it
const FLIP = 0.8;                    // how far over he has gone (turns) with his boots at the glass
/** The share of each element's own time at which it lights. */
export const DING = 0.3;

/**
 * What he is doing `since` it began. stage: as it is on his own backdrop (he runs at the camera); without it, where he
 * really stands, he gathers himself instead and goes up.
 * { clip, time, body (a pose), fist, turn (round, radians), over (head over heels forward, radians), ahead, up (metres) }
 */
export function performanceAt(beats, since, { stage = true } = {}) {
  const idle = { clip: 'Idle', time: 0.4, fist: 1, turn: 0, over: 0, ahead: 0, up: 0 }, P = POSES, s = since;
  if (s < beats.tense[0]?.at || (!beats.tense.length && s < beats.back)) return { ...idle, body: between(P.stand, P.stance, snap((s - 0.08) / 0.5)), fist: smooth((s - 0.05) / 0.2) };
  const at = beats.tense.findIndex((one) => s < one.at + one.sec);
  if (at >= 0 && s < beats.back) {
    const one = beats.tense[at], u = (s - one.at) / one.sec, before = at ? held(beats.tense[at - 1]) : P.stance, k = one.full ? 1 : 0.72;
    // (drawn in to it, held shaking a moment with it alight, and on)
    const taken = between(before, P[PIECE.part[one.element]], k * snap(u / 0.75)), shake = 0.018 * Math.max(0, 1 - Math.abs(u - 0.5) * 2) * Math.sin(s * 95);
    if (one.element === 'steel' && u > 0.52) return { ...idle, body: between(taken, P.open, snap((u - 0.52) / 0.5)) };
    return { ...idle, body: { ...taken, tilt: taken.tilt + shake } };
  }
  const last = beats.burst !== null && s >= beats.back ? P.open : beats.tense.length ? held(beats.tense.at(-1)) : P.stance;
  if (beats.spin !== null && s < beats.burst) { const u = (s - beats.spin) / (beats.burst - beats.spin); return { ...idle, body: between(last, P.tight, Math.sin(Math.PI * clamp01(u)) ** 0.6), turn: -2 * Math.PI * smooth(u) }; }
  if (beats.burst !== null && s < beats.back) return { ...idle, body: between(last, P.open, snap((s - beats.burst) / 0.34)) }; // (thrown wide, and it all goes off)
  if (!stage && s < beats.cut) { // (seen from the world: down, down, and up)
    const u = (s - beats.back) / (beats.leap - beats.back); if (u < 1) return { ...idle, body: between(last, P.coil, smooth(u * 1.4)) };
    const v = (s - beats.leap) / (beats.cut - beats.leap); return { ...idle, clip: 'Air', time: 0.3, body: between(P.coil, beats.all ? P.tuck : P.raised, smooth(v)), up: UP * (1 - (1 - v) ** 2), over: beats.all ? -2 * Math.PI * FLIP * smooth(v) : 0 };
  }
  if (s < beats.run) { // a spring back, and down into his start
    const u = (s - beats.back) / (beats.run - beats.back), fly = u / 0.58, ahead = RUN.from * smooth(Math.min(1, fly) * 0.9 + 0.1 * clamp01(u));
    if (fly < 1) return { ...idle, body: between(last, P.spring, smooth(fly * 2.4)), ahead, up: 0.3 * Math.sin(Math.PI * fly) };
    return { ...idle, body: between(P.spring, P.set, snap((u - 0.58) / 0.5)), ahead };
  }
  if (s < beats.leap) { const u = (s - beats.run) / (beats.leap - beats.run), way = gone(u); return { ...idle, body: between(P.set, runPose(RUN.first + RUN.strides * way), smooth(u / 0.2)), ahead: lerp(RUN.from, RUN.to, way) }; }
  if (s < beats.cut) {
    const u = (s - beats.leap) / (beats.cut - beats.leap), off = runPose(RUN.first + RUN.strides), ahead = lerp(RUN.to, beats.all ? FACES - 1.6 : FACES + 0.5, u), arc = Math.sin(Math.PI * Math.min(1, u * 0.72));
    if (!beats.all) return { ...idle, body: between(off, P.hurdle, smooth(u * 2)), ahead, up: 0.6 * arc };
    const out = smooth((u - 0.6) / 0.26); // (over, small; and at the end of it his boots, out of it at the glass)
    return { ...idle, body: { ...between(between(off, P.tuck, smooth(u * 3.2)), P.kick, out), straight: out > 0.5 }, over: -2 * Math.PI * FLIP * smooth(u * 1.15), ahead, up: 0.5 * arc - 0.3 * out };
  }
  if (s < beats.blow) { // out of the air, in the world
    const u = (s - beats.cut) / (beats.blow - beats.cut), fall = 1 - u * u, down = { ...idle, clip: 'Air', time: 0.3, up: UP * fall, ahead: -1.5 * (1 - u) };
    return beats.all ? { ...down, clip: 'Idle', time: 0.4, body: { ...between(P.kick, P.stamped, smooth((u - 0.72) / 0.28)), straight: true }, over: -2 * Math.PI * lerp(FLIP + 0.06, 1, smooth(u)) } : { ...down, body: between(P.raised, P.ground, smooth((u - 0.6) / 0.4)) };
  }
  const u = (s - beats.blow) / PIECE.recoverSec; // (down in it, then up)
  return { ...idle, body: beats.all ? P.stamped : P.ground, only: 1 - smooth((u - 0.5) / 0.5) };
}
const UP = 2.7;
// how he stands with that part of him alight, while the next is taken up: some of it stays in him
const held = (one) => between(POSES.stance, one.element === 'steel' ? POSES.open : POSES[PIECE.part[one.element]], one.element === 'steel' ? 0.9 : 0.4);

/** Every blow after the first: since the press (`before` it lands, seconds) and `after` it. air: a clap; held: a teleport gathering. { body, only, up } or null. */
export function blowAt({ since, sec, after = -1, air = false, held: holding = false }) {
  const P = POSES;
  if (after >= 0) { const left = 1 - smooth((after - (air ? 0.1 : 0.16)) / 0.26); return left > 0 ? { body: air ? P.clap : P.ground, only: left, up: 0 } : null; }
  if (holding && since > PIECE.tapSec) return { body: { ...P.coil, crouch: air ? 0.2 : P.coil.crouch, tilt: 0.012 * Math.sin(since * 80) }, only: smooth(since / 0.14), up: 0 };
  const u = clamp01(since / sec), from = air ? P.wide : P.raised, to = air ? P.clap : P.ground, turn = air ? 0.55 : 0.6;
  return { body: between(from, to, smooth((u - turn) / (1 - turn))), only: smooth(u / 0.35), up: air ? 0 : 0.3 * Math.sin(Math.PI * u) };
}

// --- the camera ------------------------------------------------------------------------------------------------------
const round = (deg, far, high) => { const a = deg * Math.PI / 180; return [Math.sin(a) * far, high, -Math.cos(a) * far]; };
export const BEHIND = Object.freeze({ at: [0.55, 2.35, 3.7], look: [0.1, 1.15, -3.2], fov: 62 }); // where the game's own third-person view is
// where it leans, to be nearer the part that is being taken up: [degrees round, nearer, height, look across, look height]
const NEAR = Object.freeze({ 'arm.R': [9, 0.5, 1.22, 0.16, 1.2], 'arm.L': [-9, 0.5, 1.22, -0.16, 1.2], 'leg.L': [-8, 0.55, 0.62, -0.13, 0.78], 'leg.R': [8, 0.55, 0.62, 0.13, 0.78], chest: [0, 0.72, 1.0, 0, 1.08] });
/** The camera `since` it began: { at, look, fov, roll }. calm: for whoever would have it move less. */
export function cameraAt(beats, since, { calm = false } = {}) {
  const s = since, wide = { deg: 0, far: FACES, high: 0.72, across: 0, look: 1.0, fov: 42 };
  if (s < beats.cut) {
    let shot = { ...wide, far: FACES + 0.5 - 0.5 * smooth(s / PIECE.stanceSec) };
    if (!calm) for (const one of beats.tense) { // (it leans in on each as it lights, and is on its way to the next)
      const [deg, near, high, across, look] = NEAR[PIECE.part[one.element]], w = smooth((s - one.at + 0.08) / 0.24) * (1 - smooth((s - one.at - one.sec + 0.06) / 0.26)); if (!(w > 0)) continue;
      shot = { deg: lerp(shot.deg, deg, w), far: lerp(shot.far, FACES - near, w), high: lerp(shot.high, high, w), across: lerp(shot.across, across, w), look: lerp(shot.look, look, w), fov: shot.fov };
    }
    const go = smooth((s - beats.back) / 0.5), leap = smooth((s - beats.leap) / (beats.cut - beats.leap)); // (down low for the run at us, and looking up as he comes over)
    shot.high = lerp(lerp(shot.high, 0.5, go), beats.all ? 0.95 : 0.6, leap); shot.look = lerp(lerp(shot.look, 0.92, go), beats.all ? 1.15 : 1.5, leap); shot.fov = lerp(lerp(shot.fov, 38, go), 53, smooth((s - beats.run) / (beats.leap - beats.run))); // (drawn in on him as he sets himself, and wide as he comes)
    // (it gives a little to what goes off in front of it, and to each of his boots as he comes)
    let jolt = 0; if (!calm) { if (beats.burst !== null && s > beats.burst) { const age = s - beats.burst; shot.far += 0.42 * Math.min(1, age / 0.08) * Math.exp(-age * 4); } for (const step of footfalls(beats)) { const age = s - step.at; if (age > 0 && age < 0.3) jolt += (step.side === 'L' ? 1 : -1) * Math.sin(age * 34) * Math.exp(-age * 14); } }
    return { at: round(shot.deg, shot.far, shot.high + 0.03 * Math.abs(jolt)), look: [shot.across, shot.look, 0], fov: shot.fov, roll: 0.012 * jolt };
  }
  // the world again: over him and behind, falling after him; thrown up and back a little by the blow, and then the player's own
  const u = clamp01((s - beats.cut) / PIECE.fallSec), since2 = Math.max(0, s - beats.blow), over = calm ? 0 : Math.sin(Math.PI * clamp01(since2 / 0.55)) * Math.exp(-since2 * 1.8), back = smooth(since2 / 0.3);
  const at = mix([0.7, 5.6, 3.5], [0.75, 3.5, 3.9], smooth(u)), look = mix([0, 1.9, -1.2], [0, 0.5, -0.9], smooth(u));
  return { at: mix(at, BEHIND.at, back).map((v, i) => v + [0.2, 0.9, 1.3][i] * over), look: mix(look, BEHIND.look, back), fov: lerp(68, BEHIND.fov, back) + 7 * over, roll: 0 };
}
