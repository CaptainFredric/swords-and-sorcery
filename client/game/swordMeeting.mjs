// A blow met by a guard, sword on sword. The one struck at brings his blade square across the way the cut is coming,
// out in front of him, and the cut's own arm is brought to that same point: the two touch where they are seen to.
// Looks only: who guards what, and when a blow lands, are the server's (shared/sim/combat.mjs). Pure (no three.js).
// The menu's round (menu/tour/tourBlocks.mjs) and the knights of a match (RemotePlayers.mjs) both use it.
//
// Poses are in a knight's own space, in metres: x to his right, y up, he faces -z.

import { CHIVALRY_CHAIN, SPIN, SWORD_STRIKE_TIMES, strikeKind } from '../../shared/src/combat.mjs';

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const smooth = (from, to, t) => { const q = clamp((t - from) / (to - from), 0, 1); return q * q * (3 - 2 * q); };
const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((value) => value / n); };
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const turned = ([x, y, z], yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x * c + z * s, y, z * c - x * s]; };
const around = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Each cut at the moment it is met: how long into its clip on the menu's round (`meets`), the hand and the blade
// there, and how far along the blade it is caught (m from the grip). `guard`: how the blade that meets it lies, for the
// one behind it: across him from his right for the forehand, upright for the backhand, overhead for the chop; `hold`
// is how far along his own blade he catches it. `mine`: the way the cut's blade lies on my own guard, seen from inside
// the helm: across mine, which slants up to the left.
export const STROKES = Object.freeze({
  Slash_1: Object.freeze({ meets: 0.38, wrist: [0.38, 1.37, -0.8], aim: [0.2, 0.36, -0.91], roll: [0.92, 0.16, 0.3], along: 0.56, guard: [-0.9, -0.2, -0.1], guardRoll: [-0.1, 0.5, 0.85], hold: 0.55, mine: [-0.62, 0.42, -0.66] }),
  Slash_2: Object.freeze({ meets: 0.26, wrist: [0.365, 1.415, -0.725], aim: [-0.23, 0.385, -0.893], roll: [0.923, -0.206, -0.32], along: 0.55, guard: [-0.32, 0.93, -0.08], guardRoll: [1, 0.3, 0], hold: 0.4, mine: [-0.6, 0.3, -0.74] }),
  Slash_3: Object.freeze({ meets: 0.36, wrist: [0.13, 1.635, -0.965], aim: [-0.07, 0.53, -0.845], roll: [0.82, -0.42, -0.38], along: 0.55, guard: [-0.98, 0.14, -0.08], guardRoll: [0, -0.6, 0.8], hold: 0.45, heavy: true, mine: [-0.28, 0.7, -0.66] }),
});
// by the cut (shared/src/combat.mjs strikeKind); Spells & Chivalry's all come from the left, or straight in
const BY_KIND = [STROKES.Slash_1, STROKES.Slash_2, STROKES.Slash_3];
export const strokeOf = (kind) => BY_KIND[kind] ?? STROKES.Slash_2;

// the grip from the wrist: this far up the blade's own line, and this far to the side of it (the hand's `roll`)
const GRIP = 0.077;
const ASIDE = -0.032;

// the hand that holds a blade lying along `aim` with `point` this far up it
function handAt(point, aim, roll, along) {
  const line = unit(aim);
  // (its roll square to it, as the hand will hold it)
  const skew = dot(roll, line);
  const lie = unit(roll.map((value, i) => value - line[i] * skew));
  return { wrist: point.map((value, i) => value - line[i] * (GRIP + along) - lie[i] * ASIDE), aim: line, roll: lie };
}
/** The point of a stroke's own blade that is caught (attacker's space). */
function caught(stroke) {
  const line = unit(stroke.aim), lie = unit(stroke.roll);
  return stroke.wrist.map((value, i) => value + line[i] * (GRIP + stroke.along) + lie[i] * ASIDE);
}
/** The guard with its blade through `point` (the defender's space), turned by `turn` toward a blow from the side. */
export function guardAt(stroke, point, turn = 0) {
  return handAt(point, turned(stroke.guard, turn), turned(stroke.guardRoll, turn), stroke.hold);
}
/** Where the guard must be to meet `stroke` from `gap` metres off, straight ahead: an arm target for the one struck at. */
export function guardFor(stroke, gap) {
  const met = caught(stroke);
  return guardAt(stroke, [-met[0], met[1], -gap - met[2]]);
}

// The strokes are measured this far apart. Nearer or farther, the arm and the place on the blade take up what they can.
const MEASURED = 1.9;
// where a guard may meet a blow, in front of the one behind it: never in his face, never past his arm
const BEFORE_HIM = Object.freeze({ x: [-0.48, 0.48], y: [1.05, 1.8], z: [-0.8, -0.44] });

// his sword arm's shoulder, and how far from it his wrist goes
const SHOULDER = Object.freeze([0.22, 1.42, 0]);
const ARM = 0.66;

/**
 * Two knights' swords meeting. `from`, `to`: { x, y, z, yaw } of the one cutting and the one behind the guard. `eye`:
 * the cut is my own, seen from inside the helm: it comes along my aim ({ height, pitch }) and my arms are left alone.
 * `onto`: the guard is my own, seen from inside the helm, and its blade is there already: this point of my space.
 * { point: [x, y, z] in the world, guard, cut } (arm targets, each in its own knight's space; cut null for my own).
 */
