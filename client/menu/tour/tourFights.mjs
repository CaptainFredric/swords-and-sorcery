// The rivals on the Spellblade's round, and how each of them loses. Written like a fight choreographer's sheet:
// for every moment, where each knight stands, which way he faces, what he is doing, and what happens (a clash, a
// fireball, armour falling apart). Pure: time in, poses and cues out. TourDirector.mjs makes them real.
//
// Each fight happens at an anchor on the path. Its own frame: u runs from the Spellblade toward his rival (the rival
// waits `reach` along it), v runs the way the path goes. heading: the way a knight faces in that frame (0 toward
// the rival's side, pi/2 along the path, pi back toward the Spellblade). Time 0 is the moment the Spellblade stops
// at the anchor; before it he is still arriving, after `duration` he runs on.
//
// A pose: { u, v, lift, heading, clip, time, loop, rate, crouch, rotations, sword, spell } where sword/spell are
// { target, weight } for the arm solver in the knight's own root space (see swordArmIK.mjs), and a rival may also be
// { gone: true, u, v } (fled, or lying in pieces there). A rival's `framed` (0..1, 1 if not given) is a note for the
// camera: how much it keeps him in the shot. The Slush adds a few: the hero's `vessel` ({ kind, shown, tilt, fill })
// and `near` (0..1: how much closer the camera comes), and the rival's `frozen` and `melt` (0..1); Sky-Bait the hero's
// `up` (0..1: how much the camera looks up) and the rival's `looking` (0..1: his eyes on the sky).

import { reactionPose } from '../../game/spellbladeMotion.mjs';
import { MEETS, withBlocks } from './tourBlocks.mjs';
import { FIRE_DANCE, fireDanceTurns } from '../../game/spellbladeAnimationPlan.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const mix = (a, b, t) => a + (b - a) * t;
const between = (t, a, b) => clamp01((t - a) / (b - a));

/** A number keyed over time: [[t, value], ...], eased between keys, held beyond the ends. */
export function keyed(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i += 1) {
    if (t <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  }
  return keys[keys.length - 1][1];
}

/** Which clip is playing at t: [[start, clip, { loop, rate, hold }], ...] (hold: freeze at that clip time). */
export function clipAt(sheet, t) {
  let entry = sheet[0];
  for (const candidate of sheet) if (t >= candidate[0]) entry = candidate;
  const [start, clip, { loop = false, rate = 1, hold = null } = {}] = entry;
  const time = hold ?? Math.max(0, (t - start) * rate);
  // (a looping gait clip strides on the animator's own phase, at the plan's rate, and never reads `time`: without the
  // rate a walk-away at a stroll ran its legs at a full sprint's cadence; a negative one walks backwards)
  return rate === 1 ? { clip, time, loop } : { clip, time, loop, rate };
}

const blade = (wrist, aim, roll = [1, 0, 0]) => ({ wrist, aim, roll });
const arm = (target, weight = 1) => (weight > 1e-3 ? { target, weight } : null);

// the Spellblade turns to face his rival as he stops, and back to the path before he goes
function faceRival(t, duration) {
  return keyed([[0, Math.PI / 2], [0.35, 0], [duration - 0.6, 0], [duration - 0.1, Math.PI / 2]], t);
}

// ---------------------------------------------------------------------------------------------------------------
// 1. The Fireball: they trade blows, he breaks the guard, leaps back and sets his rival alight. The rival burns on his
// feet, flapping; the Spellblade watches, comes a little closer to be sure of what he is seeing, and joins in. They flap
// together, in time, until the rival falls. `ending`: 'stops' (he goes on alone a moment, notices, and leaves it there)
// or 'falls' (he goes down as well, lies there, and gets up again).
export const FLAP_BEATS = Object.freeze({
  alight: 4.2, closer: Object.freeze([5.35, 6.05]), closerTo: -1.15, joins: 6.75, wholly: 7.55, down: 9.5,
  alone: 10.25,                                    // 'stops': he flaps on until then
  follows: 10.05, up: Object.freeze([11.9, 13.1]),  // 'falls': down after him, and up again
});
export function makeFireball({ ending = 'stops' } = {}) {
  const B = FLAP_BEATS;
  const falls = ending === 'falls';
  const LEAVE = falls ? B.up[1] + 0.35 : B.alone + 1.45;
  const duration = LEAVE + 1.0;
  const last = falls ? B.follows : B.alone;
  // how much of the flap he puts into it: a try at it first, then all of it, then none
  const heart = (t) => (0.34 * smooth(between(t, B.joins, B.joins + 0.12)) + 0.66 * smooth(between(t, B.wholly - 0.25, B.wholly))) * (falls ? 1 : 1 - smooth(between(t, last - 0.12, last + 0.2)));
  return withBlocks({
    id: 'fireball',
    key: `fireball:${ending}`,
    reach: 1.9,
    duration,
    side: -1,
    // filmed from behind the Spellblade's shoulder: the fireball flies away into the rival, who burns facing the camera
    shot: { swing: 0.5 },
    hero(t) {
      // (he opens out to the front as he joins in, so the two of them can be seen at it side by side)
      const open = smooth(between(t, B.joins - 0.15, B.joins + 0.35)) * (1 - smooth(between(t, last + 0.3, last + 0.9)));
      const heading = faceRival(t, duration) - 1.2 * open;
      const clip = clipAt([
        [-1, 'Idle', { loop: true }],
        [0.3, 'Slash_1'],
        [1.1, 'Guard'],
        [1.95, 'Slash_3'],
        [2.75, 'Air', { rate: 1 / 0.7 * 0.6 }],
        [3.5, 'Cast'],
        [4.5, 'Idle', { loop: true }],
        [B.closer[0], 'Run', { loop: true, rate: 0.28 }],
        [B.closer[1], 'Idle', { loop: true }],
        [B.wholly - 0.1, 'Stagger'],
        ...(falls ? [[B.follows, 'Death'], [B.up[1], 'Idle', { loop: true }]] : [[last + 0.1, 'Idle', { loop: true }]]),
        [LEAVE, 'Run', { loop: true, rate: 0.4 }],
        [LEAVE + 0.7, 'Idle', { loop: true }],
      ], t);
      // (the very same stagger as his rival's, and in step with it)
      if (clip.clip === 'Stagger') clip.time = (t - B.alight) % FIRE_DANCE.restaggerSec;
      // (up again the way he went down)
      if (falls && t >= B.up[0] && t < B.up[1]) clip.time = (B.up[0] - B.follows) * (1 - smooth(between(t, B.up[0], B.up[1])));
      // the leap back: 2.4 m away from the rival in an arc, landing into a crouch; a few steps closer; back to the path
      const u = keyed([[2.7, 0], [3.45, -2.4], [B.closer[0], -2.4], [B.closer[1], B.closerTo], [LEAVE, B.closerTo], [LEAVE + 0.7, 0]], t);
      const lift = t > 2.75 && t < 3.45 ? Math.sin(Math.PI * between(t, 2.75, 3.45)) * 0.75 : 0;
      const crouch = keyed([[3.4, 0], [3.5, 0.45], [3.9, 0.12], [4.3, 0]], t);
      const rotations = [];
      // his head on one side at it, then on the other
      const puzzled = keyed([[4.7, 0], [4.95, 1], [B.closer[1] + 0.1, 1], [B.closer[1] + 0.35, -1], [B.joins - 0.12, -1], [B.joins + 0.05, 0]], t);
      if (Math.abs(puzzled) > 1e-3) rotations.push({ bone: 'head', axis: [0, 0, 1], angle: 0.3 * puzzled });
      const share = t < last + 0.25 ? heart(t) : 0;
      // (the same clock as his rival's: once he has it, they flap as one)
      if (share > 1e-3) rotations.push(...fireDanceTurns(t).map((turn) => ({ ...turn, angle: turn.angle * share * (turn.bone === 'head' ? 1 : 1.25) })));
      // noticing he is alone in it: a look one way and the other
      const about = falls ? 0 : keyed([[last + 0.35, 0], [last + 0.55, 1], [last + 0.8, 1], [last + 1.05, -1], [last + 1.2, -1], [last + 1.4, 0]], t);
      if (Math.abs(about) > 1e-3) rotations.push({ bone: 'head', axis: [0, 1, 0], angle: 0.6 * about });
      return { u, v: 0, lift, heading, ...clip, crouch: crouch + 0.1 * share * Math.abs(Math.sin(t * 8.5)), rotations };
    },
    rival(t) {
      const clip = clipAt([
        [-99, 'Idle', { loop: true }],
        [-0.9, 'Guard'],
        [1.15, 'Slash_2'],
        [1.9, 'Guard'],
        [2.38, 'Stagger'],
        [3.0, 'Guard'],
        [B.alight, 'Stagger'],
        [B.down, 'Death'],
      ], t);
      const burning = t >= B.alight && t < B.down;
      if (burning) clip.time = (t - B.alight) % FIRE_DANCE.restaggerSec;
      // shoved back by the guard break, then blown back by the fireball; he burns about the place, and falls there
      const u = 1.9 + keyed([[2.38, 0], [2.8, 0.45], [3.6, 0.2], [B.alight, 0.1], [4.5, 0.75], [B.down, 0.75], [B.down + 1, 0.95]], t);
      const about = smooth(between(t, 4.6, 5.2)) * (1 - smooth(between(t, B.down - 0.5, B.down)));
      // flailing while he burns (the arena's fire death is this same flap: fireDanceTurns)
      const rotations = t > B.alight + 0.1 && t < B.down + 0.1 ? fireDanceTurns(t) : [];
      return { u: u + 0.14 * Math.sin(t * 2.1) * about, v: 0.2 * Math.sin(t * 1.5) * about, lift: 0, heading: Math.PI, ...clip, crouch: 0, rotations };
    },
    cues: [
      { at: 0.3, type: 'swing', by: 'hero' },
      { at: 0.3 + MEETS.Slash_1, type: 'clash' },
      { at: 1.15, type: 'swing', by: 'rival' },
      { at: 1.15 + MEETS.Slash_2, type: 'clash' },
      { at: 1.95, type: 'swing', by: 'hero', heavy: true },
      { at: 1.95 + MEETS.Slash_3, type: 'clash', heavy: true },
      { at: 3.5, type: 'gather', by: 'hero', spell: 'fireball' },
      { at: 3.86, type: 'cast', by: 'hero', spell: 'fireball', flight: 0.3 },
      { at: 4.16, type: 'impact', on: 'rival', spell: 'fireball' },
      { at: B.alight, type: 'burn', on: 'rival', seconds: B.down + 0.6 - B.alight, char: 1.8 },
      { at: B.down + 0.45, type: 'thud', on: 'rival' },
      ...(falls ? [{ at: B.follows + 0.45, type: 'thud', on: 'hero' }] : []),
      { at: LEAVE - 0.25, type: 'voice', moment: 'tourBested', chance: 0.5 },
    ],
  });
}
const FIREBALL = makeFireball();

