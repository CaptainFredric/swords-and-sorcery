// The knight's forearm has no twist bone: a hand's roll about the forearm (pronation, supination) lands on the wrist,
// and the skin there takes it. The supplied clips roll the sword hand 53 degrees from the bind pose in Idle, 70 in the
// Guard and 96 in the heavy cut, and a cast rolls the spell hand 118; Spells & Chivalry's guard twists the forearm 112
// against the elbow the other way. The skin was weighted in the bind pose, so at those joints it wrings like a cloth:
// the bracer narrowed and drawn out, the wrist and the elbow collapsed into shards. A real arm rolls along the forearm,
// the radius crossing the ulna.
//
// So after the pose, the arm's whole roll from the elbow to the hand (the forearm's own about its line, and the hand's
// about the same line, each from its bind turn) is shared evenly between the two joints: the forearm takes what moves
// the hand's half onto it, and the hand is turned back by exactly as much. Where the hand, the grip and the sword are
// does not change. The elbow's cop then follows the forearm, its twist included (#followPauldrons). Shared evenly, a
// second pass in the same frame finds the joints even and changes nothing. The first-person arms do their own in their
// solver (swordArmIK alignForearmTwist).
//
// Plain quaternions ([x, y, z, w]) so it is tested without three.js.

// the hand's share of the arm's roll (the elbow keeps the rest)
export const WRIST_SHARE = 0.5;
export const WRIST_TWIST_ARMS = Object.freeze([
  Object.freeze({ forearm: 'forearmR', hand: 'handR' }),
  Object.freeze({ forearm: 'forearmL', hand: 'handL' }),
]);

const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

// a turn's roll about the unit axis `a` (the twist of its swing-twist split), signed
function rollAbout(q, a) {
  return wrap(2 * Math.atan2(q[0] * a[0] + q[1] * a[1] + q[2] * a[2], q[3]));
}

/**
 * How far (rad) a hand turned `local` from its bind turn `rest` has rolled about the forearm; `axis`: the forearm's
 * line in the forearm's own frame (the hand's offset from it). Measured in the forearm's frame (hand * rest^-1).
 */
export function wristRoll(local, rest, axis) {
  return rollAbout(mul(local, inv(rest)), norm(axis));
}

/** How far (rad) a forearm turned `local` from its bind turn `rest` has rolled about its own line (rest^-1 * forearm). */
export function forearmRoll(local, rest, axis) {
  return rollAbout(mul(inv(rest), local), norm(axis));
}

/** A turn of `angle` about the unit `axis`. */
export function axisTurn(axis, angle) {
  const a = norm(axis), s = Math.sin(angle / 2);
  return [a[0] * s, a[1] * s, a[2] * s, Math.cos(angle / 2)];
}

// how far past the least a turn kept from the frame before may run before the least is taken instead (radians)
export const WRIST_HOLD = (20 * Math.PI) / 180;
// how fast the share may change its turn (radians a second): a flourish that rolls the hand on past half a turn must
// move the share to the other half turn some time, and at this rate the forearm rolls round over a tenth of a second
// with the flourish, rather than in a frame
export const WRIST_RATE = (1800 * Math.PI) / 180;

/**
 * The forearm's and the hand's local turns with the arm's roll shared: the hand keeps `share` of the whole (the
 * forearm's roll and the hand's together), the forearm takes the rest. forearm' = forearm * T, hand' = T^-1 * hand, so
 * forearm' * hand' = forearm * hand (the hand, the grip and the sword stay exactly where they were).
 *
 * Each joint's roll is read within a half turn either way, so it is known only to a whole turn, and the turn T that
 * shares them only to a half turn (a share of a half): T and T + 180 degrees both leave the joints even. Of those the
 * one that moves the clip's own pose least is taken, and (given `previous`, the turn taken the frame before) the one
 * nearest that while it stays within WRIST_HOLD of the least. Read as it came (the principal readings summed), T
 * jumped by half a turn whenever either joint's reading passed 180 degrees: the forearm spun round in one frame while
 * the hand stayed put, in the Riposte's parry, the Whirl's stop, the Mordhau's finish, the Armor Shatter's fall and the
 * slams' recoveries (frame probe, 2026-11-30). Within a quarter turn of the bind (the heavy cut's 117 + 83, the cast's
 * 118, Chivalry's 112 against -58) it is the same turn as before. Where the hand rolls on past it (a flourish), the
 * share moves to the other half turn no faster than `maxStep` a call (WRIST_RATE).
 */
export function spreadWristRoll({ forearm, hand, forearmRest, handRest, axis }, share = WRIST_SHARE, previous = null, maxStep = Infinity) {
  const ofHand = wristRoll(hand, handRest, axis), ofForearm = forearmRoll(forearm, forearmRest, axis);
  // (the turns each joint's whole-turn ambiguity allows, each within a half turn: a + b = 0 is the readings as they are)
  const turns = [];
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
    turns.push(wrap(ofHand + 2 * Math.PI * b - (ofForearm + ofHand + 2 * Math.PI * (a + b)) * share));
  }
  const least = turns.reduce((best, t) => (Math.abs(t) < Math.abs(best) - 1e-9 ? t : best), Infinity);
  let roll = least;
  if (Number.isFinite(previous)) {
    const kept = turns.reduce((best, t) => (Math.abs(wrap(t - previous)) < Math.abs(wrap(best - previous)) ? t : best), least);
    if (Math.abs(kept) <= Math.abs(least) + WRIST_HOLD) roll = kept;
    // (and no faster than `maxStep` from the turn before)
    const change = wrap(roll - previous);
    if (Math.abs(change) > maxStep) roll = wrap(previous + Math.sign(change) * maxStep);
  }
  if (Math.abs(roll) < 1e-5) return { forearm, hand, roll: 0 };
  const turn = axisTurn(axis, roll);
  return { forearm: mul(forearm, turn), hand: mul(inv(turn), hand), roll };
}
