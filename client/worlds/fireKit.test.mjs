import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BodyFire, Exhaust, FireBurst, GroundFire } from './fireKit.mjs';
import { FIRE_LOOKS } from './fireLooks.mjs';
import { FLIGHT_EMBERS, FlightEmbers } from './flightEmbers.mjs';

const furthest = (pieces) => { let r = 0; for (let i = 0; i < pieces.count; i++) r = Math.max(r, Math.hypot(pieces.at.getX(i), pieces.at.getZ(i))); return r; };

test('no two fires look alike', () => {
  const looks = Object.values(FIRE_LOOKS);
  assert.equal(new Set(looks.map((l) => `${l.core}/${l.mid}/${l.edge}`)).size, looks.length);
  assert.equal(new Set(looks.map((l) => l.mid)).size, looks.length, 'told apart by the body of the flame alone');
});

test('ground fire stays inside the radius that burns, and dies down', () => {
  const fire = new GroundFire('pasture');
  fire.update({ radius: 5, age: 2, left: 0.8 });
  assert.ok(fire.flames.count > 40 && furthest(fire.flames) <= 5);
  fire.update({ radius: 5, age: 6, left: 0 });
  assert.equal(fire.flames.count, 0, 'out');
  fire.dispose();
});

test('a burst is over when it says so', () => {
  const burst = new FireBurst('valkyrie', { radius: 3 });
  let t = 0; while (burst.update(1 / 30) && t < 5) t += 1 / 30;
  assert.ok(t > 0.5 && t < 3); assert.equal(burst.billows.count, 0);
  burst.dispose();
});

test('the exhaust runs from its vent to the ground and no further, and rolls out only where it lands', () => {
  const blast = new Exhaust(), at = { from: { x: 0, y: 4, z: 0 }, way: { x: 0, y: -1, z: 0 }, reach: 4 };
  blast.update({ age: 1.3, ...at, splash: 2 });
  const heights = [...Array(blast.stream.count)].map((_, i) => blast.stream.at.getY(i));
  assert.ok(Math.min(...heights) >= -0.01 && Math.max(...heights) <= 4.01);
  assert.ok(blast.roll.count > 0 && furthest(blast.roll) <= 2.01);
  blast.update({ age: 1.4, ...at, lands: false });
  assert.equal(blast.roll.count, 0);
  blast.dispose();
});

test('a burning body burns over all its height', () => {
  const fire = new BodyFire();
  fire.update({ age: 1, height: 1.5 });
  const heights = [...Array(fire.flames.count)].map((_, i) => fire.flames.at.getY(i));
  assert.ok(Math.min(...heights) < 0.4 && Math.max(...heights) > 0.9);
  fire.dispose();
});

test('the failing craft burns with fire: its spikes are never drawn, and the fire follows what its clips ask', () => {
  const craft = new THREE.Group(), parent = new THREE.Group();
  const spikes = FLIGHT_EMBERS.map((name) => { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); mesh.name = name; mesh.scale.setScalar(0); craft.add(mesh); return mesh; });
  const embers = new FlightEmbers(craft, parent);
  for (const mesh of spikes) assert.equal(mesh.layers.mask, 0);
  embers.update(0.1);
  assert.equal(parent.children.length, 0, 'sound: nothing alight');
  spikes[0].scale.setScalar(1);
  embers.update(0.2);
  assert.equal(parent.children.length, 1); assert.equal(parent.children[0].visible, true);
  spikes[0].scale.setScalar(0);
  embers.update(1);
  assert.equal(parent.children[0].visible, false);
  embers.dispose(); assert.equal(parent.children.length, 0);
});
