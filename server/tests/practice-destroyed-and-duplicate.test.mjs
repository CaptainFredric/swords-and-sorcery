import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../../shared/sim/RoomManager.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { stepRoom, killPlayer } from '../../shared/sim/combat.mjs';
import { stepPracticeActors } from '../../shared/sim/practice.mjs';
import { damageBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { damageSoFistication } from '../../shared/sim/soFistication.mjs';
import { damageFightFlight } from '../../shared/sim/fightFlightComponents.mjs';
import { damageDragOon } from '../../shared/sim/dragOon.mjs';
import { damageMedescision } from '../../shared/sim/medescision.mjs';
import { biByeHudView } from '../../client/ui/biByeHudView.mjs';
import { soFistHudView } from '../../client/ui/soFistHudView.mjs';
import { fightFlightHudView } from '../../client/ui/fightFlightHudView.mjs';

const openWorld = () => ({
  floors: [{ id: 'ground', center: [0, -0.1, 0], size: [180, 0.2, 180], y: 0 }],
  solids: [],
  ramps: [],
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }],
  abyssY: -10,
});

function setupPractice() {
  const room = new RoomManager().createSoloRoom('PRACTICE', 0, 'castleward');
  room.world = openWorld();
  room.state = 'PLAYING';
  const player = room.addPlayer({ id: 'human', token: 'human', name: 'Player' }, 0);
  player.position = { x: 0, y: 0, z: 0 };
  player.yaw = player.input.yaw = 0;
  player.spawnProtectionUntil = 0;
  return {
    room,
    player,
    build: (machine, now = 2) =>
      machine === 'medescision'
        ? applyRoomCommand(room, player, { type: 'practiceSiege', action: 'build', machine: 'medescision' }, now)
        : applyRoomCommand(room, player, { type: 'practiceSiege', action: 'build', machine }, now),
    hostile: (action, machine, now = 2) =>
      applyRoomCommand(room, player, { type: 'practiceSiegeOpponent', action, machine, difficulty: 'skilled' }, now),
  };
}

test('Destroyed or abyss-fallen Practice machines allow immediate fresh build instead of requiring rebuild/dismantle', () => {
  const cases = [
    {
      machine: 'bi-bye-llista',
      get: (r) => r.biByeLlista,
      snap: (s) => s.bibyeBallista,
      destroy: (r, m, t) => damageBiByeLlista(r, m, 9999, null, 'test', t, { componentId: 'hull' }),
    },
    {
      machine: 'so-fist-ication',
      get: (r) => r.soFistication,
      snap: (s) => s.soFistication,
      destroy: (r, m, t) => damageSoFistication(r, m, 9999, null, 'test', t, { componentId: 'hull' }),
    },
    {
      machine: 'fight-and-flight',
      get: (r) => r.fightFlight,
      snap: (s) => s.fightFlight,
      destroy: (r, m, t) => damageFightFlight(r, m, 9999, null, 'test', t, { componentId: 'main' }),
    },
    {
      machine: 'drag-oon',
      get: (r) => r.dragOon,
      snap: (s) => s.dragOon,
      destroy: (r, m, t) => damageDragOon(r, m, 99999, null, 'test', t),
    },
    {
      machine: 'medescision',
      get: (r) => r.medescision,
      snap: (s) => s.medescision,
      destroy: (r, m, t) => damageMedescision(r, m, 99999, null, 'test', t, { componentId: 'body' }),
    },
  ];

  for (const c of cases) {
    // 1. Destruction on ground
    {
      const { room, player, build } = setupPractice();
      assert.deepEqual(build(c.machine, 1), {}, `${c.machine} builds cleanly`);
      const first = c.get(room);
      assert.ok(first && first.health > 0);
      if (c.machine !== 'medescision') {
        assert.ok(build(c.machine, 2).rejected, `${c.machine} cannot build a duplicate while alive`);
      }

      c.destroy(room, first, 3);
      assert.equal(first.mode, 'DESTROYED', `${c.machine} enters DESTROYED mode`);
      const snapAfter = serializeSnapshot(room, 3);
      const wireFirst = c.snap(snapAfter);
      assert.ok(!wireFirst || wireFirst.mode === 'DESTROYED' || wireFirst.health <= 0);

      // Moving elsewhere and clicking BUILD succeeds directly
      player.position = { x: 18, y: 0, z: 0 };
      assert.deepEqual(build(c.machine, 4), {}, `${c.machine} allows fresh BUILD after destruction`);
      const rebuilt = c.get(room);
      assert.ok(rebuilt && rebuilt !== first && rebuilt.health > 0 && rebuilt.mode !== 'DESTROYED');
      assert.ok(Math.hypot(rebuilt.x - player.position.x, rebuilt.z - player.position.z) < 14,
        `${c.machine} fresh BUILD spawns near player rather than old wreck`);
    }

    // 2. Falling into the abyss
    {
      const { room, player, build } = setupPractice();
      assert.deepEqual(build(c.machine, 1), {}, `${c.machine} builds before abyss fall`);
      const m = c.get(room);
      m.y = room.world.abyssY - 2;
      if (m.position) m.position.y = m.y;
      stepRoom(room, 1 / 30, 1.5, room.world);

      const snapAbyss = serializeSnapshot(room, 1.5);
      const wireAbyss = c.snap(snapAbyss);
      assert.ok(!wireAbyss || wireAbyss.mode === 'DESTROYED' || wireAbyss.retired || wireAbyss.health <= 0,
        `${c.machine} abyss state is dead/cleared in snapshot`);

      player.position = { x: 0, y: 0, z: 0 };
      assert.deepEqual(build(c.machine, 2), {}, `${c.machine} allows fresh BUILD after falling into abyss`);
      const rebuilt = c.get(room);
      assert.ok(rebuilt && rebuilt !== m && rebuilt.health > 0 && rebuilt.mode !== 'DESTROYED');
    }
  }
});

