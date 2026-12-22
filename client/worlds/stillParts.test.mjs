import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { heldParts, joinStill } from './stillParts.mjs';
import { StructureRenderer } from './StructureRenderer.mjs';
import { OUTERWORKS } from '../../shared/worlds/outerworks.mjs';
import { structureDefinitions } from '../../shared/sim/structures.mjs';

const visibleMeshes = (root) => { const out = []; root.traverseVisible((o) => { if (o.isMesh) out.push(o); }); return out; };
const corners = (root) => {
  root.updateMatrixWorld(true);
  const at = new Set(), v = new THREE.Vector3();
  for (const m of visibleMeshes(root)) for (let i = 0; i < m.geometry.attributes.position.count; i += 1) {
    v.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld);
    at.add(`${m.material.uuid} ${v.toArray().map((n) => (Math.round(n * 1000) / 1000 + 0).toFixed(3))}`);
  }
  return [...at].sort();
};

test('still pieces join by material, standing exactly where they stood; what the renderer holds is left alone', () => {
  const oak = new THREE.MeshStandardMaterial(), iron = new THREE.MeshStandardMaterial();
  const group = new THREE.Group(), cart = new THREE.Group(), gate = new THREE.Group();
  cart.position.set(3, 0, -2); cart.rotation.y = 0.7;
  const box = (parent, material, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material); m.position.set(x, 1, 0); m.rotation.z = x * 0.1; parent.add(m); return m; };
  group.add(cart, gate);
  box(group, oak, 0); box(cart, oak, 1); box(cart, iron, 2); box(group, iron, 5); box(gate, oak, 7);
  const flame = box(group, oak, 9), named = box(group, oak, 11); named.name = 'the well';
  const owner = { group, gate, flames: [flame] };
  const before = corners(group);
  assert.equal(joinStill(group, heldParts(owner)), 2);
  assert.deepEqual(corners(group), before);
  assert.equal(flame.parent, group); assert.equal(named.parent, group); assert.equal(gate.children.length, 1);
});

test('a sound barricade is a few meshes, a hurt one its planks, and nothing changes place between them', () => {
  const scene = new THREE.Scene(), structures = new StructureRenderer(scene, OUTERWORKS);
  const defs = structureDefinitions(OUTERWORKS), state = (health) => ({ entities: Object.fromEntries(defs.map((d) => [d.id, { health, maxHealth: 100 }])) });
  structures.update(state(100), 10);
  assert.ok(visibleMeshes(structures.group).length <= structures.entries.length * 2, 'one piece of each material');
  const whole = corners(structures.group);
  for (const e of structures.entries) { e.whole.visible = false; for (const { mesh } of e.parts) mesh.visible = !e.cracks.includes(mesh); }
  assert.deepEqual(corners(structures.group), whole);
  structures.update(state(50), 11);
  assert.ok(structures.entries.every((e) => !e.whole.visible && e.parts.every(({ mesh }) => mesh.visible)), 'its planks and its cracks');
  structures.update(state(0), 12);
  assert.ok(structures.entries.every((e) => !e.whole.visible && e.cracks.every((c) => !c.visible)), 'fallen');
});
