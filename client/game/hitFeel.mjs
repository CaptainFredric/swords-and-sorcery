// How a landed blow should feel: where its burst appears, how long the attacker's swing freezes, how hard the view
// kicks. Pure, so it can be tested; GameRuntime plays the result.

import { aimFrame, bladeDirection } from '../../shared/src/blade.mjs';
import { ELEMENTAL_SLASH, SPIN, STAB } from '../../shared/src/combat.mjs';

const CHEST = 1.2;

/**
 * Which way the blade was travelling as it met (a unit world vector), from the attacker's aim and the cut (0 forehand,
 * 1 backhand, 2 the chop): the server's own blade (shared/src/blade.mjs) at its contact, a hair either side. Sparks are
 * thrown along it, the slash's arc drawn across it: a blow seen going the way it went.
 */
export function cutTravel(kind = 0, yaw = 0, pitch = 0) {
  const frame = aimFrame(yaw, pitch);
  const a = bladeDirection(kind, -0.004, frame);
  const b = bladeDirection(kind, 0.004, frame);
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const l = Math.hypot(d.x, d.y, d.z);
  // (a stab goes straight in along the aim)
  if (l < 1e-6) return bladeDirection(kind, 0, frame);
  return { x: d.x / l, y: d.y / l, z: d.z / l };
}

/**
 * Which of the ordinary cuts (0 forehand, 1 backhand, 2 the heavy chop) a strike lands like. Spells & Chivalry's: the
 * stab is a quick blow, the elemental slash the heavy one, the spin a light one going through.
 */
export function landsLike(kind = 0) {
  return kind === STAB ? 0 : kind === ELEMENTAL_SLASH ? 2 : kind === SPIN ? 1 : kind;
}

/** Where a blow lands: the victim's chest, pulled a little toward the attacker so the burst sits on the armour. */
export function impactPoint(victim, attacker) {
  if (!victim) return null;
  const dx = (attacker?.x ?? victim.x) - victim.x;
  const dz = (attacker?.z ?? victim.z) - victim.z;
  const length = Math.hypot(dx, dz);
  const pull = length > 1e-6 ? 0.32 / length : 0;
  return { x: victim.x + dx * pull, y: victim.y + CHEST, z: victim.z + dz * pull };
}

/** The blow's direction on the ground plane, attacker to victim (straight ahead of the victim if unknown). */
export function blowDirection(victim, attacker) {
  const dx = (victim?.x ?? 0) - (attacker?.x ?? 0);
  const dz = (victim?.z ?? 0) - (attacker?.z ?? 0);
  const length = Math.hypot(dx, dz);
  return length > 1e-6 ? { x: dx / length, z: dz / length } : { x: 0, z: 1 };
}

/**
 * Hit-stop for the attacker's first-person swing: a short freeze sells the contact. The heavy third strike holds
 * longer, a killing blow longest; a glancing blow (quality below 1) barely catches. Never long enough to desync the
 * swing from the server's strike timing.
 */
export function hitstopSeconds({ strike = 0, kill = false, quality = 1, quick = false } = {}) {
  // (the spin goes on round through whoever it meets: held, it would have to leap a sixth of a turn to catch up)
  if (strike === SPIN) return 0;
  if (kill) return 0.11;
  return (quick ? 0.028 : landsLike(strike) >= 2 ? 0.075 : 0.05) * (0.35 + 0.65 * clamp01(quality));
}

/** How strongly the attacker's view and arms kick on contact (0..1): less when the blade only glanced. */
export function hitKick({ strike = 0, kill = false, quality = 1, quick = false } = {}) {
  if (kill) return 1;
  return (quick ? 0.28 : landsLike(strike) >= 2 ? 0.8 : 0.5) * (0.5 + 0.5 * clamp01(quality));
}

/**
 * The attacker's body seen from outside holds still for an instant as his blow lands (as the first-person arms do),
 * then catches back up with his chain before its next swing: the time his body is shown at, `now` seconds, a blow
 * having landed at `stop.at` and held `stop.hold`. Only the body's pose is held: no contact, no timing of the server's.
 */
export const BODY_HITSTOP = Object.freeze({ catchUp: 0.16 });
export function hitstopShownAt(now, stop) {
  if (!stop || !Number.isFinite(stop.at) || !(stop.hold > 0)) return now;
  const e = now - stop.at;
  if (e <= 0) return now;
  if (stop.rebound) return reboundShownAt(now, stop);
  if (e < stop.hold) return stop.at;
  const span = stop.hold + BODY_HITSTOP.catchUp;
  if (e < span) return stop.at + (e - stop.hold) * (span / BODY_HITSTOP.catchUp);
  return now;
}

/**
 * A blow caught on a guard, on the attacker's body: the blade stops on the guard, is thrown back the way it came
 * (`back` seconds of its own swing, over `give`), then comes through as he gathers the next cut, caught up well before
 * that cut begins. Without it his sword sails on through the guard that stopped it. A heavier blow is caught longer.
 * A spin is not thrown back (null): it is already on its way round.
 */
export const REBOUND = Object.freeze({ hold: 0.04, heavyHold: 0.06, give: 0.1, back: 0.07, catchUp: 0.26 });
export function reboundStop(at, { strike = 0 } = {}) {
  if (strike === SPIN) return null;
  return { at, hold: landsLike(strike) >= 2 ? REBOUND.heavyHold : REBOUND.hold, rebound: true };
}
function reboundShownAt(now, stop) {
  const e = now - stop.at - stop.hold;
  if (e < 0) return stop.at;
  if (e < REBOUND.give) {
    const t = 1 - e / REBOUND.give;
    return stop.at - REBOUND.back * (1 - t * t);
  }
  const t = (e - REBOUND.give) / REBOUND.catchUp;
  if (t >= 1) return now;
  const from = stop.at - REBOUND.back, to = stop.at + stop.hold + REBOUND.give + REBOUND.catchUp;
  // (from rest, and into step with the chain: never past it)
  return from + (to - from) * t * t * (3 - 2 * t) + REBOUND.catchUp * t * t * (t - 1);
}

/** How hard a sword blow throws the one it lands on, by how cleanly it caught them: a scrape turns a shoulder, a clean cut the body. */
export function flinchScale(quality = 1) {
  return 0.5 + 0.7 * clamp01(quality);
}

/** Whether a blow reads as glancing (a scrape across the armour rather than a clean cut): the low end of the range. */
export function glancing(quality) {
  return Number.isFinite(quality) && quality < 0.4;
}

// a blow on Sheathed in Steel: one full clang, then only small ticks for any more within its ring (a burn's licks and
// other lingering hurts make no clang at all)
export const STEEL_HIT = Object.freeze({ ringSec: 0.25, least: 0.02 });

/**
 * How a damage word landing on hardened plate is shown: null (no plate, or a lingering hurt such as a burn's lick),
 * or { strength (0..1, how hard the plate still is), full (a full clang; false: a small tick) }. `lastClangAt`: when
 * this body's plate last clanged (seconds, the same clock as `now`).
 */
export function steelHitFeel(event, { lastClangAt = -Infinity, now = 0 } = {}) {
  const strength = Number(event?.steel) || 0;
  if (strength < STEEL_HIT.least || !(event.amount > 0) || event.source === 'burn') return null;
  return { strength: Math.min(1, strength), full: now - lastClangAt >= STEEL_HIT.ringSec };
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1));
}