// ---------------------------------------------------------------------------------------------------------------
// 2. The Whirlwind: a blow each way; then he spins, fast, round and round, slowing to a stop, and stands there dizzy.
// He shakes it off, turns his back and walks away down the path; behind him the rival, who has not moved since the
// spin, falls apart into his armour. `turns`: how many times round (it varies from round to round).
export function makeWhirlwind({ turns = 4, fall = null } = {}) {
  const SPIN = [2.0, 4.3];          // from a standstill to fast, then slowing to nothing
  const DIZZY = 5.9;                // swaying until then
  const WALK = [6.25, 8.85];        // then away down the path
  const AWAY = 2.6;                 // metres he walks before he runs on
  const walked = (t) => {
    const q = between(t, WALK[0], WALK[1]);
    // eases into the walk, then keeps its pace (he is still walking when he runs on)
    return (AWAY * (q < 0.15 ? (q * q) / 0.3 : q - 0.075)) / 0.925;
  };
  const turned = (t) => (t <= SPIN[0] ? 0 : turns * 2 * Math.PI * (1 - (1 - between(t, SPIN[0], SPIN[1])) ** 2.4));
  // the dizzy spell: strongest as the spin runs out, gone as he steadies
  const dizzy = (t) => between(t, SPIN[1] - 0.5, SPIN[1] + 0.1) * (1 - between(t, DIZZY - 0.4, DIZZY + 0.15));
  const sway = (t) => 4.4 * Math.max(0, t - SPIN[1] + 0.5);
  return withBlocks({
    id: 'whirlwind',
    key: `whirlwind:${turns}${fall ? `:${fall}` : ''}`,
    reach: 1.9,
    duration: WALK[1],
    side: -1,
    // he leaves the fight walking, this far down the path at this pace
    exit: AWAY,
    exitSpeed: AWAY / ((WALK[1] - WALK[0]) * 0.925),
    hero(t) {
      const d = dizzy(t);
      const phase = sway(t);
      let heading;
      if (t < SPIN[0]) heading = keyed([[0, Math.PI / 2], [0.35, 0]], t);
      else if (t <= SPIN[1]) heading = -turned(t);
      else if (t < DIZZY) heading = 0.32 * Math.sin(phase * 0.8) * d;
      else heading = keyed([[DIZZY, 0.32 * Math.sin(sway(DIZZY) * 0.8) * dizzy(DIZZY)], [WALK[0], Math.PI / 2]], t);
      const clip = clipAt([
        [-1, 'Idle', { loop: true }],
        [0.3, 'Guard'],
        [1.15, 'Slash_2'],
        [1.95, 'Idle', { loop: true }],
        [WALK[0], 'Run', { loop: true, rate: 0.28 }],
      ], t);
      // the blade held straight out through the fast turns, the arms coming in as it slows
      const out = between(t, 1.95, 2.15) * (1 - between(t, SPIN[1] - 0.9, SPIN[1] - 0.2));
      const sword = arm(blade([0.7, 1.35, -0.2], [1, 0.02, -0.12], [0, 1, 0]), out);
      const spell = arm(blade([-0.62, 1.32, -0.06], [0, -1, 0]), out);
      const rotations = [];
      if (d > 1e-3) {
        // the world going round: body and head circling out of step, the knees soft
        rotations.push(
          { bone: 'spine', axis: [1, 0, 0], angle: 0.13 * Math.cos(phase) * d },
          { bone: 'spine', axis: [0, 0, 1], angle: 0.13 * Math.sin(phase) * d },
          { bone: 'head', axis: [1, 0, 0], angle: -0.22 * Math.cos(phase - 0.7) * d },
          { bone: 'head', axis: [0, 0, 1], angle: -0.22 * Math.sin(phase - 0.7) * d },
          { bone: 'upper_arm.R', axis: [0, 0, 1], angle: -0.25 * d },
          { bone: 'upper_arm.L', axis: [0, 0, 1], angle: 0.25 * d },
        );
      }
      // steadying: a quick shake of the head
      const shake = between(t, DIZZY - 0.1, DIZZY) * (1 - between(t, DIZZY + 0.2, WALK[0]));
      if (shake > 1e-3) rotations.push({ bone: 'head', axis: [0, 1, 0], angle: 0.35 * Math.sin((t - DIZZY) * 38) * shake });
      // a stumble to one side and back as he sways
      const u = 0.16 * Math.sin(phase * 0.5) * d;
      const crouch = out * 0.22 + d * (0.14 + 0.08 * Math.abs(Math.sin(phase)));
      const pose = { u, v: 0, lift: 0, heading, ...clip, crouch, rotations, sword, spell, snap: t > SPIN[0] && t < SPIN[1] };
      if (t >= WALK[0]) pose.path = walked(t);
      return pose;
    },
    rival(t) {
      if (t >= 7.25) return { gone: true, u: 1.9, v: 0 };
      const clip = clipAt([
        [-99, 'Idle', { loop: true }],
        [-0.9, 'Guard'],
        [0.35, 'Slash_1'],
        [1.1, 'Guard'],
        // caught in the whirlwind: he stands exactly as he was, and never moves again
        [2.0, 'Guard', { hold: 1.0 }],
      ], t);
      // the blows of the spin land as small shudders, then nothing
      const shudder = t > 2.2 && t < 3.3 ? Math.sin(t * 60) * 0.04 * (1 - between(t, 3.0, 3.3)) : 0;
      return { u: 1.9, v: 0, lift: 0, heading: Math.PI, ...clip, crouch: 0, rotations: shudder ? [{ bone: 'chest', axis: [0, 1, 0], angle: shudder }] : [] };
    },
    cues: [
      { at: 0.35, type: 'swing', by: 'rival' },
      { at: 0.35 + MEETS.Slash_1, type: 'clash' },
      { at: 1.15, type: 'swing', by: 'hero' },
      { at: 1.15 + MEETS.Slash_2, type: 'clash' },
      { at: 2.0, type: 'spin', by: 'hero', seconds: 1.4 },
      { at: 2.25, type: 'hit', on: 'rival' },
      { at: 2.55, type: 'hit', on: 'rival' },
      { at: 2.9, type: 'hit', on: 'rival' },
      { at: 4.1, type: 'dizzy', by: 'hero', seconds: 1.9 },
      { at: 7.25, type: 'shatter', on: 'rival', ...(fall ? { manner: fall } : {}) },
      { at: 7.9, type: 'voice', moment: 'tourBested', chance: 0.5 },
    ],
  });
}
const WHIRLWIND = makeWhirlwind();

// ---------------------------------------------------------------------------------------------------------------
// 3. The White Flag: the rival throws a fireball; the Spellblade ducks it. The rival draws his sword back and lunges at
// him, sword straight out, as grandly as he can; the Spellblade cuts it in half on the way, and the rival freezes, mid-
// lunge, just as he is. The Spellblade steps up, holds a hand over what is left, and with a soft puff it is a white
// flag. The rival looks at it, or at the ground, and runs.
//
// Now and then he does not run (makeFlagBearer): he looks at the flag, looks at the Spellblade, and goes for him with
// it. They trade blows, he goes once round with the flag held out, and the Spellblade is blown clean out of the scene.
// The round is the flag's now: he makes it from there, flag and all.
export const WHITE_FLAG_BEATS = Object.freeze({
  draw: Object.freeze([3.35, 3.74]),                 // his sword drawn back, his other hand out at the Spellblade
  lunge: Object.freeze([3.86, 4.4]), lungeFrom: 3.4, lungeTo: 2.5,   // and at him: still coming, faster and faster, when the sword goes
  cut: 4.4,                                          // (the Spellblade's swing begins 0.4 before)
  step: Object.freeze([5.15, 5.65]), stepTo: 1.08,
  reach: Object.freeze([5.6, 6.0]), flag: 6.35, back: Object.freeze([6.42, 7.0]),
  look: Object.freeze([7.0, 7.5]), done: 8.5,
});
const W = WHITE_FLAG_BEATS;

// the Spellblade's half of it, up to the flag: the exchange, the duck, the cut, and the change worked gently
function flagWorker(t, after = []) {
  const clip = clipAt([
    [-1, 'Idle', { loop: true }],
    [0.3, 'Slash_1'],
    [1.1, 'Guard'],
    [1.9, 'Idle', { loop: true }],
    [W.cut - 0.4, 'Slash_2'],
    [W.cut + 0.45, 'Idle', { loop: true }],
    [W.step[0], 'Run', { loop: true, rate: 0.3 }],
    [W.step[1], 'Idle', { loop: true }],
    // (a step back, still facing him)
    [W.back[0], 'Run', { loop: true, rate: -0.3 }],
    [W.back[1], 'Idle', { loop: true }],
    ...after,
  ], t);
  // the duck: down low, head tucked, as the fireball passes where his head was
  const duck = between(t, 2.55, 2.75) * (1 - between(t, 3.2, 3.5));
  const rotations = duck > 1e-3 ? [
    { bone: 'spine', axis: [-1, 0, 0], angle: 0.45 * duck },
    { bone: 'chest', axis: [-1, 0, 0], angle: 0.25 * duck },
    { bone: 'head', axis: [-1, 0, 0], angle: 0.35 * duck },
  ] : [];
  // the hand held out over the broken sword, unhurried, and drawn back; his head bent to the work
  const hand = smooth(between(t, W.reach[0], W.reach[1])) * (1 - smooth(between(t, W.flag, W.flag + 0.4)));
  if (hand > 1e-3) rotations.push({ bone: 'head', axis: [-1, 0, 0], angle: 0.16 * hand }, { bone: 'chest', axis: [-1, 0, 0], angle: 0.08 * hand });
  const spell = arm(blade([-0.14, 1.42, -0.6], [0.05, -0.5, -0.85]), hand);
  const u = keyed([[W.step[0], 0], [W.step[1], W.stepTo], [W.back[0], W.stepTo], [W.back[1], 0]], t);
  return { u, v: 0, lift: 0, ...clip, crouch: duck * 0.95, rotations, spell, sword: null };
}

