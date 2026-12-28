import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DUST, RustedToDust, dustAt } from './rustedToDust.mjs';
import { KnightIntegrity, PIECES } from './rustWear.mjs';
import { resolveSpellbladeAnimationPlan } from './spellbladeAnimationPlan.mjs';
import { deathCamera } from './deathCam.mjs';

const knight = () => {
  const scene = new THREE.Scene(), root = new THREE.Group();
  for (const name of ['HeroSword', 'TabardBack', 'Breastplate', 'Visor', ...PIECES.map((p) => p.part)]) { const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); mesh.name = name; mesh.castShadow = true; root.add(mesh); }
  scene.add(root);
  return { scene, root, part: (name) => root.getObjectByName(name) };
};

test('he rusts through, stands, and is gone before he could be back', () => {
  assert.equal(dustAt(0), 0); assert.equal(dustAt(DUST.rusts), 1); assert.equal(dustAt(DUST.stands - 0.01), 1); assert.equal(dustAt(DUST.gone), 2);
  assert.ok(DUST.gone + DUST.trails < 3, 'a respawn takes three seconds');
});

test('dust and back: nothing of him is left changed', () => {
  const { scene, root, part } = knight(), dust = new RustedToDust(root), cloth = part('TabardBack').material, plate = part('Breastplate').material;
  dust.ready(); dust.set(1.6, { wind: { x: 1, z: 0 }, scene });
  assert.notEqual(part('TabardBack').material, cloth);
  assert.equal(part('Visor').visible, false); assert.ok(scene.getObjectByName('RustDust'));
  dust.set(DUST.gone); assert.equal(part('TabardBack').visible, false);
  dust.set(null);
  assert.equal(part('TabardBack').material, cloth); assert.equal(part('Breastplate').material, plate);
  root.traverse((mesh) => { if (mesh.isMesh) assert.ok(mesh.visible && mesh.castShadow, mesh.name); });
  assert.equal(scene.getObjectByName('RustDust'), undefined);
});

test('pieces come off him one after another, lie there, and are his again with a new life', () => {
  const { scene, root, part } = knight(), integrity = new KnightIntegrity(root, null, { falls: true, floorAt: () => -1 });
  const settle = (rust, seconds = 1.5) => { for (let t = 0; t < seconds; t += 1 / 60) integrity.set(rust, 1 / 60); };
  settle(0.5);
  assert.deepEqual(PIECES.map((p) => part(p.part).visible), [false, true, true]);
  settle(1);
  assert.ok(PIECES.every((p) => !part(p.part).visible));
  const fallen = scene.children.filter((o) => /^Fallen/.test(o.name));
  assert.equal(fallen.length, 4);
  assert.ok(fallen.some((o) => o.name === 'FallenSwordTip'));
  assert.ok(fallen.every((o) => o.position.y > -1.01 && o.position.y < 0), 'on the ground, not in it');
  integrity.set(0);
  assert.equal(integrity.sword.snapped, false);
  assert.ok(PIECES.every((p) => part(p.part).visible));
  settle(0, 9);
  assert.equal(scene.children.length, 1);
});

test('he does not fall over: he sticks where the blow rocked him', () => {
  const plan = (at) => resolveSpellbladeAnimationPlan({ state: 'dead', player: { alive: false, deathAt: 10, respawnAt: 13, deathByRust: true, position: { x: 0, y: 0, z: 0 } }, serverNow: at });
  assert.equal(plan(10.8).clip, 'Death');
  assert.ok(Math.abs(plan(10.8).time - plan(12.5).time) < 0.001 && plan(12.5).time < 0.3);
});

test('the view steps out of him, and has both him and who did it in front of it', () => {
  const death = { eye: [0, 1.58, 0], yaw: 0, pitch: 0, push: [0, 1], ground: 0, feet: [0, 0, 0], rusted: true }, killer = [0, 0, -4];
  const start = deathCamera(0, death, killer), seen = deathCamera(1.2, death, killer);
  assert.deepEqual(start.position, death.eye);
  for (const at of [[0, 1, 0], killer]) {
    const dx = at[0] - seen.position[0], dz = at[2] - seen.position[2], off = Math.atan2(-dx, -dz) - seen.yaw;
    assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.5);
  }
  assert.equal(seen.roll, 0);
});
