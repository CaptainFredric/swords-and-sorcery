// Camera solver for DRAG-OON across Elevated 3P default, Exterior Gunner ('sight'),
// optional Interior Cockpit ('cockpit'), Passenger aperture/side 3P, smooth
// grounded<->airborne transitions, and wall/roof occlusion clipping.
import { clip } from './deathCam.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const OFFSETS = [
  [0, 0, 0],
  [0.28, 0.16, 0],
  [-0.28, 0.16, 0],
  [0.24, -0.18, 0],
  [-0.24, -0.18, 0],
];

export function sweptMinDist(reach, pivot, eye) {
  let minT = 1;
  const dx = eye[0] - pivot[0];
  const dy = eye[1] - pivot[1];
  const dz = eye[2] - pivot[2];
  const horiz = Math.hypot(dx, dz) || 1;
  const rx = -dz / horiz;
  const rz = dx / horiz;
  for (const [ox, oy] of OFFSETS) {
    const end = [eye[0] + rx * ox, eye[1] + oy, eye[2] + rz * ox];
    const t = reach ? reach(pivot, end) : 1;
    if (Number.isFinite(t) && t < minT) minT = t;
  }
  return clamp(minT, 0, 1);
}

export function dragOonCameraTarget({
  reach,
  machine,
  view = 'third',
  role = 'operator',
  sightPose = null,
  paxPose = null,
  yaw = 0,
  pitch = 0,
  previousDist = null,
  camState = null,
  dt = 1 / 60,
} = {}) {
  const bx = machine?.x ?? machine?.position?.x ?? 0;
  const by = machine?.y ?? machine?.position?.y ?? 0;
  const bz = machine?.z ?? machine?.position?.z ?? 0;
  const hullCore = [bx, by + 1.55, bz];

  // Exterior Gunner ('sight'), optional Interior Cockpit ('cockpit'), and Passenger aperture ('sight')
  if ((view === 'sight' || view === 'cockpit') && sightPose?.position) {
    const desired = [sightPose.position.x, sightPose.position.y, sightPose.position.z];
    const safePos = reach ? clip(reach, hullCore, desired, 0.24) : desired;
    return { position: safePos, dist: 0, view };
  }

  // Passenger exterior 3P anchor clipped safely against nearby courtyard walls/bridges
  if (role === 'passenger' && paxPose?.position) {
    const desired = [paxPose.position.x, paxPose.position.y, paxPose.position.z];
    const safePos = reach ? clip(reach, hullCore, desired, 0.28) : desired;
    return { position: safePos, dist: 0, view };
  }

  // Smooth continuous transition between grounded, airborne (Leap / Flight), and Rite states
  const airborne = Boolean(machine && (!machine.grounded || machine.flightLikeHell?.active || machine.rite?.active));
  const riteActive = Boolean(machine?.rite?.active);
  const targetAir = airborne ? 1 : 0;
  const targetRite = riteActive ? 1 : 0;
  const stepDt = clamp(dt || 0.016, 0.001, 0.1);
  let airBlend = targetAir;
  let riteBlend = targetRite;
  if (camState && typeof camState === 'object') {
    const blendAlpha = 1 - Math.exp(-8.0 * stepDt);
    airBlend = Number.isFinite(camState.airBlend)
      ? camState.airBlend + (targetAir - camState.airBlend) * blendAlpha
      : targetAir;
    riteBlend = Number.isFinite(camState.riteBlend)
      ? camState.riteBlend + (targetRite - camState.riteBlend) * blendAlpha
      : targetRite;
    camState.airBlend = airBlend;
    camState.riteBlend = riteBlend;
  }

  // Elevated 3P operator pivot (~3.45m grounded -> ~3.95m airborne) with slight forward
  // focus lead so DRAG-OON occupies the lower viewport while keeping terrain/landing clear.
  const pivotHeight = 3.45 + airBlend * 0.50 + riteBlend * 0.25;
  const forwardLead = 0.45 + airBlend * 0.20;
  const rawPivot = [
    bx - Math.sin(yaw) * forwardLead,
    by + pivotHeight,
    bz - Math.cos(yaw) * forwardLead,
  ];
  const safePivot = reach ? clip(reach, hullCore, rawPivot, 0.30) : rawPivot;

  const vel = machine?.velocity ?? {};
  const speed = Math.hypot(vel.x ?? 0, vel.y ?? 0, vel.z ?? 0);
  const targetDist = 8.1 + airBlend * 1.25 + riteBlend * 2.1 + clamp(speed / 24, 0, 1.4);
  const liftOffset = 1.85 + airBlend * 0.40 + riteBlend * 0.45;
  const clampedPitch = clamp(pitch, -0.82, 0.72);
  const cp = Math.cos(clampedPitch);
  const fwd = [-Math.sin(yaw) * cp, Math.sin(clampedPitch), -Math.cos(yaw) * cp];

  const desiredEye = [
    safePivot[0] - fwd[0] * targetDist,
    safePivot[1] - fwd[1] * targetDist + liftOffset,
    safePivot[2] - fwd[2] * targetDist,
  ];

  const t = sweptMinDist(reach, safePivot, desiredEye);
  const safeDist = Math.max(0, targetDist * t - (t < 1 ? 0.2 : 0));
  // Inward clipping is immediate. Ease back outward only after clearance returns.
  const finalDist = Number.isFinite(previousDist) && previousDist < safeDist
    ? previousDist + (safeDist - previousDist) * (1 - Math.exp(-5.5 * stepDt))
    : safeDist;

  const ratio = finalDist / Math.max(0.1, targetDist);
  const finalEye = [
    safePivot[0] + (desiredEye[0] - safePivot[0]) * ratio,
    safePivot[1] + (desiredEye[1] - safePivot[1]) * ratio,
    safePivot[2] + (desiredEye[2] - safePivot[2]) * ratio,
  ];

  return {
    position: finalEye,
    dist: finalDist,
    airBlend,
    view,
  };
}
