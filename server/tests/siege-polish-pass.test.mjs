import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom, tryUltimate } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { callSteel } from '../../shared/src/steel.mjs';
import { PROWESS } from '../../shared/src/prowess.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { spawnPracticeSiegeOperator } from '../../shared/sim/practiceSiegeOperators.mjs';
import { createMedescision } from '../../shared/sim/medescision.mjs';
import { BODY as MEDESCISION_BODY } from '../../shared/sim/medescisionBody.mjs';
import { createSoFistication, mountSoFistication, fireSoFistication } from '../../shared/sim/soFistication.mjs';
import { createBiByeLlista, BI_BYE_LLISTA_CONFIG, mountBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { createDragOon } from '../../shared/sim/dragOon.mjs';
import { assignDragOonCrewInstant } from '../../shared/sim/dragOonCrew.mjs';
import { MedescisionSound } from '../../client/game/sound/MedescisionSound.mjs';

const DT = 1 / 30;
const FLAT = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [240, 0.2, 240], y: 0 }],
  ramps: [],
  solids: [],
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }],
  abyssY: -20,
};

function makeRoom(mode = 'FFA', world = FLAT) {
  const room = new Room('POLISH', { mode, worldId: 'castleward' });
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Alpha', technique: 'whirl_wind' }, 0);
  const b = room.addPlayer({ id: 'b', token: 'tb', name: 'Beta' }, 0);
  room.startMatch(10);
  let t = 10;
  while (room.state !== 'PLAYING' && t < 30) { t += DT; stepRoom(room, DT, t, room.world); }
  room.world = world;
  a.spawnProtectionUntil = 0;
  b.spawnProtectionUntil = 0;
  a.position = { x: 0, y: 0, z: 0 };
  b.position = { x: 0, y: 0, z: -20 };
  const step = (sec, fn) => {
    const steps = Math.round(sec / DT);
    for (let i = 0; i < steps; i++) {
      t += DT;
      fn?.(t);
      stepRoom(room, DT, t, room.world);
    }
  };
  return { room, a, b, step, now: () => t, setNow: (v) => { t = v; } };
}

test('1. Spearer of Bad News does not propel Medescision forward when held stationary', () => {
  const { room, a, step, now } = makeRoom('PRACTICE');
  applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, now());
  const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, now());
  applyRoomCommand(room, a, { type: 'medescision', action: 'selectSkill', skill: 'spearerOfBadNews' }, now());
  const startZ = m.z;
  applyRoomCommand(room, a, { type: 'siegeSkill', down: true }, now());
  step(0.65, () => { a.input = { yaw: 0, pitch: 0, forward: 0, right: 0 }; });
  applyRoomCommand(room, a, { type: 'siegeSkill', down: false }, now());
  assert.ok(m.spearer.thrusts > 0, 'Spearer executed thrusts');
  assert.ok(Math.abs(m.speed) < 0.05, `expected zero forward propulsion, got speed=${m.speed}`);
  assert.ok(Math.abs(m.z - startZ) < 0.1, `expected stationary z displacement, moved ${m.z - startZ}`);
});

