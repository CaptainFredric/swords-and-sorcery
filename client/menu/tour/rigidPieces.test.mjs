import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Debris } from './tourProps.mjs';
import { PIECES, pieceBody } from './rigidPieces.mjs';

const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const lowest = (mesh) => {
  mesh.updateMatrixWorld(true);
  const v = new THREE.Vector3(); let low = Infinity;
  mesh.traverse((o) => { const p = o.geometry?.attributes.position; for (let i = 0; i < (p?.count ?? 0); i += 1) low = Math.min(low, v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y); });
  return low;
};
const drop = (debris, shape, random, up = 1.6) => {
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial());
  mesh.position.set((random() - 0.5) * 0.4, up, (random() - 0.5) * 0.4);
  mesh.quaternion.setFromEuler(new THREE.Euler(random() * 6, random() * 6, random() * 6));
  debris.add(mesh, { velocity: new THREE.Vector3((random() - 0.5) * 2, random(), (random() - 0.5) * 2), spin: new THREE.Vector3(random() * 5, random() * 5, random() * 5) });
  return mesh;
};

test('whatever the shape and however it falls, a piece ends lying on the ground: not above it, not in it, not on its edge', () => {
  const shapes = [new THREE.BoxGeometry(0.06, 1.1, 0.12), new THREE.BoxGeometry(0.5, 0.6, 0.3), new THREE.SphereGeometry(0.17, 10, 8), new THREE.CylinderGeometry(0.08, 0.06, 0.45, 8)];
  for (let seed = 1; seed <= 25; seed += 1) for (const [k, shape] of shapes.entries()) {
    const random = seeded(seed * 97 + k), debris = new Debris(new THREE.Scene());
    const mesh = drop(debris, shape, random);
    let t = 0;
    while (!debris.pieces[0].resting && t < 8) { debris.update(1 / 60); t += 1 / 60; assert.ok(lowest(mesh) > -0.09, 'never deep in the ground'); }
    assert.ok(debris.pieces[0].resting && t < 5.5, `shape ${k}, seed ${seed}: at rest after ${t.toFixed(1)} s`);
    // (a ball rests on the couple of dozen points it is known by: a few centimetres into the grass)
    assert.ok(Math.abs(lowest(mesh)) < (k === 2 ? 0.045 : 0.02), `shape ${k}, seed ${seed}: ${lowest(mesh).toFixed(3)} m off the ground`);
    // the long thin one is lying down, not standing
    if (k === 0) assert.ok(Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion).y) < 0.2, `seed ${seed}: standing on its end`);
  }
});

test('the same fall at any frame rate, and a stall does not throw anything', () => {
  const ends = [1 / 144, 1 / 60, 1 / 20].map((dt) => {
    const debris = new Debris(new THREE.Scene());
    const mesh = drop(debris, new THREE.BoxGeometry(0.4, 0.3, 0.2), seeded(5));
    for (let t = 0; t < 5; t += dt) debris.update(dt);
    return mesh.position.clone();
  });
  for (const end of ends) assert.ok(end.distanceTo(ends[0]) < 0.12, `${end.distanceTo(ends[0])}`);
  const debris = new Debris(new THREE.Scene());
  const mesh = drop(debris, new THREE.BoxGeometry(0.4, 0.3, 0.2), seeded(5));
  debris.update(30);
  assert.ok(mesh.position.length() < 3);
});

test('pieces that fall on one another come to rest apart enough to be counted', () => {
  const random = seeded(11), debris = new Debris(new THREE.Scene()), meshes = [];
  for (let i = 0; i < 9; i += 1) meshes.push(drop(debris, new THREE.BoxGeometry(0.3, 0.3, 0.3), random, 0.4 + i * 0.15));
  const at = meshes.map((m) => m.position);
  for (let t = 0; t < 6 && debris.pieces.length === 9; t += 1 / 60) debris.update(1 / 60);
  for (let i = 0; i < 9; i += 1) for (let j = i + 1; j < 9; j += 1) assert.ok(at[i].distanceTo(at[j]) > 0.17, `${i} and ${j}: ${at[i].distanceTo(at[j]).toFixed(2)} m`);
});

test('what is blown away is gone for good, and is heard landing by nobody', () => {
  let heard = 0;
  const scene = new THREE.Scene(), debris = new Debris(scene, { onLand: () => { heard += 1; } });
  debris.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), { velocity: new THREE.Vector3(30, 15, 0), spin: new THREE.Vector3(9, 9, 9), flying: true, life: 1 });
  for (let i = 0; i < 70; i += 1) debris.update(1 / 60);
  assert.equal(debris.pieces.length + scene.children.length + heard, 0);
});

test('a piece rests on the points that stick out, a couple of dozen at most, however fine its mesh', () => {
  assert.ok(pieceBody(new THREE.Mesh(new THREE.SphereGeometry(0.3, 64, 48))).points.length <= 26);
  assert.ok(PIECES.step <= 1 / 100);
});
