// The card shown while I am down: who did it, how, how near it came to going the other way, and how long until I am back.
// It is seen again and again, so it is never quite the same: its colour, its mark and its first words go by what did it,
// and its last line by how the fight between us stands. Pure: the facts in, the words out (HUD.mjs draws them).
import { killFeedAppearance } from '../game/killFeedColor.mjs';

// how it was done, in the words over the name
const DONE = Object.freeze({ fire: 'BURNED BY', frost: 'FROZEN BY', gale: 'BLOWN AWAY BY', lightning: 'STRUCK DOWN BY', siege: 'FLATTENED BY', ascension: 'ASCENDED BY' });
const BY_SOURCE = Object.freeze({
  sword: 'CUT DOWN BY', plunge: 'STRUCK FROM ABOVE BY', sword_throw: 'RUN THROUGH BY', gauntlet: 'PUNCHED OUT BY', abyss: 'SENT OVER BY', rupture: 'BROKEN BY',
  shield_bash: 'KNOCKED FLAT BY', shield_throw: 'KNOCKED FLAT BY', shield_slide: 'RIDDEN DOWN BY', 'wall-impact': 'PUT INTO A WALL BY',
});
const MARKS = Object.freeze({
  sword: 'attack', plunge: 'attack', sword_throw: 'to_the_point', gauntlet: 'gauntlet', fireball: 'fireball', burn: 'afflictionBurning', coreflagration: 'coreflagration', cannonize: 'cannonize', frostfire: 'frostfire',
  gale: 'gale', line_of_conduct: 'line_of_conduct', electrical_backlash: 'line_of_conduct', rupture: 'sunder', shield_bash: 'heater', shield_throw: 'heater', shield_slide: 'pavise', abyss: 'fall',
  ram: 'ram', vortex: 'vortex', ember: 'vortex', vortexFire: 'vortex', vortexBlaze: 'vortex', frostMote: 'vortex_frost', sleet: 'vortex_frost', hailstone: 'vortex_frost', ballet_wind: 'vortex_gale', ballet_tornado: 'vortex_gale',
});
const BY_KIND = Object.freeze([[/^one_hit/, 'one_hit_of_wonders'], [/^dragoon/, 'fireAway'], [/^bibye/, 'heavyBolt'], [/^(so-fist|knock)/, 'ram'], [/^hellping/, 'hellpingHand'], [/^medescision/, 'medHarpoon'], [/^fight-flight/, 'repeater'], [/heat|destroy|machine/, 'allAbort']]);

/** The mark for a killing blow: the name of an icon (icons.mjs), or 'fall'. */
export const deathMark = (source, tone) => MARKS[source] ?? BY_KIND.find(([kind]) => kind.test(source ?? ''))?.[1] ?? ({ fire: 'afflictionBurning', frost: 'frostfire', gale: 'gale', lightning: 'line_of_conduct' })[tone] ?? 'attack';

/** The one line that says how it stands between us. facts: { left, whole (the killer's health), both (they are down too), inARow, streak (mine, just ended), mine, theirs (falls to each other), killer }. */
export function deathNote({ left = null, whole = 100, both = false, inARow = 0, streak = 0, mine = 0, theirs = 0, killer = '' } = {}) {
  if (!killer) return '';
  if (both) return `${killer.toUpperCase()} WENT DOWN TOO`;
  if (left > 0 && left <= 12) return 'ONE MORE BLOW WOULD HAVE DONE IT';
  if (inARow >= 3) return `THAT IS ${inARow} IN A ROW`;
  if (streak >= 3) return `THAT ENDS YOUR RUN OF ${streak}`;
  if (left >= whole && theirs <= 1) return `DON’T WORRY, YOU DIDN’T HURT ${killer.toUpperCase()}`;
  if (mine + theirs > 1) return `YOU ${mine} · ${killer.toUpperCase()} ${theirs}`;
  return '';
}

/**
 * All of the card. text: deathCardText's { name, how, left }; event: the death; killer: them, as last seen; rusted:
 * whether I went to dust. Returns { tone, mark, kicker ('' for none), name, how, left, share (of their health left, or
 * null), note }.
 */
export function deathCardView({ text, event = {}, killer = null, rusted = false, inARow = 0, streak = 0, mine = 0, theirs = 0 }) {
  const source = event.source ?? '', own = killFeedAppearance(event).tone, tone = rusted ? 'rust' : !killer && source === 'abyss' ? 'abyss' : own;
  const whole = killer?.maxHealth ?? 100, health = killer?.health;
  const both = Boolean(killer) && (killer.alive === false || health <= 0);
  return {
    tone, mark: deathMark(source, own),
    kicker: !killer ? '' : BY_SOURCE[source] ?? DONE[own] ?? 'SLAIN BY',
    name: text.name, how: text.how, left: text.left,
    share: killer && Number.isFinite(health) && text.left ? Math.max(0.02, Math.min(1, health / whole)) : null,
    note: rusted && !killer ? 'NO INTEGRITY LEFT TO LACK' : deathNote({ left: health, whole, both, inARow, streak, mine, theirs, killer: killer?.name ?? '' }),
  };
}

/** Who has felled whom, and my own run of kills, from the deaths as they come. */
export class DeathTally {
  constructor() { this.clear(); }
  clear() { this.between = new Map(); this.run = 0; }
  of(id) { return this.between.get(id) ?? { mine: 0, theirs: 0 }; }
  /** Note a death; for my own, returns { mine, theirs, streak, inARow }. */
  note(event, me) {
    const { killerId, victimId } = event;
    if (victimId === me) {
      const streak = this.run, with_ = { ...this.of(killerId) };
      this.run = 0;
      if (killerId && killerId !== me) { with_.theirs += 1; this.between.set(killerId, with_); }
      return { ...with_, streak, inARow: event.sameKillerDeaths ?? 0 };
    }
    if (killerId === me) { this.run += 1; const with_ = { ...this.of(victimId) }; with_.mine += 1; this.between.set(victimId, with_); }
    return null;
  }
}