test('2. Steel tang sound plays dimmed on Spearer hits and full on normal harpoon Steel hits', () => {
  const { room, a, step, now } = makeRoom('PRACTICE');
  applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, now());
  const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, now());
  applyRoomCommand(room, a, { type: 'medescision', action: 'selectSkill', skill: 'spearerOfBadNews' }, now());
  applyRoomCommand(room, a, { type: 'medescision', action: 'spawnTarget', affiliation: 'enemy', health: 200 }, now());
  const b = [...room.players.values()].find((p) => p.medescisionLab);
  b.position = { x: m.x, y: 0, z: m.z - 4.2 };
  b.steel = callSteel(now());
  room.events.length = 0;

  // Spearer Steel hit sets surface='steel' + steel>0 and triggers dimmed thrustSteel via steelClangRecipe
  applyRoomCommand(room, a, { type: 'siegeSkill', down: true }, now());
  step(0.65, () => { a.input = { yaw: 0, pitch: 0, forward: 0, right: 0 }; b.steel = callSteel(now()); });
  applyRoomCommand(room, a, { type: 'siegeSkill', down: false }, now());
  const steelStroke = (m.spearer.recent ?? []).find((t) => t.surface === 'steel');
  assert.ok(steelStroke, 'Spearer hit on Sheathed-in-Steel target records surface=steel');
  assert.ok(steelStroke.steel > 0.5, 'records active steel strength');

  const played = [];
  const fakeEngine = {
    running: true,
    muted: false,
    play: (recipe, o) => { played.push({ tag: recipe?.tag, gain: o?.gain }); return { stop() {} }; },
    buffer: () => ({}),
    playBuffer: () => ({ stop() {}, place() {} }),
  };
  const snd = new MedescisionSound(fakeEngine);
  const snapAt = (seq, recent) => ({
    id: m.id, x: m.x, y: m.y, z: m.z, speed: 0, grounded: true, velocity: { x: 0, y: 0, z: 0 },
    mode: 'ACTIVE', harpoon: { state: 'ready', length: 0 }, spearer: { active: true, seq, recent },
  });
  snd.update([snapAt(steelStroke.seq, [])], { active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now: now() });
  snd.update([snapAt(steelStroke.seq + 1, [steelStroke])], { active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now: now() + 0.02 });
  const thrustSteel = played.find((p) => p.tag === 'thrustSteel');
  assert.ok(thrustSteel, 'Spearer plays thrustSteel tang sound');
  assert.ok(thrustSteel.gain <= 0.3, `Spearer Steel tang should be dimmed (${thrustSteel.gain})`);

  // Normal harpoon Steel hit triggers steelClang at full gain
  played.length = 0;
  snd.event({ type: 'medescision', kind: 'harpoonEmbedded', machineId: m.id, targetKind: 'player', steel: 1, point: { x: 0, y: 1, z: -4.2 }, at: now() + 0.02 }, [snapAt(steelStroke.seq + 1, [])], now() + 0.02);
  const harpoonClang = played.find((p) => p.tag === 'steelClang');
  assert.ok(harpoonClang, 'Normal harpoon plays full steelClang tang on Steel target');
  assert.ok(harpoonClang.gain > thrustSteel.gain, 'Normal harpoon clang is fuller than dimmed Spearer clang');

  // Verify Dragoon Steel hull embedded event sets event.steel > 0 too
  const d = createDragOon({ id: 'drag1', x: m.x, y: 0, z: m.z - 12, heading: 0 });
  room.machines.set(d.id, d);
  m.spearer.active = false;
  m.spearer.posture = false;
  b.position = { x: 40, y: 0, z: 40 };
  room.events.length = 0;
  m.harpoon = { ...m.harpoon, state: 'ready', position: null, velocity: null, attach: null };
  applyRoomCommand(room, a, { type: 'attack', down: true }, now());
  applyRoomCommand(room, a, { type: 'attack', down: false }, now());
  step(0.6, () => { a.input = { yaw: 0, pitch: -0.02, forward: 0, right: 0 }; });
  const embedEv = room.events.find((e) => e.type === 'medescision' && e.kind === 'harpoonEmbedded' && e.targetKind === 'machine');
  assert.ok(embedEv, 'Harpoon embedded in DRAG-OON');
  assert.ok(embedEv.steel > 0.5, `Expected harpoonEmbedded event to report Steel on DRAG-OON, got ${embedEv.steel}`);
});

test('3. Wheeled siege machines (SO-FIST-ICATION, Bi-Bye-Llista, DRAG-OON) drive off ledges into air and land below', () => {
  const LEDGE_WORLD = {
    floors: [
      { id: 'lower', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 },
      { id: 'upper', center: [0, 7.9, 10], size: [40, 0.2, 20], y: 8 },
    ],
    ramps: [],
    solids: [],
    spawnPoints: [{ x: 0, y: 8, z: 10, yaw: 0 }],
    abyssY: -20,
  };

  // SO-FIST-ICATION
  {
    const { room, a, step, now } = makeRoom('FFA', LEDGE_WORLD);
    const ram = createSoFistication({ id: 'ram1', x: 0, y: 8, z: 4, heading: 0 });
    room.soFistication = ram;
    room.machines.set(ram.id, ram);
    a.position = { x: 0, y: 8, z: 4 };
    mountSoFistication(room, ram, a, now());
    let sawAir = false, minVy = 0;
    step(2.6, () => {
      a.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
      if (ram.grounded === false) sawAir = true;
      minVy = Math.min(minVy, ram.vy ?? 0);
    });
    assert.ok(sawAir, 'SO-FIST-ICATION leaves the ledge into airborne flight');
    assert.ok(minVy < -3, `expected real freefall velocity, got minVy=${minVy}`);
    assert.equal(ram.grounded, true, 'SO-FIST-ICATION lands on lower terrain');
    assert.ok(Math.abs(ram.y) < 0.25, `expected landing on y=0 floor, got y=${ram.y}`);
  }

  // Bi-Bye-Llista
  {
    const { room, a, step, now } = makeRoom('FFA', LEDGE_WORLD);
    const ballista = createBiByeLlista({ id: 'bal1', x: 0, y: 8, z: 4, baseYaw: 0 });
    room.biByeLlista = ballista;
    room.machines.set(ballista.id, ballista);
    a.position = { x: 0, y: 8, z: 4 };
    mountBiByeLlista(ballista, a, now());
    let sawAir = false, minVy = 0;
    step(3.0, () => {
      a.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
      if (ballista.grounded === false) sawAir = true;
      minVy = Math.min(minVy, ballista.vy ?? 0);
    });
    assert.ok(sawAir, 'Bi-Bye-Llista leaves the ledge into airborne flight');
    assert.ok(minVy < -3, `expected real freefall velocity, got minVy=${minVy}`);
    assert.equal(ballista.grounded, true, 'Bi-Bye-Llista lands on lower terrain');
    assert.ok(Math.abs(ballista.y) < 0.25, `expected landing on y=0 floor, got y=${ballista.y}`);
  }

  // DRAG-OON
  {
    const { room, a, step, now } = makeRoom('FFA', LEDGE_WORLD);
    const d = createDragOon({ id: 'drag1', x: 0, y: 8, z: 5, heading: 0 });
    room.dragOon = d;
    room.machines.set(d.id, d);
    assignDragOonCrewInstant(room, d, a, { role: 'operator', now: now() });
    let sawAir = false;
    step(2.8, () => {
      a.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
      if (d.grounded === false) sawAir = true;
    });
    assert.ok(sawAir, 'DRAG-OON drives off the ledge into airborne flight');
    assert.equal(d.grounded, true, 'DRAG-OON lands on lower terrain');
    assert.ok(Math.abs(d.y) < 0.25, `expected landing on y=0 floor, got y=${d.y}`);
  }
});

