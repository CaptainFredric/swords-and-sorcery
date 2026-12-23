// How a knight carries himself through a Blazing Vortex, seen from outside: he leans into where he is going and his
// axis wanders a little, as a top's does; and when it runs out he does not stop dead, but comes round to face his aim
// again, slowing. Presentation only: where the blade that cuts is belongs to the host (shared/src/ultimates.mjs).
const TAU = Math.PI * 2;

export const VORTEX_BODY = Object.freeze({
  leanPerSpeed: 0.017, maxLean: 0.19,  // into his travel (radians for each m/s, and at most)
  wander: 0.075, wanderHz: 0.85,       // his axis going slowly round (radians, turns a second)
  unwindSec: 0.55, atLeast: 3.4,       // the last turn: how long, and how far at least (radians)
  levelFor: 0.5,                       // the sword stays out this share of it
});

/** His lean `sinceSec` into the spin, moving at `velocity`, his body turned to `yaw`; `share`: how much of it. { x, z } about his own axes. */
export function vortexLean(sinceSec, velocity, yaw, share = 1) {
  const vx = velocity?.x ?? 0, vz = velocity?.z ?? 0, speed = Math.hypot(vx, vz);
  const into = speed > 1e-3 ? Math.min(VORTEX_BODY.maxLean, speed * VORTEX_BODY.leanPerSpeed) / speed : 0;
  const a = sinceSec * VORTEX_BODY.wanderHz * TAU;
  const wx = vz * into + Math.cos(a) * VORTEX_BODY.wander, wz = -vx * into + Math.sin(a) * VORTEX_BODY.wander;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: (wx * c - wz * s) * share, z: (wx * s + wz * c) * share };
}

/** The unwinding from `yaw` (turning at `rate`, radians a second, +) to face `aim`: begun at `at`. */
export function vortexUnwind(yaw, rate, aim, at) {
  let turn = (((aim - yaw) % TAU) + TAU) % TAU;
  while (turn < VORTEX_BODY.atLeast) turn += TAU;
  return { at, yaw, turn, ease: Math.max(1.6, rate * VORTEX_BODY.unwindSec / turn) };
}

/** Where an unwinding has come to: { yaw, share (0..1 of its time), speed (0..1 of the spin's) }, or null when it is over. */
export function unwound(unwind, nowSec) {
  const share = unwind ? (nowSec - unwind.at) / VORTEX_BODY.unwindSec : 1;
  if (!(share >= 0 && share < 1)) return null;
  return { yaw: unwind.yaw + unwind.turn * (1 - (1 - share) ** unwind.ease), share, speed: (1 - share) ** (unwind.ease - 1) };
}
