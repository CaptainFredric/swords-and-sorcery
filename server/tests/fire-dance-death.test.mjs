import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { FIRE_DEATH, killPlayer, stepRoom } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { FIRE_DANCE, fireDanceTurns, resolveSpellbladeAnimationPlan } from '../../client/game/spellbladeAnimationPlan.mjs';
import { FIGHTS } from '../../client/menu/tour/tourFights.mjs';

// Felled by fire, he burns on his feet, flapping, until his return: the menu round's burning rival, in the arena.

const world = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [80, 0.2, 80], y: 0 }], ramps: [], solids: [], abyssY: -9,
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: -Math.PI / 2 }, { x: 1.8, y: 0, z: 0, yaw: Math.PI / 2 }, { x: 20, y: 0, z: 0, yaw: 0 }] };

function roomFor() {
  const room = new Room('FIRE', { mode: 'FFA' });
  room.world = world;
  for (const id of ['a', 'b']) room.addPlayer({ id, token: id, name: id }, 0);
  room.state = 'PLAYING';
  return room;
}
const shown = (room, id, at) => serializeSnapshot(room, at, 'a').players.find((p) => p.id === id);

test('a fire death is told to every client while he is down, and forgotten on his return', () => {
  for (const source of ['fireball', 'burn', 'coreflagration', 'one_hit_ground_fire', 'fight-flight-burning-ground', 'dragoon-raze-dot']) {
    const room = roomFor();
    killPlayer(room, 'b', 'a', source, 5);
    assert.equal(shown(room, 'b', 5.1).deathByFire, true, source);
    const back = room.players.get('b').respawnAt;
    for (let t = 5.05; t <= back + 0.2 && !room.players.get('b').alive; t += 0.05) stepRoom(room, 0.05, t);
    assert.equal(room.players.get('b').alive, true);
    assert.equal(shown(room, 'b', back + 0.1).deathByFire, undefined, `${source}: back on his feet`);
  }
  for (const source of ['sword', 'frostfire', 'gale', 'abyss', 'ram', 'vortex']) {
    const room = roomFor();
    killPlayer(room, 'b', 'a', source, 5);
    assert.equal(shown(room, 'b', 5.1).deathByFire, undefined, source);
    assert.ok(!FIRE_DEATH.test(source), source);
  }
});

test('he does not fall: the stagger over and over, the flap on, until his return; any other death falls as before', () => {
  const player = { id: 'b', alive: false, deathAt: 10, respawnAt: 13, deathByFire: true, position: { x: 0, y: 0, z: 0 } };
  for (let t = 10; t < 13; t += 0.05) {
    const plan = resolveSpellbladeAnimationPlan({ state: 'dead', player, serverNow: t, localTime: t });
    assert.equal(plan.clip, 'Stagger', `${t.toFixed(2)}: on his feet`);
    assert.ok(plan.time >= 0 && plan.time < FIRE_DANCE.restaggerSec);
    if (t - 10 >= FIRE_DANCE.flapFrom) assert.ok(Number.isFinite(plan.fireDance), `${t.toFixed(2)}: flapping`);
  }
  assert.equal(resolveSpellbladeAnimationPlan({ state: 'dead', player: { ...player, deathByFire: false }, serverNow: 11, localTime: 11 }).clip, 'Death');
});

test('the flap is the menu round\'s own: the Fireball fight\'s burning rival, turn for turn', () => {
  const fireball = FIGHTS.find((fight) => fight.id === 'fireball');
  for (const t of [4.35, 4.6, 4.9, 5.2, 5.45]) assert.deepEqual(fireball.rival(t).rotations, fireDanceTurns(t), `${t}`);
  // and it really flaps: both arms swing through a wide arc, the head shakes
  const arcs = ['upper_arm.L', 'upper_arm.R', 'head'].map((bone) => {
    const angles = Array.from({ length: 60 }, (_, i) => fireDanceTurns(i / 60).find((turn) => turn.bone === bone).angle);
    return Math.max(...angles) - Math.min(...angles);
  });
  assert.ok(arcs[0] > 0.9 && arcs[1] > 0.9 && arcs[2] > 0.5, arcs.join(' '));
});

test('when a knight fell is told in every mode, whatever its wait to return', () => {
  for (const mode of ['FFA', 'BREAKTHROUGH', 'HIGH_GROUNDS']) {
    const room = new Room('FELL', { mode });
    room.world = world;
    for (const id of ['a', 'b']) room.addPlayer({ id, token: id, name: id }, 0);
    room.state = 'PLAYING';
    room.players.get('b').spawnProtectionUntil = 0;
    killPlayer(room, 'b', 'a', 'sword', 5);
    assert.equal(shown(room, 'b', 5.1).deathAt, 5, mode);
    assert.equal(shown(room, 'a', 5.1).deathAt, undefined);
  }
});
