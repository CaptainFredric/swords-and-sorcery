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

test('Medescision Skill swaps stay equipped across Practice rebuilds and mounting new carriage instances', async () => {
  const { room, a, m } = seated();
  const { createMedescision, mountMedescision } = await import('../../shared/sim/medescision.mjs');
  const { isOperatingSiegeMachine } = await import('../../shared/src/siegeLoadout.mjs');
  assert.equal(isOperatingSiegeMachine(a), true);

  // Swap to Spearer of Bad News in the seat -> loadout & live carriage update cleanly.
  assert.deepEqual(applyRoomCommand(room, a, { type: 'siegeSkillSwap', skill: 'spearerOfBadNews' }, 5), {});
  assert.equal(m.skillId, 'spearerOfBadNews');
  assert.equal(a.siegeLoadout.medescision, 'spearerOfBadNews');

  // Rebuilding / spawning a new Medescision in Practice carries the equipped Skill forward.
  assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, 6), {});
  assert.equal(room.medescision.skillId, 'spearerOfBadNews', 'fresh Practice spawn retains Spearer of Bad News');

  // Mounting a separate Medescision instance applies the player's equipped Skill (even if the carriage defaulted).
  const freshCarriage = createMedescision({ id: 'mc-next', x: 6, y: 0, z: 0 }, 7);
  assert.equal(freshCarriage.skillId, 'dontTakeItOut');
  a.position = { x: freshCarriage.x, y: 0, z: freshCarriage.z + 2 };
  assert.equal(mountMedescision(room, freshCarriage, a, 7), true);
  assert.equal(freshCarriage.skillId, 'spearerOfBadNews', 'mounting next carriage inherits player equipped Skill');
});

test('practiceSelectSiegeSkill persists choices for every siege machine before and after construction', () => {
  const room = new Room('PRACSWAP', { mode: 'PRACTICE' });
  room.world = openWorld;
  const p = room.addPlayer({ id: 'p', token: 'tp', name: 'Operator' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, openWorld);
  p.position = { x: 0, y: 0, z: 0 }; p.yaw = 0;

  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSelectSiegeSkill', machine: 'medescision', skill: 'spearerOfBadNews' }, 5), {});
  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSelectSiegeSkill', machine: 'bi-bye-llista', skill: 'coldHowTouching' }, 5), {});
  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSelectSiegeSkill', machine: 'so-fist-ication', skill: 'hellpingHand' }, 5), {});
  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSelectSiegeSkill', machine: 'fight-and-flight', skill: 'narrowToOne' }, 5), {});
  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSelectSiegeSkill', machine: 'drag-oon', skill: 'flightLikeHell' }, 5), {});

  assert.equal(p.siegeLoadout.medescision, 'spearerOfBadNews');
  assert.equal(p.siegeLoadout.biBye, 'coldHowTouching');
  assert.equal(p.siegeLoadout.soFist, 'hellpingHand');
  assert.equal(p.siegeLoadout.fightFlight, 'narrowToOne');
  assert.equal(p.siegeLoadout.dragOon, 'flightLikeHell');

  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSiege', action: 'build', machine: 'bi-bye-llista' }, 6), {});
  assert.equal(room.biByeLlista.skill.id, 'coldHowTouching');
  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSelectSiegeSkill', machine: 'bi-bye-llista', skill: 'lookAroundAndFindOut' }, 7), {});
  assert.equal(room.biByeLlista.skill.id, 'lookAroundAndFindOut');

  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSiege', action: 'build', machine: 'fight-and-flight' }, 8), {});
  assert.equal(room.fightFlight.skill.id, 'narrowToOne');
  assert.deepEqual(applyRoomCommand(room, p, { type: 'practiceSelectSiegeSkill', machine: 'fight-and-flight', skill: 'fireAwayRightHere' }, 9), {});
  assert.equal(room.fightFlight.skill.id, 'fireAwayImRightHere', 'runtime Fight-and-Flight id translates cleanly');
});
