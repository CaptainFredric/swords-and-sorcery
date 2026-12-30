import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GreatSunderView, POINT_LIGHT, filmShare, greatPose, greatShown, pointLight, shudder } from './greatSunderView.mjs';
import { LightPool } from './lightPool.mjs';
import { inTheWay } from './RemotePlayers.mjs';
import { SunderGround, stoneAt } from './sunderGround.mjs';
import { CREST, GREAT_SUNDER, turned } from '../../shared/src/greatSunder.mjs';
import { BEATS, BEHIND, beatAt, cameraAt, cutSeconds, performanceAt, stepping } from './sunderCinematic.mjs';

const knight = (more = {}) => ({ id: 'a', alive: true, position: { x: 0, y: 0, z: 0 }, ultimateState: { id: 'sunder', phase: 'active', startedAt: 10, until: 21, great: { yaw: 1 } }, ...more });

test('the film and the rules keep the same time: planted, turning and struck together', () => {
  const { starts } = beatAt('swift', 0);
  assert.equal(starts.plant, GREAT_SUNDER.plantSec); assert.equal(starts.spin, GREAT_SUNDER.turnSec); assert.ok(Math.abs(starts.hold - GREAT_SUNDER.blowSec) < 1e-9);
  assert.equal(BEATS.length, 10);
});

test('his body plays it to the end, unless he goes off and does something', () => {
  assert.ok(greatShown(knight(), 12)); assert.ok(greatShown(knight(), 10 + GREAT_SUNDER.freeSec + 0.1)); assert.equal(greatShown(knight(), 10 + GREAT_SUNDER.freeSec + 0.1, 'run'), null);
  assert.equal(greatShown(knight(), 10.01 + cutSeconds('swift')), null); assert.equal(greatShown(knight({ alive: false }), 12), null);
  const plan = { clip: 'Idle', layers: {}, motion: { extra: [1] } }; greatPose(plan, 1.6);
  assert.equal(plan.clip, 'Technique_Whirl_Revolution'); assert.equal(plan.layers, null); assert.equal(typeof plan.motion.solve, 'function');
});

test('nothing in it jumps: sword and camera go on from one moment to the next', () => {
  let was = null, cam = null;
  for (let t = 0; t < cutSeconds('swift'); t += 1 / 120) {
    const p = performanceAt('swift', t), c = cameraAt('swift', t);
    if (was?.sword && p.sword && was.weight === 1 && p.weight === 1) assert.ok(Math.hypot(...p.sword.wrist.map((v, i) => v - was.sword.wrist[i])) < 0.2, `the hand at ${t.toFixed(3)}`);
    // (but for the blow, which throws it: still a line, and not a cut)
    if (cam) assert.ok(Math.hypot(...c.at.map((v, i) => v - cam.at[i])) < (t > GREAT_SUNDER.blowSec ? 0.6 : 0.33), `the camera at ${t.toFixed(3)}`);
    was = p; cam = c;
  }
  assert.equal(filmShare(0), 1, 'cut to, not flown to'); assert.equal(filmShare(1.5), 1); assert.equal(filmShare(GREAT_SUNDER.freeSec), 0);
});

test('a view is shaken hard close by, less far off, not at all in the air, and it dies away', () => {
  const view = new GreatSunderView(new THREE.Scene()); view.tremor({ point: { x: 0, y: 0, z: 0 }, part: 'first', playerId: 'a' }, 5);
  const size = (x, now = 5.1, more) => { const s = view.shaking(now, { x, y: 0, z: 0 }, more); return s ? Math.hypot(s.pitch, s.yaw, s.roll) : 0; };
  assert.ok(size(1) > size(6) && size(6) > 0); assert.equal(size(40), 0); assert.equal(size(1, 5.1, { grounded: false }), 0); assert.equal(size(1, 7), 0);
  assert.ok(Math.abs(shudder(0.1, 1).pitch) < 0.08); view.dispose();
});

test('the lights come back exactly as they were, even if something else sets them meanwhile', () => {
  const view = new GreatSunderView(new THREE.Scene()), sun = new THREE.DirectionalLight(0xffffff, 2);
  view.darken([sun], 1.5); assert.ok(sun.intensity < 1); view.darken([sun], 1.6); assert.ok(sun.intensity > 0.5); sun.intensity = 3; view.darken([sun], 1.7); view.darken([sun], null); assert.equal(sun.intensity, 3); view.dispose();
});

