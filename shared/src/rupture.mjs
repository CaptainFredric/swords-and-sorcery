import { surfaceHeightAt } from './collision.mjs';

// A rupture: what the ground does when a Sundering blade is driven into it (only then: a real blade meeting the real
// ground, never a knight merely looking down and swinging). From where the blade struck, a few fissures split the
// ground outward, fanned unevenly about the way the blow was going (four arms, the same lopsided star every time: a
// knight can learn which side of a Sundering blade is the safer one), and run along it at a pace you can see and step
// out of. Each arm splits wide and hot
// near the blow, its dangerous core, and runs on beyond it as a thin trailing crack that bites far less: the worst of
// it is where it looks worst.
// Each runs only as far as the ground carries it: it stops at anything solid in its way, where the ground drops away
// or rises, and at its reach. It catches a knight standing on the ground it splits as its head passes them (a knight
// in the air clears it), once per rupture, for a little damage and a hard jolt to their balance. Sundering, every
// blow ruptures the ground, and every rupture is its own: a knight who stays where the ground splits again and again is
// caught again and again (the warning is to move). The knight the blow was driven through stands at its impact and is
// caught by its rupture too: the sword and the ground are two consequences of one slam. Current tuning (provisional).

export const RUPTURE = Object.freeze({
  // its arms: each at an angle to the blow's way (degrees, toward the right) and running at most so far (metres);
  // unevenly, so the star is lopsided. The longest runs nearly straight on, down the line the blow was driven along:
  // whoever it was aimed at is in its path
  arms: Object.freeze([
    Object.freeze({ angle: -27, reach: 6.9 }),
    Object.freeze({ angle: -3, reach: 8.0 }),
    Object.freeze({ angle: 15, reach: 7.3 }),
    Object.freeze({ angle: 38, reach: 5.9 }),
  ]),
  count: 4,             // fissures (the arms)
  core: 0.7,            // the share of each arm's reach that is its dangerous core (wide, hot); beyond it, the trailing crack
  speed: 8.5,           // m/s along the ground
  reach: 8,             // metres, at most (the longest arm)
  step: 0.25,           // the ground is followed this finely
  width: 0.55,          // how near the core's line a knight's feet must be (from their middle)
  trailWidth: 0.4,      // ...and the trailing crack's (thinner)
  rise: 0.35,           // the ground may rise or fall this much along it before it stops
  airborne: 0.45,       // feet this far over the ground clear it
  damage: 12,
  stagger: 38,          // a Sundering blow and the ground it split are most of a balance between them; the next blow tips it
  jolt: 3.6,            // the upward jolt (m/s)
  // caught only by a trailing crack: a sting and a stumble, not the core's blow
  trailDamage: 5,
  trailStagger: 14,
  trailJolt: 1.6,
  throughReach: 1.6,    // the knight a slam was driven through is caught by its rupture within this of its impact
  // the split ground stays torn this long after its fissures stop running (seen, and felt: a knight other than the
  // one who split it cannot sprint with their feet on it; no further hurt comes of standing there)
  lastsSec: 2.5,
  tornWidth: 0.45,      // feet this near a fissure's line are on it (a body's own breadth)
});

/**
 * A rupture all the way round where the sword came down, rather than fanned ahead of it: a Sundering sword thrown into
 * the ground, or plunged into it. Shorter arms than a slam's, at uneven angles and reaches, so it is a break and not a wheel.
 */
export const RUPTURE_ROUND = Object.freeze({
  ...RUPTURE,
  arms: Object.freeze([[-4, 6.4], [37, 4.9], [82, 5.8], [119, 4.6], [163, 6.1], [204, 5.1], [246, 5.9], [283, 4.7], [321, 5.5]]
    .map(([angle, reach]) => Object.freeze({ angle, reach }))),
  count: 9,
  reach: 6.4,
});

