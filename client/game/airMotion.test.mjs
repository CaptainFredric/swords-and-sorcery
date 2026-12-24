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

// struck with this much, this high, over level ground: every state of him until he lands
function struck({ height, across, up = 3, hz = 60, then = () => ({}) }) {
  const m = new AirMotion(2), dt = 1 / hz, at = { x: 0, y: height, z: 0 }, v = { x: 0, y: 0, z: 0 }, common = { position: at, velocity: v, groundAt: () => 0, tumbles: true };
  for (let i = 0; i < hz / 3; i += 1) m.step(dt, { ...common, aloft: height > 0 });
  v.y = up; let push = across; const states = [];
  for (let t = 0; t < 5; t += dt) {
    v.y -= 18 * dt; push *= 1 - 1.1 * dt; v.z = push; at.z += v.z * dt; at.y += v.y * dt;
    if (at.y <= 0) break;
    const out = m.step(dt, { ...common, aloft: true, ...then(t) });
    states.push({ t, height: at.y, left: 0 - (out.tip?.flip?.angle ?? 0), turns: out.turns });
  }
  return { m, states, turns: Math.round(Math.max(0, ...states.map((s) => s.left)) / (2 * Math.PI)) };
}
test('struck hard high up he goes over and over, slower and slower, and is upright before the ground', () => {
  for (const hz of [60, 30, 20]) {
    const high = struck({ height: 9, across: 22, hz });
    assert.ok(high.turns >= 2 && high.turns <= AIR.tumble.most, `${high.turns} turns at ${hz}`);
    assert.ok(high.states.at(-1).left === 0 && high.states.at(-3).left === 0, 'never over as he lands');
    const over = high.states.filter((s) => s.left > 0);
    for (let i = 1; i < over.length; i += 1) assert.ok(over[i].left < over[i - 1].left, 'one way round, never back');
    const pace = over.slice(1).map((s, i) => (over[i].left - s.left) * hz);
    assert.ok(Math.max(...pace) <= AIR.tumble.fastest + 1e-6 && pace.at(-1) < Math.max(...pace) * 0.5);
  }
});
test('a soft blow, or a low one, is the reaction it always was; the finger flick has him over once even from level ground', () => {
  assert.equal(struck({ height: 9, across: 7 }).turns, 0);
  assert.equal(struck({ height: 0.01, across: 12 }).turns, 0);
  assert.equal(struck({ height: 2, across: 12 }).turns, 0);
  for (const hz of [60, 30]) { const flick = struck({ height: 0.01, across: 28, up: 5, hz }); assert.equal(flick.turns, 1); assert.equal(flick.states.at(-1).left, 0); }
});
test('anything he does has him the right way up at once, by the shorter way round', () => {
  const cut = struck({ height: 9, across: 22, then: (t) => (t > 0.3 ? { pose: 0.4 } : {}) }), after = cut.states.filter((s) => s.t > 0.3);
  assert.ok(Math.abs(after[0].left) <= Math.PI && after.every((s, i) => i === 0 || Math.abs(s.left) <= Math.abs(after[i - 1].left)));
  assert.ok(after.filter((s) => s.t > 0.55).every((s) => s.left === 0));
  // (nobody struck him: set down by a machine, or out of a wave)
  assert.equal(struck({ height: 9, across: 22, then: () => ({ tumbles: false }) }).turns, 0);
});
test('a throw carries him on round and he reels after it; on his feet, or at something else, he is at his front at once', () => {
  const still = { velocity: { x: 0, y: -1, z: 0 } }, loosed = { at: 5, age: 0, left: 2 * Math.PI, rate: 18 };
  const m = new AirMotion(2); fly(m, 0.3, () => still);
  const { states } = fly(m, 2.4, () => ({ ...still, loosed }));
  assert.ok(Math.abs(states[0].turn + 2 * Math.PI) < 0.5);
  for (let i = 1; i < states.length; i += 1) assert.ok(states[i].turn >= states[i - 1].turn - 1e-9);
  assert.equal(states.at(-1).turn, 0, 'once: the same throw does not begin again');
  const lean = states.map((s) => s.tip?.angle ?? 0); assert.ok(Math.max(...lean) > 0.1, `reels ${Math.max(...lean)}`); assert.ok(lean.at(-1) < 0.06, `and is done ${lean.at(-1)}`);
  const landed = new AirMotion(2); fly(landed, 0.3, () => still); fly(landed, 0.2, () => ({ ...still, loosed }));
  assert.ok(Math.abs(fly(landed, 0.25, () => ({ ...still, loosed, aloft: false })).out.turn) < 0.05);
});
