// The native asset is 4.5 m high. Restless Day fits it to its wider, taller
// destructible volume while retaining the existing fixed stone podium.
export const RESTLESS_RENOWNER_SCALE = 1.27;
export const RENOWNER_BLADE_TIP = Object.freeze([0.005046820268034935, -1.506389856338501, -0.002698063850402832]);
export const RENOWNER_MOUTH = Object.freeze([0, 0.92, 0.76]);

// One fixed, uniformly enlarged sword for the monumental combat installation.
// Court retains the native weapon. The sword never changes size during a pose.
export const RESTLESS_RENOWNER_SWORD_SCALE = 1.55;
export const RENOWNER_SWORD_LENGTH = Math.hypot(...RENOWNER_BLADE_TIP);

// The plinth stays where it was built, its dispenser facing down the court; only the figure on it turns.
export const RENOWNER_FRONT = Math.PI;

/** Each attack from its contact on: how long its blade can meet anyone, how long before the next begins to be thought of. */
export const RENOWNER_ATTACKS = Object.freeze({
  downstroke: Object.freeze({ contactSec: 0.25, overSec: 0.75 }),
  sweep: Object.freeze({ contactSec: 0.95, overSec: 1.25 }),
  coin: Object.freeze({ shots: Object.freeze([0, 0.17, 0.34]), overSec: 0.9 }),
});
export const RENOWNER_WINDUP = 1.05;
const FALLS = 0.14;          // the overhead blow is already falling this long before it can meet anyone
const WOUND = 1.15;          // how far round he winds up before the spin
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * The figure's pose of arms: which way he faces (theta), the blade's pitch (up is positive), and where the grip is
 * held, native metres. `t` is seconds from contact; before it the pose is the one he winds up to.
 */
export function renownerStance(type, t) {
  if (type === 'sweep') {
    // two turns and home again, gathering speed and then spending it, the blade spiralling lower
    const p = clamp01(t / RENOWNER_ATTACKS.sweep.contactSec), turned = p - Math.sin(p * Math.PI * 2) * 0.09;
    return { turn: -WOUND + turned * (Math.PI * 4 + WOUND), pitch: -Math.PI * (0.25 + 0.12 * p), distance: 0.75, height: 2.8 };
  }
  // hauled up level with his brow, and down (no higher: his hands were carved round a hilt that points at the ground)
  const fallen = clamp01((t + FALLS) / 0.3) ** 2;
  return { turn: 0, pitch: Math.PI * (0.09 - 0.51 * fallen), distance: 0.62 + 0.13 * fallen, height: 3.35 - 0.55 * fallen };
}

/** The blade's grip (a) and tip (b) in the world for one stance. */
export function renownerBladeAt({ position, yaw }, { turn, pitch, distance, height }) {
  const theta = yaw + turn, length = RENOWNER_SWORD_LENGTH * RESTLESS_RENOWNER_SCALE * RESTLESS_RENOWNER_SWORD_SCALE;
  const out = distance * RESTLESS_RENOWNER_SCALE;
  const a = [position.x + Math.sin(theta) * out, position.y + height * RESTLESS_RENOWNER_SCALE, position.z + Math.cos(theta) * out];
  return { a, b: [a[0] + Math.sin(theta) * Math.cos(pitch) * length, a[1] + Math.sin(pitch) * length, a[2] + Math.cos(theta) * Math.cos(pitch) * length] };
}

export function restlessRenownerBlade(renowner, now) {
  return renownerBladeAt(renowner, renownerStance(renowner.attack.type, now - renowner.attack.contactAt));
}

export function restlessRenownerMouth({ position }) {
  const [x, y, z] = RENOWNER_MOUTH.map(value => value * RESTLESS_RENOWNER_SCALE), yaw = RENOWNER_FRONT;
  return { x: position.x + x * Math.cos(yaw) + z * Math.sin(yaw),
    y: position.y + y, z: position.z - x * Math.sin(yaw) + z * Math.cos(yaw) };
}
