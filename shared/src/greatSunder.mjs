// Endhance: a spell that is a vow. Whoever carries it keeps their Prowess: no enemy can take it off them, and
// every blow caught on their guard earns them a little. Its key takes a full measure of it and keeps that by; and with a
// second one earned, the ultimate's own key sets both off at once, as something greater. What is kept by stays through a
// death, as Prowess does, and is not spent until the ultimate has really begun.
//
// A great Sunder is a Sunder with a longer beginning. The sword is lifted, lowered and driven into the ground (until
// that moment he can be staggered out of it, as out of any ultimate, and keeps his Prowess); then it is dragged round
// him, slowly, lifted little by little and quicker and quicker, once and most of the way round again, and so over his
// head and down. It is a real blade the whole way: whoever stands in its road is cut, the harder the faster it goes. He
// cannot move or guard while he does it, and everything hurts him as it always would. Then an ordinary Sunder's time is
// his, with more in every slam: the ground splits further, trembles, and stays broken.
//
//   driven back: whoever is close as the sword goes in is thrown clear of him, guard or no guard, unhurt: room to do it in.
//   the abyss: all that the first slam broke, round him, will not bear an enemy long. It sinks under whoever stands on it,
//   and once it has borne them for so long in all, it lets them through (sinking); firm ground gives that back, slowly. It
//   lasts as long as his Sunder, bears him and his own, and is whole again after.
//   a wake: a slam swung with no ground to meet opens the air instead (airWake). It goes out ahead of him in a wide arc,
//   and hurts a little less than the ground would have; then the air comes rushing back in, and draws them after it.
//   trembles: everyone near sees the world shake, the harder the nearer. Close by, with their feet on the ground, a
//   swing, a spell or a fist begun is lost by it, though not again for a moment. Off the ground there is nothing to feel.
//   webbed: the ground between the cracks breaks as well, and hurts as they do. Nobody stands safe between two of them, or
//   behind a guard: the guard stops the sword, not the ground under it. Nor is it enough to hop: whoever it broke under
//   while they were in the air must come down off it, or it gives way as they land. A jump has to take them somewhere.
//   broken ground: whoever is hurt while they stand on it, by anything, loses integrity with it (rust.mjs), the more the
//   nearer its middle, and more again where one slam's lies on another's.
//
// Current tuning (provisional).
import { CANNONIZE } from './cannonize.mjs';
import { RUPTURE } from './rupture.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// how long each part of it takes (seconds): lift, lower, plant, wind, spin, raise, hang, strike, hold, recover
export const GREAT_BEATS = Object.freeze([0.2, 0.4, 0.34, 0.25, 1.3, 0.81, 0, 0.2, 0.5, 0.4]);
const upTo = (n) => GREAT_BEATS.slice(0, n).reduce((a, b) => a + b, 0);
const arm = (angle, reach) => Object.freeze({ angle, reach });

