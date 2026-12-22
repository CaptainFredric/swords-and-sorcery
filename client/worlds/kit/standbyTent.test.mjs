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
