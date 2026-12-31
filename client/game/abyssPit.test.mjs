// The ground a great Sunder broke letting somebody through, and the air one of its slams opened, as they are seen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FallShaft, HOLE, SwallowingHole, holeOpen, swallowedDrop } from './abyssPit.mjs';
import { AIR_WAKE, AirWake, wakeAt } from './airWake.mjs';
import { CAVES, WebbedGround } from './brokenGround.mjs';
import { ABYSS_FILMS, abyssView } from './abyssFilm.mjs';
import { GreatSunderView } from './greatSunderView.mjs';
import { VoiceScenes } from './sound/voiceScenes.mjs';
import { voiceLine } from './sound/voiceLines.mjs';
import { GREAT_SUNDER, fieldReaches } from '../../shared/src/greatSunder.mjs';

test('the hole opens, takes them out of sight while it is open, and shuts', () => {
  assert.equal(holeOpen(-1), 0); assert.equal(holeOpen(0.5), 1); assert.equal(holeOpen(HOLE.opens + HOLE.stays + HOLE.closes), 0);
  assert.ok(swallowedDrop(HOLE.gone) > 2.4 && holeOpen(HOLE.gone) === 1);
  const hole = new SwallowingHole({ x: 1, y: 2, z: 3 }); assert.ok(hole.update(0.5)); assert.ok(!hole.update(hole.life)); hole.dispose();
});

test('plates go down under whoever is on them, away from under whoever falls, and all of them at the end of it; and come up whole', () => {
  const web = { from: Math.PI, reach: Array(40).fill(6) }, arms = [0, 2, 4].map((a) => ({ dir: { x: Math.sin(a), z: Math.cos(a) }, length: 6, core: 4, level: 0 }));
  const pit = new WebbedGround({ x: 10, y: 0, z: 0 }, web, arms, { speed: 12, lastsSec: 5, pit: true }), feet = pit.uniforms.uFeet.value;
  pit.tread([{ x: 12, z: 1, sink: 0.6, stands: true }]); pit.update(2);
  assert.deepEqual(feet[0].toArray(), [2, 1, 0.6, -1]); assert.equal(pit.uniforms.uCave.value, 0);
  pit.letGo(12, 1); pit.update(2.6); assert.ok(feet[0].w > 0.95); pit.update(5); assert.ok(feet[0].w < 0);
  pit.close(); pit.update(5 + CAVES.falls); assert.equal(pit.uniforms.uCave.value, 1); assert.equal(pit.uniforms.uLeft.value, 1);
  pit.update(5 + pit.caves); assert.equal(pit.uniforms.uCave.value, 0); pit.update(5 + pit.caves + pit.closing); assert.equal(pit.uniforms.uLeft.value, 0); pit.dispose();
});

test('whoever goes through it looks up at the way in closing, and is never shown it for another fall', () => {
  assert.ok(!ABYSS_FILMS.includes('swallowed'));
  const fall = { eye: [0, 1.6, 0], yaw: 1, pitch: -0.4, speed: 5 }, at = (t) => abyssView('swallowed', t, fall, { wait: 3 });
  assert.ok(at(0.2).position[1] < 1.6 && at(1).position[1] < -6 && at(2).position[1] < at(1).position[1]); assert.ok(at(1).pitch > 0.9 && at(1).pitch < 1.2); assert.equal(at(3).shut, 1);
  const shaft = new FallShaft(new THREE.Scene()); shaft.set({ x: 0, y: 0, z: 0 }, 1, 0.1); assert.equal(shaft.group.visible, false);
  shaft.set({ x: 0, y: 0, z: 0 }, -4, 0.8); assert.ok(shaft.group.visible); shaft.set(null); assert.equal(shaft.group.visible, false); shaft.dispose();
});

test('the air opens ahead of him and shuts again, and shakes him more than it does them, in the air or out of it', () => {
  assert.ok(wakeAt(0.1).front < wakeAt(0.2).front); assert.equal(wakeAt(GREAT_SUNDER.wake.rushSec - 0.01).back, 0); assert.equal(wakeAt(AIR_WAKE.life).seen, 0);
  const wake = new AirWake(new THREE.Scene()); wake.begin({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, 5);
  assert.ok(new THREE.Vector3(0, 0, -1).applyQuaternion(wake.group.quaternion).distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-6); assert.ok(wake.update(5.1)); assert.ok(!wake.update(5.01 + AIR_WAKE.life)); wake.dispose();
  const view = new GreatSunderView(new THREE.Scene()), here = { x: 2, y: 1, z: 0 }; view.wake({ point: { x: 0, y: 1, z: 0 }, way: { x: 0, y: 0, z: -1 }, playerId: 'a' }, 5);
  const felt = (who, grounded, p = here) => Math.abs(view.shaking(5.04, p, { grounded, mine: who })?.pitch ?? 0);
  assert.ok(felt('a', false) > felt('b', false) && felt('b', false) > 0); assert.equal(felt('b', true, { x: 30, y: 1, z: 0 }), 0); view.dispose();
});

test('ground broken by a later slam lies ahead of him only', () => {
  const field = { at: { x: 0, y: 0, z: 0 }, way: { x: 0, z: -1 } };
  assert.ok(fieldReaches(field, { x: 1, z: -3 })); assert.ok(!fieldReaches(field, { x: 0, z: 3 })); assert.ok(!fieldReaches(field, { x: 3, z: 0 })); assert.ok(fieldReaches({ at: field.at }, { x: 0, z: 3 }));
});

test('his sentence goes with a great Sunder from the planting on: a word to a slam, and all of it said', () => {
  const said = [], scenes = new VoiceScenes({ say: (line, who, more) => { said.push(more.part); return true; } }), { plantSec, blowSec, freeSec } = GREAT_SUNDER, words = voiceLine('sunderLeave').parts.length;
  scenes.sunderBegan('a'); scenes.groundSlam('a', plantSec, blowSec - plantSec); assert.deepEqual(said, [0]);
  scenes.slamSwung('a', blowSec, freeSec - blowSec); assert.deepEqual(said, [0, 1]);
  // (he looks about him first, and a jump comes between two of them)
  let at = freeSec + 1.9; for (let i = 2; i < words; i += 1) { scenes.slamSwung('a', at); at += i === 5 ? 1.8 : 0.7; }
  assert.deepEqual(said, Array.from({ length: words }, (_, i) => i));
});
