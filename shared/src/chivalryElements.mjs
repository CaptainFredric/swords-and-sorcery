// What each spell puts into Spells & Chivalry's elemental slash, for whoever it cuts (shared/sim/combat.mjs
// afflictElement). Only the slash carries an element: the stab has its reach and the spin its circle. Current tuning.
import { SPELLS } from './spells.mjs';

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
  let_life_loose: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  endhance: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  cannonize: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  // (a shield's knight has only his Steel)
  heater: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  pavise: Object.freeze({ id: 'steel', guardImpacts: 2, stagger: 24 }),
  // a jolt, which goes on to the nearest other enemy
  line_of_conduct: Object.freeze({ id: 'lightning', stagger: 16, arc: Object.freeze({ reach: 4.5, damage: 8, stagger: 14 }) }),
});

/**
 * The spell a knight's elemental slash casts, through the blade and off the end of it (shared/sim/combat.mjs
 * castFromBlade): the one in hand. More Prowess to You, Let Life Loose, Endhance and Cannonize are nothing to throw at anyone, so the next of the three prepared
 * goes in its place. null: none to cast (a shield carried in the spell's place, or no spell yet found).
 */
export function bladeSpell(player) {
  const thrown = (id) => Boolean(id) && Object.hasOwn(SPELLS, id) && !['shield', 'infusion', 'bargain', 'pledge', 'cannon'].includes(SPELLS[id].kind);
  if (thrown(player?.spell)) return player.spell;
  if (!['more_prowess', 'let_life_loose', 'endhance', 'cannonize'].includes(player?.spell)) return null;
  return (player.preparedSpells ?? []).find(thrown) ?? null;
}

/** The spell whose element is on the slash: the one it casts, or whatever is in hand if it casts none. */
export const slashSpell = (player) => bladeSpell(player) ?? player?.spell;

/** The element an elemental slash carries with `spell` in hand: { spell, id, ... }. */
export function elementalSlash(spell) {
  const own = ELEMENTS[spell] ? spell : 'fireball';
  return { spell: own, ...ELEMENTS[own] };
}
