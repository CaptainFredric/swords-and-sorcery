import assert from 'node:assert/strict';
import test from 'node:test';
import { cloudBank, mountainRange, paintedRange } from './horizon.mjs';

const sky = { zenith: 0x55688a, horizon: 0xe8b98a, below: 0x3a3430 }, sun = [15, 45, -20];

test('a mountain range closes on itself, faces the middle, and is no row of equal cones', () => {
  const tops = new Map();
  let inward = 0, all = 0;
  mountainRange({ radius: 200, foot: -20, height: 100, seed: 4, emit: ([a, b, c], share) => {
    for (const p of [a, b, c]) assert.ok(p.every(Number.isFinite));
    assert.ok(share >= -0.01 && share < 1.4);
    // the facet's normal, against the way back to the middle
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], 0, u[0] * w[1] - u[1] * w[0]];
    all += 1; if (n[0] * -a[0] + n[2] * -a[2] > 0 || u[2] * w[0] - u[0] * w[2] > 0) inward += 1;
    for (const p of [a, b, c]) { const k = Math.floor(((Math.atan2(p[2], p[0]) + Math.PI) / (Math.PI * 2)) * 36) % 36; tops.set(k, Math.max(tops.get(k) ?? -Infinity, p[1])); }
  } });
  assert.equal(tops.size, 36, 'right round, with no gap in it');
  assert.ok(inward / all > 0.97, `${inward} of ${all} facets face the arena`);
  const heights = [...tops.values()];
  assert.ok(Math.max(...heights) > 2 * Math.min(...heights), 'high ground and low');
});

test('the painted range and the clouds stay inside the sky they are hung in', () => {
  for (const mesh of [paintedRange({ sky, sun, radius: 140, height: 30 }), cloudBank({ sky, sun, radius: 140, seed: 3 })]) {
    const p = mesh.geometry.getAttribute('position'), c = mesh.geometry.getAttribute('color');
    for (let i = 0; i < p.count; i += 1) {
      assert.ok(Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) < 140);
      assert.ok(c.getX(i) >= 0 && c.getX(i) <= 1.001);
    }
    assert.equal(mesh.material.fog, false);
  }
});
