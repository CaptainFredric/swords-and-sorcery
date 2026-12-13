// Where a damage number is drawn, and what becomes of the ones already there, so a flurry of blows can be read. Pure:
// Effects.mjs draws what this decides.
//
// Each foe has one short column of numbers: the newest at the foot of it, beside his head, and the one before it
// lifted clear and already going. Small ticks of one burn are added to the number standing rather than strung out as
// a line of twos and threes. Closer than a few metres they stop growing, so a fight at arm's reach is not fought
// through a wall of numerals.

export const NUMBERS = Object.freeze({
  life: 0.75,
  // how many may stand over one foe at once: the newest and the one it follows
  standing: 2,
  // the column's step, metres (at the size drawn), and how much of its life a number pushed up has left
  step: 0.34,
  hurried: 0.26,
  // a burn's next tick joins the last if it comes within this
  joinSec: 0.7,
  // the distance inside which numbers stop growing
  nearest: 3.4,
});

/** The size a number is drawn at, as a share of its natural size: full from `nearest` outward, less when closer. */
export function numberScale(distance) {
  return Math.max(0.3, Math.min(1, (Number(distance) || 0) / NUMBERS.nearest));
}

/**
 * A new blow against a foe whose column is `standing` (oldest first: [{ value, at, ongoing }]).
 * @returns {{join: boolean, value: number, lift: number, drop: number}} join: added to the newest rather than drawn
 *   apart; value: what the number now says; lift: how many are pushed up a step; drop: how many oldest go at once
 */
export function placeNumber(standing, { value, at, ongoing = false }) {
  const last = standing.at(-1);
  if (ongoing && last?.ongoing && at - last.at <= NUMBERS.joinSec) return { join: true, value: last.value + value, lift: 0, drop: 0 };
  const drop = Math.max(0, standing.length - (NUMBERS.standing - 1));
  return { join: false, value, lift: standing.length - drop, drop };
}
