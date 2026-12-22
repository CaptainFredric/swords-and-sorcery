// The visor's light: how bright, and how it gets there. It used to be set outright, so every spell switched it up and
// off again within a third of a second, and it read as a blink. It comes up quickly and dies down slower.
export const VISOR_LIGHT = Object.freeze({ rest: 1.4, cast: 2.3, protected: 2.8, riseSec: 0.06, fallSec: 0.22 });

export const visorLevel = ({ protectedNow = false, casting = false } = {}) =>
  (protectedNow ? VISOR_LIGHT.protected : casting ? VISOR_LIGHT.cast : VISOR_LIGHT.rest);

/** The light a moment on: `light` ({ level, at }, or nothing yet) eased toward `target`; the same at any frame rate. */
export function easeVisorLight(light, target, nowMs) {
  if (!Number.isFinite(light?.level)) return { level: target, at: nowMs };
  const dt = Math.max(0, (nowMs - light.at) / 1000), sec = target > light.level ? VISOR_LIGHT.riseSec : VISOR_LIGHT.fallSec;
  return { level: target + (light.level - target) * Math.exp(-dt / sec), at: nowMs };
}