test('Practice allows one hostile duplicate of the same siege class so player can fight hostile pilot in same machine', () => {
  for (const machine of ['bi-bye-llista', 'so-fist-ication', 'fight-and-flight', 'valkyrie', 'medescision']) {
    const classMachine = machine === 'valkyrie' ? 'fight-and-flight' : machine;

    // Order A: Player builds machine FIRST, then summons hostile operator of the same class
    {
      const { room, player, build, hostile } = setupPractice();
      assert.deepEqual(build(classMachine, 1), {}, `A: build ${classMachine}`);
      assert.deepEqual(hostile('spawn', machine, 2), {}, `A: summon hostile ${machine} while owning ${classMachine}`);

      const actors = [...room.players.values()].filter((p) => p.practiceSiegeOperator?.machine === machine);
      assert.equal(actors.length, 1, `A: hostile actor created for ${machine}`);
      const bot = actors[0];

      if (machine === 'medescision') {
        assert.ok(room.medescision && room.medescisions.size >= 1);
        const malCarriage = room.medescisions.get(bot.practiceSiegeOperator.machineId);
        assert.ok(malCarriage && malCarriage.id !== room.medescision.id);
        assert.equal(malCarriage.operatorId, bot.id);
      } else {
        const playerMachine = classMachine === 'bi-bye-llista' ? room.biByeLlista
          : classMachine === 'so-fist-ication' ? room.soFistication : room.fightFlight;
        const botMachine = room.machines.get(bot.practiceSiegeOperator.machineId);
        assert.ok(playerMachine && botMachine && playerMachine.id !== botMachine.id,
          `A: player and hostile ${machine} have distinct live machines`);
        assert.equal(botMachine.operatorId, bot.id);
        assert.equal(playerMachine.operatorId, null);

        // Player mounts their own machine and both tick cleanly
        player.position = { x: playerMachine.x, y: playerMachine.y, z: playerMachine.z + 2 };
        assert.deepEqual(applyRoomCommand(room, player, { type: 'siegeOperate', machine: classMachine }, 2.1), {});
        stepPracticeActors(room, 2.5, room.world, { random: () => 0.5 });
        stepRoom(room, 1 / 30, 2.5, room.world);

        // Still rejects spawning a SECOND hostile operator of the same class
        assert.ok(hostile('spawn', machine, 2.6).rejected);

        // Removing hostile leaves player's machine intact
        assert.deepEqual(hostile('remove', machine, 3), {});
        assert.equal(room.machines.has(botMachine.id), false);
        assert.ok(room.machines.has(playerMachine.id), `A: player ${classMachine} survives hostile removal`);
      }
    }

    // Order B: Summon hostile operator FIRST, then player builds their own machine of same class
    {
      const { room, player, build, hostile } = setupPractice();
      assert.deepEqual(hostile('spawn', machine, 1), {}, `B: summon hostile ${machine}`);
      const bot = [...room.players.values()].find((p) => p.practiceSiegeOperator?.machine === machine);
      assert.ok(bot);

      assert.deepEqual(build(classMachine, 2), {}, `B: build player ${classMachine} while hostile ${machine} is active`);
      const playerMachine = classMachine === 'medescision' ? room.medescision
        : classMachine === 'bi-bye-llista' ? room.biByeLlista
        : classMachine === 'so-fist-ication' ? room.soFistication
        : room.fightFlight;
      const botMachine = classMachine === 'medescision'
        ? room.medescisions.get(bot.practiceSiegeOperator.machineId)
        : room.machines.get(bot.practiceSiegeOperator.machineId);
      assert.ok(playerMachine && botMachine && playerMachine.id !== botMachine.id,
        `B: distinct machines when hostile came first (${machine})`);
      assert.equal(botMachine.operatorId, bot.id);

      // Verify snapshot lists both in fleet (or medescision + medescisions)
      const snap = serializeSnapshot(room, 2);
      if (classMachine === 'medescision') {
        assert.ok(snap.medescision && snap.medescision.id === playerMachine.id);
        assert.ok(snap.medescisions.some((m) => m.id === botMachine.id));
      } else {
        assert.ok(snap.machines.some((m) => m.id === playerMachine.id));
        assert.ok(snap.machines.some((m) => m.id === botMachine.id));
      }
    }
  }
});