// solid ground to split at (x, z), near `level`: the floor there, or null (nothing, or not near it)
function groundAt(world, x, z, level, rules) {
  const ground = surfaceHeightAt(x, z, level + rules.rise, world);
  return ground !== null && Math.abs(ground - level) <= rules.rise ? ground : null;
}

// anything solid standing on the ground at (x, z) (a wall, a pillar, a heap: the fissure runs into its foot and stops)
function blockedAt(world, x, z, level) {
  for (const solid of world?.solids ?? []) {
    const bottom = solid.center[1] - solid.size[1] / 2;
    const top = solid.center[1] + solid.size[1] / 2;
    if (bottom > level + 0.5 || top < level + 0.05) continue;
    if (Math.abs(x - solid.center[0]) <= solid.size[0] / 2 && Math.abs(z - solid.center[2]) <= solid.size[2] / 2) return true;
  }
  return false;
}

/**
 * The fissures a rupture at `origin` (where the blade struck: its ground level is origin.y) opens, its arms fanned
 * about `forward` ({x, z}): [{ dir: {x, z}, length, core, level }], each as far as the ground carries it, its
 * dangerous core the first `core` metres of it. Empty where the blade struck no ground to split.
 */
export function planRupture(world, origin, forward, rules = RUPTURE) {
  const base = groundAt(world, origin.x, origin.z, origin.y, rules);
  if (base === null) return [];
  const heading = Math.atan2(forward.x, forward.z);
  const fissures = [];
  for (const arm of rules.arms) {
    // (the angle toward the right of the blow's way: the heading turns the other way about +y)
    const angle = heading - arm.angle * (Math.PI / 180);
    const dir = { x: Math.sin(angle), z: Math.cos(angle) };
    let length = 0;
    let level = base;
    for (let d = rules.step; d <= arm.reach + 1e-9; d += rules.step) {
      const x = origin.x + dir.x * d;
      const z = origin.z + dir.z * d;
      const ground = groundAt(world, x, z, level, rules);
      if (ground === null || blockedAt(world, x, z, ground)) break;
      level = ground;
      length = d;
    }
    if (length > 0) fissures.push({ dir, length, core: Math.min(length, arm.reach * rules.core), level });
  }
  return fissures;
}

/**
 * A great Sunder breaks the ground between its cracks too, in a web: how far it is broken all the way round, in WEB_RAYS
 * even steps from the blow's own way: { from (its heading), reach: [metres], level: [the ground's height out there] }.
 * As far out as the cracks either side of it run (`rules.web.share` of that), and `rules.web.around` where none do; no
 * further than the ground carries it, as a crack is. Null where the blow has no web.
 */
export const WEB_RAYS = 40;
export function planWeb(world, origin, forward, rules) {
  const base = rules.web ? groundAt(world, origin.x, origin.z, origin.y, rules) : null;
  if (base === null) return null;
  const { share, around, gap } = rules.web, round = (d) => ((d % 360) + 360) % 360, arms = rules.arms.map((arm) => ({ at: round(arm.angle), reach: arm.reach })).sort((a, b) => a.at - b.at);
  const wanted = (deg) => {
    const after = arms.findIndex((arm) => arm.at > deg), b = arms[after < 0 ? 0 : after], a = arms[(after < 0 ? arms.length : after || arms.length) - 1], wide = round(b.at - a.at) || 360, u = round(deg - a.at) / wide;
    return wide > gap ? around : Math.max(around, share * (a.reach + (b.reach - a.reach) * u));
  };
  const from = Math.atan2(forward.x, forward.z), reach = [], level = [];
  for (let i = 0; i < WEB_RAYS; i += 1) {
    const deg = (i * 360) / WEB_RAYS, way = from - deg * (Math.PI / 180), most = wanted(deg);
    let far = 0, high = base;
    for (let d = rules.step; d <= most + 1e-9; d += rules.step) {
      const x = origin.x + Math.sin(way) * d, z = origin.z + Math.cos(way) * d, ground = groundAt(world, x, z, high, rules);
      if (ground === null || blockedAt(world, x, z, ground)) break;
      high = ground; far = d;
    }
    reach.push(far); level.push(high);
  }
  return { from, reach, level };
}

