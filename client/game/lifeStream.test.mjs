import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LifeStream } from './lifeStream.mjs';

test('it is shed only by whoever is running on their life, behind them, and is all gone a moment after', () => {
  const scene = new THREE.Scene(), stream = new LifeStream(scene), at = { id: 'a', x: 0, y: 0, z: 0, vx: 11, vz: 0 };
  stream.update(1 / 60, []); assert.equal(stream.mesh.visible, false);
  for (let i = 0; i < 30; i += 1) { at.x += 11 / 60; stream.update(1 / 60, [at]); }
  assert.ok(stream.mesh.visible && stream.mesh.count > 20);
  assert.ok(stream.bits.every((b) => b.at.x < at.x + 0.05 && b.way.x < -0.9), 'drawn out behind');
  for (let i = 0; i < 60; i += 1) stream.update(1 / 60, []);
  assert.deepEqual([stream.mesh.visible, stream.bits.length], [false, 0]);
  for (let i = 0; i < 30; i += 1) stream.update(1 / 60, [{ ...at, vx: 0 }]);
  assert.equal(stream.bits.length, 0, 'none from one standing still');
  stream.burst(at); assert.ok(stream.bits.length > 20);
  stream.dispose(); assert.equal(scene.children.length, 0);
});
