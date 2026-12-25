// Blister Ballet (the ultimate whose id is 'vortex'): the spinning sword takes the element of the spell in hand as it is
// begun. Fire is the first of them (shared/src/ultimates.mjs). Here is what the other two do differently.
//
//   Frost: the same dance in ice. Each ball strikes a little lighter than the fire's. The cold gathers on whoever keeps being
//          hit, by each ball's size, and thaws in between (moreCold, shared/src/spells.mjs); a cut adds to it too, and
//          never scorches.
//   Gale:  no missiles at all. A wind turns about the knight and goes where he goes:
//            nothing held: wide. It draws whoever stands in it toward the blade, slows and Blusters them, wears at them,
//                   and drags at what is shot in. A guard keeps out most of the harm, for stamina, and none of the pull;
//            Guard: drawn in close and fast, and it strikes the faster for it. Shots are thrown back out of it, and with Jump held too it bears him up for
//                   as long as it lasts. It winds up as it is held: let go, it springs open and throws them all back;
//            attack: all of it let go at once, off the blade, as one great tornado the way he faces. The wind gathers as
//                    he dances: loosed at once it is a middling one, and it grows to its greatest over the first two
//                    seconds. From then on what is left of the ultimate is what it is made of, down to a modest one at the
//                    very end. It sets out small and grows with every metre it goes, takes up whoever it meets, and bursts where it ends. Let
//                    go in the air, it reaches from the ground to him and over, and is the thinner for it. No guard
//                    stands against it: the answer to it is not to be there. Taken up, Guard held spends stamina to be
//                    hurt less, and Jump held spends it to be out sooner; only hardened Steel keeps its feet.
// Pure rules and measures; shared/sim/balletGale.mjs runs them. Current tuning (provisional).

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

export const BALLET = Object.freeze({
  frost: Object.freeze({
    shots: Object.freeze({ balanced: 'sleet', blade: 'frostMote', fire: 'hailstone' }),
    cut: 'sleet', // a cut leaves the cold of this ball, landed square
  }),
  gale: Object.freeze({
    radius: 5.8, tight: 2.5, height: 3.2,          // metres about the knight: at ease, and drawn in by Guard
    damagePerSec: 11, tightDamagePerSec: 14, tickSec: 0.25, tightTickSec: 0.14, edge: 0.55, // (this share of it at the rim)
    linger: Object.freeze({ seconds: 3, damage: 1.7, bluster: 1.6, forgets: 1.5 }), // the longer he stays in it: up to this many times as much
    pace: 0.66, guardedPace: 0.85, holdSec: 0.15,  // how fast an enemy in it can move
    bluster: Object.freeze({ severity: 0.62, seconds: 1.4 }),
    shots: 0.45,                                   // the speed of an enemy's shot inside it
    repel: Object.freeze({ reach: 1.7, push: 95, gone: 0.85 }), // Guard: from this many times its radius out they are pushed; inside this share of it they are blown apart
    lift: Object.freeze({ speed: 4.6, accel: 38 }), // Guard and Jump
    contactShove: 2.4,
    draws: Object.freeze({ accel: 24, most: 1.9, eye: 3.4 }), // wide: they are drawn in toward him, to at most this pace, and left just out of the blade's reach: the last step is his
    guarded: Object.freeze({ damage: 0.3, costPerSec: 9 }),   // what of its harm gets past a guard, and what it costs the guard
    // Guard let go: what was wound up in it (from `least` to all of it, over `windSec`) is thrown outward at once
    spring: Object.freeze({ windSec: 1.3, least: 0.3, reach: Object.freeze([3.6, 5.6]), damage: Object.freeze([6, 16]), shove: Object.freeze([5, 11]), lift: Object.freeze([1.5, 4]), guarded: 0.4 }),
  }),
  // the tornado, from the least it can be to the most
  tornado: Object.freeze({
    gathers: Object.freeze({ from: 0.45, over: 2 }), // its power loosed at once, and the seconds of dancing to all of it
    radius: Object.freeze([1.5, 3.2]), height: Object.freeze([4.4, 9.5]), speed: Object.freeze([9, 12]), reach: Object.freeze([13, 36]),
    damagePerSec: Object.freeze([11, 18]), tickSec: 0.25,
    grows: Object.freeze({ from: 0.66, to: 1.4, over: 36 }),   // its size as it sets out, and after this many metres
    linger: Object.freeze({ seconds: 2, damage: 1.4 }),       // the longer it has hold of a knight, up to this many times as much
    aloft: Object.freeze({ most: 30, thins: 0.4, over: 16 }),  // let go in the air: how far down it reaches, and how much of its width that costs
    draws: Object.freeze({ reach: 1.9, accel: 34, most: 7.5 }), // its windbox: from this many radii out they are dragged in, to at most this pace
    bluster: Object.freeze({ severity: 1, seconds: 2.2 }),
    guarded: Object.freeze({ damage: 0.5, costPerSec: 30 }),   // Guard held in its grip: what of it still hurts, and the stamina that costs
    struggle: Object.freeze({ costPerSec: 42, needs: Object.freeze([16, 44]), out: 8, up: 4.5 }), // Jump held in its grip: stamina spent, and how much of it frees him
    burst: Object.freeze({ radius: Object.freeze([2.6, 5.4]), damage: Object.freeze([12, 27]), shove: Object.freeze([6, 11]), lift: Object.freeze([3.5, 7]), edge: 0.45 }),
    holdSec: Object.freeze([1.3, 2.5]), reelSec: 0.2, turn: 6.4, climb: 0.5, climbsMost: 7,   // how long it keeps a knight up (the bigger it is, the longer); how fast round, how high (of its height, and in metres)
    push: 9,                                       // (one in hardened Steel, and one it has done with, is only pushed)
    machine: Object.freeze({ damage: 1.6, accel: 15 }),
    douses: 0.5,                                   // power from which it puts fires out along its way
    wall: 0.45,
  }),
});