test('HUD views follow local operator machineId from snapshot.machines when duplicate machines exist', () => {
  const { room, player, build, hostile } = setupPractice();

  // Summon hostile Ballistefan AND build player Ballista, mount player Ballista
  assert.deepEqual(hostile('spawn', 'bi-bye-llista', 1), {});
  assert.deepEqual(build('bi-bye-llista', 1.5), {});
  const myBow = room.biByeLlista;
  player.position = { x: myBow.x, y: myBow.y, z: myBow.z + 2 };
  assert.deepEqual(applyRoomCommand(room, player, { type: 'siegeOperate', machine: 'bi-bye-llista' }, 2), {});

  const snap = serializeSnapshot(room, 2);
  const hostileSnap = snap.machines.find((m) => m.id !== myBow.id && m.weaponFocus !== undefined);
  assert.ok(hostileSnap, 'hostile ballista serialized in snapshot.machines');
  // Even if bibyeBallista happened to carry the hostile machine, HUD uses operatingBallistaId from snapshot.machines
  const trickedSnap = { ...snap, bibyeBallista: hostileSnap };
  const local = trickedSnap.players.find((p) => p.id === player.id);
  const bv = biByeHudView(local, trickedSnap, 2);
  assert.ok(bv && bv.title.startsWith('BI-BYE-LLISTA'));

  const ramView = soFistHudView({ id: 'p', alive: true, operatingRamId: 'r2', position: { x: 0, y: 0, z: 0 } }, {
    soFistication: { id: 'r1', health: 500, maxHealth: 500, pressure: 0, x: 0, y: 0, z: 0, heading: 0, components: {} },
    machines: [
      { id: 'r1', kind: 'ram', health: 500, maxHealth: 500, pressure: 0, x: 0, y: 0, z: 0, heading: 0, components: {} },
      { id: 'r2', kind: 'ram', health: 333, maxHealth: 500, pressure: 42, x: 5, y: 0, z: 0, heading: 0, components: {} },
    ],
  }, 2);
  assert.match(ramView?.title ?? '', /333\/500/);

  const fltView = fightFlightHudView({ id: 'p', alive: true, operatingFightFlightId: 'f2', health: 100, guardStamina: 100 }, {
    fightFlight: { id: 'f1', health: 250, maxHealth: 250, y: 0, flightCharge: 100, rotorHP: 100, ammo: 18 },
    machines: [
      { id: 'f1', kind: 'flight', health: 250, maxHealth: 250, y: 0, flightCharge: 100, rotorHP: 100, ammo: 18 },
      { id: 'f2', kind: 'flight', health: 177, maxHealth: 250, y: 12, flightCharge: 64, rotorHP: 100, ammo: 9 },
    ],
  }, 2);
  assert.equal(fltView?.hull, 177);
});
