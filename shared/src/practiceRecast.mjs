// The Practice Yard's recast gate. Practice is for practising: a knight should not stand about waiting out Gale
// Garner's cooldown to try it again. So in the yard an ability keeps its real cooldown (it starts, counts down and
// shows exactly as in a match, so the knight learns it) and, beside it, a short recast gate: once that has passed,
// the ability can be used again even though the real cooldown is still running. A use through the gate leaves the
// running cooldown alone (it does not start again each time, which would teach nothing); only a use once the real
// cooldown has actually run out starts a fresh one. Outside the Practice Yard the gate is never set nor read: a match
// keeps its ordinary cooldowns exactly. Current tuning (provisional).

import { rustedCooldown } from './rust.mjs';

export const PRACTICE_RECAST = Object.freeze({
  gateSec: 0.3,
  // Spell slot, Dash and sword technique; the field holds the real cooldown.
  keys: Object.freeze({ spell: 'spellReadyAt', dash: 'dashReadyAt', technique: 'swordTechniqueReadyAt' }),
});

/** Whether `ability` ('spell', 'dash', 'technique') may be used now: its real cooldown run out, or (in the yard) its gate open. */
export function recastReady(player, ability, nowSec, practice) {
  const field = PRACTICE_RECAST.keys[ability];
  if (!player || !field) return false;
  if (practice && ability==='technique' && nowSec<(player.practiceGate?.technique??-Infinity)) return false;
  if (nowSec >= (player[field] ?? 0)) return true;
  return Boolean(practice) && nowSec >= (player.practiceGate?.[ability] ?? -Infinity);
}

/** Whether the yard's gate is what lets `ability` be used now (its real cooldown still running): for the HUD's mark. */
export function practiceOverride(player, ability, nowSec, practice) {
  const field = PRACTICE_RECAST.keys[ability];
  return Boolean(practice) && Boolean(field) && nowSec < (player?.[field] ?? 0) && nowSec >= (player?.practiceGate?.[ability] ?? -Infinity);
}

/**
 * Record a use of `ability` at `nowSec`: a fresh real cooldown of `cooldownSec` if the last had run out (always, in a
 * match), the running one left alone if the yard's gate let it through; and in the yard, the gate shut for a moment.
 * `readyAt`: the gate opens no sooner than this (a spell still gathering in the palm, say).
 */
export function recordUse(player, ability, nowSec, cooldownSec, practice, { readyAt = nowSec } = {}) {
  const field = PRACTICE_RECAST.keys[ability];
  if (!player || !field) return;
  if (!practice || nowSec >= (player[field] ?? 0)) player[field] = nowSec + cooldownSec * rustedCooldown(player);
  if (practice) player.practiceGate = { ...(player.practiceGate ?? {}), [ability]: Math.max(readyAt, nowSec + PRACTICE_RECAST.gateSec) };
}

// The yard's siege machines (Bi-Bye-llista, Fight and Flight, Medescision, Drag-oon; So-fist-ication keeps its own
// rhythm): an empty magazine, a reload or a Skill's cooldown never stops a knight practising with them. Its attack and
// Skill go again through the same short gate (Fight and Flight's bolter at its own faster rate, never slowed), the real cooldowns still running and shown; ammunition and other stores
// spent through the gate stay at nothing, and only begin to refill once he has stopped (refillAfterSec after the last
// such use). A human operator in the Practice Yard only: a bot operator keeps real cooldowns, and a match never sees it.
export const PRACTICE_SIEGE = Object.freeze({ gateSec: PRACTICE_RECAST.gateSec, refillAfterSec: 0.5 });

/** Whether the yard's free use applies to this operator of a machine at all (Practice, a human at the controls). */
// (not in the tutorial, which teaches the real thing; nor where `room.realSiegeLimits` is set, for the rigs that measure them)
export function practiceSiege(room, operator) {
  return room?.mode === 'PRACTICE' && !room.localTutorial && !room.realSiegeLimits && operator?.actorKind === 'human';
}

/** Whether `key` ('attack', 'skill') of machine `m` may be used through the yard's gate now. */
export function practiceSiegeOpen(room, m, operator, key, nowSec) {
  return practiceSiege(room, operator) && Boolean(m) && nowSec + 1e-8 >= (m.practiceGate?.[key] ?? -Infinity);
}

/** A use through the gate: shut it for a moment, and (stores spent past empty) hold back refills until he stops. */
export function practiceSiegeUse(m, key, nowSec, { spent = true } = {}) {
  if (!m) return;
  m.practiceGate = { ...(m.practiceGate ?? {}), [key]: nowSec + PRACTICE_SIEGE.gateSec };
  if (spent) m.practiceFreeAt = nowSec;
}

/** Whether a machine's stores may refill now: not while its operator is still using them through the yard's gate. */
export function practiceSiegeRefills(m, nowSec) {
  return !(nowSec - (m?.practiceFreeAt ?? -Infinity) < PRACTICE_SIEGE.refillAfterSec);
}

/**
 * A cooldown check with the yard's gate beside it: ready if `readyAt` has passed; otherwise, for a human operator in
 * the yard with the gate open, ready too (and the gate shut for a moment). The real cooldown is left alone.
 */
export function siegeReady(room, m, operator, readyAt, nowSec, key = 'skill') {
  if (nowSec + 1e-8 >= (readyAt ?? 0)) return true;
  if (!practiceSiegeOpen(room, m, operator, key, nowSec)) return false;
  practiceSiegeUse(m, key, nowSec, { spent: false });
  return true;
}
