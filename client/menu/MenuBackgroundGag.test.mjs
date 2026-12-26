import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GagMachine, lumpsOf } from './gagMachine.mjs';
import { INVERTED, MARCH, MARCH_LINES, MenuBackgroundGag } from './MenuBackgroundGag.mjs';
import { voiceLine } from '../game/sound/voiceLines.mjs';

const STEP = 1 / 30;
function staged(kind) {
  const gag = new MenuBackgroundGag(new THREE.Scene(), { random: () => 0.5 });
  gag.assetsReady = true;
  gag.trigger(kind);
  return gag;
}

test('the harpoon comes in point first on a cord that can be seen, takes the fallen knight by the middle, and hauls him off', () => {
  const gag = staged('yank');
  const tip = new THREE.Box3().setFromBufferAttribute(gag.harpoonHead.geometry.attributes.position);
  const p = gag.harpoonHead.geometry.attributes.position;
  const wide = Math.max(...Array.from({ length: p.count }, (_, i) => (Math.abs(p.getX(i) - tip.max.x) < 1e-3 ? Math.hypot(p.getY(i), p.getZ(i)) : 0)));
  assert.ok(wide < 1e-3, 'its point is at the end it flies toward (+x)');
  let hooked = false;
  for (let t = 0; t < 8 && gag.active; t += STEP) {
    gag.update(STEP);
    if (!gag.rope.visible) continue;
    gag.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gag.rope);
    assert.ok(Math.abs(box.max.x - gag.harpoonHead.position.x) < 0.1, 'the cord reaches the harpoon');
    assert.ok(Math.abs(box.min.x + 13.5) < 0.1 || gag.harpoonHead.position.x < -13.5, 'from off the right of the screen');
    if (gag.run?.hookedAt != null) {
      hooked = true;
      const into = gag.runnerHolder.position.x - gag.harpoonHead.position.x;
      assert.ok(into > 0.6 && into < 1.4, `in his body, not at his boots (${into.toFixed(2)})`);
    }
  }
  assert.ok(hooked);
  assert.equal(gag.active, false, 'and it is over');
  gag.dispose();
});

test('the upside-down knight keeps his head off the ground, faces the way he came from, and goes left to right', () => {
  const gag = staged('inverted'), xs = [];
  for (let t = 0; t < 16 && gag.active; t += STEP) {
    gag.update(STEP);
    if (!gag.active) break;
    xs.push(gag.runnerHolder.position.x);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(gag.runnerBody.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(up.y < -0.99, 'upside down');
    assert.ok(gag.runnerBody.position.y - 1.95 > 0.5, 'above the ground');
    const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(gag.runnerBody.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(facing.x > 0.99, 'facing the left of the screen');
  }
  assert.ok(xs[0] > 10 && xs.at(-1) < -10 && xs.every((x, i) => !i || x < xs[i - 1]));
  assert.ok(INVERTED.speed > 0);
  gag.dispose();
});

const cart = () => {
  const model = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  for (const [x, y, z] of [[0, 1, 0], [-0.8, 0.4, 1.2], [0.8, 0.4, 1.2], [-0.8, 0.4, -1.2], [0.8, 0.4, -1.2]]) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 1.4), material); part.position.set(x, y, z); model.add(part);
  }
  const machine = new GagMachine('medescision', model);
  machine.prepare();
  return machine;
};

test('the machine draws itself back, one cut takes it apart, and he never breaks step', () => {
  const heard = [], said = [];
  const gag = new MenuBackgroundGag(new THREE.Scene(), { random: () => 0.5, play: (recipe) => heard.push(recipe.tag), say: (line) => said.push(line) });
  gag.assetsReady = true;
  const machine = cart(); gag.root.add(machine.root, machine.debris); gag.machines.set('medescision', machine);
  gag.trigger('machine');
  const { struck } = gag.run;
  let last = null, wound = false, thrown = false;
  for (let t = 0; t < 30 && gag.active; t += STEP) {
    gag.update(STEP);
    if (!gag.active) break;
    const r = gag.run, x = gag.runnerHolder.position.x;
    if (last !== null && last < 10.4) assert.ok(Math.abs(last - x - MARCH.speed * STEP) < 1e-6, 'the same pace all the way');
    last = x;
    if (!r.blown) { wound ||= machine.tilt.rotation.x < -0.05; assert.ok(gag.runnerHolder.position.x > machine.root.position.x, 'it is still in his way'); }
    if (r.blown && !thrown) { thrown = true; assert.ok(Math.abs(r.t - struck) < STEP * 1.5 && wound, 'as the blade lands, once it was ready to strike'); assert.equal(machine.root.visible, false); }
    for (const piece of machine.pieces) assert.ok(!machine.debris.visible || piece.mesh.position.y > -0.05, 'nothing falls through the ground');
  }
  assert.ok(thrown && !gag.active);
  assert.equal(machine.debris.visible, false, 'and nothing is left lying there');
  assert.equal(said.length, 1);
  assert.ok(heard.includes('siege-wreck'));
  gag.dispose();
});

test('what he says to it are lines he has', () => { for (const line of MARCH_LINES) assert.ok(voiceLine(line), line); });

test('timbers modelled as one part, but far apart, are thrown apart', () => {
  const a = new THREE.BoxGeometry(0.4, 0.4, 0.4).translate(-2, 0, 0), b = new THREE.BoxGeometry(0.4, 0.4, 0.4).translate(2, 0, 0);
  const both = new THREE.BufferGeometry(), join = (name) => new THREE.BufferAttribute(new Float32Array([...a.toNonIndexed().attributes[name].array, ...b.toNonIndexed().attributes[name].array]), a.attributes[name].itemSize);
  for (const name of ['position', 'normal', 'uv']) both.setAttribute(name, join(name));
  const lumps = lumpsOf(both);
  assert.equal(lumps.length, 2);
  assert.equal(lumps.reduce((sum, lump) => sum + lump.attributes.position.count, 0), both.attributes.position.count);
  assert.equal(lumpsOf(a).length, 1);
});

test('a gag goes on only where it is suited, and is over when the world changes round it', () => {
  const gag = new MenuBackgroundGag(new THREE.Scene(), { random: () => 0.5 });
  gag.assetsReady = true; gag.nextAt = 0;
  const road = { kind: 'road', wide: false, from: 17, to: -8, at: (s) => ({ x: s, z: 0, yaw: Math.PI / 2 }) };
  gag.update(STEP, { lane: () => null });
  assert.equal(gag.active, false, 'nowhere to go');
  for (let i = 0; i < 10; i += 1) {
    for (let n = 0; n < 40 && !gag.active; n += 1) { gag.nextAt = 0; gag.update(1, { lane: () => road, place: 'castleward' }); }
    assert.equal(gag.run.kind, 'sprint', 'no room for a carriage');
    gag.update(STEP, { lane: () => null, place: 'castleward' });
    assert.ok(gag.active);
    gag.update(STEP, { lane: () => null, place: 'outerworks' });
    assert.equal(gag.active, false);
  }
  gag.dispose();
});
