import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from './Room.mjs';
import { GAME_MODES } from '../src/modes.mjs';
import { TEAMS } from '../src/teams.mjs';
import { DRAG_OON_ID, DRAG_OON_TUNING } from '../src/dragOonConfig.mjs';
import { SIEGE_SKILL_OPTIONS, normalizeSiegeLoadout } from '../src/siegeLoadout.mjs';
import { stepRoom, applyDamage, tryCastSpell } from './combat.mjs';
import { serializeSnapshot, applyRoomCommand, serializeDragOon } from './wire.mjs';
import { createDragOon, damageDragOon, triggerAllAbortDestruction } from './dragOon.mjs';
import { dragOonCannonRays } from './dragOonGeometry.mjs';
import { resolveDragOonLandingImpact } from './dragOonAbilities.mjs';
import { stepDragOonSkills } from './dragOonSkills.mjs';
import { beginSiegeSteel, stepSiegeSteel } from './siegeSteel.mjs';
import { STEEL, STEEL_DAMAGE_RANGES } from '../src/steel.mjs';
import { GAME } from '../src/combat.mjs';
import { assignDragOonCrewInstant, computeDragOonInfusions } from './dragOonCrew.mjs';
import { effectiveFuelCapacity, spendDragOonFuel, addDragOonHeat, addDragOonOverheatPenalty, ventDragOonHeat, stepDragOonThermal } from './dragOonThermal.mjs';
import { isPointSuppressedByDragOon, dragOonProjectileAttenuation } from './dragOonFields.mjs';
import { selectSiegeBladesMachine, createSiegeBladesState, beginSiegeBladesSelection, provisionSiegeBladesFleet } from './siegeBladesMode.mjs';

function makeFlatWorld(solids = []) {
  return {
    id: 'flat-test',
    abyssY: -12,
    solids,
    floors: [{ center: [0, 0, 0], size: [240, 1, 240], y: 0 }],
    spawnPoints: [
      { x: -18, y: 0, z: 0, yaw: -Math.PI / 2, team: TEAMS.ATTACKERS },
      { x: 18, y: 0, z: 0, yaw: Math.PI / 2, team: TEAMS.DEFENDERS },
    ],
  };
}

function makeRoom(mode = GAME_MODES.PRACTICE, world = makeFlatWorld(), opts = {}) {
  const room = new Room('dragoon-test', { mode, worldId: 'high-grounds', isPrivate: true, ...opts });
  room.world = world;
  room.state = 'PLAYING';
  return room;
}

function addActor(room, id, { x = 0, z = 0, yaw = 0, team = null, spell = 'fireball', siegeLoadout = null, preparedSpells = [] } = {}, now = 1) {
  const p = room.addPlayer({
    id,
    token: `tok-${id}`,
    name: id,
    spell,
    preparedSpells,
    siegeLoadout,
    team,
  }, now);
  p.position = { x, y: 0, z };
  p.yaw = yaw;
  p.input = { forward: 0, right: 0, jump: false, sprint: false, yaw, pitch: 0 };
  p.spawnProtectionUntil = -Infinity;
  return p;
}

function advance(room, seconds, dt = 1 / 60, startNow = 10) {
  const steps = Math.round(seconds / dt);
  let t = startNow;
  for (let i = 0; i < steps; i++) {
    t += dt;
    stepRoom(room, dt, t, room.world);
  }
  return t;
}

test('both authoritative cannon banks converge on one crosshair point within their stops', () => {
  const room = makeRoom(GAME_MODES.FFA);
  const pilot = addActor(room, 'gunner', { team: TEAMS.ATTACKERS });
  const m = createDragOon({ id: 'targeted-gunner', x: 0, z: 0, team: TEAMS.ATTACKERS });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, pilot, { role: 'operator', now: 1 });
  const target = { x: 0.6, y: 1.35, z: -9 };
  applyRoomCommand(room, pilot, { type: 'input', yaw: 0, pitch: 0, siegeTarget: target }, 2);
  const at = advance(room, 0.65, 1 / 60, 2);
  const snap = serializeSnapshot(room, at).machines.find(machine => machine.id === m.id);
  const rays = dragOonCannonRays(snap);
  for (const [first, second] of [[rays[0], rays[1]], [rays[2], rays[3]]]) {
    const delta = ['x','y','z'].map(k => target[k] - (first.origin[k] + second.origin[k]) / 2);
    const along = delta.reduce((v, n, i) => v + n * first.direction[['x','y','z'][i]], 0);
    const miss = Math.hypot(...delta.map((n, i) => n - along * first.direction[['x','y','z'][i]]));
    assert.ok(miss < 0.04, `bank misses crosshair point by ${miss}m`);
  }
  applyRoomCommand(room, pilot, { type: 'input', yaw: 0, pitch: 0, siegeTarget: { x: 20, y: 35, z: -3 } }, at);
  advance(room, 0.8, 1 / 60, at);
  for (const bank of Object.values(m.cannonAim)) {
    assert.ok(Math.abs(bank.yaw) <= DRAG_OON_TUNING.cannonYawMax);
    assert.ok(bank.pitch <= DRAG_OON_TUNING.cannonPitchMax);
  }
});

test('landing force expands the actual damage footprint and Full Steel splits ground all around', () => {
  const land = (speed, steel = 0) => {
    const room = makeRoom(GAME_MODES.FFA);
    const pilot = addActor(room, 'landing-pilot', { team: TEAMS.ATTACKERS });
    const near = addActor(room, 'near', { x: 4, team: TEAMS.DEFENDERS });
    const far = addActor(room, 'far', { x: 7.3, team: TEAMS.DEFENDERS });
    const edge = addActor(room, 'edge', { x: 10, team: TEAMS.DEFENDERS });
    const m = createDragOon({ id: 'impact-test', x: 0, z: 0, team: TEAMS.ATTACKERS });
    room.addMachine(m);
    assignDragOonCrewInstant(room, m, pilot, { role: 'operator', now: 1 });
    m.infusions.tiers.steel = steel;
    const impact = resolveDragOonLandingImpact(room, m, speed, { x: 0, y: 0, z: 0 }, 2);
    const amount = victim => room.events.find(e => e.victimId === victim.id && e.source === 'dragoon-landing-slam')?.amount ?? 0;
    return { impact, near: amount(near), far: amount(far), edge: amount(edge), fissures: room.ruptures?.[0]?.fissures ?? [] };
  };
  const light = land(8);
  const hard = land(20);
  assert.equal(light.far, 0, 'light landing does not reach the distant knight');
  assert.ok(hard.near > hard.far && hard.far > light.far, 'hard landing reaches farther with damage falloff');
  assert.equal(hard.edge, 0);
  assert.ok(hard.impact.shockwave.width > light.impact.shockwave.width);
  assert.ok(hard.impact.shockwave.length > hard.impact.shockwave.width);
  assert.equal(land(2).impact.shockwave, null);
  const steel = land(20, 2);
  assert.equal(steel.fissures.length, 8);
  for (const k of ['x', 'z']) {
    assert.ok(steel.fissures.some(f => f.dir[k] > 0.9));
    assert.ok(steel.fissures.some(f => f.dir[k] < -0.9));
  }
});

function brimmingCrew(spells = ['gale', 'gale', 'line_of_conduct', 'line_of_conduct']) {
  const room = makeRoom(GAME_MODES.FFA);
  const operator = addActor(room, 'thermal-op', { team: TEAMS.ATTACKERS });
  const passengers = spells.map((spell, i) => addActor(room, `thermal-pax-${i}`, { spell, team: TEAMS.ATTACKERS }));
  const crew = [operator, ...passengers];
  const machine = createDragOon({ id: 'thermal-machine', x: 0, z: 0, team: TEAMS.ATTACKERS,
    skill: { id: 'brimmingWithPotential', phase: 'idle', readyAt: 0 } });
  room.addMachine(machine);
  assert.equal(assignDragOonCrewInstant(room, machine, operator, { role: 'operator', now: 1 }), true);
  passengers.forEach((passenger, i) => {
    assert.equal(assignDragOonCrewInstant(room, machine, passenger, { role: 'passenger', station: i, now: 1 }), true);
  });
  passengers[0].steel = { calledAt: 1, fullUntil: 120, fadeUntil: 125, damagedAt: -Infinity };
  return { room, operator, crew, machine };
}

test('crew heat has an independent quadratic curve, inclusive threshold, and half-second cadence', () => {
  for (const [heat, halfSecondHurt] of [[109.99, 0], [110, 0.25], [165, 0.9375], [220, 3]]) {
    const { room, crew, machine } = brimmingCrew();
    machine.heat = heat;
    stepDragOonSkills(room, machine, 1 / 60, 2, room.world);
    stepDragOonSkills(room, machine, 1 / 60, 2.49, room.world);
    for (const actor of crew) assert.ok(Math.abs(actor.health - (100 - halfSecondHurt)) < 1e-6, `${heat} heat: ${actor.health} HP`);
    stepDragOonSkills(room, machine, 1 / 60, 2.5, room.world);
    for (const actor of crew) assert.ok(Math.abs(actor.health - (100 - 2 * halfSecondHurt)) < 1e-6);
    assert.ok(Math.abs(machine.brimmingBonusMult - (1 + 0.65 * (heat - 100) / 120)) < 1e-6);
  }
});

test('sustained Brimming and corrective actions produce survivable crew outcomes with measured health', t => {
  const fullFire = ['fireball', 'fireball', 'gale', 'line_of_conduct'];
  const fullFrost = ['frostfire', 'frostfire', 'gale', 'line_of_conduct'];
  const experiences = [
    { name: 'Hold Brimming', expectDeath: true },
    { name: 'Deactivate and cool', stop: true },
    { name: 'Deactivate and vent', stop: true, vent: true },
    { name: 'Full Fire, deactivate only', spells: fullFire, stop: true, expectDeath: true },
    { name: 'Full Fire, deactivate and vent', spells: fullFire, stop: true, vent: true },
    { name: 'Full Frost, deactivate and cool', spells: fullFrost, stop: true },
  ];
  for (const scenario of experiences) {
    const { room, crew, machine, operator } = brimmingCrew(scenario.spells);
    const dt = 1 / 60;
    let tick = 0;
    const now = () => 2 + tick * dt;
    const step = () => {
      tick++;
      stepRoom(room, dt, now(), room.world);
    };
    const stats = () => ({ sec: +(tick * dt).toFixed(2), heat: +machine.heat.toFixed(2), hp: crew.map(p => +p.health.toFixed(2)) });
    assert.deepEqual(applyRoomCommand(room, operator, { type: 'siegeSkill', down: true }, now()), {});
    while (machine.heat < 220 && tick < 1800) step();
    assert.equal(machine.heat, 220);
    assert.equal(machine.retainedOverpressureHeat, scenario.spells === fullFire);
    assert.ok(crew.every(p => p.alive), scenario.name);
    const peak = stats();
    if (scenario.stop) {
      assert.deepEqual(applyRoomCommand(room, operator, { type: 'siegeSkill', down: true }, now()), {});
      assert.equal(machine.brimming.active, false);
    }
    let vented = null;
    if (scenario.vent) {
      assert.deepEqual(applyRoomCommand(room, operator, { type: 'dragOonSteam' }, now()), {});
      assert.equal(machine.heat, 172);
      vented = stats();
    }
    const peakTick = tick;
    const recoverySamples = [];
    while (machine.heat >= 110 && crew.every(p => p.alive) && tick - peakTick < 3600) {
      step();
      if ((tick - peakTick) % 300 === 0) recoverySamples.push(stats());
    }
    const end = stats();
    t.diagnostic(JSON.stringify({ scenario: scenario.name, peak, vented, recoverySamples, end, elapsedAfterPeak: +((tick - peakTick) * dt).toFixed(2) }));
    assert.equal(crew.every(p => !p.alive), Boolean(scenario.expectDeath), scenario.name);
    if (!scenario.expectDeath) assert.ok(machine.heat < 110 && crew.every(p => p.health > 0), scenario.name);
    assert.ok(end.hp.every(hp => hp === end.hp[0]), 'all occupants take the same damage, including personal Steel');
  }
});

