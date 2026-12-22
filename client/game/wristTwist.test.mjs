import test from 'node:test';
import assert from 'node:assert/strict';
import { axisTurn, forearmRoll, spreadWristRoll, wristRoll } from './wristTwist.mjs';

const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const same = (a, b, eps = 1e-9) => Math.abs(Math.abs(a.reduce((s, v, i) => s + v * b[i], 0)) - 1) < eps;
const rad = (d) => d * Math.PI / 180;
const deg = (r) => r * 180 / Math.PI;

// the forearm's line in its own frame (the hand's offset), the bind turns, and bends across that line (no roll)
const axis = [0.05, 0.99, -0.12];
const handRest = axisTurn([0.3, 0.2, 0.93], 0.7);
const forearmRest = axisTurn([0.2, 0.9, 0.1], 0.3);
const wristBend = axisTurn([0.99, -0.05, 0], 0.5);
const elbowBend = axisTurn([0.99, -0.05, 0], 1.1);
const pose = (elbowDeg, wristDeg) => ({
  forearm: mul(mul(forearmRest, elbowBend), axisTurn(axis, rad(elbowDeg))),
  hand: mul(axisTurn(axis, rad(wristDeg)), mul(wristBend, handRest)),
  forearmRest, handRest, axis,
});
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('a cast rolling the hand 118 degrees shares it evenly between the wrist and the elbow; the hand does not move', () => {
  const arm = pose(0, 118);
  close(deg(wristRoll(arm.hand, handRest, axis)), 118);
  const spread = spreadWristRoll(arm);
  close(deg(wristRoll(spread.hand, handRest, axis)), 59);
  close(deg(forearmRoll(spread.forearm, forearmRest, axis)), 59);
  assert.ok(same(mul(spread.forearm, spread.hand), mul(arm.forearm, arm.hand)), 'the hand, the grip and the sword stay put');
});

test('a forearm twisted against the hand (Chivalry: 112 at the elbow, -58 at the wrist) unwinds both', () => {
  const arm = pose(112, -58);
  const spread = spreadWristRoll(arm);
  close(deg(forearmRoll(spread.forearm, forearmRest, axis)), 27);
  close(deg(wristRoll(spread.hand, handRest, axis)), 27);
  assert.ok(same(mul(spread.forearm, spread.hand), mul(arm.forearm, arm.hand)));
});

test('run twice in a frame, the second pass changes nothing', () => {
  const once = spreadWristRoll(pose(-30, 80));
  const twice = spreadWristRoll({ ...pose(-30, 80), forearm: once.forearm, hand: once.hand });
  assert.equal(twice.roll, 0);
  assert.deepEqual(twice.hand, once.hand);
});

test('the heavy cut: an arm rolled 200 in all (117 at the elbow, 83 at the wrist) shares 100 each, and unrolls without a jump', () => {
  // (each joint is read within a half turn and the two summed as they are: wrapping the sum turned the forearm half
  // round in a frame as this arm unrolled through 180, 2026-11-29)
  let last = null;
  for (let k = 0; k < 30; k++) {
    const spread = spreadWristRoll(pose(117 - k * 3, 83 - k * 2));
    const roll = deg(forearmRoll(spread.forearm, forearmRest, axis));
    if (k === 0) close(roll, 100);
    if (last !== null) assert.ok(Math.abs(roll - last) < 4, `the forearm turned ${Math.abs(roll - last).toFixed(1)} degrees in a frame`);
    last = roll;
  }
});

test('a hand rolling on through a half turn does not spin the forearm round as its reading passes 180', () => {
  // (each joint is read within a half turn: summed as read, the share jumped half a turn the frame the hand's reading
  // went from 179 to -179, and the forearm spun round while the hand stayed put, 2026-11-30)
  let last = null, previous = null;
  for (let k = 0; k <= 30; k++) {
    const arm = pose(100, 150 + k * 2);
    const spread = spreadWristRoll(arm, undefined, previous);
    previous = spread.roll;
    const roll = deg(forearmRoll(spread.forearm, forearmRest, axis));
    if (last !== null) assert.ok(Math.abs(((roll - last + 540) % 360) - 180) < 4, `the forearm turned ${roll - last} degrees in a frame (hand at ${150 + k * 2})`);
    assert.ok(same(mul(spread.forearm, spread.hand), mul(arm.forearm, arm.hand)), 'the hand stays put');
    last = roll;
  }
});

test('at the edge of its quarter turn the share keeps the turn it took the frame before rather than flicker', () => {
  // the hand alone rolled 160 to 200 from its bind: the share is a turn of 80 to 100 degrees, or the other way round
  // (-100 to -80); from frame to frame it stays on one
  let last = null, previous = null;
  for (let k = 0; k <= 20; k++) {
    const spread = spreadWristRoll(pose(0, 160 + k * 2), undefined, previous);
    previous = spread.roll;
    const roll = deg(forearmRoll(spread.forearm, forearmRest, axis));
    if (last !== null) assert.ok(Math.abs(((roll - last + 540) % 360) - 180) < 4, `the forearm turned ${roll - last} degrees in a frame`);
    last = roll;
  }
  // (with nothing kept, the least turn: a quarter turn the other way past 180)
  close(Math.abs(deg(spreadWristRoll(pose(0, 200)).roll)), 80);
});

test('a flourish rolling the hand on past half a turn moves the share round over frames, not in one', () => {
  // (the Riposte's parry rolls the sword hand 225 degrees in a quarter second: the share must go to the other half turn
  // some time, and does at no more than maxStep a frame)
  const step = rad(30);
  let previous = null, last = null, moved = 0;
  for (let k = 0; k <= 40; k++) {
    const spread = spreadWristRoll(pose(0, -150 - k * 6), undefined, previous, step);
    if (previous !== null) assert.ok(Math.abs(((deg(spread.roll - previous) + 540) % 360) - 180) <= 30 + 1e-6, 'the turn changed by more than a step');
    previous = spread.roll;
    const roll = deg(forearmRoll(spread.forearm, forearmRest, axis));
    if (last !== null) { const d = Math.abs(((roll - last + 540) % 360) - 180); moved = Math.max(moved, d); }
    last = roll;
  }
  assert.ok(moved <= 30 + 3 + 1e-6, `the forearm turned ${moved.toFixed(1)} degrees in a frame`);
});
