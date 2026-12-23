// Whatever he does off his feet, a knight faces where he aims once it is over: a flip and a dash's lean are laid over
// the body for their moment, and nothing of them stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { turnOver } from './RemotePlayers.mjs';
import { dashLean, flipAxis, flipBody } from './aerialBody.mjs';

const WAYS = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => ({ ahead: Math.cos(a * Math.PI / 180), right: Math.sin(a * Math.PI / 180) }));

function facingAfter(flips, { fps = 60 } = {}) {
  const root = new THREE.Object3D();
  let lean = 0;
  for (let t = 0; t < flips.length * 1.2 + 1; t += 1 / fps) {
    const n = Math.min(flips.length - 1, Math.floor(t / 1.2)), since = t - n * 1.2;
    const [flip, dash] = flips[n], dashing = dash && since > 0.3 && since < 0.48;
    lean += ((dashing ? 1 : 0) - lean) * (1 - Math.exp(-(dashing ? 30 : 12) / fps));
    turnOver(root, flipBody({ at: 0, axis: flipAxis(flip) }, since, true), dash ? dashLean(dash, lean) : null, { x: 0.02 * Math.sin(t), z: 0.03 * Math.cos(t) });
  }
  turnOver(root, null);
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(root.quaternion);
  return Math.abs(Math.atan2(-ahead.x, -ahead.z)) * 180 / Math.PI;
}

test('after any flip, with any dash into or after it, he faces ahead again', () => {
  for (const flip of WAYS) for (const dash of [null, ...WAYS]) assert.ok(facingAfter([[flip, dash]]) < 0.01);
});

test('nor does it build up over one after another, at any frame rate', () => {
  for (const fps of [24, 60, 144]) assert.ok(facingAfter(WAYS.map((way, i) => [way, WAYS[(i + 3) % 8]]), { fps }) < 0.01);
});