test('4. Bi-Bye-Llista & Medescision reverse faster, accelerate briskly, and turn tighter in reverse', () => {
  assert.ok(BI_BYE_LLISTA_CONFIG.mobility.reverseSpeed > BI_BYE_LLISTA_CONFIG.mobility.forwardSpeed, 'Bi-Bye reverses briskly');
  assert.ok((BI_BYE_LLISTA_CONFIG.mobility.reverseTurnScale ?? 1) > 1.2, 'Bi-Bye turns quicker in reverse');
  assert.ok(MEDESCISION_BODY.reverseSpeed >= 9, `Medescision reverseSpeed=${MEDESCISION_BODY.reverseSpeed}`);
  assert.ok(MEDESCISION_BODY.reverseAccel >= 20, `Medescision reverseAccel=${MEDESCISION_BODY.reverseAccel}`);
  assert.ok((MEDESCISION_BODY.reverseTurnScale ?? 1) > 1.3, 'Medescision reverseTurnScale increases reverse turn rate');

  const { room, a, step, now } = makeRoom('PRACTICE');
  applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, now());
  const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, now());
  step(0.75, () => { a.input = { forward: -1, right: 0.7, yaw: 0, pitch: 0 }; });
  assert.ok(m.speed < -7.5, `Medescision reaches fast reverse speed quickly (${m.speed.toFixed(2)})`);
  assert.ok(Math.abs(m.heading) > 0.35, `Medescision rotates sharply in reverse (${m.heading.toFixed(2)} rad)`);
});

test('5. Cutting Corners lowest damage is 14 and Sheathed in Steel reduces clean hits from 18 down to 14', () => {
  const contract = SWORD_TECHNIQUE_CONTRACTS.whirl_wind;
  assert.equal(contract.damage.clean, 18);
  assert.equal(contract.damage.grazing, 14);

  const { room, a, b, step, now } = makeRoom('FFA');
  const placeDuel = (steel) => {
    a.position = { x: 0, y: 0, z: 0 };
    a.prowess = 100;
    a.techniqueState = null;
    a.swordTechnique = null;
    a.techniqueCooldowns = {};
    b.position = { x: 0, y: 0, z: -1.8 };
    b.health = 200;
    b.maxHealth = 200;
    b.steel = steel ? callSteel(now()) : null;
  };

  placeDuel(false);
  applyRoomCommand(room, a, { type: 'technique', down: true }, now());
  step(0.42, () => { a.input = { yaw: 0, pitch: 0, forward: 0, right: 0 }; });
  applyRoomCommand(room, a, { type: 'technique', down: false }, now());
  const unmitigatedDmg = 200 - b.health;
  assert.equal(unmitigatedDmg, 18, `Expected unmitigated clean Cutting Corners hit to deal 18, dealt ${unmitigatedDmg}`);

  placeDuel(true);
  applyRoomCommand(room, a, { type: 'technique', down: true }, now());
  step(0.42, () => { a.input = { yaw: 0, pitch: 0, forward: 0, right: 0 }; b.steel = callSteel(now()); });
  applyRoomCommand(room, a, { type: 'technique', down: false }, now());
  const steelDmg = 200 - b.health;
  assert.equal(steelDmg, 14, `Expected Sheathed-in-Steel Cutting Corners hit to mitigate down to 14, dealt ${steelDmg}`);
});

