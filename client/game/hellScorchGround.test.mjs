import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HellScorchGround, cookAt } from './HellScorchGround.mjs';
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

test('the ground cooks: never burnt all at once, sooner and further under a low blast, and never back', () => {
  const at = (g, x, now) => { const p = g.points.get(`${Math.round(x / 0.55)},0`); return p ? cookAt(p, now) : 0; };
  const low = new HellScorchGround(new THREE.Group()), high = new HellScorchGround(new THREE.Group());
  low.update([zone(0, 116)], 100.02); high.update([zone(0, 105, { intensity: 0, radius: 7 })], 100.02);
  assert.ok(at(low, 0, 100.02) < 0.15 && at(high, 0, 100.02) < 0.05, 'a faint singe first');
  assert.ok(at(low, 0, 100.6) > 0.6 && at(high, 0, 100.6) < 0.3);
  assert.ok(at(high, 0, 104) < 0.55, 'a high quick pass only singes');
  assert.ok(at(low, 0, 100.5) > at(low, 1.65, 100.5), 'from the middle outward');
  // held over it, and told so again and again, it only goes on from where it was
  let last = 0;
  for (let i = 0; i < 40; i += 1) {
    const now = 100.02 + i * 0.12;
    low.update([zone(0, 116 + i, { layers: 1 + i * 0.05, touchedAt: now })], now);
    const seen = at(low, 0, now); assert.ok(seen >= last - 1e-9 && seen - last < 0.35, `${last} to ${seen}`); last = seen;
  }
  assert.ok(last > 0.95, 'barren at the end');
  low.dispose(); high.dispose();
});

test('burns flown one after another are one road, with no gap or pinch between them', () => {
  const g = new HellScorchGround(new THREE.Group());
  g.update([zone(0, 116), zone(4.4, 116, { bornAt: 100.3, touchedAt: 100.3 })], 103);
  const cooked = [0, 1.1, 2.2, 3.3, 4.4].map((x) => cookAt(g.points.get(`${Math.round(x / 0.55)},2`), 103));
  assert.ok(Math.max(...cooked) - Math.min(...cooked) < 0.05, cooked.map((v) => v.toFixed(2)).join(' '));
  g.dispose();
});
