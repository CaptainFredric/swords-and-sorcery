// Infucision's infusions: what a loaded harpoon does to the Spellblade it strikes. Chosen in the Armory (any or all of
// the five, in order); in a match each press of Skill loads the next of them into the breech, one every few seconds, for
// Supply. Every load rides together and resolves on the one strike: enemies take the harm, allies the help. A further
// load of an element already aboard costs more Supply than the last, and extends its effect by less (Gale: a harder
// shove, another Tailwind); MEDESCISION_INFUSION_TEXT.stack says what, element by element.
//
// Each effect is the game's own: a Fireball's burn, a Frostfire's chill, a shove, Sheathe in Steel, Shocking Conduct.
import { spellFor, burnFrom, chillFrom, strongerChill } from '../src/spells.mjs';
import { STEEL, callSteel, steelStrength } from '../src/steel.mjs';
import { directConduct, mergeConduct, ONE_HIT_CONDUCT } from '../src/oneHitStatus.mjs';
import { shoveBody } from '../src/movement.mjs';
import { grantTailwind } from '../src/tailwind.mjs';
import { MEDESCISION_INFUSION_IDS, normalizeMedescisionInfusions } from '../src/siegeLoadout.mjs';

export { MEDESCISION_INFUSION_IDS };
export const MEDESCISION_INFUSION_NAMES = Object.freeze({ fire: 'Fire', frost: 'Frost', gale: 'Gale', steel: 'Steel', spark: 'Spark' });

export const INFUSION = Object.freeze({
  cooldownSec: 6,       // from one load to the next
  supplyCost: 25,       // a load (Supply is the bed's tank too); one of an element already aboard, as much again for each
  repeat: 0.7,          // what each further load of an element adds to its effect, against the one before it
  tailwinds: 3,         // the most boosted jumps or Dashes one harpoon grants
  treatment: 70,        // the healing an ally receives, once per harpoon however many loads
  deliverSec: 3,        // over this long
  fireDeliverSec: 1.5,  // with Fire aboard: the healing lands faster
  burstRadius: 4.2,     // Fire on an enemy: the harpoon's head bursts (one load; burstOf: more for each further one)
  burstDamage: 16,      // to whoever it struck and all near them; less toward the edge of it (burstAt)
  burstGrow: 0.25,      // the burst's reach, for each further load's worth: a third load's burst reaches ~5.5 m
  burstShove: 5,        // whoever is near is thrown back from it (m/s, at its heart); the one on the hook is held by it
  catchRadius: 0.7,     // a spell in flight this near the harpoon's head is caught on it
  galeShove: 8,         // Gale on an enemy: shoved away from the carriage (m/s), more for each further load
  galeLift: 3,             // (Gale on an ally: Tailwind, shared/src/tailwind.mjs)
});

/** Fire's burst for n loads of it: its reach and its damage (both grow with each further load, as the Burn does). */
export const burstOf = (n) => { const w = infusionWorth(Math.max(1, n)); return { radius: INFUSION.burstRadius * (1 + INFUSION.burstGrow * (w - 1)), damage: Math.round(INFUSION.burstDamage * w) }; };

/** What of the burst reaches this far from its heart: all of it to halfway out, half at the edge. */
export const burstAt = (burst, away) => 1 - 0.5 * Math.max(0, Math.min(1, (away / burst.radius - 0.5) / 0.5));
/** Fire going off at `point` (n loads of it): everyone in `near` is hurt, thrown back, and set alight if close. held: the one on the hook. */
export function burstFire(room, m, point, near, n, nowSec, applyDamage, held = null) {
  const burst = burstOf(n);
  for (const o of near) {
    const dx = o.position.x - point.x, dz = o.position.z - point.z, flat = Math.hypot(dx, dz), away = o === held ? 0 : Math.hypot(flat, o.position.y + 0.9 - point.y), share = burstAt(burst, away);
    const throwBack = INFUSION.burstShove * share, push = o === held || flat < 0.05 ? null : { x: dx / flat * throwBack, y: 2.4 * share, z: dz / flat * throwBack };
    applyDamage?.(room, m.operatorId, o.id, Math.round(burst.damage * share), 'medescision-infucision', nowSec, push, {});
    // (caught close: it catches, a Fireball's Burn, as long as the loads make it)
    if (o !== held && (o.alive === false || away > burst.radius * 0.6)) continue;
    const burn = burnFrom(spellFor('fireball'), 1, m.operatorId, nowSec);
    if (burn) { burn.licksLeft = Math.round(burn.licksLeft * infusionWorth(n)); burn.until = nowSec + burn.interval * burn.licksLeft; o.burn = burn; }
  }
  return burst;
}