// the rival's lunge, sword straight out from the shoulder and a little up (weight 0..1), and its other arm flung back
const thrust = (weight) => arm(blade([0.3, 1.5, -0.62], [-0.04, 0.3, -0.95]), weight);
// drawn back for it at his shoulder, the point at the Spellblade, his other hand out along it
const chambered = (weight) => arm(blade([0.5, 1.5, 0.12], [-0.16, 0.14, -0.98]), weight);
const pointing = (weight) => arm(blade([-0.24, 1.46, -0.6], [0, 0.1, -1]), weight);
const flung = (weight) => arm(blade([-0.66, 1.6, 0.16], [-0.5, 0.3, 0.8]), weight);
// the flag held up before him, well out from the breastplate, where he and everyone else can see it
const upheld = (weight) => arm(blade([0.4, 1.36, -0.5], [0.1, 1, -0.12]), weight);

/** The flag carried upright at his side: down the road, and on the run (TourDirector). */
export const FLAG_AT_SIDE = Object.freeze(blade([0.62, 1.3, -0.24], [0.42, 1, -0.06]));

/**
 * The rival's half of it, up to the flag in his hand: { u, clip..., rotations, sword, spell }. look: 'flag' (up at it)
 * or 'down' (at the ground); it lasts until `until`.
 */
function flagHolder(t, { look = 'flag', until = W.done } = {}) {
  const clip = clipAt([
    [-99, 'Idle', { loop: true }],
    [-0.9, 'Guard'],
    [1.15, 'Slash_2'],
    [1.9, 'Dash'],
    [2.3, 'Cast'],
    [W.draw[0], 'Guard'],
    [W.lunge[0], 'Dash'],
    // the lunge, cut short with the sword: there he stays, not a breath
    [W.cut - 0.34, 'Slash_3', { hold: 0.34 }],
    // (and up out of it, once he has seen what he is holding)
    [W.look[0] - 0.1, 'Idle', { loop: true }],
  ], t);
  // (no slowing into it: he is at his quickest when it breaks, and stops dead, which is what makes it a freeze)
  const posed = between(t, W.lunge[0], W.lunge[1]) ** 1.8;
  const drawn = smooth(between(t, W.draw[0], W.draw[1]));
  const u = posed > 0 ? mix(W.lungeFrom, W.lungeTo, posed) : keyed([[1.9, 1.9], [2.25, W.lungeFrom]], t);
  const eased = smooth(between(t, W.look[0] - 0.1, W.look[1] + 0.15));
  const looking = smooth(between(t, W.look[0], W.look[1])) * (1 - smooth(between(t, until - 0.35, until)));
  const rotations = [];
  // his weight behind it: down over the front foot
  if (posed > 1e-3) rotations.push({ bone: 'chest', axis: [-1, 0, 0], angle: 0.12 * posed * (1 - eased) });
  if (looking > 1e-3) {
    const down = look === 'down';
    rotations.push(
      { bone: 'head', axis: [-1, 0, 0], angle: (down ? 0.62 : -0.24) * looking },
      { bone: 'neck', axis: [-1, 0, 0], angle: (down ? 0.24 : -0.05) * looking },
      { bone: 'chest', axis: [-1, 0, 0], angle: (down ? 0.16 : 0) * looking },
      { bone: 'head', axis: [0, -1, 0], angle: (down ? 0 : 0.42) * looking },
    );
  }
  // (the arm that was flung back comes down once there is nothing left to be grand about)
  const sword = eased > 1e-3 ? { target: mixArm(thrust(1).target, upheld(1).target, eased), weight: 1 } : { target: mixArm(chambered(1).target, thrust(1).target, posed), weight: drawn };
  return { u, v: 0, lift: 0, heading: Math.PI, framed: 1, ...clip, crouch: 0.14 * posed * (1 - eased), rotations, sword,
    spell: eased < 1 ? { target: mixArm(pointing(1).target, flung(1).target, posed), weight: drawn * (1 - eased) } : null, eased,
    // (time stops for him, cape and all, until he looks)
    still: t >= W.cut && t < W.look[0] - 0.1,
  };
}

// between two arm targets
function mixArm(a, b, t) {
  const each = (from, to) => from.map((value, i) => mix(value, to[i], t));
  return { wrist: each(a.wrist, b.wrist), aim: each(a.aim, b.aim), roll: each(a.roll, b.roll) };
}

const FLAG_CUES = Object.freeze([
  { at: 0.3, type: 'swing', by: 'hero' },
  { at: 0.3 + MEETS.Slash_1, type: 'clash' },
  { at: 1.15, type: 'swing', by: 'rival' },
  { at: 1.15 + MEETS.Slash_2, type: 'clash' },
  { at: 2.3, type: 'gather', by: 'rival', spell: 'fireball' },
  { at: 2.62, type: 'cast', by: 'rival', spell: 'fireball', flight: 0.55, over: true },
  { at: 3.17, type: 'impact', on: 'behind', spell: 'fireball' },
  { at: W.cut - 0.4, type: 'swing', by: 'hero' },
  { at: W.cut, type: 'cut', on: 'rival' },
  { at: W.flag, type: 'flag', on: 'rival' },
]);

// `flee`: where the rival runs to, [u, v] in the fight's frame (each stop on the round has its own way out)
export function makeWhiteFlag({ flee = [12.5, 1], look = 'flag' } = {}) {
  const [fleeU, fleeV] = flee;
  // he turns tail the short way round to face the way his feet are going
  const away = Math.atan2(fleeV, fleeU - W.lungeTo);
  const turnTo = Math.PI + Math.atan2(Math.sin(away - Math.PI), Math.cos(away - Math.PI));
  const RUN = W.done;
  const GONE = RUN + 2.5;
  const duration = GONE + 1.9;
  return withBlocks({
    key: `whiteFlag:${fleeU},${fleeV}:${look}`,
    id: 'whiteFlag',
    reach: 1.9,
    duration,
    // the rival stands on the South Road's side of the path, and runs off down it
    side: -1,
    // filmed more nearly side on: from further behind the Spellblade's shoulder (0.4), his back hid the rival's long look
    // at the flag he had just been handed, the gag itself (and any nearer side on, the rival bolts past the lens)
    shot: { swing: 0.2 },
    hero(t) {
      // he watches him go, then raises his sword to the sky
      return { ...flagWorker(t), heading: faceRival(t, duration), rally: t >= RUN + 0.95 && t < RUN + 3.85 ? t - RUN - 0.95 : null };
    },
    rival(t) {
      if (t >= GONE) return { gone: true, u: fleeU, v: fleeV, framed: 0 };
      const { eased, ...pose } = flagHolder(t, { look, until: RUN - 0.2 });
      if (t < RUN - 0.3) return pose;
      // he turns tail, the flag going up over his head, and runs the way his feet are going
      const up = smooth(between(t, RUN - 0.2, RUN + 0.2));
      const run = t >= RUN;
      return {
        ...pose,
        ...(run ? clipAt([[RUN, 'Run', { loop: true, rate: 1.1 }]], t) : {}),
        u: keyed([[RUN, W.lungeTo], [GONE, fleeU]], t),
        v: keyed([[RUN, 0], [GONE, fleeV]], t),
        heading: keyed([[RUN - 0.3, Math.PI], [RUN + 0.1, turnTo]], t),
        sword: { target: mixArm(upheld(1).target, blade([0.44, 1.92, -0.12], [0.12, 1, 0.1]), up), weight: 1 },
        // the camera follows him a moment as he bolts, then lets him go and stays with the Spellblade
        framed: 1 - between(t, RUN + 1.05, RUN + 1.85),
      };
    },
    cues: [...FLAG_CUES, { at: RUN + 1.25, type: 'voice', moment: 'tourSurrender', chance: 0.6 }],
  });
}

/** The fight that follows when he keeps the flag and does not run: when each blow is, the turn, and the flight. */
export const FLAG_BEARER = Object.freeze({
  // his swing and where it is turned, theirs in turn; the last is both at once
  first: Object.freeze({ swing: 9.0, clash: 9.0 + MEETS.Slash_1 }),
  second: Object.freeze({ swing: 9.95, clash: 9.95 + MEETS.Slash_2 }),
  both: Object.freeze({ swing: 10.95, clash: 10.95 + MEETS.Slash_2 }),
  stand: 1.9,
  wind: Object.freeze([11.7, 12.15]),        // drawn back...
  spin: Object.freeze([12.15, 12.85]),       // ...and once round
  strike: 12.62,                             // the flag meets him
  flight: 1.75, speed: Object.freeze([2.5, 30, 14.5]),   // away from him, off into the distance, and up, m/s
  hook: 5,                                   // and bent round by the turn of the flag (m/s²): he stays in the open sky, not behind the banner
  gaze: Object.freeze([13.0, 13.5]), gazeEnd: Object.freeze([14.9, 15.3]),
  handover: 14.95,
  regard: Object.freeze([15.25, 15.65]), regardEnd: Object.freeze([16.5, 16.85]),
  walk: Object.freeze([16.8, 19.4]), away: 2.6,
});

