import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createHellpingThumbRestraint, hellpingOpenness, restrainHellpingThumb } from './soFistThumbRestraint.mjs';

// A hand of the right names: the fist, two knuckles, and the thumb's three joints in a line.
function hand() {
  const fist = new THREE.Group(); fist.name = 'Armored_Fist';
  const joint = (name, parent, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); return o; };
  const index = joint('Index_1', fist, -0.2, 0.2, 0.3), middle = joint('Middle_1', fist, 0, 0.2, 0.3);
  const names = ['Thumb_1', 'Thumb_2', 'Thumb_3'], thumb = [];
  for (const name of names) thumb.push(joint(name, thumb.at(-1) ?? fist, thumb.length ? 0.12 : -0.3, 0, thumb.length ? 0.02 : 0.2));
  return { fist, knuckles: [index, middle], thumb };
}

test('the thumb opens and shuts with the fingers, whatever its own clip asks', () => {
  const { fist, knuckles, thumb } = hand(), parts = createHellpingThumbRestraint(fist);
  assert.equal(parts.length, 3);
  const shut = thumb.map((o) => o.quaternion.clone());
  // (the clip's own pose for it: thrown right back)
  const thrown = () => thumb.forEach((o) => o.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 2.2));
  thrown(); restrainHellpingThumb(parts);
  assert.equal(hellpingOpenness(parts), 0);
  thumb.forEach((o, i) => assert.ok(o.quaternion.angleTo(shut[i]) < 1e-4, 'shut across the shut fist'));
  let last = -1;
  for (const turn of [0.3, 0.6, 0.95]) {
    for (const k of knuckles) k.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), turn);
    thrown(); restrainHellpingThumb(parts);
    const moved = thumb[0].quaternion.angleTo(shut[0]);
    assert.ok(moved > last, 'further out as they open'); last = moved;
  }
  assert.equal(hellpingOpenness(parts), 1);
  fist.updateMatrixWorld(true);
  const [a, b] = thumb.map((o) => o.getWorldPosition(new THREE.Vector3()));
  assert.ok(b.sub(a).normalize().z > 0.7, 'open, it reaches forward with the fingers');
});
