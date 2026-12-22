// Pure camera trajectory math for the Standby / Travel Tent third-person fly-over gag.
// 1. Pull cleanly into a third-person establishing shot outside the Entry tent ("STANDBY, SPELLBLADE").
// 2. Sweep briskly (not zip-zip) over the rooftops toward the Exit tent ("EXIT").
// 3. Frame the emerging Spellblade walking out in third person, then sweep smoothly behind their shoulders.
// Restores the player's prior view mode (first person or third person) once finished.

export const STANDBY_FLYOVER_DURATION_MS = 1650;

const smoothstep = (x) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

const forwardOf = (yaw = 0) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

const lerp = (a, b, t) => a + (b - a) * t;

const lerpVec = (a, b, t) => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  z: lerp(a.z, b.z, t),
});

export function createStandbyFlyover(event, nowMs = 0, { priorThirdPerson = false } = {}) {
  if (!event?.entryPos || !event?.exitPos) return null;
  const entryTent = event.entryTentPos ?? event.entryPos;
  const exitTent = event.exitTentPos ?? event.exitPos;
  const hasEntryFacing = Number.isFinite(event.entryFacing);
  const hasExitFacing = Number.isFinite(event.exitFacing);
  const entryDir = hasEntryFacing ? forwardOf(event.entryFacing) : { x: 0, z: 1 };
  const exitDir = hasExitFacing ? forwardOf(event.exitFacing) : { x: 0, z: 1 };
  const exitRight = { x: -exitDir.z, z: exitDir.x };

  // Third-person framing outside Entry tent looking in at its doorway.
  const entryCam = {
    x: entryTent.x + entryDir.x * 5.2,
    y: (entryTent.y ?? event.entryPos.y ?? 0) + 2.6,
    z: entryTent.z + entryDir.z * 5.2,
  };
  const entryLook = {
    x: entryTent.x + entryDir.x * 0.4,
    y: (entryTent.y ?? event.entryPos.y ?? 0) + 1.4,
    z: entryTent.z + entryDir.z * 0.4,
  };

  // Three-quarter establishing angle in front of the EXIT tent watching the other Spellblade walk out.
  const revealCam = {
    x: exitTent.x + exitDir.x * 5.6 + exitRight.x * 2.5,
    y: (exitTent.y ?? event.exitPos.y ?? 0) + 2.35,
    z: exitTent.z + exitDir.z * 5.6 + exitRight.z * 2.5,
  };
  const revealLook = {
    x: event.exitPos.x,
    y: (event.exitPos.y ?? 0) + 1.35,
    z: event.exitPos.z,
  };

  // Elevated behind-the-shoulders settle, just over the Exit tent's front gable (its ridge pole tops out at 3.0 m).
  const settleCam = {
    x: event.exitPos.x - exitDir.x * 1.6,
    y: (event.exitPos.y ?? 0) + 3.75,
    z: event.exitPos.z - exitDir.z * 1.6,
  };
  const settleLook = {
    x: event.exitPos.x + exitDir.x * 4.2,
    y: (event.exitPos.y ?? 0) + 1.45,
    z: event.exitPos.z + exitDir.z * 4.2,
  };

  const dist = Math.hypot(exitTent.x - entryTent.x, exitTent.z - entryTent.z);
  const durationMs = Math.max(1500, Math.min(2200, STANDBY_FLYOVER_DURATION_MS + dist * 12));
  return {
    from: entryCam,
    fromLook: entryLook,
    reveal: revealCam,
    revealLook,
    to: settleCam,
    toLook: settleLook,
    startMs: nowMs,
    durationMs,
    apexLift: Math.max(7.5, Math.min(14.5, dist * 0.28)),
    priorThirdPerson: Boolean(priorThirdPerson),
  };
}

/** Sample camera position and look-at target at `nowMs`. Returns null once completed. */
export function sampleStandbyFlyover(flyover, nowMs) {
  if (!flyover) return null;
  const raw = (nowMs - flyover.startMs) / flyover.durationMs;
  if (raw >= 1) return null;
  const t = Math.max(0, raw);

  // Beat 1 (0.00 -> 0.14): establish Entry tent in third person as the Spellblade disappears inside.
  if (t < 0.14) {
    const k = smoothstep(t / 0.14);
    const pos = {
      x: flyover.from.x,
      y: flyover.from.y + k * 0.65,
      z: flyover.from.z,
    };
    return { pos, look: flyover.fromLook, t, phase: 'entry', ease: k };
  }

  // Beat 2 (0.14 -> 0.68): brisk, graceful rooftop sweep (NOT zip-zip) toward the EXIT tent overlook.
  if (t < 0.68) {
    const u = (t - 0.14) / 0.54;
    const ease = smoothstep(u);
    const arc = Math.sin(ease * Math.PI) * flyover.apexLift;
    const pos = lerpVec(
      { x: flyover.from.x, y: flyover.from.y + 0.65, z: flyover.from.z },
      flyover.reveal,
      ease,
    );
    pos.y += arc;
    const look = lerpVec(flyover.fromLook, flyover.revealLook, smoothstep(Math.min(1, u * 1.15)));
    look.y += Math.sin(ease * Math.PI) * (flyover.apexLift * 0.35);
    return { pos, look, t, phase: 'flyover', ease };
  }

  // Beat 3 (0.68 -> 1.00): hold on the EXIT doorway as the new Spellblade walks out, then glide behind their shoulders.
  const u = (t - 0.68) / 0.32;
  const ease = u < 0.35 ? 0 : smoothstep((u - 0.35) / 0.65);
  const pos = lerpVec(flyover.reveal, flyover.to, ease);
  pos.y += Math.sin(ease * Math.PI) * 0.6;
  const look = lerpVec(flyover.revealLook, flyover.toLook, ease);
  return { pos, look, t, phase: u < 0.35 ? 'reveal' : 'settle', ease };
}
