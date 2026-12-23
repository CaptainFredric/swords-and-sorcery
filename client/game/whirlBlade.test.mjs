import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWhirlBlade } from './whirlBlade.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';

test('createWhirlBlade follows changing blade pitch/yaw continuously across revolutions and terminates cleanly', () => {
  const scene = new THREE.Group();
  const root = new THREE.Group();
  const swordSocket = new THREE.Group();
  swordSocket.name = 'HeroSword';
  root.add(swordSocket);
  scene.add(root);

  const instance = { root, sockets: { sword: swordSocket } };
  const whirl = createWhirlBlade(instance, {
    blade: VORTEX_BLADES.thirdPerson,
    trailParent: scene,
    fadeSeconds: 0.25,
  });

  assert.equal(whirl.mesh.visible, false);
  assert.equal(whirl.segmentCount, 0);

  // Spin 1.5 revolutions continuously with changing vertical blade tilt
  let t = 0;
  const dt = 1 / 60;
  for (let frame = 0; frame < 55; frame++) {
    t += dt;
    const ang = frame * 0.17;
    swordSocket.position.set(Math.cos(ang) * 0.45, 1.2 + Math.sin(ang * 2) * 0.18, Math.sin(ang) * 0.45);
    swordSocket.rotation.set(0.35 * Math.sin(ang), -ang, 0.25 * Math.cos(ang));
    whirl.set(true, t, { dt });
  }

  assert.equal(whirl.mesh.visible, true);
  assert.ok(whirl.segmentCount >= 6 && whirl.segmentCount < 150, `expected bounded active segments, got ${whirl.segmentCount}`);

  // Verify leading tip vertex tracks latest sword tip transform
  const posAttr = whirl.mesh.geometry.getAttribute('position');
  const tipCount = whirl.segmentCount + 1;
  const lastTip = new THREE.Vector3(
    posAttr.getX(tipCount * 2 - 1),
    posAttr.getY(tipCount * 2 - 1),
    posAttr.getZ(tipCount * 2 - 1),
  );
  const expectedTip = new THREE.Vector3(...VORTEX_BLADES.thirdPerson.aim).multiplyScalar(VORTEX_BLADES.thirdPerson.length);
  swordSocket.updateMatrixWorld(true);
  swordSocket.localToWorld(expectedTip);
  scene.worldToLocal(expectedTip);
  assert.ok(lastTip.distanceTo(expectedTip) < 1e-4, `trail leading tip must match HeroSword tip transform`);
  const color = whirl.mesh.geometry.getAttribute('color');
  assert.equal(color.getW(tipCount * 2 - 1), 1, 'the leading edge has full vertex opacity');
  assert.ok(color.getW(1) < 0.3, 'the tail fades to transparency');

  // Interruption dissolves ribbon rapidly without ghost geometry remaining
  for (let i = 0; i < 8; i++) {
    t += dt;
    whirl.set(false, t, { dt, interrupted: true });
  }
  assert.equal(whirl.segmentCount, 0);
  assert.equal(whirl.mesh.visible, false);

  whirl.dispose();
  assert.equal(scene.children.includes(whirl.mesh), false);
});
