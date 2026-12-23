import test from 'node:test';
import assert from 'node:assert/strict';
import { dressWave, TrailMatter } from './disasterMatter.mjs';
import { crystalMaterial } from './elementKit.mjs';
import { wakePathFrames } from './disasterWakeGeometryData.mjs';

const names = (group) => group.children.map((mesh) => mesh.name).filter(Boolean);

test('each element puts its own matter on the wave, and only when it is in it', () => {
  const ice = crystalMaterial();
  assert.deepEqual(names(dressWave({}, ice).group), []);
  for (const [element, name] of [['fire', 'mane of fire'], ['frost', 'teeth of ice'], ['lightning', 'bolt along the edge'], ['steel', 'forged crescent'], ['gale', 'slipstream']]) {
    for (const tier of [1, 2]) assert.deepEqual(names(dressWave({ [element]: tier }, ice).group), [name], `${element} ${tier}`);
  }
  const all = dressWave({ fire: 2, frost: 2, gale: 2, lightning: 2, steel: 2 }, ice);
  assert.equal(all.group.children.length, 5);
  for (let clock = 0; clock < 0.5; clock += 0.05) all.update(clock);
  for (const mesh of all.group.children) for (const v of mesh.geometry.attributes.position.array) assert.ok(Number.isFinite(v), mesh.name);
});

test('a trail still being drawn adds to its end and moves nothing already in it', () => {
  const matter = new TrailMatter({ steel: 2, fire: 2, lightning: 2 }), at = (n) => [...matter.blades.instanceMatrix.array.slice(n * 16 + 12, n * 16 + 15)];
  const short = [{ x: 0, y: 1, z: 0 }, { x: 6, y: 1, z: 0 }], long = [...short, { x: 12, y: 1, z: 0 }];
  matter.update(wakePathFrames(short), short, 0.9, 1, 1);
  const count = matter.blades.count, before = [0, 5, 12].map(at);
  matter.update(wakePathFrames(long), long, 0.9, 1, 1);
  assert.ok(matter.blades.count > count);
  [0, 5, 12].forEach((n, i) => at(n).forEach((v, k) => assert.ok(Math.abs(v - before[i][k]) < 1e-4)));
  assert.ok(matter.flames.count > 20 && matter.flames.count <= matter.flames.capacity);
  matter.update(wakePathFrames(long), long, 0.9, 1, 0);
  assert.equal(matter.group.visible, false);
});
