// Full Lightning's step with Steel in it: he goes from the one place to the other in his plate, and everyone the way
// leads through is rammed (steelRam.mjs), each of them once. Unlike a Steel dash it stops for nobody, and it throws
// them off the line of it to whichever side they stood. Whoever the slam he lands with has caught is not rammed too.
// A guard facing where he came from braces, as against any ram. Pure; shared/sim/combat.mjs makes it happen. Tuning.
import { ramEffect } from './steelRam.mjs';

export const STEP_RAM = Object.freeze({
  damage: 12, shove: 5.5, lift: 1.2, stagger: 36,
  guard: Object.freeze({ stamina: 28, shove: 0.45, stagger: 0.4 }),
  reach: 1,            // metres either side of the way
  vertical: 1.2,
  aside: 0.85,         // how much of the throw is off the line; the rest is along it
});

/** How hard a step with these infusions rams: 0 (not at all), half with Half Steel, 1 with Full. */
export const stepRamStrength = (tiers) => ((tiers?.lightning ?? 0) < 2 ? 0 : Math.min(2, Math.max(0, tiers?.steel ?? 0)) / 2);
export const stepRamEffect = (strength, guarded = false) => ramEffect(strength, { guarded }, STEP_RAM);

/**
 * Everyone the way from `from` to `to` (feet) leads through, in the order it comes to them: [{ id, t (0..1), at (feet on
 * the way), push (unit, across the ground: which way they are thrown) }]. bodies: [{ id, position (feet) }].
 */
export function stepRammed(from, to, bodies, rules = STEP_RAM) {
  const dx = to.x - from.x, dz = to.z - from.z, flat = Math.hypot(dx, dz);
  if (!(flat > 0.5)) return [];
  const ux = dx / flat, uz = dz / flat, met = [];
  for (const { id, position: p } of bodies) {
    const rx = p.x - from.x, rz = p.z - from.z;
    const along = rx * ux + rz * uz, off = rz * ux - rx * uz;
    if (along <= 0 || along > flat + rules.reach || Math.abs(off) > rules.reach) continue;
    const t = Math.min(1, along / flat), y = from.y + (to.y - from.y) * t;
    if (Math.abs(p.y - y) > rules.vertical) continue;
    // (dead in the way: to his right, always the same)
    const side = off < 0 ? -1 : 1;
    const x = -uz * side * rules.aside + ux * (1 - rules.aside), z = ux * side * rules.aside + uz * (1 - rules.aside), n = Math.hypot(x, z);
    met.push({ id, t, at: { x: from.x + dx * t, y, z: from.z + dz * t }, push: { x: x / n, z: z / n } });
  }
  return met.sort((a, b) => a.t - b.t);
}
