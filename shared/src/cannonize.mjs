// Cannonize: all the Prowess a knight has, made into a cannonball and fired. The more there was, the bigger it is, the
// harder it hits and the wider it bursts, and the harder it kicks whoever fired it. It is gathered in the palm for a
// moment first: broken off there, the Prowess is kept; once it is fired, it is gone, whether or not it hits anybody. It earns none of
// it back (it is an ultimate's worth, not a way to another one).
// With it in hand nobody can take that Prowess (keepsProwess, greatSunder.mjs), as with Endhance.
//
// Current tuning (provisional). Each pair: with the least that will do, and with a full meter.
export const CANNONIZE = Object.freeze({
  spell: 'cannonize',
  cooldownSec: 6,
  gatherSec: 0.55,
  least: 20,
  speed: Object.freeze([32, 27]),
  direct: Object.freeze([18, 70]),
  edge: Object.freeze([8, 26]),
  radius: Object.freeze([1.6, 4.4]),
  shove: Object.freeze([1, 2.6]),
  size: Object.freeze([0.75, 2]),
  recoil: Object.freeze([2.5, 8.5]),
  maxUp: 9,                 // the most upward speed its kick leaves (fired at the ground)
});
const FULL = 100, clamp01 = (v) => Math.max(0, Math.min(1, v)), of = ([a, b], share) => a + (b - a) * share;

/** How much of a cannonball `prowess` makes: 0 (the least that will do) to 1 (a full meter). */
export const cannonShare = (prowess, rules = CANNONIZE) => clamp01(((prowess ?? 0) - rules.least) / (FULL - rules.least));
/** Why the key would do nothing now: 'prowess' (too little to make one of), 'busy' (an ultimate under way); null: it would. */
export function cannonRefusal(player, { free = false } = {}, rules = CANNONIZE) {
  if (player?.ultimateState) return 'busy';
  return !free && (player?.prowess ?? 0) < rules.least ? 'prowess' : null;
}
/** The spell one of that share is, for whatever a spell in flight is asked (its harm, reach and force). */
const made = new Map();
export function cannonball(spell, share = 1) {
  const s = Math.round(clamp01(share) * 100) / 100;
  if (!made.has(s)) made.set(s, Object.freeze({ ...spell, speed: of(CANNONIZE.speed, s), directDamage: Math.round(of(CANNONIZE.direct, s)), edgeDamage: Math.round(of(CANNONIZE.edge, s)), radius: of(CANNONIZE.radius, s), shove: of(CANNONIZE.shove, s), size: of(CANNONIZE.size, s) }));
  return made.get(s);
}
/** The kick of it, for whoever fires it along `direction`. */
export function cannonKick(direction, share, rules = CANNONIZE) {
  const k = of(rules.recoil, clamp01(share));
  return { x: -direction.x * k, y: Math.max(0, -direction.y * k * 0.9), z: -direction.z * k };
}