/** How far out a web is broken the way (dx, dz) lies from its middle: the less of the two rays either side of it. */
export function webReach(web, dx, dz) {
  const at = ((((web.from - Math.atan2(dx, dz)) / (2 * Math.PI)) % 1) + 1) % 1 * WEB_RAYS, i = Math.floor(at) % WEB_RAYS;
  return Math.min(web.reach[i], web.reach[(i + 1) % WEB_RAYS]);
}

/** Whether a body standing at `position` is on a web as its breaking runs from `fromDistance` to `toDistance` out from `origin`. */
export function webHit(origin, web, fromDistance, toDistance, position, rules = RUPTURE) {
  if (!web) return false;
  const dx = position.x - origin.x, dz = position.z - origin.z, away = Math.hypot(dx, dz);
  if (away > webReach(web, dx, dz) || away < fromDistance - rules.width || away > toDistance + rules.width) return false;
  const i = Math.floor(((((web.from - Math.atan2(dx, dz)) / (2 * Math.PI)) % 1) + 1) % 1 * WEB_RAYS) % WEB_RAYS, level = web.level?.[i] ?? origin.y;
  return position.y <= Math.max(origin.y, level) + rules.airborne && position.y >= Math.min(origin.y, level) - rules.rise;
}
/** How far the furthest of it runs, crack or web. */
export const ruptureReach = (rupture) => Math.max(...rupture.fissures.map((fissure) => fissure.length), ...(rupture.web?.reach ?? []));

/**
 * Whether a knight at `position` (feet), with their feet on the ground, stands on a rupture's torn ground: on any of
 * its fissures, as far as each has run (`reached`: metres its head has travelled).
 */
export function onTornGround(rupture, position, reached = Infinity, rules = RUPTURE) {
  const narrow = { ...rules, width: rules.tornWidth, airborne: 0.05 };
  return webHit(rupture.origin, rupture.web, 0, reached - narrow.width, position, narrow) || rupture.fissures.some((fissure) => fissureCatches(rupture.origin, fissure, 0, Math.min(reached, fissure.length) - narrow.width, position, narrow));
}

/**
 * Whether a body standing at `position` (feet) is caught by a fissure whose head ran from `fromDistance` to
 * `toDistance` along it (from `origin`): near its line within that stretch, and on the ground it splits.
 */
export function fissureCatches(origin, fissure, fromDistance, toDistance, position, rules = RUPTURE) {
  return fissureHit(origin, fissure, fromDistance, toDistance, position, rules) !== null;
}

/**
 * Which part of a fissure catches a body standing at `position` as its head runs from `fromDistance` to `toDistance`:
 * 'core' (its dangerous first stretch, the wide hot split), 'trail' (the thin crack beyond it, narrower), or null.
 */
export function fissureHit(origin, fissure, fromDistance, toDistance, position, rules = RUPTURE) {
  const dx = position.x - origin.x;
  const dz = position.z - origin.z;
  const along = dx * fissure.dir.x + dz * fissure.dir.z;
  if (along < fromDistance - rules.width || along > Math.min(toDistance, fissure.length) + rules.width) return null;
  const core = fissure.core ?? fissure.length;
  const inCore = along <= core + rules.width * 0.5;
  const width = inCore ? rules.width : rules.trailWidth ?? rules.width;
  const across = Math.abs(dx * fissure.dir.z - dz * fissure.dir.x);
  if (across > width) return null;
  const low = Math.min(origin.y, fissure.level ?? origin.y);
  const high = Math.max(origin.y, fissure.level ?? origin.y);
  if (!(position.y - high <= rules.airborne && position.y >= low - rules.rise)) return null;
  return inCore ? 'core' : 'trail';
}
