import test from 'node:test';
import assert from 'node:assert/strict';
import { AIR, AirMotion } from './airMotion.mjs';

// A knight moving through the air (airMotion.mjs). He faces -z (yaw 0) and is stepped sixty times a second.
const DT = 1 / 60;
function fly(motion, seconds, at) {
  let out = null; const states = [];
  for (let t = 0; t < seconds; t += DT) { const s = at(t); motion.pos ??= { x: 0, y: 0, z: 0 }; for (const k of ['x', 'y', 'z']) motion.pos[k] += (s.velocity?.[k] ?? 0) * DT; if (s.jump) motion.pos = { ...motion.pos, ...s.jump }; out = motion.step(DT, { position: motion.pos, aloft: true, ...s }); states.push(out); }
  return { out, states };
}
const sum = (out, bone, i) => out.turns.filter((t) => t.bone === bone).reduce((n, t) => n + t.axis[i] * t.angle, 0);

test('on the ground there is nothing of it; in the air he leans the way he goes, whichever way he faces', () => {
  const m = new AirMotion(1);
  assert.deepEqual(fly(m, 0.5, () => ({ velocity: { x: 0, y: 0, z: -6 }, aloft: false })).out.turns, []);
  const ahead = fly(m, 0.4, () => ({ velocity: { x: 0, y: 4, z: -9 } })).out;
  assert.ok(ahead.tip.axis[0] < -0.95 && ahead.tip.angle > 0.08);
  const aside = fly(new AirMotion(1), 0.4, () => ({ velocity: { x: 9, y: 4, z: 0 } })).out;
  assert.ok(aside.tip.axis[2] < -0.95);
  const turned = fly(new AirMotion(1), 0.4, () => ({ velocity: { x: 9, y: 4, z: 0 }, yaw: -Math.PI / 2 })).out; // (facing +x: that is ahead)
  assert.ok(turned.tip.axis[0] < -0.95);
});
test('he is never still in the air, and never jumps from one pose to another', () => {
  const m = new AirMotion(3), { states } = fly(m, 2, () => ({ velocity: { x: 0, y: 0, z: 0 } }));
  const arm = states.slice(30).map((s) => sum(s, 'upper_arm.L', 0)), steps = arm.slice(1).map((v, i) => Math.abs(v - arm[i]));
  assert.ok(Math.max(...arm) - Math.min(...arm) > 0.12); assert.ok(Math.max(...steps) < 0.03);
});
test('thrown, he goes over the way he was thrown, by how hard, and gathers himself', () => {
  const thrown = (speed) => { const m = new AirMotion(2); fly(m, 0.3, () => ({ velocity: { x: 0, y: 0, z: 0 }, aloft: false })); return { m, ...fly(m, 0.3, () => ({ velocity: { x: 0, y: 4, z: speed } })) }; };
  const soft = thrown(7), hard = thrown(22);
  assert.ok(hard.out.thrown > 0.6 && soft.out.thrown < 0.5 && soft.out.thrown > 0.05);
  assert.ok(hard.out.tip.axis[0] > 0.9 && hard.out.tip.angle > 0.4, 'over backward');
  assert.ok(fly(hard.m, 3.8, () => ({ velocity: { x: 0, y: 1, z: 22 } })).out.thrown < 0.1);
});
test('his own dash or Gale is no blow; and whatever he does next has his body at once', () => {
  const own = new AirMotion(2); fly(own, 0.2, () => ({ velocity: { x: 0, y: 0, z: 0 } }));
  assert.ok(fly(own, 0.2, () => ({ velocity: { x: 0, y: 3, z: -20 }, own: true })).out.thrown < 0.01);
  const m = new AirMotion(2); fly(m, 0.2, () => ({ velocity: { x: 0, y: 0, z: 0 } })); fly(m, 0.2, () => ({ velocity: { x: 0, y: 3, z: 20 } }));
  const after = fly(m, 0.3, () => ({ velocity: { x: 0, y: 3, z: 20 }, pose: 0.4 })).out;
  assert.ok(m.weight < 0.05 && after.thrown < 0.1);
});
test('a spin left in the air comes round once more and stops at his front; a teleport carries on through him', () => {
  const m = new AirMotion(2); fly(m, 0.3, () => ({ velocity: { x: 0, y: 5, z: 0 }, turning: 14 }));
  const { states } = fly(m, AIR.spin.seconds + 0.2, () => ({ velocity: { x: 0, y: 1, z: 0 } }));
  assert.ok(Math.abs(states[0].turn + 2 * Math.PI) < 0.8); assert.equal(states.at(-1).turn, 0);
  for (let i = 1; i < states.length; i += 1) assert.ok(states[i].turn >= states[i - 1].turn - 1e-9);
  const jump = new AirMotion(2); fly(jump, 0.3, () => ({ velocity: { x: 0, y: 0, z: 0 } }));
  fly(jump, DT, () => ({ velocity: { x: 0, y: 0, z: 0 }, jump: { z: -12 } }));
  const out = fly(jump, 0.15, () => ({ velocity: { x: 0, y: 0, z: 0 } })).out;
  assert.ok(out.tip.axis[0] < -0.9 && out.tip.angle > 0.05 && out.thrown === 0);
  // (struck a moment after he arrives, he is thrown like anyone)
  assert.ok(fly(jump, 0.2, () => ({ velocity: { x: 0, y: 4, z: 22 } })).out.thrown > 0.5);
});
