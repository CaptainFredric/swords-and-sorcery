import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BastionBreachRenderer } from './BastionBreachRenderer.mjs';
import { BASTION_BREACH } from '../../shared/worlds/bastionBreach.mjs';

test('the masonry beside the gatehouse is drawn where it stands (nobody meets a wall he cannot see)', () => {
  const world = new BastionBreachRenderer(new THREE.Scene());
  world.group.updateMatrixWorld(true);
  const stone = []; world.group.traverse((o) => { if (o.name === 'bastion-stone') stone.push(o); });
  const flanks = BASTION_BREACH.solids.filter((s) => s.kind === 'flank');
  assert.equal(flanks.length, 3);
  for (const { id, center, size } of flanks) {
    const ray = new THREE.Raycaster(new THREE.Vector3(center[0], center[1] + size[1] / 2 + 1, center[2]), new THREE.Vector3(0, -1, 0), 0, 1.2);
    assert.ok(ray.intersectObjects(stone, false).length, `${id} is not drawn`);
  }
});