export const GREAT_SUNDER = Object.freeze({
  spell: 'endhance',
  cooldownSec: 12,
  blockPays: 2,            // Prowess for each blow caught on the guard, with the spell in hand
  plantSec: upTo(2),       // the sword is in the ground: from here he cannot be staggered out of it
  turnSec: upTo(4),        // it begins to go round
  turningSec: GREAT_BEATS[4] + GREAT_BEATS[5],
  blowSec: upTo(8),        // it comes down
  freeSec: upTo(8) + 0.7, // his hands and feet are his own again
  // the blade going round: its hurt as it starts and at its quickest, and how soon it can find the same body again. Nobody
  // stands beside it: whoever it meets is thrown clear, and a guard that holds is driven back on its feet (`held` of the shove)
  turn: Object.freeze({ from: 22, to: 32, everySec: 0.4, shove: 7.5, lift: 2.6, held: 1.6, stagger: 16, guardPressure: 1.4 }),
  // and coming down
  blow: Object.freeze({ from: 44, to: 44, everySec: 0.4, shove: 4, lift: 2.4, stagger: 40, guardPressure: 2.2 }),
  // the ground it splits: all round him with the first slam (furthest before him), then ahead with every other
  // (web: how much of the way out between two cracks breaks too; around: and where there is none, so far round the blow;
  // over: whoever is no higher than this above it as it breaks has it to land on)
  first: Object.freeze({ ...RUPTURE, web: Object.freeze({ share: 0.8, around: 0, gap: 100, over: 3 }), speed: 15, count: 11, reach: 14, arms: Object.freeze([arm(-2, 14), arm(24, 10), arm(55, 8.4), arm(92, 9.2), arm(128, 7.6), arm(163, 8.8), arm(201, 7.8), arm(237, 8.8), arm(272, 7.8), arm(306, 9), arm(334, 10.4)]) }),
  after: Object.freeze({ ...RUPTURE, web: Object.freeze({ share: 0.84, around: 0, gap: 100, over: 3 }), speed: 11, reach: 10.5, arms: Object.freeze([arm(-43, 7.6), arm(-22, 9.2), arm(-3, 10.5), arm(17, 9.6), arm(34, 8.6), arm(52, 7.2)]) }),
  // (as it is planted: thrown back from within `reach`, the harder the nearer, down to `least` of it)
  force: Object.freeze({ reach: 4.6, shove: 13, lift: 3.4, least: 0.6, height: 1.8 }),
  // (trailing behind the whirling blade tip during the spinning windup: protects mid-range ring 2.4..7.2m with damage + real integrity loss)
  rocks: Object.freeze({ everySec: 0.1, trailLag: 0.22, bladeRadius: 1.65, tangent: 0.68, radial: 0.73, speed: 19, minRange: 2.4, range: 7.2, radius: 0.55, damage: 7, guarded: 0.35, shove: 4.5, lift: 1.4, stagger: 12, height: 1.6, rustBit: 1.0 }),
  // (seconds: how long after it has stopped breaking before it begins to sink; how long it bears somebody; what coming down
  // on it from a jump is worth; and how much of that a second on firm ground gives back)
  abyss: Object.freeze({ settles: 0.35, holds: 1.6, landing: 0.3, recovers: 0.5 }),
  // (metres and metres a second; `spread` either side, degrees; `high` over and under its line; guarded: what a guard leaves of it)
  wake: Object.freeze({ reach: 8.5, speed: 26, spread: 38, high: 1.9, damage: 10, guarded: 0.5, shove: 4.5, lift: 1.4, stagger: 18, rushSec: 0.34, draws: 3.2, power: 0.55, felt: 11 }),
  // (planted, the first slam, every other): `felt` as far as this, and what they were doing is lost within `lost`
  tremor: Object.freeze({
    plant: Object.freeze({ power: 0.45, felt: 9, lost: 2.6 }), first: Object.freeze({ power: 1, felt: 18, lost: 6 }), after: Object.freeze({ power: 0.75, felt: 13, lost: 4 }),
    againSec: 1.5, reelSec: 0.3, height: 1.6,
  }),
  field: Object.freeze({ first: 7, after: 5, lastsSec: 6, edge: 0.2, most: 2, bites: 0.5, height: 1.4 }),
});

/** Whether nobody can take his Prowess: Endhance or Cannonize in hand. */
export const keepsProwess = (player) => player?.spell === GREAT_SUNDER.spell || player?.spell === CANNONIZE.spell;

/** The ultimates Endhance raises: a great Sunder, a Disasterpiece (disasterpiece.mjs), and a champion's Spells & Chivalry (champion.mjs). The Ballet's is to come. */
export const ENDHANCED = Object.freeze(['sunder', 'one_hit_of_wonders', 'chivalry']);

/** Why Endhance's key would keep nothing by now: 'ultimate' (his has no greater form yet), 'kept' (there is one already), 'prowess' (not a full measure); null: it would. */
export function proofRefusal(player, full = 100, { free = false } = {}) {
  if (!ENDHANCED.includes(player?.ultimate)) return 'ultimate';
  if (player.endhanced) return 'kept';
  return !free && (player.prowess ?? 0) < full ? 'prowess' : null;
}
/** Whether his ultimate, begun now, would be the greater one: a measure kept by, and Endhance still in hand. */
export const endhancedNext = (player) => Boolean(player?.endhanced) && player.spell === GREAT_SUNDER.spell && ENDHANCED.includes(player.ultimate);

/** The great Sunder a knight is in the middle of performing (not the Sunder it leaves him with): { since, yaw }, or null. */
export function greatScene(player, nowSec, rules = GREAT_SUNDER) {
  const state = player?.alive ? player.ultimateState : null;
  if (!state?.great) return null;
  const since = nowSec - state.startedAt;
  return since < rules.freeSec ? { since, yaw: state.great.yaw } : null;
}
/** Whether he can no longer be staggered out of it. */
export const greatCommitted = (player, nowSec) => player?.ultimateState?.phase === 'active' && Boolean(greatScene(player, nowSec));