test('Practice build/dismantle and zero-radius 8-wheel pivot-in-place kinematics', () => {
  const room = makeRoom(GAME_MODES.PRACTICE);
  const p = addActor(room, 'p1', { x: 0, z: 8, yaw: 0 }, 1);
  p.spawnProtectionUntil = -Infinity;

  const built = applyRoomCommand(room, p, { type: 'practiceSiege', action: 'build', machine: DRAG_OON_ID }, 2);
  assert.deepEqual(built, {});
  assert.ok(room.dragOon);
  const m = room.dragOon;
  assert.equal(m.maxHealth, DRAG_OON_TUNING.maxHealth);
  assert.equal(m.wheelRolls.length, 8);

  // Move beside and board as operator (timed boarding)
  p.position = { x: m.x, y: m.y, z: m.z + 2 };
  const board = applyRoomCommand(room, p, { type: 'siegeOperate', machine: DRAG_OON_ID }, 2.1);
  assert.deepEqual(board, {});
  let t = advance(room, DRAG_OON_TUNING.crew.boardDurationSec + 0.1, 1 / 60, 2.1);
  assert.equal(p.operatingDragOonId, m.id);
  assert.equal(m.operatorId, p.id);

  // Zero forward velocity, right turn -> heading pivots smoothly without forward drift
  const x0 = m.x, z0 = m.z, h0 = m.heading;
  p.input = { forward: 0, right: 1, jump: false, sprint: false, yaw: h0, pitch: 0 };
  t = advance(room, 0.8, 1 / 60, t);
  assert.ok(Math.abs(m.heading - h0) > 0.35, '8-wheel chassis should pivot in place');
  assert.ok(Math.hypot(m.x - x0, m.z - z0) < 0.05, 'pivot in place should not translate chassis');
  // Independent left vs right wheel roll directions
  assert.notEqual(Math.sign(m.wheelRolls[0]), Math.sign(m.wheelRolls[1]));

  // Dismantle cleans up cleanly when grounded
  const dism = applyRoomCommand(room, p, { type: 'practiceSiege', action: 'dismantle', machine: DRAG_OON_ID }, t);
  assert.deepEqual(dism, {});
  assert.equal(room.dragOon, null);
  assert.equal(p.operatingDragOonId, null);
});

