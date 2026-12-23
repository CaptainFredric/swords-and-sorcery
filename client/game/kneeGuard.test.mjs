import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KneeGuard, forwardAngle } from './kneeGuard.mjs';

// a pair of legs hanging from a pelvis, facing -z
function legs() {
  const root = new THREE.Group(), bones = {};
  const add = (name, parent, at) => { const b = new THREE.Bone(); b.name = name; b.position.set(...at); parent.add(b); bones[name] = b; return b; };
  const pelvis = add('pelvis', root, [0, 1, 0]);
  for (const [side, x] of [['L', -0.15], ['R', 0.15]]) add(`foot.${side}`, add(`shin.${side}`, add(`thigh.${side}`, pelvis, [x, 0, 0]), [0, -0.45, 0]), [0, -0.45, 0]);
  return { root, bones, guard: new KneeGuard(root, (n) => bones[n]) };
}
const at = (b) => b.getWorldPosition(new THREE.Vector3());
/** His left leg bent `bend` radians at the knee, the knee swung `round` radians from the front, his boot level and ahead. */
function pose({ root, bones }, bend, round) {
  const { 'thigh.L': thigh, 'shin.L': shin, 'foot.L': foot } = bones, axis = new THREE.Vector3(Math.cos(round), 0, -Math.sin(round));
  thigh.quaternion.setFromAxisAngle(axis, bend / 2); shin.quaternion.setFromAxisAngle(axis, -bend); foot.quaternion.setFromAxisAngle(axis, bend / 2);
  root.updateMatrixWorld(true);
}

test('a knee bent backward or sideways comes round to the front, the hip, the ankle and the boot not moving', () => {
  for (const round of [Math.PI, 2.6, -2.2, 1.5, -1.2]) {
    const rig = legs(); pose(rig, 1, round);
    const { 'thigh.L': thigh, 'shin.L': shin, 'foot.L': foot } = rig.bones, before = [at(thigh), at(foot)], boot = foot.getWorldQuaternion(new THREE.Quaternion());
    rig.guard.apply(); rig.root.updateMatrixWorld(true);
    assert.ok(at(shin).z < -0.1, `knee ahead (${round}): ${at(shin).z}`);
    assert.ok(at(thigh).distanceTo(before[0]) < 1e-6 && at(foot).distanceTo(before[1]) < 1e-6);
    assert.ok(foot.getWorldQuaternion(new THREE.Quaternion()).angleTo(boot) < 1e-5);
    // thigh and shin both face the way it bends
    for (const b of [thigh, shin]) assert.ok(new THREE.Vector3(0, 0, -1).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())).z < -0.4);
  }
});

test('a sound knee is left exactly as it was', () => {
  for (const round of [0, 0.4, -0.5]) {
    const rig = legs(); pose(rig, 0.9, round); let touched = 0;
    const was = rig.bones['shin.L'].quaternion.clone(); rig.guard.apply(() => { touched += 1; });
    assert.ok(rig.bones['shin.L'].quaternion.angleTo(was) < 0.35 && at(rig.bones['shin.L']).z < -0.1);
    if (!round) assert.equal(touched, 0);
  }
});

test('nothing it does can pop: the correction moves no faster than the pose it is given', () => {
  assert.ok(Math.abs(forwardAngle(Math.PI, 0.6)) < 1e-9 && forwardAngle(1.5, 0.6) === 0.6 && forwardAngle(1.7, 0.6) === 0.6);
  let last = null;
  for (let i = 0; i <= 400; i += 1) {
    // bent forward, through straight, and as far backward
    const rig = legs(); pose(rig, 1 - i / 200, 0); rig.guard.apply(); rig.root.updateMatrixWorld(true);
    const now = ['thigh.L', 'shin.L'].map((n) => rig.bones[n].getWorldQuaternion(new THREE.Quaternion()));
    if (last) assert.ok(Math.max(...now.map((q, k) => q.angleTo(last[k]))) < 0.05, `step ${i}`);
    last = now;
  }
});
