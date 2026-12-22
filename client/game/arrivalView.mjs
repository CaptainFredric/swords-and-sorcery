// How a knight comes to the Standing Ground: the whole of it from above first, the ring round it and the road he is on,
// and then down that road to his own shoulders. Pure trajectory (client/worlds/kit/standbyFlyover.mjs has the tent's).
export const ARRIVAL_MS = 5200;
const smooth = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/** `spot`: where he stands; `yaw`: which way he faces (in); `radius`, `center`: the ring he has come inside. */
export function createArrival({ spot, yaw, center = { x: 0, z: 0 }, radius = 100, startMs = 0, priorThirdPerson = false }) {
  const face = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, y = spot.y ?? 0;
  // from over the far side, looking back across the field at him: his road runs away under the view's far edge
  const high = { x: center.x + face.x * radius * 0.62, y: y + radius * 0.78, z: center.z + face.z * radius * 0.62 };
  const over = { x: spot.x - face.x * 20, y: y + 15, z: spot.z - face.z * 20 };
  const back = { x: spot.x - face.x * 4.6, y: y + 2.5, z: spot.z - face.z * 4.6 };
  return { startMs, durationMs: ARRIVAL_MS, priorThirdPerson, arrival: true,
    sample(nowMs) {
      const t = (nowMs - startMs) / ARRIVAL_MS;
      if (t >= 1) return null;
      const middle = { x: center.x, y, z: center.z }, him = { x: spot.x, y: y + 1.4, z: spot.z }, ahead = { x: spot.x + face.x * 14, y: y + 1.3, z: spot.z + face.z * 14 };
      if (t < 0.3) { // held, all but still
        const k = t / 0.3;
        return { pos: { ...high, y: high.y - k * radius * 0.02 }, look: mix(middle, him, 0.35 + 0.1 * smooth(k)), t };
      }
      // round behind him by the side, never through him, and down
      const k = smooth((t - 0.3) / 0.7), side = Math.sin(k * Math.PI) * radius * 0.5;
      const along = k < 0.72 ? mix(high, over, smooth(k / 0.72)) : mix(over, back, smooth((k - 0.72) / 0.28));
      const pos = { x: along.x - face.z * side * (1 - k), y: along.y, z: along.z + face.x * side * (1 - k) };
      return { pos, look: k < 0.6 ? mix(mix(middle, him, 0.45), him, smooth(k / 0.6)) : mix(him, ahead, smooth((k - 0.6) / 0.4)), t };
    } };
}
