// The Weathered Blade: what an All-Natural Disaster carrying all five elements leaves on the sword that dealt it. His
// next five sword cuts to land each let one of them into whoever they cut, in turn: what Spells & Chivalry's elemental
// slash does with each (chivalryElements.mjs), and no more than that. A miss spends nothing. Wind is last, so the cut
// that throws them away is the one he ends on. Pure; shared/sim/combat.mjs spends it. Tuning.
import { elementalSlash } from './chivalryElements.mjs';

export const WEATHERED_BLADE = Object.freeze({
  seconds: 15,
  order: Object.freeze(['fire', 'frost', 'lightning', 'steel', 'gale']),
});
const SPELL_OF = Object.freeze({ fire: 'fireball', frost: 'frostfire', lightning: 'line_of_conduct', steel: 'steel', gale: 'gale' });

export const carriesAllFive = (tiers) => WEATHERED_BLADE.order.every((element) => (tiers?.[element] ?? 0) >= 1);
export const weatherBlade = (nowSec, rules = WEATHERED_BLADE) => ({ until: nowSec + rules.seconds, spent: 0 });
/** How many cuts are left in it. */
export const weatherLeft = (blade, nowSec) => (blade && nowSec < blade.until ? Math.max(0, WEATHERED_BLADE.order.length - blade.spent) : 0);
/** The element the next cut to land lets in ('fire'...), or null. */
export const nextWeather = (blade, nowSec) => (weatherLeft(blade, nowSec) > 0 ? WEATHERED_BLADE.order[blade.spent] : null);
/** The same as an elemental slash carries it: { spell, id, ... }, or null. */
export function weatheredCut(blade, nowSec) {
  const element = nextWeather(blade, nowSec);
  return element ? elementalSlash(SPELL_OF[element]) : null;
}
