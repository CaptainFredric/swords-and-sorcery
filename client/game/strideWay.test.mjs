import test from 'node:test';
import assert from 'node:assert/strict';
import { STRIDE, StrideWay } from './strideWay.mjs';

// His feet go the way he does (strideWay.mjs). He faces -z (yaw 0) and is stepped sixty times a second.
const DT = 1 / 60;
const go = (way, seconds, at) => { let out = []; for (let t = 0; t < seconds; t += DT) { const s = at(t); way.step(DT, { velocity: { x: 0, z: 0 }, yaw: 0, ...s }); out = way.turns(DT, { striding: true, ...s }); } return out; };
const about = (turns, bones, axis = 1) => turns.filter((t) => bones.includes(t.bone)).reduce((n, t) => n + t.axis[axis] * t.angle, 0);
const legs = (turns) => about(turns, ['pelvis', 'thigh.L']);
const near = (a, b, by = 0.03) => assert.ok(Math.abs(a - b) < by, `${a.toFixed(3)}, wanted ${b.toFixed(3)}`);

test('straight ahead there is nothing to turn; aside, the whole stride goes that way and his chest does not', () => {
  assert.equal(go(new StrideWay(), 1, () => ({ velocity: { x: 0, z: -7 } })).filter((t) => t.axis[1]).length, 0);
  for (const side of [1, -1]) {
    const out = go(new StrideWay(), 1, () => ({ velocity: { x: 7 * side, z: 0 } }));
    near(legs(out), -side * Math.PI / 2);
    assert.ok(Math.abs(about(out, ['pelvis', 'spine'])) < 0.25);
    near(about(out, ['pelvis', 'spine', 'head']), 0, 0.01);
    near(about(go(new StrideWay(), 1, () => ({ velocity: { x: 7 * side, z: 0 }, busy: true })), ['pelvis', 'spine']), 0, 0.01);
  }
});
test('whichever way he faces, it is his own way that counts', () => {
  near(legs(go(new StrideWay(), 1, () => ({ velocity: { x: 7, z: 0 }, yaw: -Math.PI / 2 }))), 0);
});
test('backward he steps back, turned the lesser way; straight aside he does not dither between the two', () => {
  const back = new StrideWay(), out = go(back, 1, () => ({ velocity: { x: 5, z: 5 } }));
  assert.equal(back.back, true); near(legs(out), Math.PI / 4);
  const aside = new StrideWay(); let flips = 0, was = false;
  go(aside, 2, (t) => { if (aside.back !== was) { flips += 1; was = aside.back; } return { velocity: { x: 7, z: 0.9 * Math.sin(t * 40) } }; });
  assert.equal(flips, 0);
});
test('from one side to the other he comes round smoothly', () => {
  const way = new StrideWay(); go(way, 0.6, () => ({ velocity: { x: 7, z: 0 } }));
  let last = way.angle; go(way, 0.6, () => { const now = way.angle; assert.ok(Math.abs(now - last) < 0.8); last = now; return { velocity: { x: -7, z: 0 } }; });
  near(way.angle, Math.PI / 2);
});
test('standing, his boots stay put as he turns, then step after him one at a time, and rest under him', () => {
  const way = new StrideWay(); let yaw = 0, steps = 0, lifted = null, most = 0;
  go(way, 0.2, () => ({ striding: false, standing: true, yaw }));
  go(way, 0.15, () => { yaw += 2 * DT; return { striding: false, standing: true, yaw }; });
  near(way.feet.L, -yaw, 0.05); assert.equal(way.lifting, null);
  go(way, 1.2, () => { yaw += 2 * DT; if (way.lifting?.side !== lifted) { lifted = way.lifting?.side ?? null; if (lifted) steps += 1; } most = Math.max(most, Math.abs(way.feet.L), Math.abs(way.feet.R)); return { striding: false, standing: true, yaw }; });
  assert.ok(steps >= 3); assert.ok(most < 1.2, `${most}`);
  go(way, 1.5, () => ({ striding: false, standing: true, yaw }));
  assert.ok(Math.abs(way.feet.L) <= STRIDE.pivot.rest + 0.01 && Math.abs(way.feet.R) <= STRIDE.pivot.rest + 0.01);
});