// What the world gives the hook (Infucision only; one load of each element a flight, free: the world paid for it).
/** The element a spell in flight carries (a Gale is no projectile: its gust is caught as it blows, galeOn). */
export const SPELL_ELEMENT = Object.freeze({ fireball: 'fire', coreflagration: 'fire', ember: 'fire', vortexFire: 'fire', vortexBlaze: 'fire', frostfire: 'frost', frostMote: 'frost', sleet: 'frost', hailstone: 'frost' });
/** A Natural Disaster field's tiers, as the infusions they give. */
export const FIELD_ELEMENT = Object.freeze({ fire: 'fire', frost: 'frost', gale: 'gale', lightning: 'spark', steel: 'steel' });
/** The elements an enemy carries, wound in to the carriage: Burn, Chill, Shocking Conduct, Steel, a Tailwind. */
export function elementsOn(p, nowSec) {
  const out = [];
  if (p.burn && (p.burn.licksLeft ?? 0) > 0) out.push('fire');
  if (p.chill && (p.chill.until ?? 0) > nowSec) out.push('frost');
  if (p.tailwind) out.push('gale');
  if (steelStrength(p.steel, nowSec) > 0) out.push('steel');
  if (p.electricalBacklash) out.push('spark');
  return out;
}

/** What each element does (the Armory's infusion panel). `stack`: what a further load of the same element adds. */
export const MEDESCISION_INFUSION_TEXT = Object.freeze({
  fire: { enemy: 'Explodes on impact: heavy damage to them and everyone near them, who are thrown back and catch Burn. Also explodes when it lands near an enemy or strikes an enemy siege machine.', ally: 'Removes Chill and doubles the treatment rate.',
    stack: 'A longer Burn and a bigger, harder explosion. No added effect on allies.' },
  frost: { enemy: 'Inflicts Chill.', ally: 'Extinguishes Burn.',
    stack: 'A longer Chill. No added effect on allies.' },
  gale: { enemy: 'Knocks them away from Medescision.', ally: 'Grants Tailwind: their next jump or Dash carries further, and they fall slowly until they land.',
    stack: 'A harder knockback, or one more boosted jump or Dash for an ally.' },
  steel: { enemy: 'Removes Sheathed in Steel.', ally: 'Refreshes their Steel. Without Steel, grants Steel that is already decaying.',
    stack: 'Refreshed Steel stays fully hardened longer; granted Steel decays more slowly. No added effect on enemies.' },
  spark: { enemy: 'Inflicts Shocking Conduct.', ally: 'Grants Jolt: spell and Dash cooldowns are refreshed.',
    stack: 'A longer Shocking Conduct. No added effect on allies.' },
});

/** The same in a few words, for the HUD of whoever is loading, aiming or struck. */
export const MEDESCISION_INFUSION_SHORT = Object.freeze({
  fire: Object.freeze({ enemy: 'Explosion and Burn', ally: 'Heals twice as fast, cures Chill' }),
  frost: Object.freeze({ enemy: 'Chill', ally: 'Puts out Burn' }),
  gale: Object.freeze({ enemy: 'Knocked away', ally: 'Tailwind' }),
  steel: Object.freeze({ enemy: 'Steel stripped', ally: 'Steel' }),
  spark: Object.freeze({ enemy: 'Shocking Conduct', ally: 'Spell and Dash ready' }),
});

/** Supply for a load of `kind` with these already aboard: there is no set number of loads, only what they cost. */
export const infusionCost = (aboard, kind) => INFUSION.supplyCost * (1 + (aboard ?? []).filter((k) => k === kind).length);
/** How many loads' worth n loads of one element come to: 1, 1.7, 2.2, 2.5 … (never more than 3⅓). */
export const infusionWorth = (n) => (n > 0 ? (1 - INFUSION.repeat ** n) / (1 - INFUSION.repeat) : 0);
/** The ids, valid and in order, without repeats (the Armory's default when none). */
export const normalizeInfusions = normalizeMedescisionInfusions;

const counts = (loads) => loads.reduce((c, k) => ((c[k] = (c[k] ?? 0) + 1), c), {});

