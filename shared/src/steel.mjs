// Sheathe in Steel, a loadout ability carried in the spell's place (chosen in the Armory), leaves its knight
// Sheathed in Steel: the armour hardens, and every damaging blow lands more like a glancing one.
//   a sword blow: its contact quality turned down toward a glancing touch (while fully hardened, every blow lands as
//                 the most glancing one does; as the steel wears, more and more of the blow's cleanness gets through);
//   a spell:      its exposure turned down (shared/src/spells.mjs), so a square hit lands like one at the edge of its
//                 blast, and whatever the exposure decides (a blast's damage, a burn's licks, a chill's bite) follows;
//   anything else that hurts (a gauntlet): blunted by the same share a clean sword blow loses.
//
// It follows one clock, which blows never wind forward: fully hardened for a while from the call, then wearing off
// evenly to nothing. The first blow taken while it is fully hardened holds it so a little longer (so an attacker who
// waits for the last moment of it does not find it already crumbling); later blows change nothing. It guards against
// the hurt only: knockback, stagger and a guard's stamina are untouched. Current tuning (provisional).
//
// Shared by the server (authority) and the client (the armour's sheen, the HUD's frame, the clang of a blow on it).

import { GAME } from './combat.mjs';

export const STEEL_DAMAGE_RANGES = Object.freeze({
  sword: Object.freeze({ min: GAME.swordGlance, max: GAME.swordDamage }), // 19 - 30
  gauntlet: Object.freeze({ min: 6, max: 9 }),                            // 6 - 9
  ram: Object.freeze({ min: 6, max: 12 }),                                // 6 - 12
  fireball: Object.freeze({ min: 13, max: 18 }),                          // 13 - 18
  frostfire: Object.freeze({ min: 11, max: 16 }),                         // 11 - 16
  gale: Object.freeze({ min: 1, max: 8 }),                                // 1 - 8
  burn: Object.freeze({ min: 1, max: 2 }),                                // 1 - 2 per lick
  vortex: Object.freeze({ min: 20, max: 30 }),                            // 20 - 30
  rupture: Object.freeze({ min: 5, max: 12 }),                            // 5 - 12
  'bibye-conditioning': Object.freeze({ min: 12, max: 18 }),              // 12 - 18
  'bibye-siege': Object.freeze({ min: 55, max: 85 }),                     // 55 - 85
  'bibye-shockwave': Object.freeze({ min: 10, max: 35 }),                 // 10 - 35
  'bibye-sweep': Object.freeze({ min: 28, max: 45 }),                     // 28 - 45
  'fight-flight-repeater': Object.freeze({ min: 2, max: 4 }),             // 2 - 4
  'fight-flight-rotor': Object.freeze({ min: 18, max: 42 }),              // 18 - 42
  'so-fist': Object.freeze({ min: 48, max: 110 }),                        // 48 - 110
  'so-fist-flick': Object.freeze({ min: 51, max: 80 }),                   // 51 - 80
  'ram-charge': Object.freeze({ min: 25, max: 65 }),                      // 25 - 65
  cannonize: Object.freeze({ min: 8, max: 70 }),                          // 8 - 70
  coreflagration: Object.freeze({ min: 13, max: 20 }),                    // 13 - 20
  line_of_conduct: Object.freeze({ min: 12, max: 20 }),                   // 12 - 20
  ember: Object.freeze({ min: 2, max: 4 }),
  'medescision-thrust': Object.freeze({ min: 1.5, max: 4 }),                 // 1.5 - 3.5 a thrust on a machine; 3 - 4 each time the area strikes a knight (who passes its own minimum)
  'medescision-harpoon': Object.freeze({ min: 9, max: 14 }),                 // 9 - 14 direct harpoon strike
  vortexFire: Object.freeze({ min: 4, max: 7 }),                          // 4 - 7
  vortexBlaze: Object.freeze({ min: 9, max: 15 }),                        // 9 - 15
  frostMote: Object.freeze({ min: 2, max: 3 }),
  sleet: Object.freeze({ min: 3, max: 6 }),
  hailstone: Object.freeze({ min: 7, max: 12 }),
  'dragoon-flame': Object.freeze({ min: 2, max: 8 }),                     // continuous spray tick
  'dragoon-flame-dot': Object.freeze({ min: 2, max: 6 }),                 // spray flame tick
  'dragoon-steel-sweep': Object.freeze({ min: 9, max: 14 }),              // steel spray sweep
  'dragoon-steam': Object.freeze({ min: 15, max: 28 }),                   // pressurized steam burst
  'dragoon-steam-fire-dot': Object.freeze({ min: 1, max: 2 }),            // infused steam DoT
  'dragoon-raze': Object.freeze({ min: 18, max: 28 }),                    // raze blast
  'dragoon-raze-dot': Object.freeze({ min: 1, max: 3 }),                  // raze lingering burn
  'dragoon-camp-fire': Object.freeze({ min: 2, max: 5 }),                 // camp fire hearth tick
  'dragoon-radiant-heat': Object.freeze({ min: 1, max: 2 }),              // radiant heat tick
  'dragoon-leap-ignition': Object.freeze({ min: 15, max: 45 }),           // leap launch blast
  'dragoon-landing-slam': Object.freeze({ min: 15, max: 50 }),            // landing shockwave
  'dragoon-landing-crush': Object.freeze({ min: 70, max: 110 }),          // direct hull crush
  'dragoon-undercarriage-crush': Object.freeze({ min: 5, max: 10 }),      // undercarriage crush pulse
  'dragoon-flight-like-hell': Object.freeze({ min: 6, max: 24 }),         // flight exhaust tick
  'dragoon-rite-exhaust': Object.freeze({ min: 8, max: 30 }),             // rite exhaust tick
  'dragoon-rite-of-ascension': Object.freeze({ min: 95, max: 150 }),      // rite detonation
  'dragoon-all-abort': Object.freeze({ min: 55, max: 85 }),               // machine destruction blast
});