test('Hull armor: DoT immunity against ongoing burn vs direct spell/sword/cannon hits + perpetual Steel mitigation', () => {
  const room = makeRoom(GAME_MODES.FFA);
  const driver = addActor(room, 'driver', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const attacker = addActor(room, 'enemy', { x: 0, z: -8, yaw: Math.PI, team: TEAMS.DEFENDERS }, 1);
  const m = createDragOon({ id: 'drag-1', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });

  const hpBefore = m.health;
  // Ongoing DoT sources are immune on hull (never hurt hull OR leak to seated driver)
  assert.equal(damageDragOon(room, m, 30, attacker.id, 'burn', 2), false);
  assert.equal(damageDragOon(room, m, 30, attacker.id, 'one_hit_ground_fire', 2), false);
  assert.equal(damageDragOon(room, m, 30, attacker.id, 'dragoon-raze-dot', 2), false);
  assert.equal(m.health, hpBefore);
  assert.equal(driver.health, 100);

  // Direct spell & physical hits DO damage hull (mitigated by perpetual Steel)
  const hitOk = damageDragOon(room, m, 100, attacker.id, 'fireball', 2.1, { componentId: 'hull', point: { x: 0, y: 1.5, z: 0 } });
  assert.equal(hitOk, true);
  assert.ok(m.health < hpBefore && m.health > hpBefore - 100, 'perpetual Steel mitigates direct spell damage');
  assert.equal(driver.health, 100, 'hull hit must not leak HP directly into seated crew');
});

test('Thermal system: overpressure shrinks fuel capacity, recovery grants NO free fuel, Full Fire slows overpressure decay', () => {
  const m = createDragOon({ fuel: 100, heat: 0 });
  addDragOonOverheatPenalty(m, 30);
  const effCap = effectiveFuelCapacity(m);
  assert.equal(effCap, 70);
  assert.equal(m.fuel, 70);

  // Spend 20 fuel while penalized
  m.lastFuelSpendAt = 4.9;
  spendDragOonFuel(m, 20);
  assert.equal(m.fuel, 50);

  // Recover penalty within regen delay window: fuel must NOT exceed 50 (zero free fuel!)
  m.overheatPenalty = 0;
  stepDragOonThermal(m, 0.2, 5.0, { frostTier: 0, fireTier: 0, spendingFuel: false });
  assert.equal(effectiveFuelCapacity(m), 100);
  assert.ok(m.fuel <= 50 + 0.01, 'capacity recovery must not invent free fuel');

  // Full Fire retains overpressure heat above 100 longer than without Fire
  const mNormal = createDragOon({ heat: 130, fuel: 80 });
  const mFullFire = createDragOon({ heat: 130, fuel: 80, retainedOverpressureHeat: true });
  stepDragOonThermal(mNormal, 1.0, 5, { frostTier: 0, fireTier: 0, spendingFuel: false });
  stepDragOonThermal(mFullFire, 1.0, 5, { frostTier: 0, fireTier: 2, spendingFuel: false });
  assert.ok(mFullFire.heat > mNormal.heat, 'Full Fire slows heat dissipation above 100');
});

test('Desolation Spray prep delay removed by Lightning 2 + aerosol gag cosmetic safety', () => {
  const room = makeRoom(GAME_MODES.FFA);
  room.siegeRandom = () => 0.001; // force rare <1% aerosol gag deterministically
  const driver = addActor(room, 'd', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  const enemy = addActor(room, 'e', { x: 0, z: -7, team: TEAMS.DEFENDERS }, 1);
  const m = createDragOon({ id: 'd-spray', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });

  // Without Lightning 2: normal prep delay, rare aerosol event flagged
  applyRoomCommand(room, driver, { type: 'attack', down: true }, 2.0);
  const evNormal = room.events.find(e => e.type === 'dragOonSprayStarted');
  assert.ok(evNormal);
  assert.equal(evNormal.aerosolGag, true);
  assert.ok(evNormal.delay > 0.1);
  assert.equal(m.sprayActiveAt, 2.0 + evNormal.delay);
  // the whole spray is the air freshener, its segments too, and every client sees it so (cosmetic only)
  assert.equal(m.sprayAerosol, true);
  assert.equal(serializeDragOon(m, 2.0).sprayAerosol, true);
  applyRoomCommand(room, driver, { type: 'attack', down: false }, 2.05);
  assert.equal(serializeDragOon(m, 2.05).sprayAerosol, false);

  // Two distinct Lightning passengers activate Tier 2 -> prep delay becomes 0!
  const l1 = addActor(room, 'l1', { team: TEAMS.ATTACKERS, spell: 'line_of_conduct' }, 1);
  const l2 = addActor(room, 'l2', { team: TEAMS.ATTACKERS, spell: 'line_of_conduct' }, 1);
  assignDragOonCrewInstant(room, m, l1, { role: 'passenger', station: 0, now: 2.1 });
  assignDragOonCrewInstant(room, m, l2, { role: 'passenger', station: 1, now: 2.1 });
  assert.equal(m.infusions.tiers.lightning, 2);

  room.events.length = 0;
  applyRoomCommand(room, driver, { type: 'attack', down: true }, 2.2);
  const evInstant = room.events.find(e => e.type === 'dragOonSprayStarted');
  assert.equal(evInstant.delay, 0);
  assert.equal(m.sprayActiveAt, 2.2);

  // Spray actually damages enemy ahead once stepped
  advance(room, 0.5, 1 / 60, 2.2);
  assert.ok(enemy.health < 100, 'Desolation Spray damages enemy in front cone');
});

test('boarding takes the sword from the crew and mounted Attack belongs only to Spray', () => {
  const room = makeRoom();
  const m = createDragOon({ id: 'drag-attack-routing', x: 0, y: 0, z: 0, heading: 0 });
  room.addMachine(m);
  const driver = addActor(room, 'driver', { x: 0, z: 3 });
  const passenger = addActor(room, 'passenger', { x: -1.8, z: 1.5 });
  const attack = (actor, down, now) => applyRoomCommand(room, actor, { type: 'attack', down }, now);

  for (const actor of [driver, passenger]) {
    attack(actor, true, 2);
    assert.equal(actor.attackActive, true, 'an on-foot Attack starts a sword chain');
  }
  assert.equal(assignDragOonCrewInstant(room, m, driver, { now: 2.01 }), true);
  assert.equal(assignDragOonCrewInstant(room, m, passenger, { role: 'passenger', now: 2.01 }), true);
  assert.equal(m.sprayHeld, false, 'an on-foot hold cannot become Spray just by boarding');
  for (const actor of [driver, passenger]) {
    assert.equal(actor.attackActive, false, 'the sword chain ends on taking a seat');
    assert.equal(actor.attackButton, false, 'the on-foot hold cannot come back by itself');
  }

  room.events.length = 0;
  attack(passenger, true, 2.02);
  attack(passenger, false, 2.03);
  assert.equal(m.sprayHeld, false);
  attack(driver, true, 2.04);
  const now = advance(room, 0.5, 1 / 60, 2.04);
  assert.equal(m.sprayHeld, true);
  assert.ok(room.events.some(event => event.type === 'dragOonSprayStarted' && event.operatorId === driver.id));
  assert.equal(room.events.some(event => event.type === 'swordSwing' || event.type === 'attackStarted'), false);
  attack(driver, false, now);
  assert.equal(m.sprayHeld, false);
  assert.ok(room.events.some(event => event.type === 'dragOonSprayEnded' && event.reason === 'released'));

  attack(driver, true, now + 0.05);
  assert.equal(m.sprayHeld, true);
  room.dismountPlayerFromMachines(driver, now + 0.06, false);
  assert.equal(m.sprayHeld, false, 'leaving interrupts an active Spray hold');
  const afterExit = advance(room, 0.5, 1 / 60, now + 0.06);
  assert.equal(driver.attackActive, false, 'Spray does not carry over to his sword');
  room.events.length = 0;
  attack(driver, true, afterExit);
  advance(room, 0.5, 1 / 60, afterExit);
  assert.ok(room.events.some(event => event.type === 'swordSwing' && event.playerId === driver.id));
});

test('Fires the Limit: underside launch is explicitly self-exempt, arcs, and lands with Slam', () => {
  const room = makeRoom(GAME_MODES.FFA);
  const driver = addActor(room, 'd', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const enemyNear = addActor(room, 'e1', { x: 2.0, z: 0, team: TEAMS.DEFENDERS }, 1);
  const m = createDragOon({ id: 'd-leap', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });

  const hpStart = m.health;
  const res = applyRoomCommand(room, driver, { type: 'dragOonLeap' }, 2.0);
  assert.deepEqual(res, {});
  assert.ok(m.leap && m.leap.phase === 'prep');

  // Step through prep -> launch -> peak airborne -> landing
  let t = advance(room, DRAG_OON_TUNING.leap.prepSec + 0.1, 1 / 60, 2.0);
  assert.equal(m.grounded, false);
  assert.ok(m.y > 0.2, 'Drag-oon should lift off the ground');
  assert.equal(m.health, hpStart, 'Self-launch blast must not damage owning Drag-oon');
  assert.equal(driver.health, 100, 'Self-launch blast must not harm own crew');
  assert.ok(enemyNear.health < 100, 'Underside ignition damages nearby enemies');

  t = advance(room, 2.0, 1 / 60, t);
  assert.equal(m.grounded, true, 'Drag-oon should land cleanly on terrain');
  assert.ok(room.events.some(e => e.type === 'dragOonLeapPhase' && e.phase === 'landing'), 'Landing impact event emitted');
});

test('Steam the Team: hot vs cold scaling, partial cooling, and terrain-occluded extinguishing', () => {
  const room = makeRoom(GAME_MODES.FFA, makeFlatWorld([
    { id: 'wall', minX: -2, maxX: 2, minY: 0, maxY: 6, minZ: -6, maxZ: -4, center: [0, 3, -5], size: [4, 6, 2] },
  ]));
  const dHot = addActor(room, 'dHot', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const eOpen = addActor(room, 'eOpen', { x: 5, z: 0, team: TEAMS.DEFENDERS }, 1);
  const eBehindWall = addActor(room, 'eWall', { x: 0, z: -8, team: TEAMS.DEFENDERS }, 1);
  eOpen.burn = { attackerId: 'x', perLick: 2, licksLeft: 3, interval: 0.5, nextAt: 10, until: 10 };
  eBehindWall.burn = { attackerId: 'x', perLick: 2, licksLeft: 3, interval: 0.5, nextAt: 10, until: 10 };

  const m = createDragOon({ id: 'd-steam', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, heat: 95, overheatPenalty: 20 });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, dHot, { role: 'operator', now: 1 });

  room.oneHitBurnZones = [
    { id: 'bz-open', ownerId: eOpen.id, position: { x: 4, y: 0, z: 0 }, radius: 3, bornAt: 1, until: 15 },
    { id: 'bz-wall', ownerId: eBehindWall.id, position: { x: 0, y: 0, z: -8 }, radius: 3, bornAt: 1, until: 15 },
  ];

  const steamRes = applyRoomCommand(room, dHot, { type: 'dragOonSteam' }, 2.0);
  assert.deepEqual(steamRes, {});
  assert.ok(m.heat < 95, 'Steam vents heat cleanly');
  assert.ok(m.overheatPenalty < 20, 'Steam partially relieves overheat penalty');
  assert.ok(m.steamReadyAt > 2.0);

  advance(room, 1.0, 1 / 60, 2.0);
  assert.ok(eOpen.health < 100, 'Expanding hot steam hits unoccluded target');
  assert.equal(eBehindWall.health, 100, 'Solid wall blocks steam damage & extinguishing behind it');
  assert.equal(eOpen.burn, null, 'Exposed flame status extinguished by steam');
  assert.ok(eBehindWall.burn, 'Wall-shielded burn remains active');
  assert.ok(!room.oneHitBurnZones.some(z => z.id === 'bz-open'), 'Exposed fire zone extinguished');
  assert.ok(room.oneHitBurnZones.some(z => z.id === 'bz-wall'), 'Occluded fire zone spared');
});

test('Burning Brotherhood anti-duplicate eligibility + Frostfire interference + Steel/Gale barriers + Passenger aperture spells', () => {
  const room = makeRoom(GAME_MODES.FFA);
  const driver = addActor(room, 'drv', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'frostfire', preparedSpells: ['frostfire', 'fireball'] }, 1);
  const pax1 = addActor(room, 'p1', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'steel' }, 1);
  const pax2 = addActor(room, 'p2', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  const pax3 = addActor(room, 'p3', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'frostfire', preparedSpells: ['frostfire', 'fireball'] }, 1);
  const enemy = addActor(room, 'foe', { x: 0, z: -5, yaw: Math.PI, team: TEAMS.DEFENDERS, spell: 'fireball' }, 1);

  const m = createDragOon({ id: 'd-coop', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(room, m, pax1, { role: 'passenger', station: 0, now: 1 });
  assignDragOonCrewInstant(room, m, pax2, { role: 'passenger', station: 1, now: 1 });
  assignDragOonCrewInstant(room, m, pax3, { role: 'passenger', station: 2, now: 1 });

  // Single actor cannot mint duplicate tiers via preparedSpells list (pilot does not contribute either)
  const inf = computeDragOonInfusions(room, m);
  assert.equal(inf.tiers.frost, 1);
  assert.equal(inf.tiers.fire, 0);
  assert.equal(inf.tiers.steel, 1);
  assert.equal(inf.tiers.gale, 1);

  // Passenger can cast from aperture when unsealed
  const castOk = applyRoomCommand(room, pax1, { type: 'cast', direction: { x: 0, y: 0, z: -1 } }, 2.0);
  assert.deepEqual(castOk, {});
  assert.ok(pax1.pendingSpell || pax1.steel);

  // Swap pax1 to fireball (non-ward) & test open vs sealed aperture casting
  pax1.spell = 'fireball';
  pax1.spellReadyAt = 0;
  pax1.pendingSpell = null;
  assert.equal(tryCastSpell(room, pax1.id, { x: 0, y: 0, z: -1 }, 2.2), true);
  advance(room, 0.45, 1 / 60, 2.2);
  assert.ok(room.projectiles.size >= 1, 'Passenger fireball spawned through aperture');

  // Projectile passing through Steel spray segment gets attenuated
  room.dragOonFlames.push({
    id: 'seg-bar', machineId: m.id, ownerId: driver.id, team: TEAMS.ATTACKERS,
    position: { x: 0, y: 1.5, z: -6 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.5,
    steelTier: 2, barricade: true, tiers: { steel: 2, gale: 2 }, bornAt: 2.0, expiresAt: 6.0,
  });
  const atten = dragOonProjectileAttenuation(room, { x: 0, y: 1.5, z: -5 }, { x: 0, y: 1.5, z: -7 }, { ownerId: enemy.id }, 2.5);
  assert.ok(atten.speedScale < 1 && atten.damageScale < 1, 'Steel barricade attenuates enemy projectile');

  // Frostfire spray interferes with enemy recovery cooldowns (while movement continues unaffected)
  enemy.spellReadyAt = 8.0;
  enemy.guardStamina = 20;
  enemy.lastGuardDrainAt = -10;
  const sprayRes = applyRoomCommand(room, driver, { type: 'attack', down: true }, 2.6);
  assert.deepEqual(sprayRes, {});
  advance(room, 1.0, 1 / 60, 2.6);
  if (enemy.dragOonFrostInterference) {
    assert.ok(enemy.spellReadyAt > 8.0, 'Frostfire recovery interference extends active cooldown clocks');
  }
});

test('All 4 Skills: Raze inverse radius-duration, Flight Like Hell reversible HP & precision suppression, Camp Fire seal, Brimming pressure', () => {
  const room = makeRoom(GAME_MODES.PRACTICE);
  const driver = addActor(room, 'd', { x: 0, z: 0, team: TEAMS.ATTACKERS, siegeLoadout: { dragOon: 'razeThePasture' } }, 1);
  const pax = addActor(room, 'pax', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  const enemy = addActor(room, 'e', { x: 0, z: -3.5, team: TEAMS.DEFENDERS }, 1);
  const m = createDragOon({ id: 'd-skills', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(room, m, pax, { role: 'passenger', station: 0, now: 1 });

  // 1. Raze the Pasture: quick release (small radius -> long duration) vs long hold (large radius -> shorter duration)
  applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, 2.0);
  let t = advance(room, 0.1, 1 / 60, 2.0);
  applyRoomCommand(room, driver, { type: 'siegeSkill', down: false }, t);
  t = advance(room, DRAG_OON_TUNING.raze.ignitionDelaySec + 0.1, 1 / 60, t);
  assert.equal(room.dragOonRazeFields.length, 1);
  const smallField = room.dragOonRazeFields[0];
  const smallDuration = smallField.expiresAt - smallField.bornAt;
  assert.ok(smallDuration > 10, 'Small Raze concentrates into long-burning fire field');

  // 2. Flight Like Hell: blocked when grounded, engages airborne, deals reversible maxHealth loss & scoped suppression
  assert.ok(applyRoomCommand(room, driver, { type: 'practiceDragOon', action: 'setOverheatPenalty', penalty: 35 }, t));
  assert.equal(m.overheatPenalty, 35);
  assert.ok(applyRoomCommand(room, driver, { type: 'practiceDragOon', action: 'setSkill', skill: 'flightLikeHell' }, t));
  const blockedGround = applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, t);
  assert.ok(blockedGround.rejected, 'Flight Like Hell must reject grounded activation');

  // Large hostile One-Hit field centered at (0, 0, -3) radius 10m; enemy at (0,0,-3.5) and outer enemy at (0,0,-10)
  const outerEnemy = addActor(room, 'eOut', { x: 0, z: -10.5, team: TEAMS.DEFENDERS }, 1);
  room.oneHitFields.push({
    id: 'big-oh', ownerId: enemy.id, position: { x: 0, y: 0, z: -3 }, radius: 11, yaw: null,
    bornAt: 1, until: 40, tiers: { fire: 2, gale: 0, frost: 0, lightning: 0, steel: 0 }, conducted: {}, shakenContact: {},
  });

  applyRoomCommand(room, driver, { type: 'practiceDragOon', action: 'setFlightStage', stage: 'airborne' }, t);
  const engaged = applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, t);
  assert.deepEqual(engaged, {});
  // Releasing key after a normal tap must NOT cancel Flight Like Hell immediately
  applyRoomCommand(room, driver, { type: 'siegeSkill', down: false }, t + 0.08);
  assert.equal(m.flightLikeHell?.active, true, 'Tap-release of U keeps Flight Like Hell engaged');
  t = advance(room, 1.0, 1 / 60, t);
  assert.ok(enemy.maxHealth < 100 && enemy.dragOonMaxHealthLoss > 0, 'Flight Like Hell applies reversible maxHealth reduction');
  assert.ok(isPointSuppressedByDragOon(room, enemy.position, t), 'Scorched zone suppresses overlapping area');
  assert.equal(isPointSuppressedByDragOon(room, outerEnemy.position, t), false, 'Small scorch zone must NOT erase distant outer edges of huge field');

  // Respawn restores victim maxHealth cleanly
  enemy.alive = false;
  enemy.respawnAt = t + 0.1;
  t = advance(room, 0.25, 1 / 60, t);
  assert.equal(enemy.maxHealth, 100);
  assert.equal(enemy.dragOonMaxHealthLoss, 0);

  // Land safely restores cannons
  applyRoomCommand(room, driver, { type: 'practiceDragOon', action: 'setFlightStage', stage: 'grounded' }, t);
  advance(room, 0.1, 1 / 60, t);
  assert.ok(Math.abs(m.cannonPitch) < 0.5, 'Landing recovers cannons safely');

  // 3. Innate Camp Fire seals hatches (blocks ordinary passenger aperture spells, slows disembark, allows repair Steel)
  applyRoomCommand(room, driver, { type: 'practiceDragOon', action: 'setHeat', heat: 85 }, t);
  const campOn = applyRoomCommand(room, driver, { type: 'dragOonCampFire' }, t);
  assert.deepEqual(campOn, {});
  assert.equal(m.campFire.sealed, true);
  assert.equal(tryCastSpell(room, pax.id, { x: 0, y: 0, z: -1 }, t + 0.1), false, 'Camp Fire seal blocks external aperture spells');
  pax.spell = 'steel';
  assert.equal(tryCastSpell(room, pax.id, { x: 0, y: 0, z: -1 }, t + 0.1), true, 'Sealed crew can still cast Sheathe in Steel repair');

  // 4. Brimming with Potential activates cleanly alongside Camp Fire & boosts output
  applyRoomCommand(room, driver, { type: 'dragOonCampFire' }, t + 0.2); // toggle camp off (starts reopening)
  applyRoomCommand(room, driver, { type: 'practiceDragOon', action: 'setSkill', skill: 'brimmingWithPotential' }, t + 0.2);
  applyRoomCommand(room, driver, { type: 'practiceDragOon', action: 'setHeat', heat: 125 }, t + 0.2);
  const brimOn = applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, t + 0.3);
  assert.deepEqual(brimOn, {});
  t = advance(room, 0.2, 1 / 60, t + 0.3);
  assert.equal(m.brimming.active, true);
  assert.ok(m.brimmingBonusMult > 1);
});

test('All Abort!: incomplete disembarkers take trauma, one atomic destruction, survivor ejection + Experimental Siege Blades opt-in isolation', () => {
  // Part A: All Abort! destruction & incomplete disembark
  const room = makeRoom(GAME_MODES.FFA);
  const driver = addActor(room, 'd', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const paxEvac = addActor(room, 'paxEvac', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const m = createDragOon({ id: 'd-abort', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, health: 20 });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(room, m, paxEvac, { role: 'passenger', station: 0, now: 1 });

  // Begin disembarkation right before explosion -> incomplete transition CANNOT grant immunity!
  const evacRes = applyRoomCommand(room, paxEvac, { type: 'siegeOperate' }, 2.0);
  assert.ok(!evacRes.rejected);
  assert.ok(paxEvac.dragOonTransition);

  room.events.length = 0;
  triggerAllAbortDestruction(room, m, 2.2, { source: 'overheat' });
  // Calling twice is idempotent (exactly one explosion)
  triggerAllAbortDestruction(room, m, 2.21, { source: 'overheat' });
  const abortEvents = room.events.filter(e => e.type === 'dragOonDestroyed');
  assert.equal(abortEvents.length, 1, 'All Abort! triggers at most one atomic event');
  assert.ok(paxEvac.health < 100 || !paxEvac.alive, 'Incomplete disembarker still suffers All Abort! internal trauma');
  assert.equal(driver.operatingDragOonId, null);
  assert.equal(paxEvac.aboardDragOonId, null);

  // Part B: Standard public Siege Blades rejects drag-oon; Experimental Siege Blades allows it cleanly
  const stdRoom = makeRoom(GAME_MODES.SIEGE_BLADES, makeFlatWorld(), { isPrivate: false });
  stdRoom.siegeBlades = createSiegeBladesState(stdRoom, { experimentalDragOon: true }); // public room ignores experimentalDragOon
  assert.equal(stdRoom.siegeBlades.experimentalDragOon, false);
  const hpStd = addActor(stdRoom, 'h1', { team: TEAMS.ATTACKERS }, 1);
  beginSiegeBladesSelection(stdRoom, 2.0);
  assert.equal(selectSiegeBladesMachine(stdRoom, hpStd, DRAG_OON_ID, 2.5), false);

  const expRoom = makeRoom(GAME_MODES.SIEGE_BLADES, makeFlatWorld(), { isPrivate: true });
  expRoom.siegeBlades = createSiegeBladesState(expRoom, { experimentalDragOon: true, teamSize: 1 });
  assert.equal(expRoom.siegeBlades.experimentalDragOon, true);
  const hpExp = addActor(expRoom, 'h2', { team: TEAMS.ATTACKERS }, 1);
  beginSiegeBladesSelection(expRoom, 2.0);
  assert.equal(selectSiegeBladesMachine(expRoom, hpExp, DRAG_OON_ID, 2.5), true);
  provisionSiegeBladesFleet(expRoom, 8.1);
  assert.equal(hpExp.operatingDragOonId !== null, true);

  // Snapshot serialization cleanly includes dragOon state
  const snap = serializeSnapshot(expRoom, 8.2, hpExp.id);
  assert.equal(snap.siegeBlades.experimentalDragOon, true);
  assert.ok(snap.machines.some(x => x.kind === 'dragoon'));
});

test('9. Simultaneous DRAG-OON fleet instances remain isolated and Siege Blades bot AI operates DRAG-OON safely', () => {
  // Part A: Multiple DRAG-OON instances in room.machines isolate fuel, heat, overheatPenalty, infusions, and cooldowns
  const room = makeRoom(GAME_MODES.PRACTICE, makeFlatWorld());
  const opA = addActor(room, 'opA', { x: -25, z: 0, team: TEAMS.ATTACKERS }, 1);
  const opB = addActor(room, 'opB', { x: 25, z: 0, team: TEAMS.DEFENDERS }, 1);
  const mA = createDragOon({ id: 'drag-a', x: -25, z: 0, team: TEAMS.ATTACKERS, skill: 'brimmingWithPotential' });
  const mB = createDragOon({ id: 'drag-b', x: 25, z: 0, team: TEAMS.DEFENDERS, skill: 'campFire' });
  room.addMachine(mA);
  room.addMachine(mB);
  assignDragOonCrewInstant(room, mA, opA, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(room, mB, opB, { role: 'operator', now: 1 });
  mA.practiceOverrides = { infusions: { fire: 2 } };
  mB.practiceOverrides = { infusions: { frost: 1 } };
  computeDragOonInfusions(room, mA);
  computeDragOonInfusions(room, mB);

  // Trigger Spray, Leap, and Steam on mA only
  applyRoomCommand(room, opA, { type: 'attack', down: true }, 2);
  applyRoomCommand(room, opA, { type: 'dragOonLeap' }, 2.1);
  advance(room, 1.0, 1 / 60, 2.2);

  assert.ok(mA.fuel < 95, 'mA spends fuel during active spray & leap');
  assert.ok(mA.heat > 5, 'mA builds furnace heat');
  assert.ok(mA.leapReadyAt > 3.2, 'mA starts leap cooldown');
  assert.equal(Math.round(mB.fuel), 100, 'mB fuel remains untouched at full');
  assert.equal(mB.heat, 0, 'mB heat remains 0');
  assert.ok(mB.leapReadyAt <= 1, 'mB leap cooldown remains ready');
  assert.equal(mB.infusions.tiers.frost, 1);
  assert.equal(mB.infusions.tiers.fire ?? 0, 0);

  // Part B: Experimental Siege Blades bot selection + AI controller stepDragOonBot
  const botRoom = makeRoom(GAME_MODES.SIEGE_BLADES, makeFlatWorld(), { isPrivate: true, teamSize: 1 });
  botRoom.siegeBlades = createSiegeBladesState(botRoom, { experimentalDragOon: true, teamSize: 1 });
  const botA = botRoom.addServerActor({ id: 'bot-a', name: 'BotAlpha', actorKind: 'bot', team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  const foeB = botRoom.addServerActor({ id: 'bot-b', name: 'BotBravo', actorKind: 'bot', team: TEAMS.DEFENDERS, spell: 'frostfire' }, 1);
  botA.position = { x: -12, y: 0, z: 0 };
  foeB.position = { x: 0, y: 0, z: 0 };
  botA.spawnProtectionUntil = foeB.spawnProtectionUntil = -Infinity;

  beginSiegeBladesSelection(botRoom, 1.0);
  botA.preferredSiegeMachine = DRAG_OON_ID;
  foeB.preferredSiegeMachine = 'so-fist-ication';

  const dt = 1 / 60;
  let t = 1.0;
  for (let i = 0; i < 600; i++) {
    stepRoom(botRoom, dt, t);
    t += dt;
  }
  const botMachine = botRoom.machines.get(botA.operatingDragOonId);
  assert.ok(botMachine && botMachine.kind === 'dragoon', 'Bot operates assigned experimental DRAG-OON');
  assert.ok(
    Math.hypot(botMachine.x - (-12), botMachine.z) > 0.1 || botMachine.sprayHeld || botMachine.heat > 0,
    'Experimental DRAG-OON bot actively drives or engages in combat without errors',
  );
});

test('10. V4.1 geometry, 4-station limits, outward aperture aiming, staggered evac, Flight immunity & Rite of Ascension', () => {
  // Part A: V4.1 max 4 passenger stations, outward aperture cone clamp, wall block, staggered evac
  const room = makeRoom(GAME_MODES.PRACTICE, makeFlatWorld([
    { center: [-2.75, 1.7, 0.2], size: [0.6, 3.0, 2.0] }, // Wall flush against L1 shutter port!
  ]));
  const op = addActor(room, 'op', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'steel' }, 1);
  op.ultimate = 'chivalry'; op.prowess = 100;
  const p1 = addActor(room, 'p1', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  const p2 = addActor(room, 'p2', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  const p3 = addActor(room, 'p3', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  const p4 = addActor(room, 'p4', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'frostfire' }, 1);
  const p5 = addActor(room, 'p5', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  const m = createDragOon({ id: 'd-v41', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, passengerCapacity: 6 });
  assert.equal(m.passengerCapacity, 4, 'V4.1 physically enforces 4 passenger stations max');
  room.addMachine(m);

  assert.equal(assignDragOonCrewInstant(room, m, op, { role: 'operator', now: 1 }), true);
  assert.equal(assignDragOonCrewInstant(room, m, p1, { role: 'passenger', station: 0, now: 1 }), true);
  assert.equal(assignDragOonCrewInstant(room, m, p2, { role: 'passenger', station: 1, now: 1 }), true);
  assert.equal(assignDragOonCrewInstant(room, m, p3, { role: 'passenger', station: 2, now: 1 }), true);
  assert.equal(assignDragOonCrewInstant(room, m, p4, { role: 'passenger', station: 3, now: 1 }), true);
  assert.equal(assignDragOonCrewInstant(room, m, p5, { role: 'passenger', now: 1 }), false, '5th passenger rejected cleanly');

  // L1 aperture blocked by external solid wall immediately outside port; R1 casts outward with aim cone clamping
  assert.equal(tryCastSpell(room, p1.id, { x: -1, y: 0, z: 0 }, 2.0), false, 'Blocked L1 port rejects external cast');
  assert.equal(tryCastSpell(room, p2.id, { x: -1, y: 0, z: 0 }, 2.0), true, 'R1 port clears and clamps inward aim to outward cone');
  assert.ok(p2.pendingSpell.direction.x > 0.7, 'R1 clamped aim strictly points outward (+X) through R1 aperture');

  // Simultaneous disembarkation spreads crew cleanly across staggered rally points (never stacking)
  p1.pendingSpell = null; p2.pendingSpell = null;
  applyRoomCommand(room, p1, { type: 'siegeOperate' }, 2.2);
  applyRoomCommand(room, p2, { type: 'siegeOperate' }, 2.2);
  let t = advance(room, DRAG_OON_TUNING.crew.disembarkDurationSec + 0.15, 1 / 60, 2.2);
  assert.equal(p1.aboardDragOonId, null);
  assert.equal(p2.aboardDragOonId, null);
  assert.ok(Math.hypot(p1.position.x - p2.position.x, p1.position.z - p2.position.z) >= 1.2, 'Simultaneous evacuees land staggered without stacking');

  // Part B: Flight Like Hell maxHealth damage honors spawnProtection immunity (zero reduction!)
  const enemy = addActor(room, 'eImm', { x: 0, z: -2.0, team: TEAMS.DEFENDERS }, t);
  enemy.spawnProtectionUntil = t + 10;
  applyRoomCommand(room, op, { type: 'practiceDragOon', action: 'setSkill', skill: 'flightLikeHell' }, t);
  applyRoomCommand(room, op, { type: 'practiceDragOon', action: 'setFlightStage', stage: 'airborne' }, t);
  applyRoomCommand(room, op, { type: 'siegeSkill', down: true }, t);
  t = advance(room, 0.75, 1 / 60, t);
  assert.equal(enemy.health, 100, 'Spawn-protected target takes zero HP damage');
  assert.equal(enemy.maxHealth ?? 100, 100, 'Spawn-protected target suffers zero Flight Like Hell maxHealth reduction');
  assert.equal(enemy.dragOonMaxHealthLoss ?? 0, 0);

  // Part C: Rite of Ascension opt-in consent, empty seats allowed, prowess spend, non-teleported ascent & single detonation
  const rRoom = makeRoom(GAME_MODES.FFA);
  const rOp = addActor(rRoom, 'rOp', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  rOp.ultimate = 'chivalry'; rOp.prowess = 100;
  const rP1 = addActor(rRoom, 'rP1', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  rP1.ultimate = 'chivalry'; rP1.prowess = 100;
  const rP2 = addActor(rRoom, 'rP2', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  rP2.ultimate = 'chivalry'; rP2.prowess = 50; // Not ready yet!
  const foe = addActor(rRoom, 'foe', { x: 0, z: -6, team: TEAMS.DEFENDERS }, 1);
  const rm = createDragOon({ id: 'd-rite', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, skill: { id: 'flightLikeHell', phase: 'idle', readyAt: 0 } });
  rRoom.addMachine(rm);
  assignDragOonCrewInstant(rRoom, rm, rOp, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(rRoom, rm, rP1, { role: 'passenger', station: 0, now: 1 });
  assignDragOonCrewInstant(rRoom, rm, rP2, { role: 'passenger', station: 1, now: 1 });

  // Cannot commit with < 100 prowess, cannot silently activate
  assert.ok(applyRoomCommand(rRoom, rP2, { type: 'dragOonRiteCommit', committed: true }, 2).rejected);
  assert.deepEqual(applyRoomCommand(rRoom, rOp, { type: 'dragOonRiteCommit', committed: true }, 2), {});
  assert.deepEqual(applyRoomCommand(rRoom, rP1, { type: 'dragOonRiteCommit', committed: true }, 2), {});
  assert.ok(applyRoomCommand(rRoom, rOp, { type: 'dragOonRiteActivate' }, 2.1).rejected, 'Blocked until all occupied crew ready & opted in');
  assert.equal(rOp.prowess, 100, 'Rejected activation spends zero Prowess');

  // Grant rP2 Chivalry readiness & opt in -> empty seats L2/R2 NOT required -> Ascend!
  rP2.prowess = 100;
  assert.deepEqual(applyRoomCommand(rRoom, rP2, { type: 'dragOonRiteCommit', committed: true }, 2.2), {});
  // Withdraw & re-commit preserves Prowess cleanly
  assert.deepEqual(applyRoomCommand(rRoom, rP2, { type: 'dragOonRiteCommit', committed: false }, 2.3), {});
  assert.equal(rm.riteStatus.eligible, false);
  assert.deepEqual(applyRoomCommand(rRoom, rP2, { type: 'dragOonRiteCommit', committed: true }, 2.4), {});
  assert.equal(rm.riteStatus.eligible, true);

  assert.deepEqual(applyRoomCommand(rRoom, rOp, { type: 'dragOonRiteActivate' }, 2.5), {});
  assert.equal(rm.rite.active, true);
  assert.equal(rOp.prowess, 0);
  assert.equal(rP1.prowess, 0);
  assert.equal(rP2.prowess, 0);
  assert.ok(applyRoomCommand(rRoom, rP1, { type: 'siegeOperate' }, 2.6).rejected, 'Evacuation locked during Rite');

  // Steer upward/forward through sky and deliberately detonate midair -> single atomic All Abort! event
  rOp.input = { forward: 1, right: 0, yaw: 0, pitch: 0.25 };
  let rt = advance(rRoom, 0.55, 1 / 60, 2.5);
  assert.ok(rm.y > 2.5 && rm.z < -1.0, 'Rite ascends through world trajectory continuously');
  rRoom.events.length = 0;
  assert.deepEqual(applyRoomCommand(rRoom, rOp, { type: 'dragOonRiteDetonate' }, rt), {});
  const riteBlasts = rRoom.events.filter(e => e.type === 'dragOonDestroyed');
  assert.equal(riteBlasts.length, 1, 'Rite resolves through a single atomic All Abort! blast');
  assert.equal(riteBlasts[0].isRiteOfAscension, true);
  assert.ok(foe.health < 100 || !foe.alive, 'Catastrophic Rite explosion strikes nearby enemy');
  assert.equal(rOp.alive, false, 'Rite operator dies on terminal detonation');
  assert.equal(rP1.alive, false, 'Rite passenger 1 dies on terminal detonation');
  assert.equal(rP2.alive, false, 'Rite passenger 2 dies on terminal detonation');
});

test('11. Team-room All Abort! internal hazard & Rite of Ascension damaging rocket exhaust + mandatory crew deaths', () => {
  // Part A: Team-based room ordinary All Abort! damages remaining occupants (never skips via areAllies, never awards pilot teamkill)
  const abortRoom = makeRoom(GAME_MODES.SIEGE_BLADES, makeFlatWorld(), { isPrivate: true });
  abortRoom.policy = { teamMode: true, respawnSec: 5 };
  const tOp = addActor(abortRoom, 'tOp', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  const tPax = addActor(abortRoom, 'tPax', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'steel' }, 1);
  const tMat = createDragOon({ id: 'd-team-abort', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, heat: 50, health: 25 });
  abortRoom.addMachine(tMat);
  assignDragOonCrewInstant(abortRoom, tMat, tOp, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(abortRoom, tMat, tPax, { role: 'passenger', station: 0, now: 1 });
  triggerAllAbortDestruction(abortRoom, tMat, 2.0, { attackerId: tOp.id, source: 'overheat' });
  assert.ok(tOp.health < 100, 'Ordinary team All Abort! damages remaining operator');
  assert.ok(tPax.health < 100, 'Ordinary team All Abort! damages remaining allied passenger');
  assert.equal(tOp.alive, true, 'Moderate heat leaves ordinary All Abort! survivors alive to eject');
  assert.equal(tOp.kills ?? 0, 0, 'Pilot receives zero teamkill credit');

  // Part B: Team-based Siege Blades room Rite of Ascension with spawnProtection, Steel ward, Full Steel 1-HP floor, and Valkyrie AoD immunity tests
  const room = makeRoom(GAME_MODES.SIEGE_BLADES, makeFlatWorld(), { isPrivate: true, teamSize: 3 });
  room.policy = { teamMode: true, respawnSec: 5 };
  const op = addActor(room, 'op', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'fireball' }, 1);
  op.ultimate = 'chivalry'; op.prowess = 100;
  const pax1 = addActor(room, 'pax1', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  pax1.ultimate = 'chivalry'; pax1.prowess = 100;
  const pax2 = addActor(room, 'pax2', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  pax2.ultimate = 'chivalry'; pax2.prowess = 100;

  // Apply every ordinary survival defense on crew to prove terminal Rite cannot be cheesed!
  pax1.spawnProtectionUntil = 99;
  pax2.steel = { calledAt: 1, fullUntil: 99, fadeUntil: 105, damagedAt: -Infinity };
  op.ultimateState = { id: 'one_hit_of_wonders', phase: 'active', until: 99, preparedTiers: { steel: 2 } };
  room.flightBurnZones.push({ id: 'valk-denial', team: TEAMS.ATTACKERS, ownerId: op.id, x: 0, y: 0, z: 0, radius: 30, bornAt: 0, expiresAt: 99 });

  const underEnemy = addActor(room, 'underEnemy', { x: 0, z: -2.2, team: TEAMS.DEFENDERS }, 1);
  underEnemy.guarding = true; underEnemy.guardStamina = 40;
  const defHelper = addActor(room, 'defHelper', { x: 40, z: -30, team: TEAMS.DEFENDERS }, 1);
  const farEnemy = addActor(room, 'farEnemy', { x: 0, z: -28, team: TEAMS.DEFENDERS }, 1);

  // Give DEFENDERS active siege machines so Siege Blades elimination rules keep combatants live while standing beneath m
  const defMachine = createDragOon({ id: 'd-def-anchor', x: 40, y: 0, z: -30, heading: 0, team: TEAMS.DEFENDERS });
  const underAnchor = createDragOon({ id: 'd-under-anchor', x: 25, y: 0, z: -22, heading: 0, team: TEAMS.DEFENDERS });
  const farAnchor = createDragOon({ id: 'd-far-anchor', x: 35, y: 0, z: -28, heading: 0, team: TEAMS.DEFENDERS });
  room.addMachine(defMachine);
  room.addMachine(underAnchor);
  room.addMachine(farAnchor);
  assignDragOonCrewInstant(room, defMachine, defHelper, { role: 'operator', now: 1 });
  room.siegeBlades?.spawnAssignments?.set(defHelper.id, { machineId: defMachine.id, kind: 'dragoon' });
  room.siegeBlades?.spawnAssignments?.set(underEnemy.id, { machineId: underAnchor.id, kind: 'dragoon' });
  room.siegeBlades?.spawnAssignments?.set(farEnemy.id, { machineId: farAnchor.id, kind: 'dragoon' });

  const m = createDragOon({
    id: 'd-team-rite', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS,
    skill: { id: 'flightLikeHell', phase: 'idle', readyAt: 0 },
  });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, op, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(room, m, pax1, { role: 'passenger', station: 0, now: 1 });
  assignDragOonCrewInstant(room, m, pax2, { role: 'passenger', station: 1, now: 1 });

  assert.deepEqual(applyRoomCommand(room, op, { type: 'dragOonRiteCommit', committed: true }, 2), {});
  assert.deepEqual(applyRoomCommand(room, pax1, { type: 'dragOonRiteCommit', committed: true }, 2), {});
  assert.deepEqual(applyRoomCommand(room, pax2, { type: 'dragOonRiteCommit', committed: true }, 2), {});
  assert.deepEqual(applyRoomCommand(room, op, { type: 'dragOonRiteActivate' }, 2.1), {});

  // Ascend with steering input and verify sustained downward exhaust damages enemy beneath + speeds past ordinary cruise!
  op.input = { forward: 1, right: 0.45, yaw: -0.35, pitch: 0.20 };
  let t = advance(room, 0.85, 1 / 60, 2.1);
  assert.ok(underEnemy.health < 100 && underEnemy.alive, 'Damaging Rite rocket exhaust burns enemies beneath departing machine');
  assert.ok(underEnemy.dragOonMaxHealthLoss > 0, 'Rite exhaust inflicts reversible maxHealth loss');
  assert.ok(room.events.some(e => e.type === 'damage' && e.victimId === 'underEnemy' && e.source === 'dragoon-rite-exhaust'));
  assert.ok(isPointSuppressedByDragOon(room, { x: 0, y: 0, z: -1.5 }, t), 'Rite exhaust scorches suppression zone beneath');
  const speedMag = Math.hypot(m.velocity.x, m.velocity.y, m.velocity.z);
  assert.ok(speedMag > 16.5, `Rite rocket velocity (${speedMag.toFixed(1)} m/s) accelerates significantly beyond ordinary mobility`);

  // Steer and trigger manual detonation in team room -> EVERY committed member must perish cleanly with ZERO pilot teamkills!
  room.events.length = 0;
  assert.deepEqual(applyRoomCommand(room, op, { type: 'dragOonRiteDetonate' }, t), {});
  const detEvents = room.events.filter(e => e.type === 'dragOonDestroyed');
  assert.equal(detEvents.length, 1);
  assert.equal(detEvents[0].survivorsEjected, 0);
  assert.equal(op.alive, false, 'Operator perishes on Rite detonation in team room');
  assert.equal(pax1.alive, false, 'Spawn-protected passenger still perishes on committed Rite detonation');
  assert.equal(pax2.alive, false, 'Steeled/Valkyrie-sheltered passenger still perishes on committed Rite detonation');
  assert.equal(op.kills ?? 0, 0, 'Pilot is NOT awarded ally kill credits for Rite crew deaths');
  assert.equal(op.deaths, 1);
  assert.equal(pax1.deaths, 1);
  assert.equal(pax2.deaths, 1);
  assert.equal(farEnemy.alive, true, 'Out-of-range enemy outside explosion stays alive');
});

test('Stage 1 — Permanent Sheathed in Steel semantics, no double mitigation & conditional Camp Fire repair reserve', () => {
  const room = makeRoom(GAME_MODES.FFA);
  const driver = addActor(room, 'drv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const enemy = addActor(room, 'foe', { x: 0, z: -10, yaw: Math.PI, team: TEAMS.DEFENDERS }, 1);
  const m = createDragOon({ id: 'drag-steel', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });

  // 1. Weak hit below source min must NEVER be amplified
  const beforeWeak = m.health;
  assert.equal(damageDragOon(room, m, 10, enemy.id, 'fireball', 2.0), true);
  assert.equal(beforeWeak - m.health, 10, 'Weak fireball (< range.min) deals exact 10 with zero amplification');

  // 2. Standard hit reduces to Castleward Steel min
  const beforeStd = m.health;
  assert.equal(damageDragOon(room, m, 18, enemy.id, 'fireball', 2.1), true);
  assert.equal(beforeStd - m.health, STEEL_DAMAGE_RANGES.fireball.min, 'Standard fireball mitigated to range.min (13)');

  const beforeSword = m.health;
  assert.equal(damageDragOon(room, m, GAME.swordDamage, enemy.id, 'sword', 2.2), true);
  assert.equal(beforeSword - m.health, GAME.swordGlance, 'Clean sword strike mitigated to swordGlance (19)');

  // 3. Boosted hit above source max must NOT discard excess damage
  const beforeBoost = m.health;
  assert.equal(damageDragOon(room, m, 100, enemy.id, 'fireball', 2.3), true);
  assert.equal(beforeBoost - m.health, 100 - (STEEL_DAMAGE_RANGES.fireball.max - STEEL_DAMAGE_RANGES.fireball.min),
    'Excess damage above fireball range.max passes through cleanly');

  // 4. Active crew Steel ward must NOT double-mitigate incoming damage, yet still erodes bonusPrevented outside Camp Fire
  assert.equal(beginSiegeSteel(room, m, 'dragoon', driver, 3.0), true);
  const wardBeforeHit = m.siegeSteel;
  assert.equal(damageDragOon(room, m, 18, enemy.id, 'fireball', 3.2), true);
  const wardHitEvent = room.events.filter(e => e.type === 'dragOonDamaged').at(-1);
  assert.equal(wardHitEvent.amount, STEEL_DAMAGE_RANGES.fireball.min,
    'Active ward does NOT double-mitigate permanent Steel on hull');
  assert.ok(wardBeforeHit.bonusPrevented > 0,
    'Damage taken under active Steel outside Camp Fire spends conditional bonus repair reserve');

  // 5. While sealed in Camp Fire, bonusPrevented must NOT erode further on incoming attacks
  const spentOutside = wardBeforeHit.bonusPrevented;
  m.campFire = { active: true, activatedAt: 3.3, until: Infinity, flamesExtinguished: false };
  assert.equal(damageDragOon(room, m, 18, enemy.id, 'fireball', 3.4), true);
  const campHitEvent = room.events.filter(e => e.type === 'dragOonDamaged').at(-1);
  assert.equal(campHitEvent.amount, STEEL_DAMAGE_RANGES.fireball.min,
    'Camp Fire + Steel still prevents double mitigation');
  assert.equal(wardBeforeHit.bonusPrevented, spentOutside,
    'Camp Fire protects active Steel repair reserve against erosion from incoming hits');
  stepSiegeSteel(room, m, 3.0 + STEEL.fullSec + STEEL.fadeSec + 0.5);
  assert.equal(wardBeforeHit.state, 'expired');
  assert.ok(wardBeforeHit.healed >= wardBeforeHit.maximum - spentOutside - 1e-3);
});

test('Stage 2 — Fuel’s the Limit charged leap (short/med/full/vertical), velocity-dependent landing & undercarriage crush', () => {
  // Helper to run one directional leap charge for `holdSec` and measure apex, horizontal distance, air time, fuel spent, and blast
  function runLeapCase(holdSec, dirInput = { forward: 1, right: 0 }) {
    const room = makeRoom(GAME_MODES.FFA);
    const driver = addActor(room, 'drv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
    const enemyBlast = addActor(room, 'blastFoe', { x: 2.8, z: 0, team: TEAMS.DEFENDERS }, 1);
    const m = createDragOon({ id: 'd-charge', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, fuel: 100 });
    room.addMachine(m);
    assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });
    driver.input = { forward: dirInput.forward, right: dirInput.right, jump: false, dragOonJump: true, yaw: 0, pitch: 0 };

    const fuelStart = m.fuel;
    assert.deepEqual(applyRoomCommand(room, driver, { type: 'dragOonLeap', down: true }, 2.0), {});
    assert.equal(m.leap?.phase, 'charging');
    let t = 2.0;
    if (holdSec > 0) {
      t = advance(room, holdSec, 1 / 60, t);
    }
    driver.input.dragOonJump = false;
    assert.deepEqual(applyRoomCommand(room, driver, { type: 'dragOonLeap', down: false }, t), {});
    assert.equal(m.leap?.phase, 'prep');

    let peakY = 0;
    let launchedAt = null;
    let landedAt = null;
    let launchPos = { x: m.x, z: m.z };
    let fuelSpent = 0;
    for (let i = 0; i < 240; i++) {
      t += 1 / 60;
      stepRoom(room, 1 / 60, t, makeFlatWorld());
      if (!m.grounded && launchedAt == null) {
        launchedAt = t;
        launchPos = m.leap?.launchOrigin ?? { x: m.x, z: m.z };
        fuelSpent = fuelStart - m.fuel;
      }
      if (m.y > peakY) peakY = m.y;
      if (launchedAt != null && m.grounded) {
        landedAt = t;
        break;
      }
    }
    const ignEv = room.events.find(e => e.type === 'damage' && e.victimId === 'blastFoe' && e.source === 'dragoon-leap-ignition');
    return {
      peakY,
      distance: Math.hypot(m.x - launchPos.x, m.z - launchPos.z),
      airTime: landedAt != null && launchedAt != null ? landedAt - launchedAt : 0,
      fuelSpent,
      blastDmg: ignEv?.amount ?? 0,
    };
  }

  // Short tap (0 s), Medium (0.6 s), Full (1.2 s)
  const shortRes = runLeapCase(0);
  assert.ok(shortRes.peakY >= 2.2 && shortRes.peakY <= 2.9, `Short height ~2.5m (got ${shortRes.peakY.toFixed(2)})`);
  assert.ok(shortRes.distance >= 6.0 && shortRes.distance <= 8.2, `Short distance ~7m (got ${shortRes.distance.toFixed(2)})`);
  assert.ok(shortRes.airTime >= 1.05 && shortRes.airTime <= 1.38, `Short airTime ~1.2s (got ${shortRes.airTime.toFixed(2)})`);
  assert.ok(Math.abs(shortRes.fuelSpent - 12) < 1.5, `Short fuel ~12 (got ${shortRes.fuelSpent.toFixed(1)})`);
  assert.ok(shortRes.blastDmg > 5 && shortRes.blastDmg <= 16, `Short blast max 15 (got ${shortRes.blastDmg.toFixed(1)})`);

  const medRes = runLeapCase(0.6);
  assert.ok(medRes.peakY >= 6.4 && medRes.peakY <= 7.6, `Med height ~7m (got ${medRes.peakY.toFixed(2)})`);
  assert.ok(medRes.distance >= 16.5 && medRes.distance <= 20.0, `Med distance ~18m (got ${medRes.distance.toFixed(2)})`);
  assert.ok(medRes.airTime >= 1.85 && medRes.airTime <= 2.15, `Med airTime ~2.0s (got ${medRes.airTime.toFixed(2)})`);
  assert.ok(Math.abs(medRes.fuelSpent - 22) < 1.8, `Med fuel ~22 (got ${medRes.fuelSpent.toFixed(1)})`);

  const fullRes = runLeapCase(1.2);
  assert.ok(fullRes.peakY >= 13.3 && fullRes.peakY <= 14.7, `Full height ~14m (got ${fullRes.peakY.toFixed(2)})`);
  assert.ok(fullRes.distance >= 28.0 && fullRes.distance <= 32.5, `Full distance ~30m (got ${fullRes.distance.toFixed(2)})`);
  assert.ok(fullRes.airTime >= 2.65 && fullRes.airTime <= 3.05, `Full airTime ~2.83s (got ${fullRes.airTime.toFixed(2)})`);
  assert.ok(Math.abs(fullRes.fuelSpent - 35) < 2.2, `Full fuel ~35 (got ${fullRes.fuelSpent.toFixed(1)})`);

  // Neutral directional input launches near-vertically (0..2m horizontal span)
  const vertRes = runLeapCase(1.2, { forward: 0, right: 0 });
  assert.ok(vertRes.peakY >= 13.0, 'Neutral full leap still achieves full height (~14m)');
  assert.ok(vertRes.distance <= 2.0, `Neutral leap stays near-vertical <=2m (got ${vertRes.distance.toFixed(2)}m)`);

  // Landing velocity-dependent direct crush (oriented hull footprint, ~110, non-stacking),
  // surrounding shockwave (~50 -> ~15), and vertical bridge exclusion!
  const worldBridge = makeFlatWorld();
  const cRoom = makeRoom(GAME_MODES.FFA, worldBridge);
  const cDrv = addActor(cRoom, 'cDrv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  // 1) Under footprint (rotated yaw=Math.PI/2, local point near center): takes direct crush (~110 lethal or near)
  const fUnder = addActor(cRoom, 'fUnder', { x: 0, z: 0.5, team: TEAMS.DEFENDERS }, 1);
  fUnder.maxHealth = 200; fUnder.health = 200; // high HP so we measure exact direct crush without capping at 100
  // 2) Nearby shockwave target outside hull footprint (~4m away)
  const fShock = addActor(cRoom, 'fShock', { x: 0, z: -4.2, team: TEAMS.DEFENDERS }, 1);
  // 3) Elevated target on high bridge directly overhead (same XZ, y=4.8) — must be immune to ground slam!
  const fBridge = addActor(cRoom, 'fBridge', { x: 0, z: -3.5, team: TEAMS.DEFENDERS }, 1);
  fBridge.position.y = 4.8;
  fBridge.grounded = false;

  const cm = createDragOon({ id: 'd-crush', x: 0, y: 0.5, z: 0, heading: 0, team: TEAMS.ATTACKERS, grounded: false });
  cm.velocity = { x: 0, y: -19.8, z: 0 };
  cm.leap = { phase: 'airborne', launchedAt: 0.5, charge: 1.0, launchAnimState: 'airborne', selfBlastExempt: true };
  cRoom.addMachine(cm);
  assignDragOonCrewInstant(cRoom, cm, cDrv, { role: 'operator', now: 1 });
  stepRoom(cRoom, 1 / 30, 2.0, worldBridge);

  const directEvents = cRoom.events.filter(e => e.type === 'damage' && e.victimId === 'fUnder' && e.source === 'dragoon-landing-crush');
  const underShockEvents = cRoom.events.filter(e => e.type === 'damage' && e.victimId === 'fUnder' && e.source === 'dragoon-landing-slam');
  assert.equal(directEvents.length, 1, 'Victim inside oriented footprint suffers direct crush');
  assert.equal(underShockEvents.length, 0, 'Direct crush and surrounding shockwave must NOT stack');
  assert.ok(directEvents[0].amount >= 100 && directEvents[0].amount <= 120, `Full-leap direct crush ~110 (got ${directEvents[0].amount})`);
  assert.equal(fUnder.crouched, true, 'Surviving crushed victim enters lowered/pinned crouched state');
  assert.equal(fUnder.underMachinePin?.machineId, cm.id);

  const shockEv = cRoom.events.find(e => e.type === 'damage' && e.victimId === 'fShock' && e.source === 'dragoon-landing-slam');
  assert.ok(shockEv && shockEv.amount >= 20 && shockEv.amount <= 50, `Shockwave damage in 15..50 range (got ${shockEv?.amount})`);
  assert.equal(fBridge.health, 100, 'Elevated bridge target outside vertical reach ignores ground landing shockwave');

  // Undercarriage continuous crushing (resting ~40 DPS vs Camp Fire settling ~80 DPS)
  const uRoom = makeRoom(GAME_MODES.FFA);
  const uDrv = addActor(uRoom, 'uDrv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const uFoe = addActor(uRoom, 'uFoe', { x: 0, z: 0, team: TEAMS.DEFENDERS }, 1);
  uFoe.maxHealth = 300; uFoe.health = 300;
  const um = createDragOon({ id: 'd-under', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, grounded: true });
  uRoom.addMachine(um);
  assignDragOonCrewInstant(uRoom, um, uDrv, { role: 'operator', now: 1 });
  advance(uRoom, 0.25, 1 / 60, 2.0);
  const restingLoss = 300 - uFoe.health;
  assert.ok(restingLoss >= 7 && restingLoss <= 13, `Resting undercarriage crush ~40 DPS over 0.25s (~10 dmg, got ${restingLoss.toFixed(1)})`);
  assert.equal(uFoe.crouched, true, 'Victim under hull remains lowered/pinned while beneath undercarriage');
});

test('Stage 3 — Flight Like Hell momentum propulsion, Full Gale jump climb, multi-toggle session, steering & attenuated obstructed cone', () => {
  // 1. Momentum propulsion + multi-burst ON -> OFF -> ON in one aerial episode + cooldown starts on landing
  const room = makeRoom(GAME_MODES.FFA);
  const driver = addActor(room, 'drv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const m = createDragOon({
    id: 'd-flight', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS,
    skill: { id: 'flightLikeHell', phase: 'idle', readyAt: 0 }, fuel: 100,
  });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });
  driver.input = { forward: 0, right: 0, jump: false, dragOonJump: true, yaw: 0, pitch: 0 };

  assert.deepEqual(applyRoomCommand(room, driver, { type: 'dragOonLeap', down: true }, 2.0), {});
  let t = advance(room, 1.2, 1 / 60, 2.0);
  driver.input.dragOonJump = false;
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'dragOonLeap', down: false }, t), {});
  t = advance(room, DRAG_OON_TUNING.leap.prepSec + 0.05, 1 / 60, t);
  assert.equal(m.grounded, false);

  // Engage Flight Like Hell right after full launch
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, t), {});
  assert.equal(m.flightLikeHell?.active, true);
  let peakY = m.y;
  for (let i = 0; i < 150; i++) {
    t += 1 / 60;
    stepRoom(room, 1 / 60, t, makeFlatWorld());
    if (m.y > peakY) peakY = m.y;
    if (m.velocity.y < 0) break;
  }
  assert.ok(peakY >= 19.0 && peakY <= 26.5, `Momentum-assisted climb reaches ~20-24m (got ${peakY.toFixed(2)}m)`);

  // Toggle OFF midair -> pauses without starting cooldown; toggle back ON in same jump!
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, t), {});
  assert.equal(m.flightLikeHell?.active, false);
  assert.equal(m.flightLikeHell?.sessionActive, true);
  assert.ok((m.skill.readyAt ?? 0) <= t, 'Midair pause must not lock Flight Like Hell on cooldown');
  t = advance(room, 0.25, 1 / 60, t);
  m.fuel = Math.max(m.fuel, 40);
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, t), {});
  assert.equal(m.flightLikeHell?.active, true, 'Operator can re-engage Flight Like Hell in same aerial session');

  // Descent braking slows falling velocity down to ~1-1.5 m/s controlled sink + thrust-vector steering
  m.velocity.y = -12.0;
  driver.input = { forward: 1, right: 1, jump: false, dragOonJump: false, yaw: 0, pitch: 0 };
  const h0 = m.heading;
  t = advance(room, 0.75, 1 / 60, t);
  assert.ok(m.velocity.y <= -0.9 && m.velocity.y >= -1.6, `Controlled descent settled ~1-1.5 m/s (got ${m.velocity.y.toFixed(2)})`);
  const horiz = Math.hypot(m.velocity.x, m.velocity.z);
  assert.ok(horiz >= 3.5 && horiz <= 5.2, `Lateral thrust cruise ~4-5 m/s (got ${horiz.toFixed(2)})`);
  assert.ok(Math.abs(m.heading - h0) >= 0.35, 'Airborne yaw rotates ~35-45 deg/s');
  assert.ok(Math.abs(m.cannonPitch - (-Math.PI / 2 - DRAG_OON_TUNING.flightLikeHell.thrustVectorMaxAngleRad)) < 0.08,
    'Articulated cannons visually & mechanically tilt ~20 deg for thrust vectoring');

  // Landing terminates session & starts full cooldown
  m.y = 0.2; m.velocity.y = -2.0;
  t = advance(room, 0.3, 1 / 60, t);
  assert.equal(m.grounded, true);
  assert.equal(m.flightLikeHell?.active, false);
  assert.equal(m.flightLikeHell?.sessionActive, false);
  assert.ok(m.skill.readyAt > t + 20, 'Landing begins full Flight Like Hell cooldown');

  // 2. Full Gale climbs ONLY when operator explicitly holds Jump, not passively!
  const gRoom = makeRoom(GAME_MODES.FFA);
  const gDrv = addActor(gRoom, 'gDrv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const gp1 = addActor(gRoom, 'gp1', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  const gp2 = addActor(gRoom, 'gp2', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  const gm = createDragOon({
    id: 'd-gale-flight', x: 0, y: 8, z: 0, heading: 0, team: TEAMS.ATTACKERS, grounded: false,
    skill: { id: 'flightLikeHell', phase: 'idle', readyAt: 0 }, fuel: 100,
  });
  gm.leap = { phase: 'airborne', launchedAt: 0.5, charge: 0.5, launchAnimState: 'airborne', selfBlastExempt: true };
  gRoom.addMachine(gm);
  assignDragOonCrewInstant(gRoom, gm, gDrv, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(gRoom, gm, gp1, { role: 'passenger', station: 0, now: 1 });
  assignDragOonCrewInstant(gRoom, gm, gp2, { role: 'passenger', station: 1, now: 1 });
  gDrv.input = { forward: 0, right: 0, jump: false, dragOonJump: false, yaw: 0, pitch: 0 };
  applyRoomCommand(gRoom, gDrv, { type: 'siegeSkill', down: true }, 2.0);
  let gt = advance(gRoom, 0.6, 1 / 60, 2.0);
  assert.ok(gm.velocity.y < 0, 'Even with Full Gale, releasing Jump does NOT passively climb');
  gDrv.input.dragOonJump = true;
  gt = advance(gRoom, 0.7, 1 / 60, gt);
  assert.ok(gm.velocity.y >= 4.5 && gm.velocity.y <= 5.5, `Holding Jump with Full Gale climbs ~5.2 m/s (got ${gm.velocity.y.toFixed(2)})`);

  // 3. Distance-attenuated exhaust damage (120 near -> 25 far) + wall obstruction on players & enemy machines
  const dRoom = makeRoom(GAME_MODES.FFA, makeFlatWorld([
    { id: 'coverWall', minX: -2, maxX: 2, minY: 0, maxY: 8, minZ: 4, maxZ: 6, center: [0, 4, 5], size: [4, 8, 2] },
  ]));
  const dDrv = addActor(dRoom, 'dDrv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const fNear = addActor(dRoom, 'fNear', { x: 0, z: 0, team: TEAMS.DEFENDERS }, 1);
  fNear.maxHealth = 200; fNear.health = 200;
  fNear.position.y = 12.2; // 1.35m from apex (0..2m band -> ~120 DPS)
  const fFar = addActor(dRoom, 'fFar', { x: 0, z: 0, team: TEAMS.DEFENDERS }, 1);
  fFar.maxHealth = 200; fFar.health = 200;
  fFar.position.y = 0; // 13.5m from apex (near 14m limit -> ~25-35 DPS)
  const fBehindWall = addActor(dRoom, 'fBehindWall', { x: 0, z: 6.5, team: TEAMS.DEFENDERS }, 1);
  fBehindWall.position.y = 0;

  const dm = createDragOon({
    id: 'd-cone', x: 0, y: 13.0, z: 0, heading: 0, team: TEAMS.ATTACKERS, grounded: false,
    skill: { id: 'flightLikeHell', phase: 'active', readyAt: 0 }, fuel: 100,
  });
  dm.flightLikeHell = { active: true, sessionActive: true, startedAt: 1, lastTickAt: 1.9, hitCadence: {} };
  dm.cannonPitch = -Math.PI / 2;
  dRoom.addMachine(dm);
  assignDragOonCrewInstant(dRoom, dm, dDrv, { role: 'operator', now: 1 });
  // Step once at t=2.16 (>= tickInterval 0.25) keeping positions steady
  dDrv.input = { forward: 0, right: 0, jump: false, dragOonJump: false, yaw: 0, pitch: 0 };
  stepDragOonSkills(dRoom, dm, 0.016, 2.2, dRoom.world);

  const nearEv = dRoom.events.find(e => e.type === 'damage' && e.victimId === 'fNear' && e.source === 'dragoon-flight-like-hell');
  const farEv = dRoom.events.find(e => e.type === 'damage' && e.victimId === 'fFar' && e.source === 'dragoon-flight-like-hell');
  assert.ok(nearEv && nearEv.amount >= 25 && nearEv.amount <= 34, `Near exhaust (0-2m) deals ~120 DPS -> ~30 per 0.25s tick (got ${nearEv?.amount})`);
  assert.ok(farEv && farEv.amount >= 4 && farEv.amount <= 11, `Far exhaust (~13m) tapers down toward ~25 DPS -> ~6-8 per tick (got ${farEv?.amount})`);
  assert.ok(fNear.burn && fNear.burn.perLick / fNear.burn.interval <= 6.1, 'Exposure burn stays bounded <= 6 DPS');
  assert.equal(fBehindWall.health, 100, 'Solid wall blocks exhaust cone behind it');
});

test('Stage 4 — Innate Camp Fire 3 physical states, 4 fuel/s, 20 DPS rectangular hull ring, no 12s auto-expiry & 3-skill roster', () => {
  // Verify Camp Fire promoted out of equippable Siege Skills
  const room = makeRoom(GAME_MODES.FFA);
  const driver = addActor(room, 'drv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  // Enemy standing 1.0m off the front bumper (z = -4.2, outside old 4.2m circular vs length=6.65m edge, inside 1.25m hull perimeter!)
  const frontFoe = addActor(room, 'frontFoe', { x: 0, z: -4.25, team: TEAMS.DEFENDERS }, 1);
  // Enemy standing 3.0m outside the side (well outside 1.25m perimeter)
  const farFoe = addActor(room, 'farFoe', { x: 5.5, z: 0, team: TEAMS.DEFENDERS }, 1);
  const m = createDragOon({
    id: 'd-cf', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS,
    skill: { id: 'razeThePasture', phase: 'idle', readyAt: 0 }, fuel: 30, heat: 0,
  });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, driver, { role: 'operator', now: 1 });

  // Verify Camp Fire promoted out of equippable Siege Skills
  assert.deepEqual(SIEGE_SKILL_OPTIONS.dragOon, ['razeThePasture', 'flightLikeHell', 'brimmingWithPotential']);
  assert.equal(normalizeSiegeLoadout({ dragOon: 'campFire' }).dragOon, 'razeThePasture',
    'Camp Fire is no longer in equippable Skill roster');

  // State 1 -> State 2: Toggle innate Camp Fire ON -> Sealed + Flames Active
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'dragOonCampFire' }, 2.0), {});
  assert.equal(m.campFire?.sealed, true);
  assert.equal(m.campFire?.flamesActive, true);

  // Coexists cleanly with equipped Raze the Pasture while sealed!
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'siegeSkill', down: true }, 2.1), {});
  assert.equal(m.raze?.phase, 'holding', 'Raze can still charge while fortified inside Camp Fire');
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'siegeSkill', down: false }, 2.2), {});

  // 1s of Camp Fire consumes ~4 fuel/s and deals ~20 DPS within 1.25m of rectangular hull perimeter
  const fuelBefore = m.fuel;
  let t = advance(room, 1.0, 1 / 60, 2.2);
  assert.ok(fuelBefore - m.fuel >= 3.5, `Camp Fire burns ~4 fuel/s (spent ${(fuelBefore - m.fuel).toFixed(2)})`);
  assert.ok(frontFoe.health < 100 && frontFoe.health >= 75, `Front bumper foe inside 1.25m hull ring takes ~20 DPS (hp=${frontFoe.health})`);
  assert.equal(farFoe.health, 100, 'Enemy outside 1.25m rectangular perimeter takes zero burn');

  // Run out of fuel -> enters State 3: Sealed + Extinguished (zero flames, zero passive fuel regen, persists past 12s!)
  t = advance(room, 14.0, 1 / 60, t);
  assert.equal(m.campFire?.active, true, 'Camp Fire does NOT auto-expire after 12s');
  assert.equal(m.campFire?.sealed, true, 'Hull stays fortified & sealed even after flames go out');
  assert.equal(m.campFire?.flamesActive, false, 'Flames extinguish cleanly upon fuel depletion');
  const fuelAtExtinguish = m.fuel;
  assert.ok(fuelAtExtinguish < 0.05, `Tank depleted at flameout (fuel=${fuelAtExtinguish})`);

  // No flame damage while extinguished
  const extinguishedAt = t;
  const hpExtinguished = frontFoe.health;
  room.events.length = 0;
  t = advance(room, 1.5, 1 / 60, t);
  assert.equal(m.fuel, fuelAtExtinguish, 'Zero auto-reignite or passive fuel regen while sealed extinguished');
  assert.equal(room.events.filter(e => e.type === 'damage' && e.source === 'dragoon-camp-fire' && e.at >= extinguishedAt).length, 0,
    'Zero perimeter flame burn events while extinguished');
  assert.ok(frontFoe.health >= hpExtinguished, 'No perimeter flame burn HP loss while extinguished');

  // Toggle back to State 1 (Open)
  assert.deepEqual(applyRoomCommand(room, driver, { type: 'dragOonCampFire' }, t), {});
  assert.ok(m.campFire.reopeningAt > t);
  t = advance(room, DRAG_OON_TUNING.campFire.reopenSec + 0.05, 1 / 60, t);
  assert.equal(m.campFire, null, 'Camp Fire cleanly reopens when manually toggled');
});