export function swordsMeet(stroke, from, to, { eye = null, onto = null } = {}) {
  const gap = Math.hypot(to.x - from.x, to.z - from.z);
  let along = stroke.along, met;
  if (eye) {
    const out = Math.max(0.5, gap - 0.6);
    met = [0, eye.height + Math.tan(clamp(eye.pitch ?? 0, -1, 1)) * out, -out];
  } else {
    const more = gap - MEASURED, line = unit(stroke.aim);
    // (the chop's arm is nearly at its length already, and a knight on the move has less of it: caught farther up)
    const back = stroke.heavy ? 0.12 : 0;
    along = clamp(along + back + more * 0.5, along - 0.15, 0.88);
    met = caught({ ...stroke, along }).map((value, i) => value + (i === 2 ? back - clamp(more * 0.5, -0.2, 1.02 + stroke.wrist[2] + back) : 0));
    // (the farther along his blade, the higher it would be caught: his point comes down to it instead)
    met[1] -= line[1] * (along - stroke.along);
  }
  const world = (p, k) => { const v = turned(p, k.yaw); return [k.x + v[0], k.y + v[1], k.z + v[2]]; };
  const own = (p, k) => turned([p[0] - k.x, p[1] - k.y, p[2] - k.z], -k.yaw);
  const wanted = own(world(met, from), to);
  const held = onto ?? ['x', 'y', 'z'].map((axis, i) => clamp(wanted[i], ...BEFORE_HIM[axis]));
  const point = world(held, to);
  const moved = Math.hypot(...held.map((value, i) => value - wanted[i]));
  // (a blow from his side is met a little toward it)
  const turn = clamp(around(from.yaw - to.yaw - Math.PI) * 0.6, -0.5, 0.5);
  let guard = guardAt(stroke, held, turn);
  // (out on his sword side, he catches it nearer the hilt rather than reach past his arm)
  for (let hold = stroke.hold - 0.06; hold > 0.1 && Math.hypot(...guard.wrist.map((value, i) => value - SHOULDER[i])) > ARM; hold -= 0.06) guard = guardAt({ ...stroke, hold }, held, turn);
  return { point, guard, cut: eye || moved > (onto ? 0.9 : 0.6) ? null : onto ? handAt(own(point, from), stroke.mine, stroke.roll, 0.72) : handAt(own(point, from), stroke.aim, stroke.roll, along) };
}

/** Where my own guard's blade is as I see it from inside the helm: ahead of my eyes and a hair left, wherever I look. */
export function myBladeAt({ height, pitch = 0 }) {
  const look = clamp(pitch, -0.7, 0.7);
  return [-0.05, height + Math.sin(look) * 0.8 - 0.06, -Math.cos(look) * 0.8];
}

// ------------------------------------------------------------------------------------------------ when, in a match
/** Seconds: the guard comes across before the blow, stays on it, and goes back; the cut's arm is brought to it and let go. */
export const MEETING = Object.freeze({ raise: 0.26, set: 0.03, hold: 0.14, lower: 0.3, bring: 0.09, stay: 0.06, giveWay: 0.12, reach: 3.1, cone: 115 * Math.PI / 360, aim: 0.7 });

/** How much of the guard's arm, and of the cut's, is given to the meeting, `since` seconds from the contact. */
export const guardShare = (since) => smooth(-MEETING.raise, -MEETING.set, since) * (1 - smooth(MEETING.hold, MEETING.hold + MEETING.lower, since));
export const cutShare = (since) => smooth(-MEETING.bring, -0.005, since) * (1 - smooth(MEETING.stay, MEETING.stay + MEETING.giveWay, since));

/** The committed cut of a knight's chain whose contact is nearest `now` within the meeting: { at, kind, strike } or null. */
export function cutDue(player, now) {
  if (!player?.alive || !Number.isFinite(player.attackStartedAt)) return null;
  const strikes = player.attackActive ? player.attackCommitted ?? 1 : player.attackLanded ?? 0;
  const pace = player.attackPace ?? 1;
  let due = null;
  for (let strike = 0; strike < Math.min(strikes, SWORD_STRIKE_TIMES.length); strike += 1) {
    const at = player.attackStartedAt + pace * SWORD_STRIKE_TIMES[strike];
    if (now < at - MEETING.raise || now > at + MEETING.hold + MEETING.lower) continue;
    if (due && now < at - MEETING.raise * 0.9) continue;
    due = { at, strike, kind: player.attackSlam ? 2 : strikeKind(player.attackVariant ?? 0, strike) };
  }
  return due;
}
/** Whether a cut keeps its own arm (Spells & Chivalry's turn the whole knight: only the guard comes to those). */
export const armIsItsOwn = (player, kind) => player?.attackVariant === CHIVALRY_CHAIN || kind >= 3 || kind === SPIN;

/** Whether a cut from `from` along his aim is one that `to`, facing as he does, would take on his guard. */
export function comesAtGuard(from, to) {
  const x = to.x - from.x, z = to.z - from.z, distance = Math.hypot(x, z);
  if (distance > MEETING.reach || distance < 0.3 || Math.abs(to.y - from.y) > 1.2) return false;
  const toward = Math.atan2(-x, -z);
  // (closer in, a knight beside the aim is still in the way of the blade)
  return Math.abs(around(from.yaw - toward)) < MEETING.aim && Math.abs(around(to.yaw - toward - Math.PI)) < MEETING.cone;
}
