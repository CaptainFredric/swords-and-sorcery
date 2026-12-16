import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom, beginAttack, endAttack } from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { MEDESCISION, medescisionAllies } from '../../shared/sim/medescision.mjs';
import { PRACTICE_ALLY, findPracticeAlly } from '../../shared/sim/practiceAlly.mjs';
import { stepPracticeActors } from '../../shared/sim/practice.mjs';
import { deliverInfusions } from '../../shared/sim/medescisionInfusions.mjs';

// Squire Lowe Lee (shared/sim/practiceAlly.mjs) in a real Practice room, through the room's own commands and step.

const openWorld = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }],
  ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 40, y: 0, z: 40, yaw: 0 }], abyssY: -9,
};

function yard() {
  const room = new Room('ALLYYD', { mode: 'PRACTICE' });
  room.world = openWorld;
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Rowan' }, 0);
  room.armAutoStart(0);
  room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, openWorld);
  assert.equal(room.state, 'PLAYING');
  a.spawnProtectionUntil = 0; a.position = { x: 0, y: 0, z: 0 }; a.yaw = 0;
  const clock = { t: 4 };
  const ally = (action) => applyRoomCommand(room, a, { type: 'practiceAlly', action }, clock.t);
  const run = (sec, input = {}) => {
    for (const end = clock.t + sec; clock.t < end - 1e-9; clock.t += 0.02) {
      a.input = { forward: 0, right: 0, yaw: a.yaw ?? 0, pitch: -0.06, jump: false, attack: false, guard: false, ...input };
      stepPracticeActors(room, clock.t, openWorld);
      stepRoom(room, 0.02, clock.t, openWorld);
    }
  };
  return { room, a, clock, ally, run };
}

test('called beside you, wounded, named; he stands beside the drill dummy rather than replacing it', () => {
  const { room, a, ally, clock } = yard();
  assert.deepEqual(applyRoomCommand(room, a, { type: 'practiceSpawnDummy', mode: 'MELEE' }, clock.t), { lobby: true });
  assert.deepEqual(ally('spawn'), { lobby: true });
  const squire = findPracticeAlly(room);
  assert.equal(squire.name, PRACTICE_ALLY.name);
  assert.equal(squire.health, PRACTICE_ALLY.woundedHealth);
  assert.ok(Math.hypot(squire.position.x - a.position.x, squire.position.z - a.position.z) < 4.5, 'beside the one who called him');
  const dummies = [...room.players.values()].filter((p) => p.actorKind === 'dummy');
  assert.equal(dummies.length, 2, 'the drill dummy is still there');
  assert.equal(applyRoomCommand(room, a, { type: 'practiceSetDummyMode', mode: 'GUARDING' }, clock.t).rejected, undefined);
  assert.equal(squire.practiceMode, 'ALLY', 'a drill change is the drill dummy\'s, never his');
  const snap = serializeSnapshot(room, clock.t).players.find((p) => p.id === squire.id);
  assert.deepEqual(snap.practiceAlly, { behavior: 'stay' });
  assert.deepEqual(applyRoomCommand(room, a, { type: 'practiceRemoveDummy' }, clock.t), { lobby: true });
  assert.ok(findPracticeAlly(room), 'REMOVE DUMMY leaves him');
  assert.deepEqual(ally('remove'), { lobby: true });
  assert.equal(findPracticeAlly(room), null);
});

test('he is an ally to Medescision (yours, not Dr. Mal Practice\'s) and an ally\'s infusion treats him', () => {
  const { room, a, ally } = yard();
  ally('spawn');
  const squire = findPracticeAlly(room);
  assert.equal(medescisionAllies(room, a.id, squire.id), true);
  const mal = room.addServerActor({ id: 'mal', name: 'Dr. Mal Practice', actorKind: 'bot' }, 4);
  assert.equal(medescisionAllies(room, mal.id, squire.id), false, 'a hostile operator does not treat him');
  const r = { events: [] };
  deliverInfusions(r, { id: 'm', operatorId: a.id, x: 0, z: 0 }, squire, medescisionAllies(room, a.id, squire.id), { treatment: 60, loads: ['frost'], tethered: true }, 4);
  assert.equal(squire.medescisionInfusion?.healLeft, 60, 'an ally\'s treatment, not an enemy\'s chill');
  assert.equal(squire.chill ?? null, null);
});

