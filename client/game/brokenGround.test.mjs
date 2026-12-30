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

test('a great Sunder’s web fills the ground between its cracks, no further than it is broken, and leaves the cracks open', async () => {
  const { WebbedGround, webPlates } = await import('./brokenGround.mjs'), { planRupture, planWeb, webReach } = await import('../../shared/src/rupture.mjs'), { GREAT_SUNDER } = await import('../../shared/src/greatSunder.mjs');
  const world = { floors: [{ center: [0, 0, 0], size: [60, 1, 60], y: 0 }], solids: [] }, at = { x: 0, y: 0, z: 0 }, ahead = { x: 0, z: -1 };
  for (const part of ['first', 'after']) {
    const rules = GREAT_SUNDER[part], web = planWeb(world, at, ahead, rules), fissures = planRupture(world, at, ahead, rules), plates = webPlates(web, fissures); assert.ok(plates.length > 25, `${plates.length}`);
    for (const { rim, on } of plates) {
      assert.ok(on > 0 && on <= 1); const m = [0, 1].map((k) => rim.reduce((sum, p) => sum + p[k] / rim.length, 0)); assert.ok(Math.hypot(...m) <= webReach(web, m[0], m[1]) + 0.3);
      for (const f of fissures) { const along = m[0] * f.dir.x + m[1] * f.dir.z; if (along > 0 && along < f.length) assert.ok(Math.abs(m[0] * f.dir.z - m[1] * f.dir.x) > 0.12, 'a plate over a crack'); }
    }
    // (whichever way he stands on it, a plate or a crack is near)
    for (let a = 0; a < 6.28; a += 0.2) for (let r = 1; r < webReach(web, Math.sin(a), Math.cos(a)) - 1; r += 0.5) assert.ok(plates.some(({ rim }) => rim.some((p) => Math.hypot(p[0] - Math.sin(a) * r, p[1] - Math.cos(a) * r) < 1.1)), `bare at ${a.toFixed(1)}, ${r}`);
    const drawn = new WebbedGround(at, web, fissures, { speed: rules.speed }); drawn.update(1); drawn.update(drawn.life + 1); drawn.dispose();
  }
});
