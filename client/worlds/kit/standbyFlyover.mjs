// Pure camera trajectory math for the Standby / Travel Tent rapid fly-over gag.
// When Spellblade A vanishes into "STANDBY, SPELLBLADE" / "ENTER", the camera rapidly arcs
// across the map to the "EXIT" tent where Spellblade B walks straight out with identical gear.

export const STANDBY_FLYOVER_DURATION_MS = 520;

export function createStandbyFlyover(event, nowMs = 0) {
  if (!event?.entryPos || !event?.exitPos) return null;
  const from = { x: event.entryPos.x, y: (event.entryPos.y ?? 0) + 2.6, z: event.entryPos.z };
  const to = { x: event.exitPos.x, y: (event.exitPos.y ?? 0) + 1.65, z: event.exitPos.z };
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  return {
    from,
    to,
    startMs: nowMs,
    durationMs: Math.max(360, Math.min(720, STANDBY_FLYOVER_DURATION_MS + dist * 4)),
    apexLift: Math.max(6, Math.min(16, dist * 0.28)),
  };
}

/** Sample camera position and look-at target at `nowMs`. Returns null once completed. */
export function sampleStandbyFlyover(flyover, nowMs) {
  if (!flyover) return null;
  const raw = (nowMs - flyover.startMs) / flyover.durationMs;
  if (raw >= 1) return null;
  const t = Math.max(0, raw);
  // Smooth cubic ease-in-out for a brisk, theatrical whip-pan across the arena.
  const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const arc = Math.sin(ease * Math.PI) * flyover.apexLift;
  const pos = {
    x: flyover.from.x + (flyover.to.x - flyover.from.x) * ease,
    y: flyover.from.y + (flyover.to.y - flyover.from.y) * ease + arc,
    z: flyover.from.z + (flyover.to.z - flyover.from.z) * ease,
  };
  // Look slightly ahead along the path toward the EXIT tent doorway.
  const lt = Math.min(1, ease + 0.14);
  const lArc = Math.sin(lt * Math.PI) * (flyover.apexLift * 0.55);
  const look = {
    x: flyover.from.x + (flyover.to.x - flyover.from.x) * lt,
    y: flyover.from.y + (flyover.to.y - flyover.from.y) * lt + lArc - 0.35,
    z: flyover.from.z + (flyover.to.z - flyover.from.z) * lt,
  };
  return { pos, look, t, ease };
}
