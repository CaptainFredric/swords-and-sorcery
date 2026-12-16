import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cutMesh } from './armourCut.mjs';
import { piecesFor } from './tourChunks.mjs';

// a made-up knight of another model: a body with a shin, a boot and a strap bone nobody has a name for, hung on the shin
function stranger() {
  const bone = (name, y, parent) => { const b = new THREE.Bone(); b.name = name; b.position.y = y; parent?.add(b); return b; };
  const pelvis = bone('pelvis', 1), shin = bone('shin.L', -0.5, pelvis), foot = bone('foot.L', -0.4, shin), strap = bone('buckle_9', 0.1, shin);
  const bones = [pelvis, shin, foot, strap];
  const parts = [];
  const part = (geometry, weigh) => {
    const g = geometry.toNonIndexed(), { position } = g.attributes, index = [], weight = [];
    for (let i = 0; i < position.count; i += 1) { const [[a, wa], [b, wb]] = weigh(position.getY(i)); index.push(a, b, 0, 0); weight.push(wa, wb, 0, 0); }
    parts.push({ p: [...position.array], index, weight });
  };
  // a stocking over the ankle, blended from shin to foot across it
  part(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 12, 10).translate(0, 0.25, 0), (y) => { const f = Math.min(1, Math.max(0, (0.4 - y) / 0.3)); return [[2, f], [1, 1 - f]]; });
  // a plate on the shin, one end of it riding the foot a little more than it should
  part(new THREE.BoxGeometry(0.2, 0.3, 0.02, 2, 6, 1).translate(0, 0.4, 0.2), (y) => (y < 0.3 ? [[2, 0.6], [1, 0.4]] : [[1, 1], [0, 0]]));
  // and a strap on its own bone
  part(new THREE.BoxGeometry(0.1, 0.1, 0.1, 2, 2, 2).translate(0.4, 0.5, 0), () => [[3, 1], [0, 0]]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((x) => x.p), 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(parts.flatMap((x) => x.index), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(parts.flatMap((x) => x.weight), 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  mesh.add(pelvis);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  return mesh;
}
const area = (p) => {
  let sum = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 9) { a.fromArray(p, i); b.fromArray(p, i + 3).sub(a); c.fromArray(p, i + 6).sub(a); sum += b.cross(c).length() / 2; }
  return sum;
};

test('a model nobody has seen comes apart too: plates whole, cloth cut in a line, nothing lost', () => {
  const mesh = stranger();
  const cut = cutMesh(mesh, piecesFor('scatter'));
  assert.deepEqual([...cut.keys()].sort(), ['bootL', 'greaveL']);
  const total = [...cut.values()].reduce((sum, piece) => sum + area(piece.p), 0);
  assert.ok(Math.abs(total - area([...mesh.geometry.attributes.position.array])) < 1e-4, 'every bit of him is in one piece or another');
  // the plate (z beyond the stocking) and the strap are all the greave's
  const boot = cut.get('bootL').p;
  let highest = -Infinity;
  for (let i = 0; i < boot.length; i += 3) { assert.ok(boot[i + 2] < 0.15 && boot[i] < 0.3, 'no plate torn'); highest = Math.max(highest, boot[i + 1]); }
  // and the stocking is cut level, half way through its blend
  const rim = [];
  for (let i = 0; i < boot.length; i += 3) if (boot[i + 1] > highest - 0.04 && Math.hypot(boot[i], boot[i + 2]) > 0.05) rim.push(boot[i + 1]);
  assert.ok(Math.abs(highest - 0.25) < 0.04, `cut at ${highest}`);
  assert.ok(Math.max(...rim) - Math.min(...rim) < 0.01, 'in a line');
  // in big pieces the same leg is one
  assert.equal(new Set(cutMesh(mesh, Object.fromEntries(['greaveL', 'bootL', 'hips'].map((k) => [k, k === 'hips' ? 'body' : 'legL']))).keys()).size, 1);
});
