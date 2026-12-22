// What the knight's body does in the air: the flip a dash is thrown as, and the drift of his legs under a cut made off
// the ground. All of it is drawing: where he is, how fast he goes and what can be hit of him are the host's, untouched.
import { MOVEMENT } from '../../shared/src/movement.mjs';
import { flipTurn } from './spellbladeEmotes.mjs';

const DEG = Math.PI / 180;
/** A flip: how long it is drawn (it runs on past the dash, landing in his stride), how high, and what he turns about. */
export const FLIP = Object.freeze({ seconds: 0.5, lift: 0.5, pivot: 0.98 });

/** The way of a dash in his own frame: { ahead, right } (unit), from its world direction and where he faces. */
export function dashWay(dir, yaw) {
  if (!dir) return { ahead: 1, right: 0 };
  const ahead = -dir.x * Math.sin(yaw) - dir.z * Math.cos(yaw), right = dir.x * Math.cos(yaw) - dir.z * Math.sin(yaw);
  const n = Math.hypot(ahead, right);
  return n > 1e-6 ? { ahead: ahead / n, right: right / n } : { ahead: 1, right: 0 };
}
/** What he turns about to go over that way head first: forward a front flip, back a back flip, aside over his side. */
export const flipAxis = ({ ahead, right }) => [-ahead, 0, -right];

/**
 * The flip under way for a knight, begun by a dash (pb.dashFlip), or null: { age, axis }. `last`: the one before, kept
 * by the caller, so that one flip is one dash (a ram that stops the dash short does not begin another).
 */
export function flipBegun(pb, serverNow, yaw, last = null) {
  if (!pb?.dashFlip || !((pb.dashUntil ?? -Infinity) > serverNow)) return last;
  const at = pb.dashUntil - MOVEMENT.dashDuration;
  if (last && at - last.at < MOVEMENT.dashDuration + 0.2) return last;
  return { at, axis: flipAxis(dashWay(pb.dashDir, yaw)) };
}
/** A flip's body at `age`: { y, turn, tuck, axis }, or null when it is over. */
export function flipBody(flip, serverNow, grounded = true) {
  const u = flip ? (serverNow - flip.at) / FLIP.seconds : -1;
  if (!(u >= 0 && u < 1)) return null;
  // (off the ground already, he needs less room under him)
  return { y: FLIP.lift * (grounded ? 1 : 0.4) * 4 * u * (1 - u), turn: 2 * Math.PI * flipTurn(u), tuck: Math.sin(Math.PI * u) ** 0.7, axis: flip.axis };
}

/**
 * The legs under a cut made in the air: apart, one drawn forward and the other trailing, as a body does that is
 * turning its shoulders with nothing to stand on. k: how much (0..1); lead: which leg is forward (-1 his left .. 1 his
 * right), eased by the caller from one cut to the next; loose (0..1): this cut's own share of it.
 */
export function airLegs(k, lead = 1, loose = 0.5) {
  if (!(k > 1e-3)) return [];
  const turns = [];
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    const fore = s * lead;                      // (1: this leg is the one in front)
    turns.push({ bone: `thigh.${side}`, axis: [0, 0, 1], angle: s * (9 + 5 * loose) * DEG * k },
      { bone: `thigh.${side}`, axis: [1, 0, 0], angle: (3 + fore * (17 + 9 * loose)) * DEG * k },
      { bone: `shin.${side}`, axis: [1, 0, 0], angle: -(18 - fore * 9 + 8 * loose) * DEG * k });
  }
  turns.push({ bone: 'pelvis', axis: [0, 1, 0], angle: lead * 6 * DEG * k }, { bone: 'spine', axis: [0, 1, 0], angle: -lead * 6 * DEG * k });
  return turns;
}

/**
 * A plain dash that is not straight ahead: he throws himself that way instead of running on the spot. His weight goes
 * over toward it, and going back his heels lead, his eyes still on whoever he is leaving. k: how much of it (0..1).
 */
export function dashLean(way, k) {
  const off = Math.max(0, 1 - Math.max(0, way.ahead) * 1.2) * k;
  if (!(off > 1e-3)) return null;
  const back = Math.max(0, -way.ahead) * off;
  return { lean: 0.38 * off, axis: flipAxis(way), back, turns: [
    { bone: 'thigh.L', axis: [1, 0, 0], angle: 44 * DEG * back }, { bone: 'shin.L', axis: [1, 0, 0], angle: -20 * DEG * back },
    { bone: 'thigh.R', axis: [1, 0, 0], angle: 22 * DEG * back }, { bone: 'shin.R', axis: [1, 0, 0], angle: -46 * DEG * back },
    { bone: 'spine', axis: [1, 0, 0], angle: -8 * DEG * back }, { bone: 'head', axis: [1, 0, 0], angle: -14 * DEG * back },
    { bone: 'spine', axis: [0, 0, 1], angle: 9 * DEG * way.right * off }, { bone: 'head', axis: [0, 0, 1], angle: 8 * DEG * way.right * off },
  ] };
}
