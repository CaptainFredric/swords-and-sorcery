// The feet's keys, for boots that stand flat. The clips were planted on boots that did not: the right one stood with its
// toe 6 cm off the ground, the left with its heel 3 cm up. The new ones stand flat on the same keys (seatBoot), so
// where a clip rolls onto the toe, pushing off in every step, their toes went as much as 7 cm into the ground. There the foot
// is pitched about its ankle, and rolled where an edge is still lower, no more than it takes to stand as low as the old
// boot stood at that key.
//
// Used by scripts/splice-spellblade-body.mjs; client/game/footstepContacts.test.mjs holds the gaits' soles to the ground.
import { localPose, multiply, worldMatrices } from './glbPose.mjs';
import { readAccessor } from './glbSkin.mjs';

export const MOST = 18;                      // degrees a foot is pitched, or rolled, at a time
const SLACK = 0.005, ROUNDS = 4;             // metres it may stand lower than the old one (so standing still it stays flat); turns tried
const RAD = Math.PI / 180;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const qmul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const at = (m, p) => [0, 1, 2].map((a) => m[a] * p[0] + m[a + 4] * p[1] + m[a + 8] * p[2] + m[a + 12]);

const about = (p, k, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, p), d = (k[0] * p[0] + k[1] * p[1] + k[2] * p[2]) * (1 - c);
  return p.map((v, i) => v * c + x[i] * s + k[i] * d); };

/** The least turn, in degrees, that brings the lowest of `flat` ([along, up] from the ankle) up to `least`, or the one that
 * brings it nearest: { turn, height }. */
function lifting(flat, least) {
  const low = (a) => { const s = Math.sin(a * RAD), c = Math.cos(a * RAD); return Math.min(...flat.map(([f, y]) => f * s + y * c)); };
  const way = flat.reduce((a, b) => (b[1] < a[1] ? b : a))[0] > 0 ? 1 : -1;        // (that end is down: up with it)
  let from = 0, to = MOST;
  for (let i = 0; i < 14; i += 1) { const a = from + (to - from) / 3, b = to - (to - from) / 3; if (low(way * a) < low(way * b)) from = a; else to = b; }
  const best = to;                                                                // (past here the other end is the lower)
  if (low(way * best) < least) return { turn: way * best, height: low(way * best) };
  for (from = 0, to = best; to - from > 0.01;) { const mid = (from + to) / 2; if (low(way * mid) < least) from = mid; else to = mid; }
  return { turn: way * to, height: low(way * to) };
}

/**
 * New rotation keys for the feet: Map(clip -> { 'foot.L': values, 'foot.R': values }), only for the feet that needed any.
 * `soles` is { L: { was, now }, R: ... }, the corners of the boots the clips were made for and of the new ones, as bound.
 */
export function soleKeys(model, soles) {
  const { gltf } = model, skin = gltf.skins[0], inverse = readAccessor(model, skin.inverseBindMatrices).data, out = new Map();
  for (const side of ['L', 'R']) {
    const name = `foot.${side}`, node = gltf.nodes.findIndex((n) => n.name === name), k = skin.joints.indexOf(node) * 16;
    const bind = Array.from(inverse.subarray(k, k + 16)), parent = model.parent[node];
    for (const [clip, { channels }] of model.clips) {
      const track = channels.find((c) => c.node === node && c.path === 'rotation');
      if (!track) continue;
      let turned = false, last = null;
      const values = [];
      for (const time of track.times) {
        const pose = localPose(model, [{ clip, time, weight: 1 }]), world = worldMatrices(model, pose), m = multiply(world[node], bind);
        const least = Math.min(...soles[side].was.map((p) => at(m, p)[1])) - SLACK;
        const ankle = [world[node][12], world[node][13], world[node][14]];
        // (the foot's right hand, level: the toe is at -z as bound)
        const right = unit(cross([-m[8], 0, -m[10]], [0, 1, 0])), ahead = cross([0, 1, 0], right);
        const off = soles[side].now.map((p) => at(m, p).map((x, a) => x - ankle[a]));
        const w = world[parent], seen = (v) => unit([0, 1, 2].map((c) => w[c * 4] * v[0] + w[c * 4 + 1] * v[1] + w[c * 4 + 2] * v[2]));
        let q = pose[node].r, pts = off;
        // about `right` (a positive turn raises the toe) or `ahead` (one raises his left side), whichever does more, by turns
        const sides = [[right, ahead], [ahead, right.map((x) => -x)]];
        for (let round = 0; round < ROUNDS && ankle[1] + Math.min(...pts.map((p) => p[1])) < least - 1e-4; round += 1) {
          const [one, two] = sides.map(([axis, arm]) => ({ axis, ...lifting(pts.map((p) => [p[0] * arm[0] + p[2] * arm[2], p[1]]), least - ankle[1]) }));
          const { axis, turn } = two.height > one.height + 1e-4 ? two : one, h = turn * RAD / 2;
          turned = true;
          // (seen from the parent, before the key's own)
          q = unit(qmul([...seen(axis).map((x) => x * Math.sin(h)), Math.cos(h)], q));
          pts = pts.map((p) => about(p, axis, turn * RAD));
        }
        if (last && q.reduce((s, v, i) => s + v * last[i], 0) < 0) q = q.map((v) => -v);
        values.push(...q); last = q;
      }
      if (turned) { if (!out.has(clip)) out.set(clip, {}); out.get(clip)[name] = values; }
    }
  }
  return out;
}