export const STEEL = Object.freeze({
  cooldownSec: 18,       // from one call to the next
  fullSec: 5,            // fully hardened, from the call
  holdSec: 2,            // the first blow taken while fully hardened keeps it so at least this long after that blow
  fadeSec: 5,            // then it wears off evenly to nothing
  qualityCut: 1,         // how much of a sword blow's cleanness full strength turns aside (all of it: a glancing blow)
  edgeExposure: 0.001,   // a real blast contact still lands at the edge; zero exposure stays zero
  // how much of any other blow full strength turns aside: as much as a clean sword blow loses
  bluntCut: 1 - GAME.swordGlance / GAME.swordDamage,
});

/** The armour's strength at `nowSec` (0..1): full until its hold ends, then wearing off evenly. */
export function steelStrength(steel, nowSec) {
  if (!steel) return 0;
  if (steel.permanent) return 1;
  if (!Number.isFinite(steel.fullUntil)) return 0;
  if (nowSec <= steel.fullUntil) return 1;
  // (Steel granted already wearing off, by a carriage's infusion, wears off over its own length)
  return Math.max(0, 1 - (nowSec - steel.fullUntil) / (steel.fadeSec ?? STEEL.fadeSec));
}

/**
 * Universal Sheathe in Steel mitigation logic.
 * Reduces the health damage of a valid damaging contact to the MINIMUM of that source's
 * legitimate damage range, proportional to the armour's remaining strength as it fades.
 */
export function steelMitigate(steel, rawDamage, source, nowSec, explicitMin = null) {
  if (!steel || !(rawDamage > 0)) {
    return { amount: rawDamage, turned: 0, strength: 0 };
  }
  const strength = steelStrength(steel, nowSec);
  if (strength <= 0.005) {
    return { amount: rawDamage, turned: 0, strength: 0 };
  }
  const rawIsInt = Number.isInteger(rawDamage);
  const range = STEEL_DAMAGE_RANGES[source];
  let min = explicitMin;
  let max = range ? range.max : rawDamage;
  if (min === null || min === undefined) {
    const scaledMin = rawDamage * (GAME.swordGlance / GAME.swordDamage);
    min = range ? range.min : (rawIsInt ? Math.round(scaledMin) : scaledMin);
  }
  min = Math.min(rawDamage, min);
  const maxReduction = Math.max(0, (max - min) * strength);
  const reduction = Math.min(Math.max(0, (rawDamage - min) * strength), maxReduction);
  const unroundedFelt = Math.max(0, rawDamage - reduction);
  const felt = Math.min(rawDamage, rawIsInt ? Math.round(unroundedFelt) : unroundedFelt);
  const turned = Math.max(0, rawDamage - felt);
  return { amount: felt, turned, strength };
}

/** A sword blow's contact quality as the armour lets it through: { quality (felt), strength }. */
export function steelQuality(steel, quality, nowSec) {
  const strength = steelStrength(steel, nowSec);
  return { quality: quality * (1 - STEEL.qualityCut * strength), strength };
}

/** Any other blow's damage as the armour lets it through: { amount (felt), strength, turned }. */
export function steelBlunt(steel, amount, nowSec, source = null) {
  const mit = steelMitigate(steel, amount, source, nowSec);
  return { amount: mit.amount, turned: mit.turned, strength: mit.strength };
}

/** A spell's exposure as the armour lets it through: { exposure (felt), turned (what it turned aside), strength }. */
export function steelExposure(steel, exposure, nowSec) {
  const strength = steelStrength(steel, nowSec);
  const minimum = Math.min(Math.max(0, exposure), STEEL.edgeExposure);
  const felt = minimum * strength + exposure * (1 - strength);
  return { exposure: felt, turned: exposure - felt, strength };
}

/**
 * The armour after a blow lands on it at `nowSec`: the first blow taken while it is fully hardened holds it so for at
 * least STEEL.holdSec more; any other blow changes nothing (only the first ever counts).
 */
export function steelTakes(steel, nowSec) {
  if (!steel || steel.struck) return steel;
  if (steel.permanent) return { ...steel, struck: true };
  const fullUntil = nowSec <= steel.fullUntil ? Math.max(steel.fullUntil, nowSec + STEEL.holdSec) : steel.fullUntil;
  return { ...steel, fullUntil, struck: true };
}

/** Freshly called: fully hardened from now. */
export function callSteel(nowSec) {
  return { calledAt: nowSec, fullUntil: nowSec + STEEL.fullSec, struck: false };
}

/** Permanently Sheathed in Steel (e.g. Medescision's harpoon head). JSON-safe without Infinity. */
export function permanentSteel(nowSec = 0) {
  return { calledAt: nowSec, fullUntil: nowSec, struck: false, permanent: true };
}
