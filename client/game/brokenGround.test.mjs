import test from 'node:test';
import assert from 'node:assert/strict';
import { BrokenPlates, CLOSING, Trenches, trenchPath } from './brokenGround.mjs';

const arms = [0, 1, 2].map((i) => ({ dir: { x: Math.cos(i * 2.1), z: Math.sin(i * 2.1) }, length: 4 + i }));

test('a trench runs its own fissure, end to end, and the same way every time', () => {
  for (const [i, arm] of arms.entries()) {
    const { path } = trenchPath({ x: 3, z: -2 }, arm, i), last = path.at(-1);
    assert.ok(Math.abs(last.d - arm.length) < 1e-9);
    for (const p of path) assert.ok(Math.hypot(p.x - 3 - arm.dir.x * p.d, p.z + 2 - arm.dir.z * p.d) <= 0.21);
    assert.deepEqual(trenchPath({ x: 3, z: -2 }, arm, i).path, path);
  }
});

test('torn ground stays torn for as long as the room says, and closes soon after; Steel lets go at once', () => {
  for (const steel of [false, true]) {
    const t = new Trenches({ x: 0, y: 0, z: 0 }, arms, { lastsSec: 6, steel, held: steel });
    const left = (age) => { t.update(age); return t.cut.material.uniforms.left.value; };
    assert.equal(left(1), 1); assert.equal(left(t.activeSec - .05), 1);
    assert.ok(t.activeSec >= 6 - 1e-9 && t.activeSec < 7, `open for ${t.activeSec}`);
    assert.equal(left(t.activeSec + CLOSING[steel ? 'steel' : 'ember'] + .01), 0, 'gone');
    t.dispose();
  }
  assert.ok(CLOSING.steel < CLOSING.ember);
});

test('shaken plates are made and let go', () => {
  const plates = new BrokenPlates({ radius: 4 });
  plates.update(.4, 1); plates.update(2, 0); plates.dispose();
});