/**
 * The strike: `target` met by a loaded harpoon. `ally`: whether they are on the operator's side. Returns what was
 * delivered (for the event). deps: { applyDamage, enemiesNear(point, radius) }.
 */
export function deliverInfusions(room, m, target, ally, payload, nowSec, deps = {}) {
  const n = counts(payload.loads ?? []), delivered = [];
  if (!ally) {
    if (n.fire) {
      const at = { x: target.position.x, y: target.position.y + 0.9, z: target.position.z };
      const near = deps.enemiesNear?.(at, burstOf(n.fire).radius) ?? [], burst = burstFire(room, m, at, near.includes(target) ? near : [target, ...near], n.fire, nowSec, deps.applyDamage, target);
      room.events?.push({ type: 'medescision', kind: 'infucisionBurst', machineId: m.id, at: nowSec, point: { x: target.position.x, y: target.position.y + 1, z: target.position.z }, radius: Math.round(burst.radius * 100) / 100, loads: n.fire, on: 'player' });
      delivered.push('fire');
    }
    if (n.frost) {
      const chill = chillFrom(spellFor('frostfire'), 1, nowSec);
      if (chill) { chill.until = nowSec + (chill.until - nowSec) * infusionWorth(n.frost); target.chill = strongerChill(target.chill, chill, nowSec); }
      delivered.push('frost');
    }
    if (n.gale) {
      const dx = target.position.x - m.x, dz = target.position.z - m.z, d = Math.hypot(dx, dz) || 1;
      const push = INFUSION.galeShove * (1 + 0.5 * (infusionWorth(n.gale) - 1));
      shoveBody(target, { x: dx / d * push, y: INFUSION.galeLift, z: dz / d * push });
      target.lastKnockbackAt = nowSec; target.lastKnockbackBy = m.operatorId; target.lastKnockbackSource = 'medescision-gale';
      delivered.push('gale');
    }
    if (n.steel) { if (target.steel) target.steel = null; delivered.push('steel'); }
    if (n.spark) {
      const offered = { ...directConduct(m.operatorId, nowSec), seconds: ONE_HIT_CONDUCT.seconds * infusionWorth(n.spark) };
      const merged = mergeConduct(target.electricalBacklash, offered, nowSec);
      if (merged !== target.electricalBacklash) {
        target.electricalBacklash = merged;
        room.events?.push({ type: 'oneHitConduct', playerId: target.id, sourceId: m.operatorId, initial: Math.round(merged.initial * 10) / 10, at: nowSec });
      }
      delivered.push('spark');
    }
    return delivered;
  }
  // an ally: the treatment, then each element's help
  const sec = n.fire ? INFUSION.fireDeliverSec : INFUSION.deliverSec;
  target.medescisionInfusion = { healLeft: payload.treatment ?? INFUSION.treatment, rate: (payload.treatment ?? INFUSION.treatment) / sec, operatorId: m.operatorId, machineId: m.id };
  delivered.push('treatment');
  if (n.fire) { target.chill = null; delivered.push('fire'); }
  if (n.frost) { target.burn = null; delivered.push('frost'); }
  if (n.gale) { target.tailwind = grantTailwind(nowSec, Math.min(n.gale, INFUSION.tailwinds)); delivered.push('gale'); }
  if (n.steel) {
    if (steelStrength(target.steel, nowSec) > 0) {
      // refreshed: hardened afresh (a further load holds it hardened longer)
      const fresh = callSteel(nowSec);
      target.steel = { ...fresh, fullUntil: fresh.fullUntil + STEEL.fullSec * (infusionWorth(n.steel) - 1) };
    } else {
      // granted: the same length of armour, but already wearing off, as Steel is once it has been struck
      target.steel = { calledAt: nowSec, fullUntil: nowSec, struck: true, fadeSec: (STEEL.fullSec + STEEL.fadeSec) * infusionWorth(n.steel) };
    }
    delivered.push('steel');
  }
  if (n.spark) {
    target.spellReadyById ??= {};
    for (const id of Object.keys(target.spellReadyById)) target.spellReadyById[id] = Math.min(target.spellReadyById[id], nowSec);
    if (Number.isFinite(target.spellReadyAt)) target.spellReadyAt = Math.min(target.spellReadyAt, nowSec);
    if (Number.isFinite(target.dashReadyAt)) target.dashReadyAt = Math.min(target.dashReadyAt, nowSec);
    delivered.push('spark');
  }
  return delivered;
}
