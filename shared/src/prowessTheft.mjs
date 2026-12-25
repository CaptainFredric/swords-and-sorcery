// More Prowess to You: a spell that is not thrown but laid on the caster's own hands. The next blow to take health off
// an enemy, whatever it is dealt with, takes that much Prowess off them too, and gives it to the one who dealt it:
// nobody can be robbed of more than they have. Whoever it is done to is Prowerless. Current tuning (provisional).

export const PROWESS_THEFT = Object.freeze({
  cooldownSec: 9,
  holdsSec: 8,    // how long the hands wait for that blow
  least: 10,      // a foe with less than this has nothing worth taking, and the spell is kept for one who has
});

export const infuseHands = (nowSec, rules = PROWESS_THEFT) => ({ calledAt: nowSec, until: nowSec + rules.holdsSec });
export const handsInfused = (player, nowSec) => Boolean(player?.prowessTheft && nowSec < player.prowessTheft.until);

/** What a blow that took `taken` health finds to take from somebody who had `had` Prowess (0: nothing worth it). */
export function prowessTaken(taken, had, rules = PROWESS_THEFT) {
  return taken > 0 && had >= rules.least ? Math.min(taken, had) : 0;
}
