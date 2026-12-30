import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GreatSunderView, filmShare, greatPose, greatShown, shudder } from './greatSunderView.mjs';
import { SunderGround, stoneAt } from './sunderGround.mjs';
import { GREAT_SUNDER } from '../../shared/src/greatSunder.mjs';
import { BEATS, beatAt, cameraAt, cutSeconds, performanceAt } from './sunderCinematic.mjs';

const knight = (more = {}) => ({ id: 'a', alive: true, position: { x: 0, y: 0, z: 0 }, ultimateState: { id: 'sunder', phase: 'active', startedAt: 10, until: 21, great: { yaw: 1 } }, ...more });

test('the film and the rules keep the same time: planted, turning and struck together', () => {
  const { starts } = beatAt('swift', 0);
  assert.equal(starts.plant, GREAT_SUNDER.plantSec); assert.equal(starts.spin, GREAT_SUNDER.turnSec); assert.ok(Math.abs(starts.hold - GREAT_SUNDER.blowSec) < 1e-9);
  assert.equal(BEATS.length, 10);
});

test('his body plays it to the end, unless he goes off and does something', () => {
  assert.ok(greatShown(knight(), 12)); assert.ok(greatShown(knight(), 10 + GREAT_SUNDER.freeSec + 0.1)); assert.equal(greatShown(knight(), 10 + GREAT_SUNDER.freeSec + 0.1, 'run'), null);
  assert.equal(greatShown(knight(), 10 + cutSeconds('swift')), null); assert.equal(greatShown(knight({ alive: false }), 12), null);
  const plan = { clip: 'Idle', layers: {}, motion: { extra: [1] } }; greatPose(plan, 1.6);
  assert.equal(plan.clip, 'Technique_Whirl_Revolution'); assert.equal(plan.layers, null); assert.equal(typeof plan.motion.solve, 'function');
});

test('nothing in it jumps: sword and camera go on from one moment to the next', () => {
  let was = null, cam = null;
  for (let t = 0; t < cutSeconds('swift'); t += 1 / 120) {
    const p = performanceAt('swift', t), c = cameraAt('swift', t);
    if (was?.sword && p.sword && was.weight === 1 && p.weight === 1) assert.ok(Math.hypot(...p.sword.wrist.map((v, i) => v - was.sword.wrist[i])) < 0.2, `the hand at ${t.toFixed(3)}`);
    // (it is hauled round fast for the turn, and thrown by the blow: still a line, and not a cut)
    if (cam) assert.ok(Math.hypot(...c.at.map((v, i) => v - cam.at[i])) < (t > GREAT_SUNDER.blowSec ? 0.6 : t > GREAT_SUNDER.turnSec ? 0.36 : 0.1), `the camera at ${t.toFixed(3)}`);
    was = p; cam = c;
  }
  assert.equal(filmShare(0), 0); assert.equal(filmShare(1.5), 1); assert.equal(filmShare(GREAT_SUNDER.freeSec), 0);
});

test('a view is shaken hard close by, less far off, not at all in the air, and it dies away', () => {
  const view = new GreatSunderView(new THREE.Scene()); view.tremor({ point: { x: 0, y: 0, z: 0 }, part: 'first', playerId: 'a' }, 5);
  const size = (x, now = 5.1, more) => { const s = view.shaking(now, { x, y: 0, z: 0 }, more); return s ? Math.hypot(s.pitch, s.yaw, s.roll) : 0; };
  assert.ok(size(1) > size(6) && size(6) > 0); assert.equal(size(40), 0); assert.equal(size(1, 5.1, { grounded: false }), 0); assert.equal(size(1, 7), 0);
  assert.ok(Math.abs(shudder(0.1, 1).pitch) < 0.08); view.dispose();
});

test('the lights come back exactly as they were, even if something else sets them meanwhile', () => {
  const view = new GreatSunderView(new THREE.Scene()), sun = new THREE.DirectionalLight(0xffffff, 2);
  view.darken([sun], 1.5); assert.ok(sun.intensity < 1); view.darken([sun], 1.6); assert.ok(sun.intensity > 0.7); sun.intensity = 3; view.darken([sun], 1.7); view.darken([sun], null); assert.equal(sun.intensity, 3); view.dispose();
});

test('earth rolls outward, and what is broken lies there until its time is up, hottest in the middle', () => {
  assert.equal(stoneAt(0.1, 7, 0.9).size, 0); assert.ok(stoneAt(0.3, 7, 0.1).up > 0);
  assert.ok(stoneAt(3, 7, 0.1, 6).heat > stoneAt(3, 7, 0.8, 6).heat); assert.ok(stoneAt(3, 7, 0.5, 6).size > 0.9); assert.ok(stoneAt(3, 7, 0.5, 0).size < 0.01);
  const g = new SunderGround(new THREE.Scene()); for (let i = 0; i < 12; i += 1) g.wave({ x: i, y: 0, z: 0 }, { now: 0, lasts: 6 }); assert.equal(g.waves.length, 9);
  g.update(1); g.furrow({ x: 0, y: 0, z: 0 }, 1); g.update(1.1); g.update(20); assert.ok(g.waves.every((w) => !w.live)); assert.equal(g.clods.count, 0); g.dispose();
});

test('the sword hauls the camera round after it, never past it, and lets it go on past his left side at the blow; the short way round, to behind him, for whoever wants less of that', () => {
  const { spinFrom, blow } = { spinFrom: GREAT_SUNDER.turnSec, blow: GREAT_SUNDER.blowSec }, bearing = (t, calm) => { const { at } = cameraAt('swift', t, { calm }); return Math.atan2(at[0], -at[2]); };
  const travelled = (calm) => { let sum = 0, was = bearing(spinFrom, calm); for (let t = spinFrom; t <= blow - 1e-3; t += 1 / 120) { const now = bearing(t, calm), step = Math.atan2(Math.sin(now - was), Math.cos(now - was)); assert.ok(step > -0.01, 'never back'); sum += step; was = now; } return sum; };
  assert.ok(travelled(false) > 1.2 * 2 * Math.PI); assert.ok(travelled(true) < Math.PI);
  assert.ok(Math.abs(Math.abs(bearing(blow - 1e-3, true)) - Math.PI) < 0.05); assert.ok(cameraAt('swift', blow - 1e-3).at[0] < -2 && cameraAt('swift', blow - 1e-3).at[2] < 0, 'to his left, and before him');
  for (let t = blow - 0.03; t < blow + 0.04; t += 0.01) assert.ok(Math.hypot(...cameraAt('swift', t + 0.01).at.map((v, i) => v - cameraAt('swift', t).at[i])) < 0.06, 'and all but still to see it land');
  let was = cameraAt('swift', 0).at; for (let t = 0; t < 4.1; t += 1 / 60) { const { at } = cameraAt('swift', t); assert.ok(Math.hypot(...at.map((v, i) => v - was[i])) < 1.2, `no jump at ${t}`); was = at; }
});

test('his other hand shuts as the sword goes into the ground, and is on the hilt for all of the turning', () => {
  const at = (t) => performanceAt('swift', t);
  assert.ok(at(GREAT_SUNDER.plantSec - 0.02).fist < 0.05); assert.equal(at(GREAT_SUNDER.plantSec + 0.12).fist, 1); assert.equal(at(GREAT_SUNDER.plantSec + 0.12).off, 0);
  for (let t = GREAT_SUNDER.turnSec + 0.6; t < GREAT_SUNDER.blowSec; t += 0.05) assert.equal(at(t).off, 1);
});
