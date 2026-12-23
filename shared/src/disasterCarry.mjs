// Steel at its full in an All-Natural Disaster is weight that does not let go. Full Gale's wave no longer throws whoever it
// strikes aside: it takes them along on its edge to wherever it ends, and what waits there is the explosion. Full
// Lightning's step does the same with whoever it passes through: they come out of it where he does, under the slam. A
// raised guard (or a shield) that met it is not carried. Pure; shared/sim/combat.mjs makes it happen. Tuning.
export const DISASTER_CARRY = Object.freeze({
  ahead: 0.55,                       // metres before the wave's edge
  places: Object.freeze([0, 0.6, -0.6, 1.2, -1.2, 0.3, -0.3]), // to its right, by the order they were taken
  reach: 1.35,                       // (someone the slam already struck is picked up this near its middle)
  reelSec: 0.2,                      // nothing of their own can be begun while it has them, nor for this long after
  wall: 0.6,                         // set down this far short of what stopped it
  damage: 12, shove: 5.5, lift: 4.4, // the explosion they were brought to
  most: 7,
  sweep: Object.freeze({ before: 0.95, apart: 0.7, reelSec: 0.3, lift: 7.5 }), // where a step puts them down, and (in the air) up
});

export const waveCarries = (tiers) => (tiers?.gale ?? 0) >= 2 && (tiers?.steel ?? 0) >= 2;
export const stepCarries = (tiers) => (tiers?.lightning ?? 0) >= 2 && (tiers?.steel ?? 0) >= 2;

/** Where the wave has a knight it carries (their feet), by the place they were given on its edge. */
export function carriedPlace(at, direction, index = 0, rules = DISASTER_CARRY) {
  const flat = Math.hypot(direction.x, direction.z), right = flat > 1e-4 ? { x: -direction.z / flat, z: direction.x / flat } : { x: 1, z: 0 };
  const aside = rules.places[index % rules.places.length];
  return { x: at.x + direction.x * rules.ahead + right.x * aside, y: at.y + direction.y * rules.ahead - 1, z: at.z + direction.z * rules.ahead + right.z * aside };
}

/** Where a step sets down whoever it swept up: just before him, side by side, still facing the way he came. */
export function sweptPlace(from, to, index = 0, rules = DISASTER_CARRY.sweep) {
  const dx = to.x - from.x, dz = to.z - from.z, flat = Math.hypot(dx, dz) || 1, aside = rules.apart * Math.ceil(index / 2) * (index % 2 ? 1 : -1);
  return { x: to.x + dx / flat * rules.before - dz / flat * aside, y: to.y, z: to.z + dz / flat * rules.before + dx / flat * aside };
}

/** Their own view of it between two snapshots: on with the wave, never further than the host has promised. */
export function carriedNow(carry, nowSec) {
  if (!carry || nowSec >= carry.until) return null;
  const dt = Math.max(0, Math.min(0.12, nowSec - carry.at));
  return { x: carry.position.x + carry.velocity.x * dt, y: carry.position.y + carry.velocity.y * dt, z: carry.position.z + carry.velocity.z * dt };
}
