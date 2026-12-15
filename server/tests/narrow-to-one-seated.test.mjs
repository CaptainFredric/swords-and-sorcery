import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { TEAMS } from '../../shared/src/teams.mjs';
import { createFightFlight, mountFightFlight } from '../../shared/sim/fightFlight.mjs';
import { requestFightFlightSkill } from '../../shared/sim/fightFlightSkill.mjs';
import { updateNarrowTracking } from '../../shared/sim/fightFlightTracking.mjs';
import { requestFightFlightFire, stepFightFlightProjectiles } from '../../shared/sim/fightFlightWeapons.mjs';
import { createSoFistication, mountSoFistication } from '../../shared/sim/soFistication.mjs';
import { createBiByeLlista, mountBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { createMedescision, mountMedescision } from '../../shared/sim/medescision.mjs';
import { RoomManager } from '../../shared/sim/RoomManager.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { stepPracticeActors } from '../../shared/sim/practice.mjs';

// Narrow to One against someone in a siege machine (December 2026): it always aims at them, the operator or their
// machine. Their own carriage is part of the target, not cover from it; a bolt that lands on it lands on them.

const FLAT = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0 }], abyssY: -20 };

function arena() {
  const room = new Room('NARROW', { mode: GAME_MODES.FFA, worldId: 'high-grounds', isPrivate: true });
  room.world = structuredClone(FLAT); room.state = 'PLAYING';
  const add = (id, team) => { const p = room.addPlayer({ id, token: id, name: id, team, ...(id === 'pilot' ? { siegeLoadout: { fightFlight: 'narrowToOne' } } : {}) }, 0); Object.assign(p, { team, connected: true, alive: true, spawnProtectionUntil: -Infinity }); return p; };
  const pilot = add('pilot', TEAMS.ATTACKERS), foe = add('foe', TEAMS.DEFENDERS);
  const ff = createFightFlight({ id: 'ff-1', x: 0, y: 0, z: 0, heading: -Math.PI / 2, team: TEAMS.ATTACKERS });
  room.fightFlight = ff; room.machines = new Map([[ff.id, ff]]);
  pilot.position = { x: -1, y: 0, z: 0 }; pilot.input = { yaw: -Math.PI / 2, pitch: 0 };
  assert.equal(mountFightFlight(room, ff, pilot, 1), true);
  return { room, pilot, foe, ff };
}

const seats = {
  'So-fist-ication': ({ room, foe }) => { const b = createSoFistication({ id: 'ram-1', x: 16, y: 0, z: 0, heading: Math.PI / 2, team: TEAMS.DEFENDERS }); room.machines.set(b.id, b); foe.position = { x: 16, y: 0, z: 3.1 }; for (const [dx, dz] of [[0, 3.1], [3.1, 0], [-3.1, 0], [0, -3.1], [2.2, 2.2], [-2.2, 2.2]]) { foe.position = { x: 16 + dx, y: 0, z: dz }; if (mountSoFistication(room, b, foe, 1)) break; } assert.equal(b.operatorId, foe.id); return b; },
  'Bi-Bye-llista': ({ room, foe }) => { const b = createBiByeLlista({ id: 'bb-1', team: TEAMS.DEFENDERS }); Object.assign(b, { x: 16, y: 0, z: 0, heading: Math.PI / 2 }); room.machines.set(b.id, b); for (let r = 1; r <= 4 && b.operatorId !== foe.id; r++) for (let a = 0; a < 6.3 && b.operatorId !== foe.id; a += 0.3) { foe.position = { x: 16 + Math.sin(a) * r, y: 0, z: Math.cos(a) * r }; mountBiByeLlista(b, foe, 1); } assert.equal(b.operatorId, foe.id); return b; },
  Medescision: ({ room, foe }) => { const m = createMedescision({ id: 'med-1', team: TEAMS.DEFENDERS, x: 16, y: 0, z: 0, heading: Math.PI / 2 }, 1); room.medescisions = new Map([[m.id, m]]); foe.position = { x: 16, y: 0, z: 2.5 }; assert.ok(mountMedescision(room, m, foe, 1)); return m; },
};

for (const [name, seat] of Object.entries(seats)) {
  test(`Narrow to One locks onto an enemy seated in ${name} and its bolts land on them or their machine`, () => {
    const env = arena(); const { room, pilot, foe, ff } = env; const machine = seat(env);
    // (look at the carriage, not at the rider: the reticle over their machine nominates them)
    const dx = machine.x - ff.x, dz = machine.z - ff.z;
    pilot.input = { yaw: Math.atan2(-dx, -dz), pitch: -0.02 };
    assert.equal(requestFightFlightSkill(room, ff, pilot, 2), null);
    const tracking = updateNarrowTracking(room, ff, pilot, 2.05);
    assert.equal(tracking.targetId, foe.id, 'the seated operator is the one it narrows to');
    assert.equal(tracking.visible, true, 'their own carriage is not cover from it');
    assert.ok(tracking.aim, 'it has a shot: ' + ff.skill.trackingState);
    room.events.length = 0;
    requestFightFlightFire(room, ff, pilot, true, 2.1);
    for (let i = 1; i <= 30; i++) { updateNarrowTracking(room, ff, pilot, 2.1 + i / 30); stepFightFlightProjectiles(room, 1 / 30, 2.1 + i / 30, room.world); }
    const impacts = room.events.filter((e) => e.type === 'fightFlightBoltImpact');
    assert.ok(impacts.length > 0 && impacts.every((e) => e.victimId === foe.id || (e.hitKind !== 'player' && e.hitKind !== 'wall' && e.hitKind !== 'ground')),
      'the bolt landed on them or their machine: ' + JSON.stringify(impacts.map((e) => e.hitKind)));
  });
}

