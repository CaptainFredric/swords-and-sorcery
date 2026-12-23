// The round path of a blade between the frames it was drawn at. A sword crosses 20 to 60 degrees between two frames:
// joined by straight lines, the light it leaves is a polygon. Here the curve through those moments is followed instead
// (Catmull-Rom, with a one-sided tangent at either end, so the newest edge lies on the blade that is drawn).
const FIELDS = ['bx', 'by', 'bz', 'tx', 'ty', 'tz'];
const STEP = 0.075, MOST = 14;

/** How many steps the stretch from sample `a` to sample `b` is drawn in: by how far the point went. */
export function arcSteps(a, b) {
  return Math.max(1, Math.min(MOST, Math.ceil(Math.hypot(b.tx - a.tx, b.ty - a.ty, b.tz - a.tz) / STEP)));
}

/**
 * samples: moments of a blade in order, { bx, by, bz (its foot), tx, ty, tz (its point), age }. Calls `each(moment)` with
 * the moments along the curve through them, the samples themselves included, at most `limit`; returns how many. The
 * moment handed over is one object used again and again.
 */
export function alongArc(samples, limit, each) {
  const n = samples.length, at = { age: 0 };
  if (!n) return 0;
  const steps = [];
  let total = 1;
  for (let i = 0; i < n - 1; i += 1) total += steps[i] = arcSteps(samples[i], samples[i + 1]);
  // (more than there is room for: every stretch is drawn a little coarser)
  while (total > limit) { const i = steps.indexOf(Math.max(...steps)); if (steps[i] <= 1) break; steps[i] -= 1; total -= 1; }
  let given = 0;
  for (let i = 0; i < n - 1 && given < limit - 1; i += 1) {
    const p = samples[i], q = samples[i + 1], o = samples[i - 1], r = samples[i + 2];
    for (let s = 0; s < steps[i] && given < limit - 1; s += 1) {
      const u = s / steps[i], u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = 3 * u2 - 2 * u3, h11 = u3 - u2;
      for (const k of FIELDS) {
        const go = q[k] - p[k], mp = o ? (q[k] - o[k]) / 2 : r ? 1.5 * go - 0.5 * (r[k] - q[k]) : go, mq = r ? (r[k] - p[k]) / 2 : o ? 1.5 * go - 0.5 * (p[k] - o[k]) : go;
        at[k] = h00 * p[k] + h10 * mp + h01 * q[k] + h11 * mq;
      }
      at.age = p.age + (q.age - p.age) * u;
      each(at, given); given += 1;
    }
  }
  each(samples[n - 1], given);
  return given + 1;
}
