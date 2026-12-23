import test from 'node:test';
import assert from 'node:assert/strict';
import { VORTEX_BODY, unwound, vortexLean, vortexUnwind } from './vortexBody.mjs';

test('a spin run out carries on round, slowing, and ends on the aim', () => {
  for (const aim of [-3, -1, 0, 1.4, 3]) for (const yaw of [0, 2, 47.3]) {
    const u = vortexUnwind(yaw, 20.4, aim, 10);
    let last = yaw, step = Infinity;
    for (let t = 1; t < 33; t += 1) {
      const now = unwound(u, 10 + t / 60);
      assert.ok(now.yaw > last, 'always onward'); assert.ok(now.yaw - last <= step + 1e-9, 'never faster');
      step = now.yaw - last; last = now.yaw;
    }
    const end = unwound(u, 10 + VORTEX_BODY.unwindSec - 1e-6).yaw;
    assert.ok(Math.abs(Math.sin((end - aim) / 2)) < 1e-3);
    assert.equal(unwound(u, 10 + VORTEX_BODY.unwindSec), null);
  }
});

test('he leans the way he is going, whichever way his body is turned at the moment', () => {
  for (const yaw of [0, 1, 2.5, 4]) {
    const none = vortexLean(0.3, { x: 0, z: 0 }, yaw), going = vortexLean(0.3, { x: 9, z: 0 }, yaw);
    const x = going.x - none.x, z = going.z - none.z;
    // (back into the world: the crown goes over toward +x, so the turn is about -z)
    const wx = x * Math.cos(yaw) + z * Math.sin(yaw), wz = -x * Math.sin(yaw) + z * Math.cos(yaw);
    assert.ok(Math.abs(wx) < 1e-9); assert.ok(wz < -0.1);
  }
});