// The turning: how far round the blade has gone (radians; 0 before him, on over his right hand) by the share of the time
// given to it. Slow at first, dragged, and quicker and quicker until it is well into its second round (CREST seconds in);
// then it climbs, and gives a little of that up on the way to the top.
export const OVERHEAD = 3.5 * Math.PI;
export const CREST = 1.58;
const gone = (s) => OVERHEAD * (0.15 * s + 0.175 * s * s), pace = OVERHEAD * (0.15 + 0.35 * CREST), climb = GREAT_BEATS[4] + GREAT_BEATS[5] - CREST, eased = (OVERHEAD - gone(CREST) - pace * climb) / (climb * climb);
export const turned = (v) => { const s = clamp01(v) * (CREST + climb), up = s - CREST; return up < 0 ? gone(s) : gone(CREST) + pace * up + eased * up * up; };
export const turnShare = (since, rules = GREAT_SUNDER) => clamp01((since - rules.turnSec) / rules.turningSec);
export const LAST_CUT = 3 * Math.PI; // (behind him the second time it goes up, over everyone)

/** The way the blade points from his eyes `angle` round (a unit vector): along the ground at first, level by the second round. */
export function turningBlade(angle, yaw) {
  const low = -0.52 * (1 - clamp01((angle - 0.75 * Math.PI) / (1.25 * Math.PI))), flat = Math.sqrt(1 - low * low), a = yaw - angle;
  return { x: -Math.sin(a) * flat, y: low, z: -Math.cos(a) * flat };
}
/** What it does to whoever it meets when it is that far round. */
export const turnDamage = (angle, rules = GREAT_SUNDER.turn) => Math.round(rules.from + (rules.to - rules.from) * clamp01(angle / LAST_CUT));

/** How hard a tremor is felt `away` metres off (0..1): the harder the nearer. */
export function tremorFelt(tremor, away) { const u = clamp01(1 - away / tremor.felt); return tremor.power * u * (0.35 + 0.65 * u); }

/** How much of what broken ground will bear somebody has used of it (seconds), `dt` later. on: they stand on it; over: they are in the air above it; landed: and have just come down. */
export function sinking(was, dt, { on = false, over = false, landed = false } = {}, rules = GREAT_SUNDER.abyss) {
  if (on) return was + dt + (landed ? rules.landing : 0);
  return over ? was : Math.max(0, was - dt * rules.recovers);
}
/** Whether a wake that has gone from `from` to `to` metres out along `way` (a unit vector) from `at` has met a body whose middle is at `body`. */
export function wakeMeets(at, way, from, to, body, rules = GREAT_SUNDER.wake) {
  const dx = body.x - at.x, dz = body.z - at.z, away = Math.hypot(dx, dz), flat = Math.hypot(way.x, way.z) || 1;
  if (away > to + 0.4 || away < from - 0.4 || away > rules.reach) return false;
  if (away > 1 && (dx * way.x + dz * way.z) / (away * flat) < Math.cos(rules.spread * Math.PI / 180)) return false;
  return Math.abs(body.y - (at.y + (way.y / flat) * away)) <= rules.high;
}

/** How broken the ground is under a knight's feet (0: whole): every slam's that reaches them, each the stronger the nearer its middle. */
/** Whether ground broken one way only (field.way: all but the first slam's) lies toward `position`. */
export function fieldReaches(field, position) {
  if (!field.way) return true;
  const x = position.x - field.at.x, z = position.z - field.at.z, away = Math.hypot(x, z);
  return away < 0.8 || (x * field.way.x + z * field.way.z) / away > Math.cos(FAN);
}
const FAN = 58 * Math.PI / 180;
export function brokenGround(fields, position, hostile = () => true, nowSec = -Infinity, rules = GREAT_SUNDER.field) {
  let sum = 0;
  for (const field of fields ?? []) {
    if (nowSec >= field.until || Math.abs(position.y - field.at.y) > rules.height || !hostile(field.ownerId) || !fieldReaches(field, position)) continue;
    const away = Math.hypot(position.x - field.at.x, position.z - field.at.z);
    if (away < field.radius) sum += rules.edge + (1 - rules.edge) * (1 - away / field.radius);
  }
  return Math.min(rules.most, sum);
}
