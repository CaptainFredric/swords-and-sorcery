import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { swapSiegeSkill, operatedSiegeSkillSlot } from '../../shared/sim/siegeSkillSwap.mjs';

// Changing a siege machine's Skill from its seat (hold Skill and press left or right; swipe the button on a phone).

const openWorld = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }],
  ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9,
};

function seated() {
  const room = new Room('SWAPLAB', { mode: 'PRACTICE' });
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Rowan' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, openWorld);
  a.spawnProtectionUntil = 0; a.position = { x: 0, y: 0, z: 0 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, 4);
  const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 };
  assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, 4), {});
  room.events.length = 0;
  return { room, a, m };
}

test('from the seat, left and right step through the machine\'s three Skills, and the loadout keeps the choice', () => {
  const { room, a, m } = seated();
  const start = m.skillId;
  assert.deepEqual(applyRoomCommand(room, a, { type: 'siegeSkillSwap', dir: 1 }, 5), {});
  const next = m.skillId;
  assert.notEqual(next, start);
  assert.equal(a.siegeLoadout.medescision, next, 'the loadout is the seat\'s choice too');
  const said = room.events.find((e) => e.type === 'siegeSkillChosen');
  assert.deepEqual({ playerId: said.playerId, slot: said.slot, skill: said.skill }, { playerId: 'a', slot: 'medescision', skill: next });
  applyRoomCommand(room, a, { type: 'siegeSkillSwap', dir: -1 }, 5);
  assert.equal(m.skillId, start, 'back one is where it began');
  applyRoomCommand(room, a, { type: 'siegeSkillSwap', dir: -1 }, 5);
  applyRoomCommand(room, a, { type: 'siegeSkillSwap', dir: -1 }, 5);
  applyRoomCommand(room, a, { type: 'siegeSkillSwap', dir: -1 }, 5);
  assert.equal(m.skillId, start, 'three steps go all the way round');
});

test('a Skill under way cannot be swapped out, and nobody off the seat can swap anything', () => {
  const { room, a, m } = seated();
  applyRoomCommand(room, a, { type: 'medescision', action: 'selectSkill', skill: 'spearerOfBadNews' }, 5);
  assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'skill' }, 5), {});
  assert.ok(m.spearer.active);
  assert.match(applyRoomCommand(room, a, { type: 'siegeSkillSwap', dir: 1 }, 5.1).rejected ?? '', /under way/);
  assert.equal(m.skillId, 'spearerOfBadNews');
  const walker = room.addPlayer({ id: 'b', token: 'tb', name: 'Wren' }, 5);
  assert.match(swapSiegeSkill(room, walker, { dir: 1 }, 5).rejected ?? '', /Operate a siege machine/);
});

test('every machine\'s seat swaps its own slot; a Skill primed or a sweep running refuses', () => {
  const ballista = { id: 'bl', skill: { id: 'boltToTheOccasion', phase: 'idle' } };
  const ram = { id: 'rm', skill: { id: 'beatToThePunch', phase: 'idle' } };
  const room = { bibyeBallista: ballista, soFistication: ram, events: [], machines: new Map() };
  const gunner = { id: 'g', operatingBallistaId: 'bl', siegeLoadout: {} }, driver = { id: 'd', operatingRamId: 'rm', siegeLoadout: {} };
  assert.equal(operatedSiegeSkillSlot(room, gunner).slot, 'biBye');
  assert.deepEqual(swapSiegeSkill(room, gunner, { dir: 1 }), { skill: 'coldHowTouching', slot: 'biBye' });
  assert.equal(ballista.skill.id, 'coldHowTouching');
  assert.deepEqual(swapSiegeSkill(room, driver, { dir: -1 }), { skill: 'hellpingHand', slot: 'soFist' });
  assert.equal(driver.siegeLoadout.soFist, 'hellpingHand');
  ram.skill.phase = 'primed';
  assert.match(swapSiegeSkill(room, driver, { dir: 1 }).rejected, /under way/);
  ballista.sweep = { until: 9 };
  assert.match(swapSiegeSkill(room, gunner, { dir: 1 }).rejected, /sweep/);
});
