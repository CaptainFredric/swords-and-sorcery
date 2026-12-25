// What each spell puts into Spells & Chivalry's elemental slash, for whoever it cuts (shared/sim/combat.mjs
// afflictElement). Only the slash carries an element: the stab has its reach and the spin its circle. Current tuning.
const FIRE = Object.freeze({ id: 'fire', burn: Object.freeze({ damage: 6, seconds: 1.5, licks: 3 }) });
const ELEMENTS = Object.freeze({
  fireball: FIRE,
  coreflagration: FIRE,
  // the cold: this much of their speed taken at once, all of it back by the end
  frostfire: Object.freeze({ id: 'frost', chill: Object.freeze({ slow: 0.45, seconds: 2 }) }),
  // thrown back off their feet (m/s)
  gale: Object.freeze({ id: 'gale', shove: 8, lift: 3 }),
  // as heavy on a guard as two blows, and on a knight's balance
  steel: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  // (and a knight with only Prowess in hand has his Steel)
  more_prowess: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  // (a shield's knight has only his Steel)
  heater: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  pavise: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  // a jolt, which goes on to the nearest other enemy
  line_of_conduct: Object.freeze({ id: 'lightning', stagger: 16, arc: Object.freeze({ reach: 4.5, damage: 8, stagger: 14 }) }),
});

/** The element an elemental slash carries with `spell` in hand: { spell, id, ... }. */
export function elementalSlash(spell) {
  const own = ELEMENTS[spell] ? spell : 'fireball';
  return { spell: own, ...ELEMENTS[own] };
}
