import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GREAT_SUNDER } from '../../shared/src/greatSunder.mjs';
import { BladeShards, OBSIDIAN, bladeState } from './obsidianBlade.mjs';

test('a great blade is whole, cracks where it is planted, sheds its steel at the blow, and cracks again before it ends', () => {
  const { plantSec, blowSec } = GREAT_SUNDER;
  assert.deepEqual(bladeState(plantSec - 0.01), { glass: false, crack: 0, glow: 0 });
  const planted = bladeState(plantSec + OBSIDIAN.runs), before = bladeState(blowSec - 0.01), after = bladeState(blowSec, 8);
  assert.equal(planted.glass, false); assert.equal(planted.crack, 1); assert.equal(before.glass, false); assert.ok(before.glow > 0.95);
  assert.equal(after.glass, true); assert.equal(after.crack, 0);
  assert.ok(bladeState(blowSec + 7, 0.2).crack > 0.8); assert.equal(bladeState(blowSec + 8, 0).glass, false);
  // (while he is still bringing it round, there may be no end to it yet)
  assert.equal(bladeState(plantSec + 1, NaN).glass, false);
});

test('what breaks off the blade falls, and is cleared away', () => {
  const scene = new THREE.Scene(), bone = new THREE.Bone(); bone.position.y = 1; bone.userData.sword = { aim: [0, 0, -1], wide: [1, 0, 0], reach: 1, book: 0.2 }; scene.add(bone); scene.updateMatrixWorld(true);
  const shards = new BladeShards(bone); shards.floorY = () => 0;
  const { mesh } = shards.burst(0), m = new THREE.Matrix4(), ys = () => Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, m); assert.ok(m.elements.every(Number.isFinite)); return m.elements[13]; });
  assert.ok(ys().every((y) => Math.abs(y - 1) < 0.05)); shards.update(OBSIDIAN.life * 0.65); assert.ok(ys().every((y) => y >= 0)); const now = ys(); assert.ok(now.reduce((a, b) => a + b) / now.length < 1);
  shards.update(3); assert.equal(mesh.parent, null); assert.equal(shards.bursts.length, 0);
  bone.visible = false; assert.equal(shards.burst(4), null);
});