test('an unseated enemy behind somebody else\'s empty carriage is still behind cover', () => {
  const env = arena(); const { room, pilot, foe, ff } = env;
  const b = createSoFistication({ id: 'ram-empty', x: 12, y: 0, z: 0, heading: Math.PI / 2 }); room.machines.set(b.id, b);
  foe.position = { x: 15.5, y: 0, z: 0 }; foe.crouching = true;
  pilot.input = { yaw: -Math.PI / 2, pitch: -0.02 };
  requestFightFlightSkill(room, ff, pilot, 2);
  const tracking = updateNarrowTracking(room, ff, pilot, 2.05);
  if (tracking.targetId === foe.id) assert.equal(tracking.aim, null, 'no shot through a carriage that is not theirs');
});

// The case that failed in play: a Practice bot driving its machine about. Before, against So-fist-ication the lock
// spent 215 of 360 ticks on "no clear shot" and 71 on "sight lost" (20 bolts in 12 s), and against Medescision it
// lost its sight now and then; now it holds the lock and fires throughout, and its bolts land on the rider or the ride.
for (const machine of ['so-fist-ication', 'bi-bye-llista', 'medescision']) {
  test(`Narrow to One keeps its lock and its shot on a Practice bot driving ${machine}`, () => {
    const world = { floors: [{ id: 'ground', center: [0, -0.1, 0], size: [160, 0.2, 160], y: 0 }], solids: [], ramps: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -10 };
    const room = new RoomManager().createSoloRoom('PRACTICE', 0, 'castleward'); room.world = structuredClone(world); room.state = 'PLAYING';
    room.realSiegeLimits = true; // (the repeater's real magazine: the yard's endless bolts would end the lock early by downing the bot)
    const player = room.addPlayer({ id: 'human', token: 'human', name: 'Player', siegeLoadout: { fightFlight: 'narrowToOne' } }, 0);
    Object.assign(player, { position: { x: 0, y: 0, z: 0 }, yaw: 0, spawnProtectionUntil: 0 }); player.input.yaw = 0;
    assert.deepEqual(applyRoomCommand(room, player, { type: 'practiceSiegeOpponent', action: 'spawn', machine, difficulty: 'skilled' }, 2), {});
    const bot = [...room.players.values()].find((a) => a.practiceSiegeOperator);
    const ff = createFightFlight({ id: 'ff-me', x: 0, y: 0, z: 0, heading: 0 }); room.fightFlight = ff; room.machines?.set(ff.id, ff);
    assert.ok(mountFightFlight(room, ff, player, 2));
    const states = {}, landed = { them: 0, elsewhere: 0 }; let fired = 0, t = 2;
    for (let i = 0; i < 30 * 12; i++) {
      t += 1 / 30; player.health = 100;
      const p = bot.position, dx = p.x - ff.x, dz = p.z - ff.z;
      player.input = { ...player.input, forward: 0, right: 0, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(p.y - 0.5 - ff.y, Math.hypot(dx, dz)) };
      if (ff.skill?.phase !== 'active' && (ff.skill?.readyAt ?? 0) <= t) requestFightFlightSkill(room, ff, player, t);
      requestFightFlightFire(room, ff, player, true, t);
      stepPracticeActors(room, t, room.world, { random: () => 0.5 }); stepRoom(room, 1 / 30, t, room.world);
      if (ff.skill?.phase === 'active') states[ff.skill.trackingState] = (states[ff.skill.trackingState] ?? 0) + 1;
      for (const e of room.events.splice(0)) {
        if (e.type === 'fightFlightBoltReleased') fired++;
        if (e.type === 'fightFlightBoltImpact' && e.attackerId === player.id) landed[e.victimId === bot.id || !['player', 'wall', 'ground'].includes(e.hitKind) ? 'them' : 'elsewhere']++;
      }
    }
    assert.ok((states.locked ?? 0) >= 330, 'locked with a shot nearly throughout: ' + JSON.stringify(states));
    assert.ok(fired >= 36, 'it fires throughout: ' + fired + ' bolts');
    assert.ok(landed.them >= fired * 0.9, 'and they land on the rider or the ride: ' + JSON.stringify(landed));
  });
}