test('earth rolls outward, and what is broken lies there until its time is up, hottest in the middle', () => {
  assert.equal(stoneAt(0.1, 7, 0.9).size, 0); assert.ok(stoneAt(0.3, 7, 0.1).up > 0);
  assert.ok(stoneAt(3, 7, 0.1, 6).heat > stoneAt(3, 7, 0.8, 6).heat); assert.ok(stoneAt(3, 7, 0.5, 6).size > 0.9); assert.ok(stoneAt(3, 7, 0.5, 0).size < 0.01);
  const g = new SunderGround(new THREE.Scene()); for (let i = 0; i < 12; i += 1) g.wave({ x: i, y: 0, z: 0 }, { now: 0, lasts: 6 }); assert.equal(g.waves.length, 9);
  g.update(1); g.furrow({ x: 0, y: 0, z: 0 }, 1); g.update(1.1); g.update(20); assert.ok(g.waves.every((w) => !w.live)); assert.equal(g.clods.count, 0); g.dispose();
});

test('the camera stands for his first round, goes once round him in the second at a pace that can be followed, up over him, down with the blade, and is thrown up and back', () => {
  const { turnSec, turningSec, blowSec, freeSec } = GREAT_SUNDER, second = turnSec + CREST;
  const travel = (from, to, calm = false) => { let sum = 0, most = 0, was = null; for (let t = from; t < to; t += 1 / 120) { const { at } = cameraAt('swift', t, { calm }), b = Math.atan2(at[0], -at[2]) * 180 / Math.PI; if (was !== null) { const d = b - was - 360 * Math.round((b - was) / 360); sum += d; most = Math.max(most, Math.abs(d) * 120); } was = b; } return { sum, most }; };
  assert.ok(Math.abs(travel(turnSec, second).sum) < 12, 'still until the blade has gone by'); const round = travel(second, blowSec);
  assert.ok(Math.abs(round.sum - 360) < 12, `all the way, once: ${round.sum}`); assert.ok(round.most < 650, `${round.most} degrees a second`);
  assert.ok(Math.abs(travel(turnSec, blowSec, true).sum) < 120, 'and not for whoever wants less of that');
  const stood = cameraAt('swift', second).at, past = turned((second - turnSec) / turningSec) - 2 * Math.PI - Math.atan2(stood[0], -stood[2]);
  assert.ok(past > 0 && past < 0.6, `the blade has come across from its right, and is by: ${past}`);
  const over = cameraAt('swift', blowSec - 0.2).at, there = cameraAt('swift', blowSec - 1e-3).at;
  assert.ok(over[1] > 3.3, 'over him'); assert.ok(there[1] < 1.8 && there[0] > 1 && there[2] < 0, 'and down beside the blow');
  for (let t = blowSec; t < blowSec + 0.06; t += 0.01) assert.ok(Math.hypot(...cameraAt('swift', t + 0.01).at.map((v, i) => v - cameraAt('swift', t).at[i])) < 0.06, 'all but still to see it land');
  const highest = (calm) => { let up = 0, back = 0; for (let t = blowSec; t < freeSec; t += 1 / 60) { const { at } = cameraAt('swift', t, { calm }); up = Math.max(up, at[1]); back = Math.max(back, at[2]); } return [up, back]; };
  assert.ok(highest(false)[0] > BEHIND.at[1] + 1 && highest(false)[1] > BEHIND.at[2] + 1);
  assert.ok(highest(true)[1] <= BEHIND.at[2] + 1e-6);
});

test('his other hand shuts as the sword goes into the ground, and is on the hilt for all of the turning', () => {
  const at = (t) => performanceAt('swift', t);
  assert.ok(at(GREAT_SUNDER.plantSec - 0.02).fist < 0.05); assert.equal(at(GREAT_SUNDER.plantSec + 0.12).fist, 1); assert.equal(at(GREAT_SUNDER.plantSec + 0.12).off, 0);
  for (let t = GREAT_SUNDER.turnSec + 0.6; t < GREAT_SUNDER.blowSec; t += 0.05) assert.equal(at(t).off, 1);
});

test('what is only drawn (a sign over a tent) is not flown behind: the camera is thrown as far as it, and no further', () => {
  const back = (drawn) => {
    const view = new GreatSunderView(new THREE.Scene()), camera = new THREE.PerspectiveCamera(); let far = 0;
    for (let t = 0; t < GREAT_SUNDER.freeSec - 0.35; t += 1 / 60) { camera.position.set(0, 1.7, 0); view.frame(camera, { since: t, yaw: 0 }, { x: 0, y: 0, z: 0 }, null, 1 / 60, { drawn }); if (t > GREAT_SUNDER.blowSec) far = Math.max(far, camera.position.z); }
    return far;
  };
  const world = new THREE.Group(), sign = new THREE.Mesh(new THREE.BoxGeometry(6, 8, 0.1), new THREE.MeshBasicMaterial()); sign.position.set(0, 3, 3); world.add(sign); world.updateMatrixWorld(true);
  assert.ok(back(null) > 4.5); assert.ok(back(world) < 3);
});

