import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { cutSword, mendSword } from './tourProps.mjs';

// The rival's sword, really cut in two (12-13: a helper it used was removed, and the menu threw on every frame after).

function armed() {
  const root = new THREE.Group(), socket = new THREE.Object3D();
  socket.name = 'socket_sword'; root.add(socket);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1, 0.02).translate(0, 0.5, 0), new THREE.MeshBasicMaterial());
  blade.name = 'HeroSword_Blade'; socket.add(blade);
  root.position.set(3, 1, -2); root.updateMatrixWorld(true);
  return { root, blade, animator: { bone: (name) => root.getObjectByName(name) } };
}
const spanY = (object) => { const box = new THREE.Box3().setFromObject(object, true); return [box.min.y, box.max.y]; };

test('a sword is cut across: the stub stays in the hand, the rest is thrown, nothing of it lost, and it mends', () => {
  const knight = armed(), thrown = [];
  const stub = cutSword(knight, { add: (piece, how) => thrown.push({ piece, how }) }, { aim: [0, 1, 0], at: 0.42 });
  assert.equal(thrown.length, 1);
  assert.equal(knight.blade.visible, false);
  const near = (got, want) => got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-3, `${got} wanted ${want}`));
  near(spanY(stub), [1, 1.42]);
  near(spanY(thrown[0].piece), [1.42, 2]);
  assert.ok(thrown[0].how.velocity.y > 0);
  mendSword(knight, stub);
  assert.equal(knight.blade.visible, true);
  assert.equal(stub.parent, null);
});

test('the practice meter shows its infinity sign, not the escape it is written with', () => {
  for (const sheet of ['playability.css', 'mobile.css']) assert.doesNotMatch(readFileSync(new URL(`../../${sheet}`, import.meta.url), 'utf8'), /\\\\221E/);
});
