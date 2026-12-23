// Blister Ballet (the ultimate whose id is 'vortex'): the spinning sword takes the element of the spell in hand as it is
// begun. Fire is the first of them (shared/src/ultimates.mjs). Here is what the other two do differently.
//
//   Frost: the same dance in ice. Each ball strikes a little lighter than the fire's, and slows; a cut chills instead
//          of scorching.
//   Gale:  no missiles at all. A wind turns about the knight and goes where he goes:
//            nothing held: wide. It slows and Blusters whoever stands in it, wears at them, and drags at what is shot in;
//            Guard: drawn in close and fast. Shots are thrown back out of it, and with Jump held too it bears him up;
//            attack: all of it let go at once, off the blade, as one great tornado the way he faces. What is left of the
//                    ultimate is what it is made of: loosed at once it is huge, at the very end it is modest.
// Pure rules and measures; shared/sim/balletGale.mjs runs them. Current tuning (provisional).

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

export const BALLET = Object.freeze({
  frost: Object.freeze({
    shots: Object.freeze({ balanced: 'sleet', blade: 'frostMote', fire: 'hailstone' }),
    chill: Object.freeze({ slow: 0.38, seconds: 1.6 }), // left by a cut
  }),
  gale: Object.freeze({
    radius: 4.6, tight: 2.5, height: 3.2,          // metres about the knight: at ease, and drawn in by Guard
    damagePerSec: 7, tightDamagePerSec: 10, tickSec: 0.25, edge: 0.45, // (this share of it at the rim)
    pace: 0.66, guardedPace: 0.85, holdSec: 0.15,  // how fast an enemy in it can move
    bluster: Object.freeze({ severity: 0.75, seconds: 1.2 }),
    shots: 0.45,                                   // the speed of an enemy's shot inside it
    repel: Object.freeze({ reach: 1.7, push: 95, gone: 0.85 }), // Guard: from this many times its radius out they are pushed; inside this share of it they are blown apart
    lift: Object.freeze({ speed: 4.6, accel: 38, seconds: 1.7, back: 1.4 }), // Guard and Jump; earned back on the ground
    contactShove: 2.4,
  }),
  // the tornado, from the least it can be to the most
  tornado: Object.freeze({
    radius: Object.freeze([1.5, 3.2]), height: Object.freeze([4.4, 9.5]), speed: Object.freeze([9, 12]), reach: Object.freeze([13, 36]),
    damagePerSec: Object.freeze([10, 19]), tickSec: 0.25,
    burst: Object.freeze({ radius: Object.freeze([2.6, 5.4]), damage: Object.freeze([12, 27]), shove: Object.freeze([6, 11]), lift: Object.freeze([3.5, 7]), edge: 0.45 }),
    picksUp: 0.3, holdSec: 1.5, reelSec: 0.2, turn: 5.2, climb: 0.42,   // power from which it lifts a knight; for how long, how fast round, how high (of its height)
    push: 9,                                       // (one it does not lift, and one behind a guard, is only pushed)
    guardCostPerSec: 34,
    machine: Object.freeze({ damage: 1.6, accel: 15 }),
    douses: 0.5,                                   // power from which it puts fires out along its way
    wall: 0.45,
  }),
});

/** The element a Ballet takes from the spell in hand. */
export function balletElement(spellId) {
  return spellId === 'frostfire' ? 'frost' : spellId === 'gale' ? 'gale' : 'fire';
}

/** The missile a Ballet throws each turn, given the fire's own (`fallback`), or null: Gale has none. */
export function balletShot(element, kind, fallback) {
  if (element === 'gale') return null;
  return element === 'frost' ? BALLET.frost.shots[kind] : fallback;
}

/** The wind about a knight at an emphasis (1: Guard, drawn in; 0 or less: at ease): { radius, tight (0..1), damagePerSec, shots }. */
export function balletWind(emphasis = 0, rules = BALLET.gale) {
  const tight = clamp01(emphasis);
  return { tight, radius: mix(rules.radius, rules.tight, tight), damagePerSec: mix(rules.damagePerSec, rules.tightDamagePerSec, tight), shots: rules.shots };
}

/** Whether Guard and Jump are bearing him up now: only while there is lift left in it. */
export function balletLift(state, input, rules = BALLET.gale.lift) {
  return state?.element === 'gale' && Boolean(input?.guard && input?.jump) && !input?.attack && (state.liftLeft ?? rules.seconds) > 0
    ? { speed: rules.speed, accel: rules.accel } : null;
}

/** The tornado a Ballet with `share` (0..1) of itself left lets go. */
export function balletTornado(share, rules = BALLET.tornado) {
  const p = clamp01(share), at = ([least, most]) => mix(least, most, p);
  return { power: p, radius: at(rules.radius), height: at(rules.height), speed: at(rules.speed), reach: at(rules.reach), damagePerSec: at(rules.damagePerSec),
    burst: { radius: at(rules.burst.radius), damage: at(rules.burst.damage), shove: at(rules.burst.shove), lift: at(rules.burst.lift) } };
}

/** Where a knight it has picked up is: round and round its middle, and climbing. age: since it took them. */
export function tornadoSeat(storm, seat, age, rules = BALLET.tornado) {
  const a = seat.angle + rules.turn * age, out = storm.radius * 0.5, climb = 1 - (1 - clamp01(age / rules.holdSec)) ** 2;
  return { x: storm.position.x + Math.sin(a) * out, y: storm.position.y + mix(seat.from, storm.height * rules.climb, climb), z: storm.position.z + Math.cos(a) * out };
}

/** Whether a point is in a standing column of wind (a little wider toward the top, as it is drawn). */
export function inColumn(at, base, radius, height) {
  const up = at.y - base.y;
  return up > -0.6 && up < height && Math.hypot(at.x - base.x, at.z - base.z) <= radius * (0.8 + 0.4 * clamp01(up / height));
}
