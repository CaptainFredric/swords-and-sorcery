import { combatActionPolicy } from '../../shared/src/combatActionPolicy.mjs';
import { PLUNGE } from '../../shared/src/plunge.mjs';
import { spellFor } from '../../shared/src/spells.mjs';
import { disasterOver } from './disasterShown.mjs';
import { chainPresentation } from './swordChainPresentation.mjs';

export const CAST_RELEASE_PHASE = 0.6;
const CAST_RECOVERY_SECONDS = 0.26;
export function resolveSpellbladeState(player, serverNow, castPoseUntil = 0, castPoseStartAt = -Infinity) {
  if (!player?.alive) return 'dead';
  if ((player.staggerUntil ?? 0) > serverNow) return 'stagger';
  // a Blister Ballet (lit, or spinning): the knight is the spin
  if (player.ultimateState?.id === 'vortex') return 'vortex';
  // The elemental Disaster is a single committed sword stroke, not idle locomotion.
  if (player.ultimateState?.id === 'one_hit_of_wonders' && !disasterOver(player, serverNow)) return 'one-hit';
  // bracing into Sunder: the sword going up overhead, from the moment its key is pressed
  if (player.ultimateState?.id === 'sunder' && player.ultimateState.phase === 'startup' && serverNow < (player.ultimateState.commitAt ?? -Infinity)) return 'brace';
  // coming down on his sword (shared/src/plunge.mjs), and the blow itself, until he is about something else
  if (player.plunge) return 'plunge';
  if (combatActionPolicy(player, serverNow).concurrent && player.attackActive) return 'attack';
  if ((player.dashUntil ?? 0) > serverNow) return 'dash';
  if (player.guarding) return 'guard';
  if (player.attackActive) return 'attack';
  if (serverNow >= castPoseStartAt && castPoseUntil > serverNow) return 'cast';
  if (player.plungeDown && serverNow - player.plungeDown.at < PLUNGE.shownSec) return 'plunge';
  // a chain the server has finished (run out, or let go) still has its last swing to play out: the heavy strike's
  // follow-through, a let-go strike's way home
  if (!player.attackSlam && chainPresentation(player, serverNow)?.recovering) return 'attack';

  const velocity = player.velocity ?? { x: 0, y: 0, z: 0 };
  if (Math.abs(velocity.y ?? 0) > 0.45) return 'air';
  const horizontal = Math.hypot(velocity.x ?? 0, velocity.z ?? 0);
  if (player.sprinting && horizontal > 0.8) return 'sprint';
  if (horizontal > 0.8) return 'run';
  return 'idle';
}

export function castPoseWindowFromEvent(event) {
  if (event?.type !== 'spellCast' || !Number.isFinite(event.at)) return null;
  const deadline = Number.isFinite(event.castEndsAt) ? event.castEndsAt : event.at + spellFor(event.spell).gatherSec;
  const releaseAt = Math.max(event.at, deadline);
  return { startAt: event.at, releaseAt, endAt: releaseAt + CAST_RECOVERY_SECONDS };
}

export function castPoseWindowFromSnapshot(player, now) {
  if (!player.castingSpell || !(player.castEndsAt > now) || !Number.isFinite(player.castEndsAt)) return null;
  const startAt = player.castStartedAt > 0
    ? player.castStartedAt : player.castEndsAt - spellFor(player.castingSpell).gatherSec;
  return castPoseWindowFromEvent({ type: 'spellCast', at: startAt, castEndsAt: player.castEndsAt });
}

/** Sample the same release pose for spells with different gather times. */
export function castClipPhase(now, startAt, releaseAt) {
  if (now < releaseAt) return CAST_RELEASE_PHASE * Math.max(0, (now - startAt) / (releaseAt - startAt));
  const recovery = Math.min(1, (now - releaseAt) / CAST_RECOVERY_SECONDS);
  return CAST_RELEASE_PHASE + (1 - CAST_RELEASE_PHASE) * recovery;
}

export function castPoseDeadlineFromEvent(event, currentDeadline = 0) {
  const window = castPoseWindowFromEvent(event);
  return window ? Math.max(currentDeadline, window.endAt) : currentDeadline;
}

export function bufferedServerTime(a, b, renderTimeMs) {
  const first = a ?? b;
  const second = b ?? a;
  if (!first || !second) return 0;

  const clientSpanMs = second.at - first.at;
  if (clientSpanMs > 0 && renderTimeMs >= first.at && renderTimeMs <= second.at) {
    const t = (renderTimeMs - first.at) / clientSpanMs;
    return first.serverTime + (second.serverTime - first.serverTime) * t;
  }

  const anchor = renderTimeMs >= second.at ? second : first;
  const extrapolationSec = Math.max(-0.25, Math.min(0.25, (renderTimeMs - anchor.at) / 1000));
  return anchor.serverTime + extrapolationSec;
}

export function attackMotion(player, serverNow) {
  const elapsed = Math.max(0, serverNow - (player.attackStartedAt ?? serverNow));
  const cycle = elapsed % 2.08;
  const slot = cycle < 0.72 ? 0 : cycle < 1.44 ? 1 : 2;
  // a chain begun Sundering: every strike is the heavy one's slam, timed to its own contact
  const slam = Boolean(player.attackSlam);
  const strike = slam ? 2 : slot;
  const start = slam ? [0.4, 1.1, 1.8][slot] - 0.36 : slot === 0 ? 0 : slot === 1 ? 0.72 : 1.44;
  const duration = strike === 2 ? 0.64 : 0.72;
  const local = Math.max(0, Math.min(1, (cycle - start) / duration));
  const swing = Math.sin(local * Math.PI);
  return { strike, local, swing };
}

export function concurrentPresentation(player, now, castUntil = player?.castEndsAt ?? 0, castStart = -Infinity) {
  const policy = combatActionPolicy(player, now);
  const available = policy.concurrent && player?.alive && (player.staggerUntil ?? 0) <= now;
  return {
    concurrent: available,
    attack: available && Boolean(player.attackActive),
    guard: available && Boolean(player.guarding),
    cast: available && now >= castStart && castUntil > now,
    dash: available && (player.dashUntil ?? 0) > now,
  };
}
