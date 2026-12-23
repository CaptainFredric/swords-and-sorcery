import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HellScorchGround } from './HellScorchGround.mjs';
import { GroundFire, setBarrenGround } from '../worlds/fireKit.mjs';

const zone = (x, expiresAt, more = {}) => ({ id: `z${x}`, center: { x, y: 0, z: 0 }, radius: 2.3, intensity: 1, bornAt: 100, touchedAt: 100, expiresAt, ...more });

test('passes run together into one skin, barren until each part of it is cold', () => {
  const ground = new HellScorchGround(new THREE.Group());
  ground.update([zone(0, 104), zone(1.2, 116), zone(2.4, 116)], 100.5);
  assert.equal(ground.mesh.visible, true);
  const seen = new Set();
  for (let i = 0; i < ground.points.size; i++) { const key = `${ground.at.getX(i).toFixed(2)},${ground.at.getZ(i).toFixed(2)}`; assert.ok(!seen.has(key), 'no ground covered twice'); seen.add(key); }
  assert.ok(ground.barren(0, 0, 0, 101) && ground.barren(2.4, 0, 0, 101));
  assert.equal(ground.barren(8, 0, 0, 101), false);
  assert.equal(ground.barren(2.4, 5, 0, 101), false, 'nor a floor above it');
  assert.equal(ground.barren(-1.4, 0, 0, 105), false, 'the first part has gone cold');
  assert.ok(ground.barren(3, 0, 0, 105));
  ground.update([], 120);
  assert.equal(ground.mesh.visible, false);
  ground.dispose();
});

test('no other fire is drawn standing on it', () => {
  const fire = new GroundFire('pasture'), standing = () => { fire.update({ radius: 5, age: 2, left: 0.8 }); return [...Array(fire.flames.count)].map((_, i) => fire.flames.at.getX(i)); };
  const all = standing().length;
  setBarrenGround((x) => x > 0);
  try { const some = standing(); assert.ok(some.length > 5 && some.length < all && Math.max(...some) <= 0); } finally { setBarrenGround(null); fire.dispose(); }
});
