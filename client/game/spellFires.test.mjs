import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SpellFires, boltFire } from './spellFires.mjs';
import { GroundSkin, IceBurst } from './elementKit.mjs';
import { elementalProfile } from './elementalVfxModel.mjs';
import { CONJURED } from '../../shared/src/spells.mjs';

const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.6, 0);
const bolt = (kind, z, size = 1) => ({ kind, position: { x: 0, y: 1.4, z }, velocity: { x: 0, y: 0, z: -26 }, size, phase: 0.3 });

test('every cold spell a Ballet throws is seen and heard as Frostfire is, never as fire', () => {
  const cold = Object.keys(CONJURED).filter((id) => CONJURED[id].cold);
  assert.ok(cold.length >= 3);
  for (const id of [...cold, 'frostfire']) assert.equal(boltFire(id, elementalProfile(id)), 'frostfire', id);
  assert.deepEqual(['fireball', 'vortexBlaze', 'coreflagration'].map((id) => boltFire(id, elementalProfile(id))), ['fireball', 'vortex', 'core']);
  // (these once asked for `chill`, which a Ballet's ice does not have: it flew and broke orange)
  assert.match(readFileSync(new URL('./Effects.mjs', import.meta.url), 'utf8'), /CONJURED\[spell\]\?\.cold \? 'frostfire'/);
  assert.match(readFileSync(new URL('./GameRuntime.mjs', import.meta.url), 'utf8'), /spell\.cold \? frostImpactRecipe\(\)/);
});

test('a bolt burns as it flies, thins away close to the eye, and nothing of it is left once it has gone', () => {
  const scene = new THREE.Scene(), fires = new SpellFires(scene);
  fires.shed('fireball', [{ x: 0, y: 1.4, z: -8 }, { x: 0, y: 1.4, z: -8.2 }], { x: 0, y: 0, z: -26 }, 1);
  fires.update(1 / 60, camera, [bolt('fireball', -8.4)]);
  const pool = fires.pools.get('fireball'); assert.ok(pool.flame.count >= 6);
  for (let i = 0; i < 120; i += 1) fires.update(1 / 60, camera, []);
  assert.equal(pool.flame.count + pool.smoke.count + fires.motes.count, 0); assert.equal(pool.flame.mesh.visible, false);
  fires.update(1 / 60, camera, [bolt('fireball', -0.5)]); assert.equal(pool.flame.count, 0, 'at the hand it hides nothing');
  // (however many fly, a few pools draw them)
  const before = scene.children.length; for (let i = 0; i < 30; i += 1) fires.shed('fireball', [{ x: i, y: 1, z: -9 }], { x: 0, y: 0, z: -26 }, 1); fires.update(1 / 60, camera, []);
  assert.equal(scene.children.length, before); fires.dispose(); assert.equal(scene.children.length, 0);
});

test('ice breaks out of a blow and is gone within the second; the ground over a core is marked exactly as far as it reaches', () => {
  const ice = new IceBurst({ radius: 1.4 }); let t = 0; while (ice.update(1 / 30) && t < 3) t += 1 / 30; assert.ok(t > 0.3 && t < 1); ice.dispose();
  const skin = new GroundSkin('fire', { radius: 3, skin: 'fuse' }); skin.mesh.geometry.computeBoundingSphere(); assert.ok(Math.abs(skin.mesh.geometry.boundingSphere.radius - 3) < 0.05); skin.dispose();
});
