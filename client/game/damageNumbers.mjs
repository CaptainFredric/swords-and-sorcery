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
  nearest: 2.6,
});

/** The size a number is drawn at, as a share of its natural size: full from `nearest` outward, less when closer. */
export function numberScale(distance) {
  return Math.max(0.3, Math.min(1, (Number(distance) || 0) / NUMBERS.nearest));
}

const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));
const lerpChannel = (a, b, t) => Math.round(a + (b - a) * t);
const mixRgb = (a, b, t) => `rgb(${lerpChannel(a[0], b[0], t)}, ${lerpChannel(a[1], b[1], t)}, ${lerpChannel(a[2], b[2], t)})`;

/**
 * Color palette for floating damage numbers.
 * Normal blows render in Castleward warm cream-gold; Sheathed in Steel blows
 * smoothly grade toward cool metallic silver-gray as armor strength rises (0..1).
 */
export function damageNumberPalette(steel = 0, heavy = false) {
  const t = clamp01(steel);
  const topWarm = heavy ? [255, 240, 194] : [252, 238, 200];
  const botWarm = heavy ? [255, 227, 154] : [246, 226, 180];
  const strokeWarm = [40, 14, 8];
  const topSteel = [242, 247, 255];
  const midSteel = [206, 218, 232];
  const botSteel = [148, 165, 188];
  const strokeSteel = [16, 24, 34];
  const midWarm = [
    Math.round((topWarm[0] + botWarm[0]) / 2),
    Math.round((topWarm[1] + botWarm[1]) / 2),
    Math.round((topWarm[2] + botWarm[2]) / 2),
  ];
  return {
    top: mixRgb(topWarm, topSteel, t),
    mid: mixRgb(midWarm, midSteel, t),
    bottom: mixRgb(botWarm, botSteel, t),
    stroke: `rgba(${lerpChannel(strokeWarm[0], strokeSteel[0], t)}, ${lerpChannel(strokeWarm[1], strokeSteel[1], t)}, ${lerpChannel(strokeWarm[2], strokeSteel[2], t)}, 0.93)`,
  };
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