/** What a Ballet may be danced in: the element of the spell in hand, or fire whatever that is (an Armory choice). */
export const BALLET_CHOICES = Object.freeze(['spell', 'fire']);
export const normalizeBallet = (choice) => (choice === 'fire' ? 'fire' : 'spell');

/** The element a Ballet takes from the spell in hand, unless its dancer keeps to fire. */
export function balletElement(spellId, choice = 'spell') {
  if (choice === 'fire') return 'fire';
  return spellId === 'frostfire' ? 'frost' : spellId === 'gale' ? 'gale' : 'fire';
}

/** The missile a Ballet throws each turn, given the fire's own (`fallback`), or null: Gale has none. */
export function balletShot(element, kind, fallback) {
  if (element === 'gale') return null;
  return element === 'frost' ? BALLET.frost.shots[kind] : fallback;
}

/** The wind about a knight at an emphasis (1: Guard, drawn in; 0 or less: at ease): { radius, tight (0..1), damagePerSec, tickSec, shots }. */
export function balletWind(emphasis = 0, rules = BALLET.gale) {
  const tight = clamp01(emphasis);
  return { tight, radius: mix(rules.radius, rules.tight, tight), damagePerSec: mix(rules.damagePerSec, rules.tightDamagePerSec, tight), tickSec: mix(rules.tickSec, rules.tightTickSec, tight), shots: rules.shots };
}

/** Whether Guard and Jump are bearing him up now. */
export function balletLift(state, input, rules = BALLET.gale.lift) {
  return state?.element === 'gale' && Boolean(input?.guard && input?.jump) && !input?.attack
    ? { speed: rules.speed, accel: rules.accel } : null;
}

/** The wind let go of having been wound up by Guard for `wound` seconds, or null if there was too little of it. */
export function balletSpring(wound = 0, rules = BALLET.gale.spring) {
  const p = clamp01(wound / rules.windSec), at = ([least, most]) => mix(least, most, p);
  return p < rules.least ? null : { power: p, reach: at(rules.reach), damage: at(rules.damage), shove: at(rules.shove), lift: at(rules.lift) };
}

/** How long a tornado of this radius keeps hold of a knight. */
export function tornadoHold(radius, rules = BALLET.tornado) {
  return mix(rules.holdSec[0], rules.holdSec[1], clamp01((radius - 1) / 2.4));
}

/** How much of a tornado there is to let go of, `danced` seconds into a wind Ballet of `active`: it gathers, and then it goes. */
export function tornadoPower(danced, active, rules = BALLET.tornado.gathers) {
  const t = Math.max(0, danced);
  return t < rules.over ? mix(rules.from, 1, t / rules.over) : clamp01((active - t) / (active - rules.over));
}

/** The tornado a Ballet of this power (0..1: tornadoPower) lets go. */
export function balletTornado(share, rules = BALLET.tornado) {
  const p = clamp01(share), at = ([least, most]) => mix(least, most, p);
  return { power: p, radius: at(rules.radius), height: at(rules.height), speed: at(rules.speed), reach: at(rules.reach), damagePerSec: at(rules.damagePerSec),
    burst: { radius: at(rules.burst.radius), damage: at(rules.burst.damage), shove: at(rules.burst.shove), lift: at(rules.burst.lift) } };
}

/** The size it is now, having gone `travelled` metres (it sets out small, and grows): { radius, height, burst }. */
export function tornadoSize(storm, travelled = 0, rules = BALLET.tornado) {
  const g = rules.grows, scale = mix(g.from, g.to, clamp01(travelled / g.over)) * (storm.thin ?? 1), made = balletTornado(storm.power, rules);
  return { radius: made.radius * scale, height: made.height * mix(0.8, 1.2, clamp01(travelled / g.over)) + (storm.aloft ?? 0),
    burst: { ...made.burst, radius: made.burst.radius * scale / (storm.thin ?? 1), damage: made.burst.damage * mix(0.8, 1.2, clamp01(travelled / g.over)) } };
}

/** Let go `up` metres over the ground: how much taller it is for it, and how much of its width it keeps. */
export function tornadoAloft(up, rules = BALLET.tornado.aloft) {
  const aloft = Math.max(0, Math.min(rules.most, up < 0.6 ? 0 : up));
  return { aloft, thin: 1 - rules.thins * clamp01(aloft / rules.over) };
}

/** How many times as much it does to someone who has been in it `seconds`. */
export function lingering(seconds, rules, key = 'damage') {
  return mix(1, rules[key], clamp01(seconds / rules.seconds));
}

/** Where a knight it has picked up is: round and round its middle, and climbing. age: since it took them. */
export function tornadoSeat(storm, seat, age, rules = BALLET.tornado) {
  const a = seat.angle + rules.turn * age, out = storm.radius * 0.5, climb = 1 - (1 - clamp01(age / (seat.holds ?? rules.holdSec[1]))) ** 2;
  return { x: storm.position.x + Math.sin(a) * out, y: storm.position.y + mix(seat.from, Math.max(seat.from, Math.min(rules.climbsMost, storm.height * rules.climb)), climb), z: storm.position.z + Math.cos(a) * out };
}

/** Whether a point is in a standing column of wind (a little wider toward the top, as it is drawn). */
export function inColumn(at, base, radius, height) {
  const up = at.y - base.y;
  return up > -0.6 && up < height && Math.hypot(at.x - base.x, at.z - base.z) <= radius * (0.8 + 0.4 * clamp01(up / height));
}
