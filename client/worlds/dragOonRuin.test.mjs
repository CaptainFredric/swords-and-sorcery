import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DragOonRuin, landingClip, thrownPiece } from './dragOonRuin.mjs';
import { DRAG_OON_ASSETS } from './DragOonRenderer.mjs';

const glb = (key) => {
  const b = fs.readFileSync(`.${DRAG_OON_ASSETS[key].split('?')[0]}`);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
};

test('the DRAG-OON\'s models have every clip its breakages play, near and far', () => {
  for (const key of ['master', 'lod']) {
    const clips = new Set(glb(key).animations.map((a) => a.name));
    for (const name of ['Anim_Landing_Gentle_Touchdown', 'Anim_Landing_Heavy_Impact', 'Anim_Landing_Asymmetric_Left', 'Anim_Landing_Asymmetric_Right', 'Anim_Failure_Wheel_L1_Collapse',
      'Anim_Failure_Drive_Seizure', 'Anim_Failure_CannonBank_L_Rupture', 'Anim_Failure_CannonBank_R_Rupture', 'Anim_AllAbort_Catastrophic_Rupture', 'Anim_Brimming_Overpressure_Loop']) assert.ok(clips.has(name), `${key}: ${name}`);
  }
  // the wreck wears the machine's own materials, and has pieces to throw
  const own = new Set(glb('master').materials.map((m) => m.name)), wreck = glb('wreck');
  assert.ok(wreck.materials.every((m) => own.has(m.name)));
  assert.ok(!wreck.images);
  assert.ok(wreck.nodes.filter((n) => /^Debris_/.test(n.name)).length >= 8);
});

test('a landing shows by how hard it was, and on which side', () => {
  assert.equal(landingClip(0.5), null);
  assert.equal(landingClip(4).clip, 'Anim_Landing_Gentle_Touchdown');
  assert.equal(landingClip(12).clip, 'Anim_Landing_Heavy_Impact');
  assert.equal(landingClip(12, 0.2).clip, 'Anim_Landing_Asymmetric_Left');
  assert.equal(landingClip(12, -0.2).clip, 'Anim_Landing_Asymmetric_Right');
});

test('a thrown piece leaves the hull, never goes under the ground, and ends lying where it was laid', () => {
  const from = { x: 1, y: 1.6, z: 1 }, rest = { x: 3.2, y: 0.2, z: -2 };
  assert.deepEqual(Object.values(thrownPiece(from, rest, 0)).slice(0, 3), [1, 1.6, 1]);
  let top = 0;
  for (let t = 0; t < 3; t += 1 / 60) { const at = thrownPiece(from, rest, t); top = Math.max(top, at.y); assert.ok(at.y >= rest.y - 1e-9); }
  assert.ok(top > 2.2);
  const end = thrownPiece(from, rest, 3);
  assert.deepEqual([end.x, end.y, end.z, end.turn, end.down], [3.2, 0.2, -2, 0, true]);
});

test('what was broken before we saw it is not broken again in front of us, and a rebuilt machine is whole', () => {
  const ruin = new DragOonRuin(), m = { id: 'a', y: 0, grounded: true, components: { Wheel_L1: { health: 0 }, Drive: { health: 10 } } };
  ruin.follow(5, m, 1 / 60, false);
  assert.equal(ruin.broken.get('Wheel_L1'), -Infinity);
  m.components.Drive.health = 0;
  ruin.follow(6, m, 1 / 60, false);
  assert.equal(ruin.broken.get('Drive'), 6);
  ruin.follow(7, m, 1 / 60, true);
  assert.equal(ruin.wreckAt, 7);
  m.components.Drive.health = m.components.Wheel_L1.health = 10;
  ruin.follow(8, m, 1 / 60, false);
  assert.equal(ruin.wreckAt, null);
  assert.equal(ruin.broken.size, 0);
});