test('harpooned into your cradle, he is treated; he keeps his wounds otherwise, and your sword still hurts him', () => {
  const { room, a, ally, run, clock } = yard();
  assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, clock.t), {});
  const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 };
  assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, clock.t), {});
  ally('spawn');
  const squire = findPracticeAlly(room);
  squire.position = { x: m.x, y: 0, z: m.z - 12 };
  run(8); // (no regeneration: still wounded long after the usual delay)
  assert.equal(squire.health, PRACTICE_ALLY.woundedHealth, 'he holds his wounds');
  applyRoomCommand(room, a, { type: 'attack', down: true }, clock.t); applyRoomCommand(room, a, { type: 'attack', down: false }, clock.t);
  run(0.6);
  assert.equal(m.harpoon.attach?.id, squire.id, 'harpooned');
  assert.equal(squire.health, PRACTICE_ALLY.woundedHealth - MEDESCISION.harpoonDamage, 'the harpoon injures the one it rescues, as any ally');
  for (let i = 0; i < 60 && !m.patient; i++) run(0.1, { attack: true });
  assert.equal(m.patient?.id, squire.id, 'laid in the cradle');
  const before = squire.health;
  run(1);
  assert.ok(squire.health > before + 20, 'treated: ' + before.toFixed(0) + ' → ' + squire.health.toFixed(0));

  // on foot: a sword hurts him (Practice has no teams; he is no shield against your own blade)
  const { room: r2, a: me, ally: call2, run: run2, clock: c2 } = yard();
  call2('spawn');
  const s2 = findPracticeAlly(r2);
  s2.position = { x: 0, y: 0, z: -1.4 }; me.yaw = 0;
  const hp = s2.health;
  beginAttack(r2, me.id, c2.t);
  run2(0.5, { attack: true, yaw: 0 });
  endAttack(r2, me.id, c2.t);
  run2(0.5);
  assert.ok(s2.health < hp, 'hit: ' + hp + ' → ' + s2.health.toFixed(0));
});

test('STAY holds him; FOLLOW walks him after you and stops a pace short; a drill bot never plays him', () => {
  const { room, a, ally, run } = yard();
  ally('spawn');
  const squire = findPracticeAlly(room);
  applyRoomCommand(room, a, { type: 'practiceSpawnDummy', mode: 'FIGHTS_BACK' }, 4);
  a.position = { x: 0, y: 0, z: -15 }; a.spawnProtectionUntil = Infinity; // (the drill bot is busy with you; you stay up)
  const from = { ...squire.position };
  run(2);
  assert.ok(Math.hypot(squire.position.x - from.x, squire.position.z - from.z) < 0.3, 'STAY: where he was');
  assert.equal(squire.attackActive, false); assert.equal(squire.guarding, false);
  assert.deepEqual(ally('follow'), {});
  run(6);
  const d = Math.hypot(squire.position.x - a.position.x, squire.position.z - a.position.z);
  assert.ok(d < PRACTICE_ALLY.followFrom + 1 && d > 1.2, 'FOLLOW: came after you, a pace short: ' + d.toFixed(2));
  assert.equal(a.alive, true);
  assert.equal(squire.attackActive, false, 'and never swung on the way');
});

test('felled, he comes back beside you, wounded as before; WOUND AGAIN puts a healed squire back', () => {
  const { room, a, ally, run, clock } = yard();
  ally('spawn');
  const squire = findPracticeAlly(room);
  squire.health = 100;
  assert.deepEqual(ally('wound'), {});
  assert.equal(squire.health, PRACTICE_ALLY.woundedHealth);
  squire.health = 0; squire.alive = false; squire.respawnAt = clock.t + 1;
  run(4);
  assert.equal(squire.alive, true);
  assert.equal(squire.health, PRACTICE_ALLY.woundedHealth);
  assert.ok(Math.hypot(squire.position.x - a.position.x, squire.position.z - a.position.z) < 4.5, 'beside you, not at a far spawn');
});

test('outside Practice there is no squire', () => {
  const duel = new Room('DUELX', { mode: 'DUEL' });
  const p = duel.addPlayer({ id: 'p', token: 't', name: 'P' }, 0);
  assert.ok(applyRoomCommand(duel, p, { type: 'practiceAlly', action: 'spawn' }, 0).rejected);
});
