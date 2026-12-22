import test from 'node:test';
import assert from 'node:assert/strict';
import { FALLS, chunkOf, chunkOfBone, pickFall, piecesFor, splitAt } from './tourChunks.mjs';

test('a knight falls into whole pieces of armour, whatever bones move them (and as the glTF loader names them)', () => {
  // the bones of one piece fall together
  assert.equal(chunkOf('head'), 'helm');
  assert.equal(chunkOf('neck'), 'helm');
  for (const bone of ['chest', 'spine', 'clavicle.L', 'clavicleR']) assert.equal(chunkOf(bone), 'cuirass');
  assert.equal(chunkOf('forearm.L'), 'forearmL');
  assert.equal(chunkOf('handL'), 'forearmL');
  for (const bone of ['elbowR', 'finger_01.R', 'thumb_02R', 'socket_sorceryR']) assert.equal(chunkOf(bone), 'forearmR', bone);
  assert.equal(chunkOf('crest_01'), 'helm');
  assert.equal(chunkOf('toeL'), 'bootL');
  // (his sword is a piece of its own: it falls beside the hand that held it)
  assert.equal(chunkOf('socket_sword'), 'sword');
  // each side its own
  assert.equal(chunkOf('upper_arm.R'), 'armR');
  assert.equal(chunkOf('upper_armL'), 'armL');
  assert.equal(chunkOf('pauldron.R'), 'pauldronR');
  assert.equal(chunkOf('thigh.L'), 'thighL');
  assert.equal(chunkOf('shinR'), 'greaveR');
  assert.equal(chunkOf('foot.L'), 'bootL');
  // the cloth whole, however many bones it hangs on
  for (const bone of ['cape.C.1', 'capeL4', 'capeR2']) assert.equal(chunkOf(bone), 'cape');
  for (const bone of ['tabard.L.1', 'tabardR3', 'tabard_root', 'tabard_front_01']) assert.equal(chunkOf(bone), 'tabard');
  assert.equal(chunkOf('pelvis'), 'hips');
});

test('a bone nobody named goes with whatever it hangs from (a new model may bring some)', () => {
  const bone = (name, parent = null) => ({ name, parent });
  const hand = bone('hand.L', bone('forearm.L'));
  assert.equal(chunkOfBone(bone('strap_07', bone('buckle', hand))), 'forearmL');
  assert.equal(chunkOfBone(bone('mystery')), 'hips');
  assert.equal(chunkOfBone(null), 'hips');
});

test('the three ways he falls: nine or ten big pieces in a heap or on the wind, all of them apart when scattered', () => {
  const count = (manner, random) => new Set(Object.values(piecesFor(manner, random))).size;
  for (let i = 0; i < 200; i += 1) for (const manner of ['heap', 'blown']) {
    const n = count(manner, Math.random);
    assert.ok(n >= 9 && n <= 10, `${manner}: ${n} pieces`);
  }
  assert.equal(count('scatter', Math.random), 17);
  const seen = {};
  for (let i = 0; i < 1000; i += 1) { const manner = pickFall(() => i / 1000); seen[manner] = (seen[manner] ?? 0) + 1; }
  assert.deepEqual(Object.keys(seen).sort(), ['blown', 'heap', 'scatter']);
  assert.ok(Math.abs(Object.values(FALLS).reduce((a, b) => a + b, 0) - 1) < 1e-9);
});

test('a triangle across a cut splits along it: what is below and above it, with nothing lost or overlapping', () => {
  const corner = (x, y) => ({ p: [x, y, 0], uv: [x, y], c: null, a: y });
  const area = (triangles) => triangles.reduce((sum, [a, b, c]) => sum + Math.abs((b.p[0] - a.p[0]) * (c.p[1] - a.p[1]) - (c.p[0] - a.p[0]) * (b.p[1] - a.p[1])) / 2, 0);
  const triangle = [corner(0, 0), corner(1, 0), corner(0, 1)];
  const [below, above] = splitAt(triangle, 0.5);
  assert.ok(Math.abs(area(below) + area(above) - 0.5) < 1e-9, 'the halves make the whole');
  assert.ok(Math.abs(area(above) - 0.125) < 1e-9, 'the tip above the cut is the small triangle there');
  for (const t of below) for (const c of t) assert.ok(c.a <= 0.5 + 1e-9);
  for (const t of above) for (const c of t) assert.ok(c.a >= 0.5 - 1e-9);
  // the new corners carry their attributes along the cut
  const onCut = below.flat().filter((c) => Math.abs(c.a - 0.5) < 1e-9);
  assert.ok(onCut.length >= 2 && onCut.every((c) => Math.abs(c.uv[1] - 0.5) < 1e-9));
  // wholly on one side, it is kept whole
  assert.deepEqual(splitAt(triangle, 2).map((side) => side.length), [1, 0]);
  assert.deepEqual(splitAt(triangle, -1).map((side) => side.length), [0, 1]);
});