export function makeFlagBearer() {
  const F = FLAG_BEARER;
  const U = F.stand;
  const landed = F.strike + F.flight;
  // how far round he has gone (once in all, the first of it slowly: the wind-up), the flag out at his right: turning to
  // his right it goes away behind him and comes round on the Spellblade three quarters of the way
  const round = (t) => 0.7 * smooth(between(t, F.wind[0], F.wind[1])) + (2 * Math.PI - 0.7) * smooth(between(t, F.spin[0], F.spin[1]));
  const gazeUp = (t) => smooth(between(t, F.gaze[0], F.gaze[1])) * (1 - smooth(between(t, F.gazeEnd[0], F.gazeEnd[1])));
  const lowered = (t) => 1 - smooth(between(t, F.gazeEnd[0], F.gazeEnd[1] + 0.3));
  const regard = (t) => smooth(between(t, F.regard[0], F.regard[1])) * (1 - smooth(between(t, F.regardEnd[0], F.regardEnd[1])));
  // after he has gone up: his eyes on the sky, then the flag in his own hand looked over, then the road
  const wonders = (t) => {
    const look = regard(t);
    return [...skyGaze(gazeUp(t), t), ...(look > 1e-3 ? [{ bone: 'head', axis: [0, -1, 0], angle: 0.42 * look }, { bone: 'head', axis: [1, 0, 0], angle: 0.24 * look }] : [])];
  };
  const carried = (t) => {
    // held up to be looked at, then carried upright at his side down the road
    const down = smooth(between(t, F.regardEnd[0], F.walk[0] + 0.4));
    return { target: mixArm(upheld(1).target, FLAG_AT_SIDE, down), weight: 1 };
  };
  return withBlocks({
    id: 'flagBearer',
    key: 'flagBearer',
    reach: 1.9,
    duration: F.walk[1] + 0.1,
    side: -1,
    exit: F.away,
    exitSpeed: walkSpeed(F.walk, F.away),
    shot: { swing: 0.2 },
    handover: F.handover,
    hero(t) {
      if (t >= F.handover) return this.taker(t);
      const base = flagWorker(t, [
        [F.first.swing + 0.14, 'Guard'],
        [F.second.swing, 'Slash_2'],
        [F.second.clash + 0.25, 'Guard'],
        [F.both.swing, 'Slash_1'],
        [F.both.clash + 0.02, 'Stagger'],
        [F.strike, 'Air', { hold: 0.32 }],
      ]);
      // he has done with him, and is turning back to the road, when the flag comes at his head
      const heading = keyed([[0, Math.PI / 2], [0.35, 0], [8.05, 0], [8.65, 1.15], [F.first.swing + 0.1, 1.15], [F.first.clash - 0.08, 0]], t);
      if (t < F.strike) {
        const u = t > F.both.clash ? keyed([[F.both.clash, 0], [F.both.clash + 0.35, -0.22]], t) : base.u;
        return { ...base, u, heading };
      }
      // blown away: up and out over the roofs, end over end, smaller and smaller, and gone
      const air = Math.min(t, landed) - F.strike;
      return {
        ...base, spell: null, rotations: [], crouch: 0, heading,
        u: -0.22 - F.speed[0] * air + F.hook * air * air, v: F.speed[1] * air, lift: F.speed[2] * air - 1.6 * air * air, tumble: 11 * air, snap: true, flying: true, away: t >= landed,
        // (for the camera: the one still standing, with the sky over him)
        framedAt: { u: mix(-0.22, U, smooth(between(t, F.strike, F.strike + 0.9))), v: 0 },
        up: smooth(between(t, F.strike, F.strike + 0.5)) * lowered(t),
      };
    },
    // the one now making the round: a last look at the flag, and off down the road with it
    taker(t) {
      const back = smooth(between(t, F.walk[0], F.walk[0] + 1.9));
      return {
        path: walkedAway(t, F.walk, F.away), off: U * (1 - back), lift: 0, crouch: 0, spell: null, sword: carried(t), rotations: wonders(t),
        heading: keyed([[F.walk[0] - 0.35, Math.PI], [F.walk[0] + 0.2, Math.PI * 0.68], [F.walk[0] + 1.9, Math.PI / 2]], t),
        ...clipAt([[F.gaze[0] - 0.1, 'Idle', { loop: true }], [F.walk[0], 'Run', { loop: true, rate: 0.28 }]], t),
        // (only while he stands there looking at it)
        up: lowered(t),
        // (he is where he was: only whose round it is has changed)
        snap: t < F.handover + 0.15,
      };
    },
    rival(t) {
      if (t >= F.handover) return { gone: true, u: U, v: 0, framed: 0 };
      const { eased, ...pose } = flagHolder(t, { until: 8.15 });
      if (t < 8.6) return pose;
      const clip = clipAt([
        [8.6, 'Guard'],
        [F.first.swing, 'Slash_1'],
        [F.first.clash + 0.35, 'Guard'],
        [F.both.swing, 'Slash_2'],
        [F.both.clash + 0.3, 'Idle', { loop: true }],
      ], t);
      // out of the pose he was left in, on to the flag as a sword (his own cuts, the flag for a blade)
      const letGo = 1 - smooth(between(t, 8.6, F.first.swing));
      // the flag held straight out for the turn
      const out = smooth(between(t, F.wind[0], F.wind[1])) * (1 - smooth(between(t, F.spin[1] - 0.04, F.spin[1] + 0.35)));
      const settled = smooth(between(t, F.spin[1] - 0.04, F.spin[1] + 0.35));
      const sword = settled > 1e-3 ? { target: mixArm(blade([0.7, 1.35, -0.2], [1, 0.02, -0.12], [0, 1, 0]), upheld(1).target, settled), weight: 1 }
        : out > 1e-3 ? arm(blade([0.7, 1.35, -0.2], [1, 0.02, -0.12], [0, 1, 0]), out) : upheld(letGo);
      return {
        u: keyed([[8.6, W.lungeTo], [F.first.swing + 0.2, U]], t), v: 0, lift: 0, heading: Math.PI + (this.side ?? -1) * round(t), ...clip,
        crouch: 0.2 * out, rotations: wonders(t), sword, spell: out > 1e-3 ? arm(blade([-0.62, 1.32, -0.06], [0, -1, 0]), out) : null,
        looking: gazeUp(t), framed: 1,
      };
    },
    cues: [
      ...FLAG_CUES,
      { at: F.first.swing, type: 'swing', by: 'rival' },
      { at: F.first.clash, type: 'clash' },
      { at: F.second.swing, type: 'swing', by: 'hero' },
      { at: F.second.clash, type: 'clash' },
      { at: F.both.swing, type: 'swing', by: 'rival' },
      { at: F.both.swing + 0.02, type: 'swing', by: 'hero' },
      { at: F.both.clash, type: 'clash', heavy: true },
      { at: F.wind[0] + 0.1, type: 'gather', by: 'rival', spell: 'gale', release: 0.4 },
      { at: F.spin[0], type: 'swing', by: 'rival', heavy: true },
      { at: F.strike, type: 'blownAway', on: 'hero' },
      { at: landed, type: 'twinkle', on: 'hero' },
      { at: F.handover, type: 'handover', on: 'rival' },
    ],
  });
}
const WHITE_FLAG = makeWhiteFlag();

// ---------------------------------------------------------------------------------------------------------------
// 4. The Slush: a short exchange; he freezes his rival solid with Frostfire, regards his work a moment, and puts an
// ordinary Fireball into the statue, which melts down into a heap of slush. He produces a vessel from his belt on his
// way over and scoops up all of it in one quick, big sweep (his vessel heaped over the rim), drinks it, and gives his
// verdict; puts the vessel away, and walks back to the path. None of it is remarked on. The drinking is the Poor Taste take itself: its slurp, two small smacks, a considered "Ahhh",
// and then the words (SLUSH.take, in seconds into it), so the take begins as the vessel reaches his visor.
//
// What varies from round to round: the vessel (a pewter tankard or a small wooden pail), who presses the opening
// exchange (the rival comes at him, or he goes at the rival), how deep he drinks, and whether he tips out what is left
// before putting the vessel away. (The slush takes the colour of whichever knight it was: TourDirector.)
export const SLUSH = Object.freeze({
  reach: 3.3,           // where the rival waits: he comes on as the Spellblade arrives
  meet: 1.95,           // where he stands for the exchange, is frozen, melted and drunk
  backTo: -0.75,        // the half step the Spellblade gives himself to cast in
  scoopFrom: 1.2,       // where the Spellblade stands to scoop (the heap three quarters of a metre ahead of him)
  freezeAt: 3.06,       // the Frostfire lands...
  frozenBy: 3.5,        // ...and he is solid
  fireballAt: 4.68,     // the Fireball lands...
  melt: Object.freeze([4.72, 5.77]),
  goneAt: 5.8,          // ...and nothing of him is left but the slush
  // the scoop: one quick, big sweep through the heap, crouched over it, that takes all of it (the vessel heaped over
  // its rim, `heaped` full)
  sweep: Object.freeze([6.88, 7.0]),
  heaped: 1.25,
  drinkAt: 7.7,         // the take begins (its slurp is the drink)
  // the take, in its own seconds: the slurp, the smacks, the "Ahhh" and the words (client/assets/voice/poor-taste-1)
  take: Object.freeze({ slurp: Object.freeze([0.08, 1.5]), smacks: Object.freeze([2.02, 2.56]), ahh: Object.freeze([2.92, 3.9]), words: Object.freeze([4.4, 5.5]) }),
});

export const SLUSH_VARIANTS = Object.freeze({
  vessel: Object.freeze(['cup', 'pail']),
  opening: Object.freeze(['charge', 'press']),
  drink: Object.freeze(['quaff', 'sip']),
  finish: Object.freeze(['stow', 'dregs']),
});

