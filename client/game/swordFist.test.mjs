import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SwordFist, cuffAngle, followCuff } from './swordFist.mjs';

const grip = { centre: [0, 0.1, 0], axis: [0, 0, 1], zero: [0, -1, 0] };
const round = (degrees, reach = 0.07, along = 0) => {
  const a = degrees * Math.PI / 180;
  return [reach * Math.sin(a), 0.1 - reach * Math.cos(a), along];
};

test('the cuff\'s side of the grip is measured from where the fist was built, however far along the grip it lies', () => {
  for (const degrees of [0, 35, 110, -128]) {
    const { angle, reach } = cuffAngle(round(degrees, 0.07, 0.03), grip);
    assert.ok(Math.abs(angle * 180 / Math.PI - degrees) < 1e-6);
    assert.ok(Math.abs(reach - 0.07) < 1e-9);
  }
});

test('the fist is there at once the first time, then follows the nearer way round and never overshoots', () => {
  assert.equal(followCuff(null, { angle: 2, reach: 0.07 }, 1 / 60), 2);
  let turn = 3;                                     // (to -3: 16 degrees on through half a turn, not 344 back)
  for (let i = 0; i < 60; i += 1) { const next = followCuff(turn, { angle: -3, reach: 0.07 }, 1 / 60); assert.ok(next >= turn); turn = next; }
  assert.ok(Math.abs(turn - (2 * Math.PI - 3)) < 1e-3);
});

test('with the forearm in line with the grip there is no side to face, and the fist stays as it is', () => {
  assert.equal(followCuff(1, { angle: -2, reach: 0.005 }, 1 / 60), 1);
});

test('the fist turns about the grip to face the cuff; the hand and the sword it holds do not move', () => {
  const root = new THREE.Group(), forearm = new THREE.Bone(), hand = new THREE.Bone(), fist = new THREE.Bone();
  forearm.name = 'forearm.R'; hand.name = 'hand.R'; fist.name = 'fist.R';
  root.add(forearm); forearm.add(hand); hand.add(fist);
  hand.position.set(0, 0.3, 0); fist.position.fromArray(grip.centre);
  fist.userData = { axis: grip.axis, zero: grip.zero, cuff: [0, 0.33, 0] };   // (7 cm from the grip, on its zero side at rest)
  const bones = { 'forearm.R': forearm, 'hand.R': hand, 'fist.R': fist }, solver = new SwordFist((name) => bones[name]);
  hand.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 1.9);
  root.updateMatrixWorld(true);
  const held = hand.matrixWorld.clone(), on = fist.getWorldPosition(new THREE.Vector3());
  solver.apply(1 / 60);
  assert.ok(hand.matrixWorld.equals(held));
  assert.ok(fist.getWorldPosition(new THREE.Vector3()).distanceTo(on) < 1e-9);
  const heel = new THREE.Vector3(...grip.zero).transformDirection(fist.matrixWorld);
  const cuff = new THREE.Vector3(0, 0.33, 0).applyMatrix4(forearm.matrixWorld).sub(on).normalize();
  assert.ok(heel.dot(cuff) > 0.9999);
});

test('a model whose fist has no bone of its own is left alone', () => {
  const solver = new SwordFist(() => undefined);
  assert.equal(solver.ready, false);
  solver.apply(1 / 60);
});