test('6. Blister Ballet spinning blade damages enemy siege machines', () => {
  const { room, a, step, now } = makeRoom('FFA');
  a.team = 'blue';
  a.position = { x: 0, y: 0, z: 0 };
  a.prowess = PROWESS.full;
  a.ultimate = 'vortex';

  const ram = createSoFistication({ id: 'ram1', x: 0, y: 0, z: -2.6, heading: 0, team: 'red' });
  const bal = createBiByeLlista({ id: 'bal1', x: 2.6, y: 0, z: 0, baseYaw: 0, team: 'red' });
  const med = createMedescision({ id: 'med1', x: -2.6, y: 0, z: 0, heading: 0, team: 'red' }, now());
  room.machines.set(ram.id, ram);
  room.machines.set(bal.id, bal);
  room.medescisions ??= new Map();
  room.medescisions.set(med.id, med);

  const totalHp = (m) => (m.health ?? 0) + Object.values(m.components ?? {}).reduce((s, c) => s + (c?.health ?? 0), 0);
  const h0 = { ram: totalHp(ram), bal: totalHp(bal), med: totalHp(med) };
  assert.equal(tryUltimate(room, a.id, now()), true);
  step(1.2, () => { a.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.ok(totalHp(ram) < h0.ram, `Blister Ballet damaged ram (${h0.ram} -> ${totalHp(ram)})`);
  assert.ok(totalHp(bal) < h0.bal, `Blister Ballet damaged ballista (${h0.bal} -> ${totalHp(bal)})`);
  assert.ok(totalHp(med) < h0.med, `Blister Ballet damaged Medescision (${h0.med} -> ${totalHp(med)})`);
});

test('7. SO-FIST-ICATION fist damages Medescision (Mauler) & DRAG-OON and delivers forceful machine knockback', () => {
  // Practice mode with Mal Practice (Medescision bot) + DRAG-OON target
  const { room, a, step, now } = makeRoom('PRACTICE');
  const ram = createSoFistication({ id: 'ram1', x: 0, y: 0, z: 4, heading: 0 });
  room.soFistication = ram;
  room.machines.set(ram.id, ram);
  a.position = { x: 0, y: 0, z: 4 };
  mountSoFistication(room, ram, a, now());

  const medRes = spawnPracticeSiegeOperator(room, a, 'medescision', 'skilled', now());
  assert.ok(!medRes.rejected, `Mal Practice spawn ok: ${JSON.stringify(medRes)}`);
  const med = [...room.medescisions.values()].find((m) => m.id === medRes.machineId || m.operatorId === medRes.playerId) ?? [...room.medescisions.values()].at(-1);
  assert.ok(med, 'Mal Practice Medescision spawned');
  med.x = 0; med.y = 0; med.z = ram.z - 4.4; med.velocity = { x: 0, y: 0, z: 0 };
  if (med.operatorId) {
    const mal = room.players.get(med.operatorId);
    if (mal) { mal.input = {}; mal.ai = null; mal.practiceSiegeOperator = null; }
  }
  const medHpBefore = med.health;
  const medZBefore = med.z;

  assert.equal(fireSoFistication(room, ram, now()), true);
  step(1.3, () => { a.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.ok(med.health < medHpBefore, `SO-FIST piston damaged Mal Practice (${medHpBefore} -> ${med.health})`);
  assert.ok(med.z < medZBefore - 2.0, `SO-FIST piston forcefully knocked Medescision back (${medZBefore} -> ${med.z.toFixed(2)})`);

  // Clear Mal Practice aside so DRAG-OON has open ground behind it to slide on
  med.x = 40; med.z = 40;
  const d = createDragOon({ id: 'drag1', x: 0, y: 0, z: ram.z - 5.8, heading: 0 });
  room.machines.set(d.id, d);
  const dHpBefore = d.health;
  const dZBefore = d.z;
  ram.strikeAt = now() - 5;
  step(0.05);
  assert.equal(fireSoFistication(room, ram, now()), true);
  step(1.3, () => { a.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; });
  assert.ok(d.health < dHpBefore, `SO-FIST piston damaged DRAG-OON (${dHpBefore} -> ${d.health})`);
  assert.ok(d.z < dZBefore - 1.5, `SO-FIST piston knocked DRAG-OON back (${dZBefore} -> ${d.z.toFixed(2)})`);
});
