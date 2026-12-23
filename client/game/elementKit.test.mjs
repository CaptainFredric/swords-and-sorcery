import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Blast, GroundSkin, IceGarden, Motes, Whirl, boltStrips, crystalMaterial, warmElementKit } from './elementKit.mjs';
import { groundFootprintRadius, groundFootprintWarp } from '../../shared/src/oneHitStatus.mjs';
import { DisasterElementEffects } from './DisasterElementEffects.mjs';

const YAW = 0.7, RADIUS = 3.4;
const rim = (x, z) => groundFootprintRadius(RADIUS, YAW, x, z);

test('what an element does to the ground covers the footprint the rules give, and nothing outside it', () => {
  for (const look of ['frost', 'gale', 'lightning']) {
    const p = new GroundSkin(look, { radius: RADIUS, warp: (x, z) => groundFootprintWarp(x, z, RADIUS, YAW) }).mesh.geometry.getAttribute('position');
    let edge = 0;
    for (let i = 0; i < p.count; i += 1) {
      const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
      if (d < 1e-6) continue;
      assert.ok(d <= rim(x / d, z / d) + 1e-3, look);
      if (d > rim(x / d, z / d) - 1e-3) edge += 1;
    }
    assert.equal(edge, 64, `${look} reaches the edge all the way round`);
  }
});

test('the ice stands inside the ground it holds, grows, settles, and goes with the cold', () => {
  const garden = new IceGarden({ radius: RADIUS, reach: (a) => rim(Math.cos(a), Math.sin(a)), count: 30, seed: 5, material: crystalMaterial() });
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const heights = (age, left) => { garden.update(age, left); return Array.from({ length: 30 }, (_, i) => { garden.mesh.getMatrixAt(i, m); m.decompose(at, q, s); const d = Math.hypot(at.x, at.z); assert.ok(d <= rim(at.x / d, at.z / d)); return s.y; }); };
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const born = sum(heights(0, 1)), up = sum(heights(0.35, 1)), low = sum(heights(2, 1)), gone = sum(heights(3, 0));
  assert.ok(born < 0.1 && up > 8 && low < up * 0.6 && low > 2 && gone < 0.1, [born, up, low, gone].join());
});

test('a pool of light never outgrows itself, a blast ends, and a bolt keeps to its two ends', () => {
  const motes = new Motes(3), v = new THREE.Vector3(0, 1, 0);
  motes.begin(); for (let i = 0; i < 9; i += 1) motes.put(v, v, 0.1, 1, 1, 1, 1); motes.end();
  assert.equal(motes.geometry.instanceCount, 3);
  const blast = new Blast('gale', { life: 0.5 });
  assert.equal(blast.update(0.3), true); assert.equal(blast.update(0.3), false);
  const ends = [new THREE.Vector3(0, 9, 0), new THREE.Vector3(1, 5, 0), new THREE.Vector3(2, 0, 3)], g = boltStrips([{ points: ends, width: 0.1 }]);
  g.computeBoundingBox();
  assert.deepEqual([g.boundingBox.min.toArray(), g.boundingBox.max.toArray()], [[0, 0, 0], [2, 9, 3]]);
  assert.equal(g.getIndex().count, 12);
  new Whirl('gale', { shells: 2 }).dispose();
});

test('no lights, and every shader of the kit is in the scene from the start', () => {
  assert.doesNotMatch(readFileSync(new URL('./elementKit.mjs', import.meta.url), 'utf8'), /new THREE\.\w*Light\(/);
  let shaders = 0;
  warmElementKit().traverse((o) => { if (o.isMesh) { shaders += 1; assert.equal(o.frustumCulled, false); } });
  assert.ok(shaders >= 6);
});

test('a whole Disaster leaves nothing behind it in the scene', () => {
  const scene = new THREE.Scene(), effects = new DisasterElementEffects(scene), before = effects.root.children.length;
  const tiers = { fire: 2, frost: 2, gale: 2, lightning: 2, steel: 2 };
  const player = { id: 'a', alive: true, grounded: true, position: { x: 0, y: 0, z: 0 }, blustered: { at: 9, severity: 1 }, ultimateState: { id: 'one_hit_of_wonders', phase: 'startup', startedAt: 9, commitAt: 10, preparedTiers: tiers } };
  const field = { id: 'f', position: { x: 0, y: 0, z: 0 }, yaw: 0, radius: 4, tiers, bornAt: 10, activeAt: 10, until: 12 };
  effects.update(0.03, { players: [player], oneHitFields: [] }, 9.5);
  effects.impact({ type: 'oneHitImpact', point: { x: 0, y: 0, z: 0 }, form: 'ground', yaw: 0, tiers, radius: 4, fieldId: 'f' });
  effects.update(0.03, { players: [], oneHitFields: [field] }, 10.1);
  assert.ok(effects.root.children.length > before + 6);
  for (let t = 13; t < 19; t += 0.05) effects.update(0.05, { players: [], oneHitFields: [] }, t);
  assert.equal(effects.root.children.length, before);
  effects.dispose();
  assert.equal(scene.children.length, 0);
});
