import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStandbyTents } from './standbyTent.mjs';
import { STANDBY_TENT_DIMENSIONS } from '../../../shared/sim/standbyTents.mjs';

test('no two pieces of the tent\'s front lie over each other in its plane (they flickered through one another)', () => {
  const { group, dispose } = buildStandbyTents([{ id: 'one', x: 0, z: 0 }]);
  const canvas = group.getObjectByName('one-canvas').geometry, p = canvas.attributes.position, at = (i) => (canvas.index ? canvas.index.getX(i) : i);
  const front = [];
  for (let i = 0; i < (canvas.index?.count ?? p.count); i += 3) {
    const t = [0, 1, 2].map((k) => at(i + k)).map((v) => [p.getX(v), p.getY(v), p.getZ(v)]);
    if (t.every((v) => Math.abs(v[2] - STANDBY_TENT_DIMENSIONS.depth / 2) < 1e-6)) front.push(t);
  }
  assert.ok(front.length >= 7);
  const side = (a, b, q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
  const inside = (t, q) => { const s = [0, 1, 2].map((k) => side(t[k], t[(k + 1) % 3], q)); return s.every((v) => v > 1e-6) || s.every((v) => v < -1e-6); };
  const { width, height } = STANDBY_TENT_DIMENSIONS; let covered = 0;
  for (let x = -width / 2; x <= width / 2; x += 0.0317) for (let y = 0.011; y < height; y += 0.0317) {
    const n = front.filter((t) => inside(t, [x, y])).length;
    assert.ok(n <= 1, `${n} pieces at ${x.toFixed(2)}, ${y.toFixed(2)}`);
    covered += n;
  }
  assert.ok(covered > 500);
  dispose();
});

/** Every triangle of a tent's named parts, in the tent's own space (x across, y up, z out through the doorway). */
function trianglesOf(group, id, parts) {
  return parts.flatMap((part) => {
    const p = group.getObjectByName(`${id}-${part}`).geometry.attributes.position, out = [];
    for (let i = 0; i < p.count; i += 3) out.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]));
    return out;
  });
}

test('nothing drawn crosses the doorway: a Spellblade walks in upright (canvas used to cut across it at head height)', () => {
  const { group, dispose } = buildStandbyTents([{ id: 'in', role: 'entry', x: 0, z: 0 }, { id: 'out', role: 'exit', x: 0, z: 0 }]);
  const { depth, doorWidth, doorHeight } = STANDBY_TENT_DIMENSIONS;
  for (const id of ['in', 'out']) {
    const pieces = trianglesOf(group, id, ['canvas', 'frame', 'hardware']);
    for (let x = -doorWidth / 2 + 0.02; x < doorWidth / 2; x += 0.05) for (let y = 0.1; y < doorHeight - 0.03; y += 0.05) {
      // a ray straight out through the doorway from just inside it
      const hit = pieces.find((t) => {
        const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        const whole = area(...t); if (Math.abs(whole) < 1e-9) return false;
        const w = [area([x, y], t[1], t[2]), area(t[0], [x, y], t[2]), area(t[0], t[1], [x, y])].map((v) => v / whole);
        return w.every((v) => v > 0) && w.reduce((z, v, k) => z + v * t[k][2], 0) > depth / 2 - 0.1;
      });
      assert.equal(hit, undefined, `${id}: something crosses the doorway at ${x.toFixed(2)}, ${y.toFixed(2)}`);
    }
  }
  dispose();
});

test('the pair stays light enough for a phone', () => {
  const { group, dispose } = buildStandbyTents([{ id: 'in', role: 'entry', x: 0, z: 0 }]);
  assert.ok(trianglesOf(group, 'in', ['canvas', 'frame', 'hardware', 'interior']).length < 900);
  dispose();
});

test('the entry hangs a dark across its inside to hide the swap; the exit does not, so a camera behind its Spellblade sees out', () => {
  const { group, dispose } = buildStandbyTents([{ id: 'in', role: 'entry', x: 0, z: 0 }, { id: 'out', role: 'exit', x: 0, z: 0 }]);
  const hung = (id) => trianglesOf(group, id, ['interior']).filter((t) => t.every((v) => Math.abs(v[2] - STANDBY_TENT_DIMENSIONS.darkness) < 1e-6)).length;
  assert.ok(hung('in') > 0);
  assert.equal(hung('out'), 0);
  dispose();
});