test('the turning never stops or goes back, and is one line through its crest', () => {
  let was = turned(0), pace = 0;
  for (let v = 0.005; v <= 1; v += 0.005) { const now = turned(v), step = now - was; assert.ok(step > 0); if (pace) assert.ok(Math.abs(step - pace) < 0.003, `at ${v}`); was = now; pace = step; }
  assert.ok(Math.abs(turned(1) - 3.5 * Math.PI) < 1e-9);
});

test('the light at the sword\'s point catches as it goes in, glows all the way round, flares once as it lands, and never flickers', () => {
  const { plantSec, turnSec, blowSec, freeSec } = GREAT_SUNDER;
  assert.equal(pointLight(plantSec - 0.01), 0); assert.equal(pointLight(freeSec), 0); assert.equal(pointLight(-1), 0);
  let rises = 0, was = 0, up = false;
  for (let t = 0; t < freeSec; t += 0.01) { const now = pointLight(t); if (now > was + 1e-9) { if (!up) rises += 1; up = true; } else up = false; was = now; if (t > turnSec && t < blowSec - 0.01) assert.ok(now > 0); }
  assert.equal(rises, 2);
});

test('that light is one of the fight\'s few: taken as he strikes, on the ground and not under it, and given back when he is done or gone', () => {
  const light = () => ({ color: { set() {} }, position: new THREE.Vector3(), intensity: 0, distance: 0, decay: 2 }), lights = new LightPool(1, light), slot = lights.slots[0], sparks = [];
  const view = new GreatSunderView(new THREE.Scene(), { floor: () => 0, effects: { lights, sparks: (at) => sparks.push(at) } }), tip = () => new THREE.Vector3(1, -0.1, 0);
  view.update(10.1, [knight()], tip); assert.equal(slot.held, false);
  view.update(10 + GREAT_SUNDER.plantSec + 0.05, [knight()], tip); assert.ok(slot.held && slot.light.intensity > POINT_LIGHT.steady); assert.equal(slot.light.position.y, POINT_LIGHT.above);
  view.update(10 + GREAT_SUNDER.turnSec + 0.2, [knight()], tip); assert.equal(sparks.length, 1);
  view.update(11.6, [knight({ alive: false })], tip); assert.deepEqual([slot.held, slot.light.intensity, slot.light.decay], [false, 0, 2]);
  view.update(11.7, [knight()], tip); assert.ok(slot.held); view.update(11.8, [], tip); assert.equal(slot.held, false);
  view.update(11.9, [knight()], tip); view.clear(); assert.equal(slot.held, false);
});

test('nobody stands between a film\'s camera and whose film it is; whoever is beside him or behind him is seen', () => {
  const camera = { x: 0, z: 0 }, him = { x: 0, z: -4 };
  assert.ok(inTheWay({ x: 0.3, z: -2.5 }, camera, him)); assert.ok(inTheWay({ x: 1, z: 1 }, camera, him));
  assert.ok(!inTheWay({ x: 2, z: -3.5 }, camera, him)); assert.ok(!inTheWay({ x: 0, z: -6 }, camera, him)); assert.ok(!inTheWay({ x: 0, z: -2.5 }, camera));
});

test('he steps the turn: one boot is always on the ground, neither is ever high, and each is where it was left until it is picked up', () => {
  let most = 0;
  for (let hips = -7; hips < 7; hips += 0.01) {
    const [l, r] = ['L', 'R'].map((leg) => stepping(hips, leg)); assert.ok(l.up === 0 || r.up === 0, `both up at ${hips}`); most = Math.max(most, l.up, r.up);
    for (const leg of ['L', 'R']) { const a = stepping(hips, leg), b = stepping(hips + 0.01, leg); if (!a.up && !b.up) assert.ok(Math.abs(hips + a.ahead - hips - 0.01 - b.ahead) < 1e-6, 'it slid'); assert.ok(Math.abs(a.ahead - b.ahead) < 0.06, 'it jumped'); }
  }
  assert.ok(most <= 1);
  // (from the drag to the blow it is his feet that carry him, and the clip's own again once it has landed)
  for (let t = GREAT_SUNDER.turnSec; t < GREAT_SUNDER.blowSec - 0.1; t += 0.02) assert.equal(performanceAt('swift', t).feet, 1, `at ${t}`);
  assert.ok(!performanceAt('swift', GREAT_SUNDER.blowSec + 0.05).feet);
});
