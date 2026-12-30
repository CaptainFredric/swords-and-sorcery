import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LooseSwords, THROW_ARM, bracers, drawArm, emptyHand, rightFist, throwPosture } from './thrownSwordView.mjs';
import { fistPose } from './gauntletJab.mjs';

const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const DT = 1 / 120;

test('my throwing arm is one unbroken way: drawn back, slung out where it let go, and home to a fist', () => {
  for (let d = 0; d < 1; d += 0.02) assert.ok(apart(drawArm(d).wrist, drawArm(d + 0.02).wrist) < 0.02);
  for (let t = 0; t < THROW_ARM.home + 0.1; t += DT) assert.ok(apart(emptyHand(t).wrist, emptyHand(t + DT).wrist) < 0.05, `at ${t.toFixed(2)}`);
  for (const arm of [drawArm(0), drawArm(1)]) assert.ok(arm.blade[2] < -0.95 && Math.abs(Math.hypot(...arm.blade) - 1) < 1e-9, 'the point is where he looks');
});

test('seen from outside: the point stays on his man, the arm goes out after it, and gives his body back', () => {
  const action = { id: 'to_the_point', phase: 'aim', startedAt: 1 };
  assert.ok(throwPosture(action, 1.5, null).right.aim[2] < -0.9);
  assert.ok(throwPosture(action, 1.5, null, 0.6).right.aim[1] > 0.5, 'and follows his look up');
  assert.equal(throwPosture({ id: 'rigid_riposte', phase: 'aim', startedAt: 1 }, 1.5, null), null);
  assert.equal(throwPosture(null, 5, THROW_ARM.home), null);
  let last = null;
  for (let t = 0; t < THROW_ARM.home; t += DT) { const p = throwPosture(null, 5, t); if (last) assert.ok(apart(last.right.wrist, p.right.wrist) < 0.2); last = p; }
  assert.ok(last.weight < 0.02);
  assert.equal(bracers(0).right.weight, 0);
});

test('the right hand\'s blow is the left\'s, mirrored', () => {
  const l = fistPose('hook', 0.2, 0.17, 'third'), r = rightFist('hook', 0.2, 0.17, 'third');
  assert.deepEqual([r.wrist[0], r.wrist[1], r.turn], [-l.wrist[0], l.wrist[1], -l.turn]);
  assert.equal(rightFist('hook', 9, 0.17, 'third'), null);
});

test('another knight\'s sword is one sword: unseen in the air until the hand drawn holding it lets go, and then it leaves from there', (t) => {
  // (a page to draw its glint on, of which nothing is looked at)
  const pen = new Proxy({}, { get: () => () => pen, set: () => true }); globalThis.document = { createElement: () => ({ getContext: () => pen }) }; t.after(() => { delete globalThis.document; });
  const loose = new LooseSwords(new THREE.Scene()); loose.shape = { parts: [], reach: 1.4, blade: 1 };
  const body = { id: 1, mode: 'flying', position: { x: 0, y: 1.5, z: -3 }, velocity: { x: 0, y: 0, z: -25 }, way: { x: 0, y: 0, z: -1 } }, players = [{ id: 'a', looseSword: { body } }];
  let holding = true; const seen = (now) => { loose.update(players, now, now, 1 / 60, { body: () => null, gripOf: (id, out) => (holding ? out.set(0, 1.5, 0) : null) }); return loose.swords.get('a').group; };
  assert.equal(seen(10).visible, false); assert.equal(seen(10.05).visible, false);
  holding = false; const flying = seen(10.1); assert.equal(flying.visible, true); assert.ok(Math.abs(flying.position.z + 1.4) < 0.05, `${flying.position.z}`);
  // (and one whose model is not being moved, far off, is not kept unseen for it)
  const other = new LooseSwords(new THREE.Scene()); other.shape = loose.shape;
  for (const now of [10, 10.4]) other.update(players, now, now, 1 / 60, { body: () => null, gripOf: (id, out) => out.set(0, 1.5, 0) });
  assert.equal(other.swords.get('a').group.visible, true);
});