export function makeSlush({ vessel = 'cup', opening = 'charge', drink = 'quaff', finish = 'stow' } = {}) {
  const S = SLUSH;
  const take = (at) => S.drinkAt + at;
  const pour = finish === 'dregs';
  // the vessel away at his hip (after the dregs, if he tips them out), then back to the path
  const away = pour ? [take(6.1), take(6.35)] : [take(5.6), take(5.9)];
  const walk = [away[1], away[1] + 0.85];
  const duration = walk[1] + 0.1;
  const deep = drink === 'quaff';
  // the tankard is held by its handle, his fist round it (the pail, which has only its bail, by its rim): the way his
  // palm faces (the knight's root space), carried a little out in front, and square across him to drink, so it tips
  // straight back to his visor about the handle's line
  const handled = vessel === 'cup';
  const carry = [0.85, 0.15, -0.5];
  const across = [1, 0.05, -0.12];
  const grip = (t) => {
    if (!handled) return carry;
    const q = between(t, take(-0.6), take(-0.15)) * (1 - between(t, away[0], away[1]));
    return carry.map((c, i) => c + (across[i] - c) * q);
  };
  return withBlocks({
    id: 'slush',
    key: `slush:${vessel}:${opening}:${drink}:${finish}`,
    variant: Object.freeze({ vessel, opening, drink, finish }),
    reach: S.reach,
    duration,
    // the rival across the path from where the camera films it: the vessel is in his spell hand (his left), and so it
    // is on the camera's side of him as he scoops and drinks
    side: 1,
    // filmed a little from his side: the Frostfire and the Fireball fly across the frame, and the heap is in view
    shot: { swing: 0.3 },
    hero(t) {
      // he faces his rival as he stops, and the heap as he scoops; to drink he turns three quarters to the camera, his
      // vessel hand toward it (which way that is depends on the side of the path the stop puts the rival: `side`);
      // walking back he faces the path, and turns along it as he gets there
      const drinking = (this.side ?? 1) > 0 ? -1.1 : -2.7;
      const heading = keyed([
        [0, Math.PI / 2], [0.35, 0], [take(-0.4), 0], [take(-0.1), drinking], [walk[0], drinking], [walk[0] + 0.3, -2.75], [walk[1] - 0.2, -2.75], [duration, -1.5 * Math.PI],
      ], t);
      const press = opening === 'press';
      const clip = clipAt([
        [-1, 'Idle', { loop: true }],
        ...(press
          ? [[0.6, 'Slash_1'], [1.25, 'Guard'], [1.95, 'Guard']]
          : [[0.65, 'Guard'], [1.4, 'Slash_2'], [1.95, 'Guard']]),
        [2.4, 'Cast'],
        [3.4, 'Idle', { loop: true }],
        [4.15, 'Cast'],
        [5.0, 'Idle', { loop: true }],
        // the hurry over, vessel in hand
        [6.0, 'Run', { loop: true, rate: 0.55 }],
        [6.5, 'Idle', { loop: true }],
        [walk[0], 'Run', { loop: true, rate: 0.3 }],
        [walk[1], 'Idle', { loop: true }],
      ], t);
      // in a step to swing (pressing), back a half step to cast; over to the heap in a hurry; back to the path
      const u = keyed([
        [0.5, 0], ...(press ? [[0.75, 0.05], [1.1, 0.05], [1.35, 0]] : []),
        [1.95, 0], [2.35, S.backTo], [6.0, S.backTo], [6.5, S.scoopFrom], [walk[0], S.scoopFrom], [walk[1], 0],
      ], t);
      // the scoop: down quickly, a bend over the heap, one sweep through it, and straight back up
      const down = between(t, 6.55, 6.85) * (1 - between(t, 7.05, 7.35));
      const crouch = 0.8 * down;
      const rotations = [];
      if (down > 1e-3) rotations.push({ bone: 'spine', axis: [-1, 0, 0], angle: 0.55 * down }, { bone: 'chest', axis: [-1, 0, 0], angle: 0.25 * down }, { bone: 'head', axis: [-1, 0, 0], angle: 0.12 * down });
      // his work regarded: a small settle, his attention on the statue (no more than that)
      const regard = between(t, 3.55, 3.75) * (1 - between(t, 4.0, 4.2));
      if (regard > 1e-3) rotations.push({ bone: 'chest', axis: [1, 0, 0], angle: 0.05 * regard }, { bone: 'head', axis: [-1, 0, 0], angle: 0.08 * regard }, { bone: 'head', axis: [0, 0, 1], angle: 0.07 * regard });
      // watching it go down
      const watch = between(t, 4.9, 5.3) * (1 - between(t, 5.8, 6.0));
      if (watch > 1e-3) rotations.push({ bone: 'head', axis: [-1, 0, 0], angle: 0.18 * watch });
      // the drink: his head back as the vessel tips, then the tasting (a small nod at each smack), the "Ahhh" (a
      // settle back), and the verdict, with a look down at what is left in the vessel
      const tip = between(t, take(0.05), take(0.5)) * (1 - between(t, take(S.take.slurp[1] - 0.05), take(S.take.slurp[1] + 0.3)));
      if (tip > 1e-3) rotations.push({ bone: 'head', axis: [1, 0, 0], angle: (deep ? 0.36 : 0.14) * tip }, { bone: 'neck', axis: [1, 0, 0], angle: (deep ? 0.12 : 0.04) * tip });
      for (const smack of S.take.smacks) {
        const nod = Math.sin(Math.PI * between(t, take(smack) - 0.02, take(smack) + 0.16));
        if (nod > 1e-3) rotations.push({ bone: 'head', axis: [-1, 0, 0], angle: 0.07 * nod });
      }
      const ahh = between(t, take(S.take.ahh[0]), take(S.take.ahh[0] + 0.3)) * (1 - between(t, take(S.take.ahh[1] - 0.2), take(S.take.ahh[1] + 0.2)));
      if (ahh > 1e-3) rotations.push({ bone: 'head', axis: [1, 0, 0], angle: 0.08 * ahh }, { bone: 'chest', axis: [1, 0, 0], angle: 0.04 * ahh });
      const verdict = between(t, take(S.take.words[0] - 0.25), take(S.take.words[0])) * (1 - between(t, away[0] - 0.1, away[0] + 0.2));
      if (verdict > 1e-3) rotations.push({ bone: 'head', axis: [-1, 0, 0], angle: 0.13 * verdict });
      return { u, v: 0, lift: 0, heading, ...clip, crouch, rotations, spell: this.hand(t), sword: null, vessel: this.vessel(t), near: this.near(t) };
    },
    // the vessel in his spell hand: where the hand holds it (the knight's root space), and how it is carried:
    // { shown, tilt (radians: + tips its rim toward him, - away from him), fill (0..1, over 1 heaped over the rim),
    // scooped (0..1: how much of the heap it has taken: all of it, in the one sweep), grip (the tankard: held by its
    // handle, the way his palm faces; it tips about that line) }
    vessel(t) {
      const shown = t >= 5.98 && t < away[1] - 0.05;
      const scooped = between(t, S.sweep[0], S.sweep[1]);
      if (!shown) return { kind: vessel, shown: false, tilt: 0, fill: 0, scooped };
      const held = handled ? { grip: grip(t) } : {};
      // in rim first and swept through the heap, then up; tipped back to his visor as he drinks; tipped out (the
      // dregs). Full: heaped over its rim, all of the heap in it
      const dip = between(t, S.sweep[0] - 0.1, S.sweep[0] - 0.02) * (1 - between(t, S.sweep[1], S.sweep[1] + 0.12));
      const sup = between(t, take(0.0), take(0.45)) * (1 - between(t, take(S.take.slurp[1] - 0.05), take(S.take.slurp[1] + 0.3)));
      const drained = between(t, take(0.1), take(S.take.slurp[1]));
      const tipOut = pour ? between(t, take(5.75), take(5.95)) * (1 - between(t, take(6.0), take(6.15))) : 0;
      const tilt = -1.35 * dip + (deep ? 2.1 : 1.45) * sup - 2.3 * tipOut;
      const fill = S.heaped * scooped * (1 - drained * (deep ? 0.85 : 0.55)) * (1 - between(t, take(5.8), take(6.0)) * (pour ? 1 : 0));
      return { kind: vessel, shown, tilt, fill, scooped, ...held };
    },
    // the spell hand: to the belt for the vessel, out in front with it, down into the heap, up to the visor, down to
    // under his chin for the tasting (the vessel up where it is seen), out to the side for the dregs, back to the belt
    hand(t) {
      if (t < 5.82 || t > walk[0] + 0.1) return null;
      // (where the wrist goes for the vessel's rim to meet the foot of his visor, his head tipped back to drink: the
      // tankard is out at the side of it, by its handle; the pail, by its rim, under it)
      const lips = handled ? (deep ? [-0.275, 1.887, -0.318] : [-0.266, 1.731, -0.307]) : (deep ? [-0.204, 1.86, -0.206] : [-0.204, 1.762, -0.25]);
      const tasting = handled ? [-0.26, 1.47, -0.42] : [-0.14, 1.34, -0.38];
      const keys = [
        [5.82, [-0.3, 1.0, -0.05]], [5.96, [-0.32, 0.98, 0.04]],
        [6.2, [-0.24, 1.08, -0.34]], [6.55, [-0.22, 1.08, -0.38]],
        // in at the far side of the heap and swept right through it, low, then up with all of it
        [S.sweep[0] - 0.04, [-0.36, 0.38, -0.76]], [(S.sweep[0] + S.sweep[1]) / 2, [-0.2, 0.22, -0.68]], [S.sweep[1], [-0.0, 0.28, -0.56]],
        [7.2, [-0.18, 0.95, -0.5]],
        [take(-0.3), lips.map((c, i) => c + [-0.03, -0.08, -0.09][i])], [take(0.05), lips], [take(S.take.slurp[1]), lips],
        [take(S.take.slurp[1] + 0.35), tasting],
        ...(pour ? [[take(5.7), tasting], [take(5.9), [-0.55, 1.12, -0.32]], [take(6.1), [-0.5, 1.1, -0.3]]] : [[away[0], tasting]]),
        [away[1], [-0.32, 0.98, 0.04]],
      ];
      const reach = between(t, 5.82, 5.9) * (1 - between(t, away[1], walk[0] + 0.1));
      const at = [0, 1, 2].map((axis) => keyed(keys.map(([time, point]) => [time, point[axis]]), t));
      // the palm toward the vessel (by its handle, or its rim); across the palm, the line of the handle (tipped with it)
      const palm = grip(t);
      const tilt = handled ? this.vessel(t).tilt : 0;
      const flat = Math.hypot(palm[0], palm[2]);
      const across = handled ? [(-palm[2] / flat) * Math.sin(tilt), Math.cos(tilt), (palm[0] / flat) * Math.sin(tilt)] : [0, 1, 0];
      return arm(blade(at, palm, across), reach);
    },
    // how much closer the camera comes (0..1): in for the scoop and the drink, out again as he walks back
    near(t) {
      return between(t, 6.0, 6.7) * (1 - between(t, away[0], walk[1]));
    },
    rival(t) {
      if (t >= S.goneAt) return { gone: true, u: S.meet, v: 0 };
      const press = opening === 'press';
      const clip = clipAt([
        [-99, 'Idle', { loop: true }],
        [-0.9, 'Guard'],
        ...(press
          ? [[0.0, 'Run', { loop: true, rate: 0.32 }], [0.5, 'Guard'], [1.3, 'Slash_2'], [1.95, 'Guard']]
          : [[0.1, 'Run', { loop: true, rate: 0.6 }], [0.7, 'Slash_1'], [1.35, 'Guard']]),
        // the Frostfire takes him mid-flinch, and there he stays
        [S.freezeAt, 'Stagger'],
        [S.freezeAt + 0.14, 'Stagger', { hold: 0.16 }],
      ], t);
      // he comes on at the Spellblade, recoils an inch from the frost, and does not move again
      const u = keyed([[press ? 0.0 : 0.1, S.reach], [press ? 0.55 : 0.7, S.meet], [S.freezeAt, S.meet], [S.freezeAt + 0.14, S.meet + 0.12]], t);
      // frozen (0..1): the frost closing over him; melt (0..1): the statue giving way into the heap
      const frozen = between(t, S.freezeAt, S.frozenBy);
      const melt = between(t, S.melt[0], S.melt[1]);
      return { u, v: 0, lift: 0, heading: Math.PI, ...clip, crouch: 0, rotations: [], frozen, melt };
    },
    cues: [
      ...(opening === 'press'
        ? [{ at: 0.6, type: 'swing', by: 'hero' }, { at: 0.6 + MEETS.Slash_1, type: 'clash' }, { at: 1.3, type: 'swing', by: 'rival' }, { at: 1.3 + MEETS.Slash_2, type: 'clash' }]
        : [{ at: 0.7, type: 'swing', by: 'rival' }, { at: 0.7 + MEETS.Slash_1, type: 'clash' }, { at: 1.4, type: 'swing', by: 'hero' }, { at: 1.4 + MEETS.Slash_2, type: 'clash' }]),
      { at: 2.4, type: 'gather', by: 'hero', spell: 'frostfire', release: 0.32 },
      { at: 2.72, type: 'cast', by: 'hero', spell: 'frostfire', flight: 0.34 },
      { at: S.freezeAt, type: 'impact', on: 'rival', spell: 'frostfire', radius: 1.6 },
      { at: S.freezeAt, type: 'freeze', on: 'rival', seconds: S.frozenBy - S.freezeAt },
      { at: 4.15, type: 'gather', by: 'hero', spell: 'fireball', release: 0.25 },
      { at: 4.4, type: 'cast', by: 'hero', spell: 'fireball', flight: 0.28 },
      { at: S.fireballAt, type: 'impact', on: 'rival', spell: 'fireball', radius: 1.4 },
      { at: S.melt[0], type: 'melt', on: 'rival', seconds: S.melt[1] - S.melt[0] },
      { at: 4.95, type: 'slush', on: 'rival' },
      { at: 5.98, type: 'vessel', by: 'hero', kind: vessel },
      // (the one sweep takes all of it, and the ice that fell in it; the heap goes as the vessel goes through it)
      { at: (S.sweep[0] + S.sweep[1]) / 2, type: 'scoop', by: 'hero', kind: vessel, take: 1, last: true },
      // the drink, and the verdict: the moment the vessel reaches his visor (the take is the drinking)
      { at: S.drinkAt, type: 'voice', moment: 'slushEnd', chance: 1 },
      ...(pour ? [{ at: take(5.9), type: 'dregs', by: 'hero', kind: vessel }] : []),
      { at: away[1] - 0.05, type: 'stow', by: 'hero', kind: vessel },
    ],
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Sky-Bait: a rival who learns the wrong lesson, in two halves on two rounds. One fight on a later round only
// happens because of what happened in an earlier one: the rival at that stop remembers (TourDirector `memory`).
//
// The setup. He waits behind his Guard, and it works: the Spellblade's two blows ring off it (TINK, TINK). A moment's
// thought, and the Spellblade puts an ordinary Fireball almost straight up into the sky. The rival lowers his Guard to
// watch it go, and keeps watching. The Spellblade does nothing at all with the opening: he turns and walks on down the
// path, and the Fireball is never seen again (it leaves the scene: nothing comes back down).
//
// He never stops watching for it: the rest of that round and all of the next, his eyes are on the sky. The payoff, the
// next round, at that same rival: the Spellblade comes back round and finds him still looking up. He notices, and
// throws a quick, ordinary Fireball straight at him; only then do the rival's eyes come down off the sky. He snaps his
// Guard back up (it kept the sword out last time), and the Fireball goes through it as a Fireball does (a Guard is for
// the sword) and lays him flat. The Spellblade walks on. Neither half says a word.
export const SKY_BAIT = Object.freeze({
  reach: 1.9,
  // the setup: the two blows his Guard meets, the thought, the cast up into the sky, his looking up, the walk away
  tinks: Object.freeze([0.4 + MEETS.Slash_1, 1.15 + MEETS.Slash_2]),
  gather: 2.15,
  release: 2.55,
  climb: 1.6,           // seconds the upward Fireball is followed for, rising out of the scene, before it is gone
  lookUp: Object.freeze([2.62, 3.05]),
  remember: 2.9,        // he has watched it go up: from here, he remembers
  leave: Object.freeze([3.1, 3.5]),
  walk: Object.freeze([3.5, 5.2]),
  away: 2.0,            // metres he walks down the path before he runs on
  // the payoff: found still looking up, and noticed; a quick Fireball straight at him; his eyes come down off the sky
  // only as it is thrown, and his Guard comes up too late to matter
  payoff: Object.freeze({
    notice: Object.freeze([0.55, 0.8]),
    gather: 0.75,
    release: 0.97,
    // the throw is quick, and the Fireball quicker: across the gap in a tenth of a second, so his eyes have only just
    // come down and his Guard only just snapped up when it lands (the wind-up keeps its pace; only the shot is fast)
    flight: 0.1,
    looksDown: Object.freeze([0.97, 1.01]),
    guardUp: Object.freeze([0.98, 1.02]),
    impact: 1.07,
    landed: 1.67,
    walk: Object.freeze([1.75, 3.15]),
    away: 1.8,
  }),
});

// walking away down the path, from `from` to `to`, `away` metres: eased into, then at his pace (still walking when
// the round runs on: exit/exitSpeed)
function walkedAway(t, [from, to], away) {
  const q = between(t, from, to);
  return (away * (q < 0.15 ? (q * q) / 0.3 : q - 0.075)) / 0.925;
}
const walkSpeed = ([from, to], away) => away / ((to - from) * 0.925);

// Sky-Bait's rival with his eyes on the sky (`up` 0..1: how far): head well back, neck and chest following, and a
// slow drift of the visor as if tracking something up there, so he stands there watching, not frozen
function skyGaze(up, t) {
  if (up <= 1e-3) return [];
  return [
    { bone: 'head', axis: [1, 0, 0], angle: (0.8 + 0.05 * Math.sin(t * 0.9)) * up },
    { bone: 'head', axis: [0, 1, 0], angle: 0.09 * Math.sin(t * 0.37) * up },
    { bone: 'neck', axis: [1, 0, 0], angle: 0.3 * up },
    { bone: 'chest', axis: [1, 0, 0], angle: 0.18 * up },
    { bone: 'spine', axis: [1, 0, 0], angle: 0.08 * up },
  ];
}

export function makeSkyBait() {
  const S = SKY_BAIT;
  return withBlocks({
    id: 'skyBait',
    reach: S.reach,
    duration: S.walk[1],
    side: -1,
    exit: S.away,
    exitSpeed: walkSpeed(S.walk, S.away),
    shot: { swing: 0.35 },
    hero(t) {
      const heading = keyed([[0, Math.PI / 2], [0.35, 0], [S.leave[0], 0], [S.leave[1], Math.PI / 2]], t);
      const clip = clipAt([
        [-1, 'Idle', { loop: true }],
        [0.4, 'Slash_1'],
        [1.15, 'Slash_2'],
        [1.92, 'Idle', { loop: true }],
        [S.gather, 'Cast'],
        [S.leave[0], 'Idle', { loop: true }],
        [S.walk[0], 'Run', { loop: true, rate: 0.28 }],
      ], t);
      // the cast is up into the sky: the spell hand raised high over his head, palm up, his eyes on it a moment
      const raise = between(t, S.gather + 0.1, S.release - 0.05) * (1 - between(t, S.release + 0.25, S.leave[0]));
      const spell = arm(blade([-0.2, 1.95, -0.22], [0.05, 1, -0.2]), raise);
      const rotations = raise > 1e-3 ? [{ bone: 'head', axis: [1, 0, 0], angle: 0.22 * raise }] : [];
      // and the moment's thought before it: stillness, no more
      const pose = { u: 0, v: 0, lift: 0, heading, ...clip, crouch: 0, rotations, spell, sword: null, up: this.up(t) };
      if (t >= S.walk[0]) pose.path = walkedAway(t, S.walk, S.away);
      return pose;
    },
    // how much the camera looks up (0..1): enough headroom to see the Fireball leave, never losing the two of them
    up(t) {
      return between(t, S.gather + 0.2, S.release + 0.15) * (1 - between(t, S.release + 0.7, S.leave[1]));
    },
    rival(t) {
      // he waits behind his Guard, and keeps it up through both blows; it comes down as he watches the Fireball go
      const clip = clipAt([
        [-99, 'Guard', { hold: 0.55 }],
        [S.lookUp[0], 'Idle', { loop: true }],
      ], t);
      const rotations = [];
      // each blow met: a small shudder through him, no more
      for (const tink of S.tinks) {
        const shudder = Math.sin(Math.PI * between(t, tink, tink + 0.14));
        if (shudder > 1e-3) rotations.push({ bone: 'chest', axis: [-1, 0, 0], angle: 0.035 * shudder });
      }
      // his eyes up after it, his chest following a little, and kept there: long after the Spellblade has gone, the
      // rest of the round, still watching for it (the payoff's sheet keeps him so the next round, until it is thrown)
      const up = between(t, S.lookUp[0], S.lookUp[1]);
      rotations.push(...skyGaze(up, t));
      return { u: S.reach, v: 0, lift: 0, heading: Math.PI, ...clip, crouch: 0, rotations, looking: up };
    },
    cues: [
      { at: 0.4, type: 'swing', by: 'hero' },
      { at: S.tinks[0], type: 'clash' },
      { at: 1.15, type: 'swing', by: 'hero' },
      { at: S.tinks[1], type: 'clash' },
      { at: S.gather, type: 'gather', by: 'hero', spell: 'fireball', release: S.release - S.gather },
      { at: S.release, type: 'cast', by: 'hero', spell: 'fireball', flight: S.climb, up: true },
      { at: S.remember, type: 'remember', on: 'rival' },
    ],
  });
}

export function makeSkyBaitPayoff() {
  const S = SKY_BAIT;
  const P = S.payoff;
  return {
    id: 'skyBaitPayoff',
    reach: S.reach,
    duration: P.walk[1],
    side: -1,
    exit: P.away,
    exitSpeed: walkSpeed(P.walk, P.away),
    // filmed as the setup was: the same side, the same turn of the camera (the rhyme helps it be remembered)
    shot: { swing: 0.35 },
    hero(t) {
      const heading = keyed([[0, Math.PI / 2], [0.35, 0], [P.walk[0] - 0.15, 0], [P.walk[0] + 0.25, Math.PI / 2]], t);
      const clip = clipAt([
        [-1, 'Idle', { loop: true }],
        // the quick throw: the same spell, cast short
        [P.gather, 'Cast', { rate: 1.35 }],
        [P.gather + 0.8, 'Idle', { loop: true }],
        [P.walk[0], 'Run', { loop: true, rate: 0.28 }],
      ], t);
      // he notices: a moment's stillness and a small turn of the visor to the rival (then the spell hand comes up)
      const notice = Math.sin(Math.PI * between(t, P.notice[0], P.notice[1] + 0.1));
      const rotations = notice > 1e-3 ? [{ bone: 'head', axis: [0, 0, 1], angle: 0.08 * notice }, { bone: 'head', axis: [1, 0, 0], angle: 0.05 * notice }] : [];
      const pose = { u: 0, v: 0, lift: 0, heading, ...clip, crouch: 0, rotations, spell: null, sword: null };
      if (t >= P.walk[0]) pose.path = walkedAway(t, P.walk, P.away);
      return pose;
    },
    rival(t) {
      // he has been looking up since the last round, and still is as the Spellblade comes back round; only when the
      // Fireball is thrown do his eyes come down off the sky, to see it is not going up: his Guard snaps back up, and
      // he is blasted flat through it
      const clip = clipAt([
        [-99, 'Idle', { loop: true }],
        [P.guardUp[0], 'Guard', { rate: 3 }],
        [P.impact, 'Death'],
      ], t);
      const up = 1 - between(t, P.looksDown[0], P.looksDown[1]);
      const rotations = skyGaze(up, t);
      // blown back a little as he goes down (no launch: flat where he stood, near enough)
      const u = S.reach + keyed([[P.impact, 0], [P.impact + 0.35, 0.65], [P.impact + 0.8, 0.75]], t);
      const guarding = t >= P.guardUp[0] && t < P.impact ? between(t, P.guardUp[0], P.guardUp[1]) : 0;
      return { u, v: 0, lift: 0, heading: Math.PI, ...clip, crouch: 0, rotations, looking: up, guarding, flat: t >= P.impact };
    },
    cues: [
      { at: P.gather, type: 'gather', by: 'hero', spell: 'fireball', release: P.release - P.gather },
      { at: P.release, type: 'cast', by: 'hero', spell: 'fireball', flight: P.flight },
      // (no block of any kind: a Guard does nothing against a Fireball)
      { at: P.impact, type: 'impact', on: 'rival', spell: 'fireball', radius: 1.6 },
      { at: P.impact, type: 'forget', on: 'rival' },
      { at: P.landed, type: 'fall', on: 'rival' },
    ],
  };
}


// ---------------------------------------------------------------------------------------------------------------
// 6. The Gale Lift-Off Handover. The rival comes at him twice, and twice the blade is turned aside: real parries, the
// game's own (its deflection of the sword hand, its sparks and its ring: spellbladeMotion REACTIONS.parry). Then he
// begins to turn, arms out, slowly, then faster, and the air goes round with him: a Gale's wind gathers in, and a
// funnel of it stands up round him. The rival gives ground into it, head down, his cape thrashing. Turning faster than
// a knight should, he leaves the ground, hangs there a moment, and goes: straight up, out of the picture. The rival
// looks up after him, and keeps looking. When he lowers his eyes there is nobody else on the road, so he takes it:
// from here he is the one making the round (TourDirector hands it over: `handover`), and walks on down the path.
//
// After the handover the hero's half of the sheet is the rival's, as the one now travelling: it picks up exactly where
// his own half leaves him (the same spot, the same clip at the same time), and the rival's half is gone.
export const GALE_LIFTOFF = Object.freeze({
  reach: 1.9,
  // his two blows: the swing begins, and its blade is turned aside
  blows: Object.freeze([Object.freeze({ swing: 0.3, parry: 0.3 + MEETS.Slash_1, clip: 'Slash_1' }), Object.freeze({ swing: 1.2, parry: 1.2 + MEETS.Slash_2, clip: 'Slash_2' })]),
  spin: Object.freeze([2.3, 6.1]),   // from standing (slowly, then faster) until he leaves the ground...
  topSpin: 3.4,                      // ...at this many turns a second, and faster still in the air
  gather: 2.45,                      // the wind drawn in to him from here
  retreat: Object.freeze([3.1, 5.9]),
  backTo: 3.4,                       // the rival gives ground to here (u), and is shoved a little further at lift-off
  shoved: 0.4,
  liftoff: 6.1,
  hoverAt: 1.35,                     // he rises to this height and hangs there...
  fly: Object.freeze([7.7, 9.3]),    // ...then goes straight up, out of the picture
  climb: 24,                         // m/s/s
  lookUp: Object.freeze([7.55, 8.15]),
  handover: 11.6,                    // a couple of seconds after he has gone, still staring after him
  lowerGaze: Object.freeze([11.6, 12.25]),
  glance: Object.freeze([12.2, 12.95]),
  walk: Object.freeze([12.9, 15.5]),
  away: 2.6,
});

/** How many times round he has gone by t (the spin: slowly, then faster; faster still once he is off the ground). */
export function galeTurns(t, G = GALE_LIFTOFF) {
  const [from, to] = G.spin;
  if (t <= from) return 0;
  const T = to - from;
  const tau = Math.min(t, to) - from;
  let turns = (G.topSpin * tau ** 3) / (3 * T * T);
  if (t > to) {
    const air = t - to;
    turns += G.topSpin * air + 0.6 * air * air;
  }
  return turns;
}

/** His wind (0..1): gathering as the spin takes hold, all of it as he leaves the ground, gone once he has. */
export function galeWind(t, G = GALE_LIFTOFF) {
  return smooth(between(t, G.gather, G.liftoff - 0.2)) * (1 - smooth(between(t, G.fly[0] + 0.4, G.fly[1] + 0.5)));
}

/** How high he is off the ground at t (m). */
export function galeLift(t, G = GALE_LIFTOFF) {
  if (t <= G.liftoff) return 0;
  const rise = G.hoverAt * smooth(between(t, G.liftoff, G.liftoff + 0.9));
  const bob = 0.07 * Math.sin((t - G.liftoff) * 5.2) * between(t, G.liftoff + 0.5, G.liftoff + 0.9);
  const air = Math.max(0, t - G.fly[0]);
  return rise + bob + 0.5 * G.climb * air * air;
}

// a sword arm hanging slack, the blade pointing down and a little forward (weight 0..1)
const slack = (weight) => arm(blade([0.3, 0.92, -0.16], [0.12, -0.8, -0.58]), weight);

export function makeGaleLiftoff() {
  const G = GALE_LIFTOFF;
  const U = G.backTo + G.shoved;
  // the rival's Idle from here on, his own half of the sheet and (after the handover) the hero's half alike: the
  // same clip at the same time, so the handover is invisible
  const IDLE_FROM = G.lookUp[0] - 0.3;
  const gazeUp = (t) => between(t, G.lookUp[0], G.lookUp[1]) * (1 - between(t, G.lowerGaze[0], G.lowerGaze[1]));
  const parries = G.blows.map((blow) => ({ kind: 'parry', at: blow.parry }));
  const deflected = G.blows.map((blow) => ({ kind: 'block', at: blow.parry, push: { x: 0, z: 1 }, strength: 0.9 }));
  // the rival in the wind (0..1): head down, leaning into it, the spell hand up before his visor
  const braced = (t) => smooth(between(t, G.retreat[0] - 0.2, G.retreat[0] + 0.4)) * (1 - smooth(between(t, G.lookUp[0] - 0.45, G.lookUp[0])));
  // the sound of the spin: a whoosh each time round while it is slow enough to hear each one, then a steady rush
  const whooshes = [];
  for (let k = 1; k < 200; k += 1) {
    let lo = G.spin[0]; let hi = G.fly[1];
    if (galeTurns(hi) < k) break;
    for (let i = 0; i < 40; i += 1) { const mid = (lo + hi) / 2; if (galeTurns(mid) < k) lo = mid; else hi = mid; }
    if (!whooshes.length || hi - whooshes[whooshes.length - 1] > 0.34) whooshes.push(hi);
  }
  return withBlocks({
    id: 'galeLiftoff',
    reach: G.reach,
    duration: G.walk[1] + 0.1,
    // the rival across the path from the camera's usual side: he backs away from it, so both stay in the shot
    side: -1,
    // the one who walks on leaves this far down the path, walking
    exit: G.away,
    exitSpeed: walkSpeed(G.walk, G.away),
    // filmed side on, a touch from the hero's side: the funnel, the rival backing off and the sky above them
    shot: { swing: 0.15 },
    // the moment the round changes hands (TourDirector)
    handover: G.handover,
    hero(t) {
      if (t >= G.handover) return this.taker(t);
      const turned = galeTurns(t);
      const spinning = t > G.spin[0];
      const heading = spinning ? -2 * Math.PI * turned : keyed([[0, Math.PI / 2], [0.35, 0]], t);
      const lift = galeLift(t);
      const clip = clipAt([
        [-1, 'Idle', { loop: true }],
        [0.12, 'Guard'],
        [1.95, 'Idle', { loop: true }],
        // off the ground: the jump's own pose, held
        [G.liftoff, 'Air', { hold: 0.32 }],
      ], t);
      // the blade and the spell hand out wide as he turns (as in the Whirlwind), and kept out while he whirls aloft
      const out = between(t, 2.0, 2.45);
      const sword = arm(blade([0.7, 1.35, -0.2], [1, 0.02, -0.12], [0, 1, 0]), out);
      const spell = arm(blade([-0.62, 1.32, -0.06], [0, -1, 0]), out);
      // each blow turned aside: the game's parry (the sword hand sweeps out, the chest counter-twists)
      const rotations = [...reactionPose(parries, t).rotations];
      // and up there, his head back to the sky he is going to
      const skyward = between(t, G.fly[0] - 0.3, G.fly[0] + 0.2);
      if (skyward > 1e-3) rotations.push({ bone: 'head', axis: [1, 0, 0], angle: 0.35 * skyward }, { bone: 'chest', axis: [1, 0, 0], angle: 0.12 * skyward });
      const crouch = lift > 0.02 ? 0 : out * 0.16 + 0.22 * between(t, G.liftoff - 0.35, G.liftoff - 0.05);
      const away = t >= G.fly[1] + 0.25;
      return {
        u: 0, v: 0, lift, heading, ...clip, crouch, rotations, sword, spell, snap: spinning,
        // (for the camera: once he is on his way up out of the picture, there is nothing of him left to frame, so it
        // moves on to the one left standing, where he stands)
        framedAt: { u: U * smooth(between(t, G.fly[0] + 0.15, G.fly[1] - 0.2)), v: 0 },
        wind: galeWind(t), flying: lift > 0.02, away,
        // the camera looks up after him as he rises, then settles on the one left standing, the sky he is staring
        // into kept above him
        up: Math.max(between(t, G.liftoff - 0.3, G.liftoff + 0.8) * (1 - between(t, G.fly[0] + 0.6, G.fly[1] + 0.8)), 0.45 * between(t, G.fly[1], G.fly[1] + 0.8)),
      };
    },
    // the one now making the round (the rival, after the handover): his eyes come down off the sky, a glance either way
    // down the road, and he walks on down it
    taker(t) {
      const up = gazeUp(t);
      const rotations = skyGaze(up, t);
      const glance = between(t, G.glance[0], G.glance[1]);
      if (glance > 0 && glance < 1) rotations.push({ bone: 'head', axis: [0, 1, 0], angle: 0.42 * Math.sin(glance * 2 * Math.PI) });
      const clip = clipAt([
        [IDLE_FROM, 'Idle', { loop: true }],
        [G.walk[0], 'Run', { loop: true, rate: 0.28 }],
      ], t);
      // from where he stood back across to the path, and on down it (`off`: how far to the side of it he still is)
      const back = smooth(between(t, G.walk[0], G.walk[0] + 1.9));
      const heading = keyed([[G.walk[0] - 0.35, Math.PI], [G.walk[0] + 0.2, Math.PI * 0.68], [G.walk[0] + 1.9, Math.PI / 2]], t);
      return {
        path: walkedAway(t, G.walk, G.away), off: U * (1 - back), lift: 0, heading, ...clip, crouch: 0, rotations, sword: slack(up), spell: null,
      };
    },
    rival(t) {
      if (t >= G.handover) return { gone: true, u: U, v: 0, framed: 0 };
      const clip = clipAt([
        [-99, 'Idle', { loop: true }],
        [-0.9, 'Guard'],
        [G.blows[0].swing, G.blows[0].clip],
        [0.9, 'Guard'],
        [G.blows[1].swing, G.blows[1].clip],
        [1.85, 'Guard'],
        // giving ground into the wind, a step at a time, still facing it
        [G.retreat[0], 'Run', { loop: true, rate: -0.3 }],
        [G.retreat[1], 'Guard', { hold: 0.55 }],
        // the blast as he leaves the ground
        [G.liftoff + 0.05, 'Stagger'],
        [IDLE_FROM, 'Idle', { loop: true }],
      ], t);
      const u = keyed([[G.retreat[0], G.reach], [G.retreat[1], G.backTo], [G.liftoff + 0.05, G.backTo], [G.liftoff + 0.45, U]], t);
      // each blow turned aside throws his blade back at him (the deflection drives him a little back)
      const rotations = [...reactionPose(deflected, t).rotations];
      const brace = braced(t);
      if (brace > 1e-3) {
        rotations.push(
          { bone: 'spine', axis: [-1, 0, 0], angle: 0.2 * brace },
          { bone: 'chest', axis: [-1, 0, 0], angle: 0.1 * brace },
          { bone: 'head', axis: [-1, 0, 0], angle: 0.24 * brace },
        );
      }
      rotations.push(...skyGaze(gazeUp(t), t));
      const spell = arm(blade([-0.1, 1.7, -0.42], [0.35, 0.15, -0.92]), brace);
      // (staring up, his sword arm hangs: the lean back would otherwise lift the blade level at nothing)
      const sword = brace > 1e-3 ? arm(blade([0.32, 1.02, -0.36], [0.1, 0.8, -0.6]), brace) : slack(gazeUp(t));
      return { u, v: 0, lift: 0, heading: Math.PI, ...clip, crouch: 0.12 * brace, rotations, sword, spell, looking: gazeUp(t), framed: 1 };
    },
    cues: [
      ...G.blows.flatMap((blow) => [{ at: blow.swing, type: 'swing', by: 'rival' }, { at: blow.parry, type: 'parry', by: 'hero' }]),
      { at: G.gather, type: 'gather', by: 'hero', spell: 'gale', release: 0.6 },
      ...whooshes.map((at) => ({ at, type: 'whoosh', by: 'hero' })),
      { at: G.liftoff, type: 'liftoff', by: 'hero' },
      { at: G.fly[0], type: 'skyward', by: 'hero' },
      { at: G.handover, type: 'handover', on: 'rival' },
    ],
  });
}

export const FIGHTS = Object.freeze([FIREBALL, WHIRLWIND, WHITE_FLAG]);

// the ways the White Flag's rival can run for it, longest first (a stop on the round takes the first that clears)
export const FLAG_STANDS = 1 / 3;
export const FLEE_ROUTES = Object.freeze([[12.5, 1], [10, 4], [10, -3], [5, -8], [2, -9], [3, 9], [6, 8]]);

/**
 * The fights the round can stage, by name: each gives the versions of itself to try at a stop, in order of
 * preference (random: this round's dice, for what varies from round to round). A new fight joins by adding a line.
 */
export const FIGHT_POOL = Object.freeze({
  // (as often as not he goes down after his rival)
  fireball: (random = Math.random) => [makeFireball({ ending: random() < 0.5 ? 'falls' : 'stops' })],
  // (opening a visit, the wind he owes takes his rival clean away; after that, one of the ways he can fall: pickFall)
  whirlwind: (random = Math.random, { opening = false } = {}) => [makeWhirlwind({ turns: 3 + Math.floor(random() * 3), fall: opening ? 'blown' : null })],
  // (what he looks at before he runs, by the round's dice; and one time in three he does not run at all)
  whiteFlag: (random = Math.random) => {
    const look = random() < 0.5 ? 'flag' : 'down';
    const runs = FLEE_ROUTES.map((flee) => makeWhiteFlag({ flee, look }));
    return random() < FLAG_STANDS ? [makeFlagBearer(), ...runs] : runs;
  },
  // the two halves of Sky-Bait: the payoff is only ever staged because its setup was seen (tourSchedule lineupFor)
  skyBait: () => [makeSkyBait()],
  skyBaitPayoff: () => [makeSkyBaitPayoff()],
  // the round changing hands (TourDirector: the rival who stares after him makes the round from then on)
  galeLiftoff: () => [makeGaleLiftoff()],
  // (a round's dice choose each of its variations)
  slush: (random = Math.random) => {
    const pick = (options) => options[Math.min(options.length - 1, Math.floor(random() * options.length))];
    return [makeSlush(Object.fromEntries(Object.entries(SLUSH_VARIANTS).map(([name, options]) => [name, pick(options)])))];
  },
});
