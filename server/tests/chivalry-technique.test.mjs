// Spells & Chivalry: the Sword Technique cuts straight into whatever the sword was doing, and the spell and the dash
// stay his while it runs. Outside the ultimate a Technique still waits for its turn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import * as combat from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';

const world = { floors: [{ center: [0, -.1, 0], size: [200, .2, 200], y: 0 }], ramps: [], solids: [], abyssY: -9,
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 30, y: 0, z: 0, yaw: Math.PI }] };
const step = (room, now, dt = .01) => combat.stepRoom(room, dt, now, world);
function setup({ technique = 'rigid_riposte', chivalry = true } = {}) {
  const room = new Room('CHTQ'); room.world = world;
  const p = room.addPlayer({ id: 'p', token: 'p', name: 'Knight', ultimate: 'chivalry', technique }, 0);
  room.addPlayer({ id: 'q', token: 'q', name: 'Other' }, 0);
  room.startMatch(3); p.technique = technique; room.events.length = 0;
  if (chivalry) { p.prowess = 100; combat.tryUltimate(room, p.id, 10); step(room, 10.65); }
  return { room, p };
}

for (const technique of ['rigid_riposte', 'whirl_wind']) test(`${technique} cuts into a stroke at once in Spells & Chivalry`, () => {
  const { room, p } = setup({ technique });
  applyRoomCommand(room, p, { type: 'attack', down: true }, 10.7);
  step(room, 10.75);
  assert.equal(p.attackActive, true);
  applyRoomCommand(room, p, { type: 'technique', down: true }, 10.76);
  assert.equal(p.swordTechnique?.id, technique);
  assert.equal(p.attackActive, false, 'the stroke it broke off is over');
  assert.equal(p.guarding, true, "the ultimate's Guard stays up, as it does through his cuts");
  assert.equal(room.events.some((e) => e.type === 'attackEnded'), true);
  // the held Attack comes back once it is done
  applyRoomCommand(room, p, { type: 'technique', down: false }, 10.8);
  let now = 10.8;
  while (p.swordTechnique && now < 14) step(room, now += .01);
  step(room, now += .01); step(room, now += .01);
  assert.equal(p.attackActive, true, 'the held Attack resumes');
});

test('a spell and a dash are still his during it; outside the ultimate they are not', () => {
  const { room, p } = setup({ technique: 'whirl_wind' });
  applyRoomCommand(room, p, { type: 'technique', down: true }, 10.7);
  p.dashReadyAt = 0;
  applyRoomCommand(room, p, { type: 'dash', direction: { x: 0, z: -1 } }, 10.75);
  assert.equal(p.dashUntil > 10.75, true);
  applyRoomCommand(room, p, { type: 'cast', direction: { x: 0, y: 0, z: -1 } }, 10.76);
  assert.ok(p.pendingSpell);

  const plain = setup({ technique: 'whirl_wind', chivalry: false });
  applyRoomCommand(plain.room, plain.p, { type: 'technique', down: true }, 10.7);
  assert.ok(plain.p.swordTechnique);
  applyRoomCommand(plain.room, plain.p, { type: 'dash', direction: { x: 0, z: -1 } }, 10.75);
  assert.equal(plain.p.dashUntil > 10.75, false);
});

test('outside the ultimate a Technique does not cut into a stroke, and a spent one never does', () => {
  const { room, p } = setup({ chivalry: false });
  applyRoomCommand(room, p, { type: 'attack', down: true }, 10.7);
  step(room, 10.75);
  applyRoomCommand(room, p, { type: 'technique', down: true }, 10.76);
  assert.equal(p.swordTechnique ?? null, null);
  assert.equal(p.attackActive, true);
  const spent = setup();
  spent.p.swordTechniqueReadyAt = 99;
  applyRoomCommand(spent.room, spent.p, { type: 'attack', down: true }, 10.7);
  step(spent.room, 10.75);
  applyRoomCommand(spent.room, spent.p, { type: 'technique', down: true }, 10.76);
  assert.equal(spent.p.swordTechnique ?? null, null);
  assert.equal(spent.p.attackActive, true, 'a refused Technique breaks nothing off');
});
