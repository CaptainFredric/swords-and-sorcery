import test from 'node:test';
import assert from 'node:assert/strict';
import { alongArc } from './bladeArc.mjs';

const round = (deg, n) => Array.from({ length: n }, (_, i) => {
  const a = i * deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { bx: c * 0.8, by: 1, bz: s * 0.8, tx: c * 1.8, ty: 1, tz: s * 1.8, age: (n - 1 - i) / 60 };
});

test('a blade drawn at few moments still leaves a round arc, through every one of them', () => {
  for (const [deg, off] of [[20, 0.01], [45, 0.09]]) {
    const samples = round(deg, 7), seen = [];
    const count = alongArc(samples, 200, (m) => seen.push({ ...m }));
    assert.equal(count, seen.length);
    for (const m of seen) assert.ok(Math.abs(Math.hypot(m.tx, m.tz) - 1.8) < off, `${deg} deg a frame: ${Math.hypot(m.tx, m.tz)}`);
    for (const s of samples) assert.ok(seen.some((m) => Math.hypot(m.tx - s.tx, m.tz - s.tz) < 1e-9));
    assert.deepEqual([seen.at(-1).tx, seen.at(-1).tz], [samples.at(-1).tx, samples.at(-1).tz], 'its newest edge is the blade that is drawn');
  }
});

test('it never asks for more room than there is', () => {
  let n = 0;
  assert.ok(alongArc(round(60, 20), 48, () => { n += 1; }) <= 48);
  assert.ok(n <= 48);
  assert.equal(alongArc([], 48, () => {}), 0);
});
