// Where a damage number is drawn, and what becomes of the ones already there, so a flurry of blows can be read. Pure:
// Effects.mjs draws what this decides.
//
// Each foe has one short column of numbers: the newest at the foot of it, beside his head, and the one before it
// lifted clear and already going. Damage that keeps coming from the same source (a burn's ticks, a spear stabbing
// away, a flame held on him, a volley) is one total that climbs where it stands, with a little pop at each rise, and
// fades once it stops, rather than strung out as a line of twos and threes. A blow of any weight is its own number,
// always (the sword's are read one by one). Closer than a few metres they stop growing, so a fight at arm's reach is
// not fought through a wall of numerals.

export const NUMBERS = Object.freeze({
  life: 0.75,
  // how many may stand over one foe at once: the newest and the one it follows
  standing: 2,
  // the column's step, metres (at the size drawn), and how much of its life a number pushed up has left
  step: 0.34,
  hurried: 0.26,
  // the next hit of the same source joins the total standing if it comes within this of the last
  joinSec: 0.9,
  // a hit this small, or a tick of something ongoing, may join a total (anything heavier is a blow of its own)
  tallyAtMost: 15,
  // a total holds where it is, whole, this long after its last hit, then fades over fadeSec; and its pop at each rise
  holdSec: 0.75,
  fadeSec: 0.4,
  pop: 0.22,
  popSec: 0.14,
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

/** Whether a hit can be part of a running total (a tick of something ongoing, or small): else it is a blow of its own. */
export function tallies({ value, ongoing = false }) {
  return Boolean(ongoing) || value <= NUMBERS.tallyAtMost;
}

/**
 * A new hit on a foe whose column is `standing` (oldest first: [{ value, at, ongoing, source, tally }]).
 * @returns {{join: boolean, value: number, lift: number, drop: number, tally: boolean}} join: added to the newest
 *   rather than drawn apart; value: what the number now says; lift: how many are pushed up a step; drop: how many
 *   oldest go at once; tally: the number is (or may become) a running total, so it stays put rather than rising
 */
export function placeNumber(standing, { value, at, ongoing = false, source = null }) {
  const last = standing.at(-1);
  const recent = last && at - last.at <= NUMBERS.joinSec && last.tally;
  const sameSource = (ongoing && last?.ongoing) || (source != null && last?.source === source);
  if (recent && sameSource && tallies({ value, ongoing })) return { join: true, value: last.value + value, lift: 0, drop: 0, tally: true };
  const drop = Math.max(0, standing.length - (NUMBERS.standing - 1));
  return { join: false, value, lift: standing.length - drop, drop, tally: tallies({ value, ongoing }) };
}

/** How much bigger a total is drawn `since` seconds after it last rose (its pop: up at once, eased back). */
export function popScale(since) {
  if (!(since >= 0) || since >= NUMBERS.popSec) return 1;
  const t = since / NUMBERS.popSec;
  return 1 + NUMBERS.pop * (1 - t) * (1 - t);
}