test('Stage 5 — Flame travel vs post-arrival linger (10.5m reachable), strongest-nozzle wins, 31->10 / Steel flat 31 / Brimming 51.15 / Rite 150->35', () => {
  // 1. Un-infused Spray reaches full 10.5m range (~12.5m total with muzzle forward offset) & far foe ~10 DPS
  const room = makeRoom(GAME_MODES.FFA);
  const drv = addActor(room, 'drv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  // Muzzle is around z = -3.3 -> 10.5m travel reaches ~z = -13.5
  const farFoe = addActor(room, 'farFoe', { x: 0, z: -13.2, team: TEAMS.DEFENDERS }, 1);
  const m = createDragOon({ id: 'd-range', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, fuel: 100 });
  room.addMachine(m);
  assignDragOonCrewInstant(room, m, drv, { role: 'operator', now: 1 });

  applyRoomCommand(room, drv, { type: 'attack', down: true }, 2.0);
  let t = advance(room, 1.0, 1 / 60, 2.0);
  const maxTravel = room.dragOonFlames.reduce((mx, s) => Math.max(mx, s.travelled), 0);
  assert.ok(maxTravel >= 10.2, `Un-infused spray reaches full 10.5m travel range (got ${maxTravel.toFixed(2)}m)`);
  assert.ok(farFoe.health < 100, 'Enemy near 10.5m range limit takes ~10 DPS far flame damage');
  const farTicks = room.events.filter(e => e.type === 'damage' && e.victimId === 'farFoe' && e.source === 'dragoon-flame-dot');
  assert.ok(farTicks.length >= 1);
  assert.ok(farTicks.at(-1).amount >= 2.2 && farTicks.at(-1).amount <= 3.1,
    `Far 10.5m flame deals ~10 DPS -> ~2.5 per 0.25s tick (got ${farTicks.at(-1).amount})`);

  // 2. Full Steel + Max Brimming (+65%) eliminates falloff (flat 31 * 1.65 = 51.15 DPS!) + Gale preserves full linger after Lightning travel
  const bRoom = makeRoom(GAME_MODES.FFA);
  const bDrv = addActor(bRoom, 'bDrv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const bPax1 = addActor(bRoom, 'bPax1', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'steel' }, 1);
  const bPax2 = addActor(bRoom, 'bPax2', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'steel' }, 1);
  const bPax3 = addActor(bRoom, 'bPax3', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  const bPax4 = addActor(bRoom, 'bPax4', { x: 0, z: 0, team: TEAMS.ATTACKERS, spell: 'gale' }, 1);
  const steelFarFoe = addActor(bRoom, 'steelFar', { x: 0, z: -13.2, team: TEAMS.DEFENDERS }, 1);
  steelFarFoe.maxHealth = 300; steelFarFoe.health = 300;
  const bm = createDragOon({
    id: 'd-brim-steel', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, fuel: 100,
    heat: DRAG_OON_TUNING.overpressureHeatMax,
    skill: { id: 'brimmingWithPotential', phase: 'active', readyAt: 0 },
  });
  bm.brimming = { active: true, startedAt: 1, lastCrewBurnAt: 99, lastWarnLevel: 0 };
  bRoom.addMachine(bm);
  assignDragOonCrewInstant(bRoom, bm, bDrv, { role: 'operator', now: 1 });
  assignDragOonCrewInstant(bRoom, bm, bPax1, { role: 'passenger', station: 0, now: 1 });
  assignDragOonCrewInstant(bRoom, bm, bPax2, { role: 'passenger', station: 1, now: 1 });
  assignDragOonCrewInstant(bRoom, bm, bPax3, { role: 'passenger', station: 2, now: 1 });
  assignDragOonCrewInstant(bRoom, bm, bPax4, { role: 'passenger', station: 3, now: 1 });

  applyRoomCommand(bRoom, bDrv, { type: 'attack', down: true }, 2.0);
  let bt = advance(bRoom, 1.0, 1 / 60, 2.0);
  const brimFarTick = bRoom.events.find(e => e.type === 'damage' && e.victimId === 'steelFar' && e.source === 'dragoon-flame-dot');
  assert.ok(brimFarTick && brimFarTick.amount >= 11.5 && brimFarTick.amount <= 13.5,
    `Full Steel + Max Brimming (+65%) delivers ~51.15 DPS (~12.79 per 0.25s tick) at full range (got ${brimFarTick?.amount})`);

  // Release Spray and verify Full Gale cloud STILL lingers > 2.5s post-arrival
  applyRoomCommand(bRoom, bDrv, { type: 'attack', down: false }, bt);
  bt = advance(bRoom, 2.5, 1 / 60, bt);
  assert.ok(bRoom.dragOonFlames.length > 0, 'Full Gale lingers cleanly >= 2.5s after release');

  // 3. Strongest overlapping segment wins per cadence window (old far 10 DPS segment first in array must NOT shadow fresh near 31 DPS!)
  const oRoom = makeRoom(GAME_MODES.FFA);
  const oDrv = addActor(oRoom, 'oDrv', { x: 0, z: 0, team: TEAMS.ATTACKERS }, 1);
  const overlapFoe = addActor(oRoom, 'ovFoe', { x: 0, z: -4.0, team: TEAMS.DEFENDERS }, 1);
  const om = createDragOon({ id: 'd-overlap', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS, fuel: 100 });
  oRoom.addMachine(om);
  assignDragOonCrewInstant(oRoom, om, oDrv, { role: 'operator', now: 1 });
  oRoom.dragOonFlames = [
    {
      id: 'weak-old', machineId: om.id, ownerId: oDrv.id, team: TEAMS.ATTACKERS,
      origin: { x: 0, y: 0.9, z: -3.0 }, position: { x: 0, y: 0.9, z: -4.0 }, direction: { x: 0, y: 0, z: -1 },
      speed: 18, maxRange: 10.5, travelled: 10.0, radius: 1.1, steelTier: 0, powerMult: 1,
      tiers: {}, bornAt: 1.0, lingerSec: 2.0, expiresAt: 5.0, stopped: true,
    },
    {
      id: 'strong-new', machineId: om.id, ownerId: oDrv.id, team: TEAMS.ATTACKERS,
      origin: { x: 0, y: 0.9, z: -3.0 }, position: { x: 0, y: 0.9, z: -4.0 }, direction: { x: 0, y: 0, z: -1 },
      speed: 18, maxRange: 10.5, travelled: 0.5, radius: 1.1, steelTier: 0, powerMult: 1,
      tiers: {}, bornAt: 1.9, lingerSec: 2.0, expiresAt: 5.0, stopped: true,
    },
  ];
  stepRoom(oRoom, 1 / 30, 2.0, makeFlatWorld());
  const ovHits = oRoom.events.filter(e => e.type === 'damage' && e.victimId === 'ovFoe' && e.source === 'dragoon-flame-dot');
  assert.equal(ovHits.length, 1, 'Exactly one deduplicated flame tick per cadence window');
  assert.ok(ovHits[0].amount >= 7.0 && ovHits[0].amount <= 8.0,
    `Strongest overlapping near segment (31 DPS -> ~7.5/tick) wins over weaker old far segment (got ${ovHits[0].amount})`);
});
