// Shared airborne edge-tip and tumbling rotation for wheeled siege machines.
// Matches Medescision's grounded -> airborne feel: leaving a ledge imparts a
// directional pitch/roll angular impulse instead of keeping the chassis level
// or clamped inside a narrow angle band as it plummets into an abyss.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Seed angular velocity when a siege machine drives or is shoved off a ledge.
 * `vx`, `vz`, and `heading` are world-space (Castleward forward = -sin h, -cos h).
 * `frontDropped` / `rearDropped` / `leftDropped` / `rightDropped` bias the tip-off
 * toward whichever edge went unsupported first.
 */
export function initSiegeEdgeFall(m, {
  vx = 0,
  vz = 0,
  heading = m.heading ?? 0,
  frontDropped = false,
  rearDropped = false,
  leftDropped = false,
  rightDropped = false,
  pitchScale = 1,
  rollScale = 1,
} = {}) {
  const fx = -Math.sin(heading);
  const fz = -Math.cos(heading);
  const rx = Math.cos(heading);
  const rz = -Math.sin(heading);
  const vLong = vx * fx + vz * fz;
  const vLat = vx * rx + vz * rz;

  // Forward roll tips nose down (-pitch); reversing tips tail down (+pitch).
  let pitchSign = 0;
  if (frontDropped && !rearDropped) pitchSign = -1;
  else if (rearDropped && !frontDropped) pitchSign = 1;
  else if (Math.abs(vLong) > 0.25) pitchSign = -Math.sign(vLong);
  else pitchSign = -1;

  const horizSpeed = Math.hypot(vx, vz);
  const tipStrength = clamp(horizSpeed / 5.5, 0.45, 1.45);
  m.chassisPitchRate = pitchSign * (1.25 * tipStrength) * pitchScale;

  let rollSign = 0;
  if (leftDropped && !rightDropped) rollSign = 1;
  else if (rightDropped && !leftDropped) rollSign = -1;
  else if (Math.abs(vLat) > 0.35) rollSign = -Math.sign(vLat);

  const rollStrength = clamp(Math.abs(vLat) / 4.5, 0.25, 1.15);
  m.chassisRollRate = rollSign ? rollSign * (0.95 * rollStrength) * rollScale : (m.chassisRollRate ?? 0) * 0.5;
}

/**
 * Integrate unconstrained pitch/roll rotation while falling through air.
 * Light air damping lets the machine visibly pitch down and tumble while
 * accelerating downward, without snapping back to an artificial angle clamp.
 */
export function stepSiegeAirRotation(m, sub, {
  pitchDamp = 0.28,
  rollDamp = 0.32,
  gravityTip = 1.6,
  maxRate = 4.2,
  vx = 0,
  vz = 0,
  vy = 0,
  heading = m.heading ?? 0,
} = {}) {
  if (!(sub > 0)) return;
  let pitch = m.chassisPitch ?? 0;
  let roll = m.chassisRoll ?? 0;
  let pRate = m.chassisPitchRate ?? 0;
  let rRate = m.chassisRollRate ?? 0;

  // Gentle nose-over torque toward the fall trajectory so a slow crawl off a
  // bridge still rotates decisively nose-down as gravity takes hold.
  const fx = -Math.sin(heading);
  const fz = -Math.cos(heading);
  const vLong = vx * fx + vz * fz;
  if (vy < -0.5 && Math.abs(pRate) < 1.8) {
    const dir = Math.abs(vLong) > 0.4 ? -Math.sign(vLong) : -1;
    const fallFactor = clamp((-vy - 0.5) / 14, 0.15, 1.0);
    pRate += dir * gravityTip * fallFactor * sub;
  }

  pRate = clamp(pRate * Math.exp(-pitchDamp * sub), -maxRate, maxRate);
  rRate = clamp(rRate * Math.exp(-rollDamp * sub), -maxRate, maxRate);

  pitch = wrapAngle(pitch + pRate * sub);
  roll = wrapAngle(roll + rRate * sub);

  m.chassisPitch = pitch;
  m.chassisRoll = roll;
  m.chassisPitchRate = pRate;
  m.chassisRollRate = rRate;
}

export function clearSiegeAirRotation(m) {
  m.chassisPitchRate = 0;
  m.chassisRollRate = 0;
}
