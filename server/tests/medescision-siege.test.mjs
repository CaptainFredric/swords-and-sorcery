// Medescision as a prototype machine in a real match: chosen in Siege Blades behind the same gate as DRAG-OON (bots
// and private rooms), spawned and seated, stepped beside the fleet, eliminating its operator when wrecked, cleared at
// the round's reset; several at once; and the Operate key and the Skill key routed to the right carriage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { TEAMS } from '../../shared/src/teams.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { serializeSnapshot, applyRoomCommand } from '../../shared/sim/wire.mjs';
import { createSiegeBladesState, beginSiegeBladesSelection, selectSiegeBladesMachine, provisionSiegeBladesFleet, stepSiegeBlades } from '../../shared/sim/siegeBladesMode.mjs';
import { MEDESCISION_ID, MEDESCISION_DEFAULT_MODEL, createMedescision, mountMedescision, damageMedescision, medescisionsOf, medescisionMuzzle } from '../../shared/sim/medescision.mjs';
import { createSoFistication } from '../../shared/sim/soFistication.mjs';

const flat = () => ({ id: 'flat-test', abyssY: -12, solids: [], floors: [{ center: [0, 0, 0], size: [240, 1, 240], y: 0 }],
  spawnPoints: [{ x: -18, y: 0, z: 0, yaw: -Math.PI / 2, team: TEAMS.ATTACKERS }, { x: 18, y: 0, z: 0, yaw: Math.PI / 2, team: TEAMS.DEFENDERS }] });
function room(mode = GAME_MODES.SIEGE_BLADES, opts = {}) {
  const r = new Room('med-siege', { mode, worldId: 'high-grounds', isPrivate: true, ...opts });
  r.world = flat(); r.state = 'PLAYING';
  return r;
}
function human(r, id, team, at = { x: 0, z: 0 }) {
  const p = r.addPlayer({ id, token: 't-' + id, name: id, team, spell: 'fireball' }, 1);
  p.position = { x: at.x, y: 0, z: at.z }; p.spawnProtectionUntil = -Infinity; p.team = team;
  return p;
}
function run(r, seconds, t, input = null) {
  const dt = 1 / 60;
  for (let i = 0; i < Math.round(seconds / dt); i++) { t += dt; if (input) input(t); stepRoom(r, dt, t, r.world); stepSiegeBlades(r, dt, t); }
  return t;
}
function siegeWith(choices) {
  const r = room();
  r.siegeBlades = createSiegeBladesState(r, { experimentalDragOon: true, teamSize: 1 });
  const players = choices.map(([id, team]) => human(r, id, team));
  beginSiegeBladesSelection(r, 1);
  choices.forEach(([, , machine], i) => assert.equal(selectSiegeBladesMachine(r, players[i], machine, 1.5), true, `${machine} selectable`));
  provisionSiegeBladesFleet(r, 7.1);
  r.siegeBlades.selectionEndsAt = null; r.siegeBlades.roundStartedAt = 7.1; // (as stepSiegeBlades does when it provisions)
  return { r, players };
}

test('Siege Blades: Medescision is a regular machine: chosen in any room, spawned, seated and drawn', () => {
  const pub = room(GAME_MODES.SIEGE_BLADES, { isPrivate: false });
  pub.siegeBlades = createSiegeBladesState(pub, { experimentalDragOon: true });
  const a = human(pub, 'a', TEAMS.ATTACKERS);
  beginSiegeBladesSelection(pub, 1);
  assert.equal(selectSiegeBladesMachine(pub, a, MEDESCISION_ID, 1.5), true, 'a public room offers it');
  assert.equal(selectSiegeBladesMachine(pub, a, 'drag-oon', 1.6), true, 'and DRAG-OON is now regular too');

  const { r, players: [medic, foe] } = siegeWith([['medic', TEAMS.ATTACKERS, MEDESCISION_ID], ['foe', TEAMS.DEFENDERS, 'so-fist-ication']]);
  const m = r.medescisions.get(medic.operatingMedescisionId);
  assert.ok(m, 'a carriage of its own, in the match map');
  assert.equal(m.operatorId, medic.id); assert.equal(m.team, TEAMS.ATTACKERS); assert.equal(m.model, MEDESCISION_DEFAULT_MODEL);
  assert.equal(r.getMachineForPlayer(medic.id), m, 'it counts as its operator\'s machine');
  assert.equal(r.machines.has(m.id), false, 'kept out of the fleet loops');
  assert.ok(foe.operatingRamId, 'the other side has its SO-FIST');
  const snap = serializeSnapshot(r, 7.2, medic.id);
  assert.equal(snap.medescisions.length, 1); assert.equal(snap.medescisions[0].id, m.id); assert.equal(snap.medescisions[0].team, TEAMS.ATTACKERS);
  assert.equal(snap.medescision, null, 'the lab field stays empty in a match');
});

test('Siege Blades: a bot takes a Medescision with the prototypes on, and drives it: harpoons the enemy machine, closes on it along the rope and works its flank with the Spearer', () => {
  const r = room();
  r.siegeBlades = createSiegeBladesState(r, { experimentalDragOon: true, teamSize: 1, botDifficulty: 'knight' });
  const foe = human(r, 'foe', TEAMS.ATTACKERS);
  const bot = r.addServerActor({ id: 'bot', name: 'Bot', actorKind: 'bot', team: TEAMS.DEFENDERS, spell: 'fireball' }, 1);
  beginSiegeBladesSelection(r, 1);
  assert.equal(selectSiegeBladesMachine(r, foe, 'so-fist-ication', 1.5), true);
  bot.preferredSiegeMachine = MEDESCISION_ID;
  provisionSiegeBladesFleet(r, 7.1);
  r.siegeBlades.selectionEndsAt = null; r.siegeBlades.roundStartedAt = 7.1;
  const m = [...r.medescisions.values()][0];
  assert.ok(m && m.operatorId === bot.id, 'the bot is seated on a carriage');
  assert.equal(m.skillId, 'spearerOfBadNews');
  const so = r.getMachineForPlayer(foe.id), hull0 = so.health;
  const seen = new Set();
  let t = 7.2;
  t = run(r, 14, t, () => { foe.input = { forward: 0, right: 0, yaw: foe.yaw ?? 0, pitch: 0 }; for (const e of r.events) if (e.type === 'medescision') seen.add(e.kind); r.events.length = 0; });
  assert.ok(seen.has('harpoonEmbedded'), 'it harpooned something: ' + [...seen]);
  assert.ok(seen.has('spearerStarted'), 'and set the Spearer going: ' + [...seen]);
  assert.ok(so.health < hull0, 'the SO-FIST took barrage damage: ' + so.health.toFixed(0) + ' of ' + hull0);
  assert.ok(m.y > -1, 'and stayed on the field');
});

test('Siege Blades: wrecking the carriage eliminates its operator; the next round clears it and its riders', () => {
  const { r, players: [medic] } = siegeWith([['medic', TEAMS.ATTACKERS, MEDESCISION_ID], ['foe', TEAMS.DEFENDERS, 'bi-bye-llista']]);
  const m = r.getMachineForPlayer(medic.id);
  let t = run(r, 0.5, 8);
  assert.equal(r.siegeBlades.eliminated.has(medic.id), false);
  damageMedescision(r, m, 5000, 'foe', 'test', t);
  assert.equal(m.mode, 'DESTROYED');
  t = run(r, 0.1, t);
  assert.equal(r.siegeBlades.eliminated.get(medic.id)?.reason, 'machine_destroyed');
  r.resetFleet(t);
  assert.equal(r.medescisions.size, 0);
  assert.equal(medic.operatingMedescisionId, null);
});

test('Siege Blades: two carriages at once each keep their own state; one harpoons the other\'s hull and hauls on it', () => {
  const { r, players: [a, b] } = siegeWith([['a', TEAMS.ATTACKERS, MEDESCISION_ID], ['b', TEAMS.DEFENDERS, MEDESCISION_ID]]);
  assert.equal(r.medescisions.size, 2);
  const ma = r.getMachineForPlayer(a.id), mb = r.getMachineForPlayer(b.id);
  assert.notEqual(ma, mb);
  // put them 12 m apart, B broadside to A's front, and aim A at B's hull
  Object.assign(ma, { x: 0, z: 0, heading: 0 }); Object.assign(mb, { x: 0, z: -12, heading: Math.PI / 2 });
  const aimAt = () => { const mz = medescisionMuzzle(ma); a.input = { forward: 0, right: 0, yaw: Math.atan2(-(mb.x - mz.x), -(mb.z - mz.z)), pitch: Math.atan2(mb.y + 0.9 - mz.y, Math.hypot(mb.x - mz.x, mb.z - mz.z)), attack: false, guard: false }; };
  let t = run(r, 0.8, 8, aimAt);
  applyRoomCommand(r, a, { type: 'attack', down: true }, t);
  t = run(r, 0.8, t, aimAt);
  assert.equal(ma.harpoon.state, 'embedded', `A's harpoon held (${ma.harpoon.state})`);
  assert.deepEqual([ma.harpoon.attach.kind, ma.harpoon.attach.id, ma.harpoon.attach.machineKind], ['machine', mb.id, 'medescision']);
  assert.equal(mb.harpoon.state, 'ready', 'B\'s own harpoon untouched');
  // winding in on it: the line shortens (B, a 5-mass body on the ground, creeps; A is hauled to it)
  const before = ma.harpoon.rope.length;
  t = run(r, 0.6, t, () => { aimAt(); a.input.attack = true; });
  assert.ok(ma.harpoon.rope.length < before - 1, `wound in (${before.toFixed(1)} → ${ma.harpoon.rope.length.toFixed(1)} m)`);
});

test('the Skill key and the Operate key reach the right carriage; both Siege Blades and Practice allow dismount & remount', () => {
  const { r, players: [medic] } = siegeWith([['medic', TEAMS.ATTACKERS, MEDESCISION_ID], ['foe', TEAMS.DEFENDERS, 'so-fist-ication']]);
  const m = r.getMachineForPlayer(medic.id);
  m.skillId = 'spearerOfBadNews';
  const res = applyRoomCommand(r, medic, { type: 'siegeSkill' }, 8);
  assert.equal(m.spearer.active, true, `U starts Spearer of Bad News (${JSON.stringify(res)})`);
  applyRoomCommand(r, medic, { type: 'siegeOperate' }, 8.1);
  assert.equal(medic.operatingMedescisionId, null, 'Siege Blades allows dismounting Medescision like the other machines');
  assert.equal(m.operatorId, null);
  applyRoomCommand(r, medic, { type: 'siegeOperate' }, 8.2);
  assert.equal(medic.operatingMedescisionId, m.id, 'and standing beside an allied carriage remounts it');

  const p = room(GAME_MODES.PRACTICE);
  const op = human(p, 'op', null), friend = human(p, 'friend', null, { x: 3, z: 0 });
  const lab = createMedescision({ x: 0, z: 0, heading: 0 });
  p.medescision = lab;
  op.position = { x: 0, y: 0, z: 0 };
  assert.equal(mountMedescision(p, lab, op, 1), true);
  op.medescisionCrew = friend.medescisionCrew = true;
  friend.health = 40;
  friend.position = { x: lab.x + 1.4, y: 0, z: lab.z }; // beside the cradle
  applyRoomCommand(p, friend, { type: 'siegeOperate' }, 2);
  assert.equal(lab.patient?.id, friend.id, 'T beside the bed boards it');
  applyRoomCommand(p, op, { type: 'siegeOperate' }, 2.1);
  assert.equal(op.operatingMedescisionId, null, 'in Practice T leaves the seat');
});

test('Practice: the machine list builds Medescision nearby without auto-mounting, and Operate mounts it cleanly even near an enemy carriage', () => {
  const p = room(GAME_MODES.PRACTICE);
  const me = human(p, 'me', null);
  me.yaw = 0;
  const res = applyRoomCommand(p, me, { type: 'practiceSiege', action: 'build', machine: 'medescision' }, 1);
  assert.ok(!res?.rejected, res?.rejected);
  assert.ok(p.medescision);
  assert.equal(me.operatingMedescisionId ?? null, null, 'Practice build spawns Medescision nearby rather than auto-seating the player');
  assert.equal(medescisionsOf(p).length, 1);

  // Even if an occupied enemy carriage is closer, Operate mounts our unoccupied Practice carriage within reach
  const foeCarriage = createMedescision({ id: 'hostile-med', x: me.position.x + 1.5, z: me.position.z - 1.5 });
  const foe = p.addServerActor({ id: 'mal', name: 'Dr. Mal', actorKind: 'bot' }, 1);
  foe.position = { x: foeCarriage.x, y: 0, z: foeCarriage.z };
  p.medescisions.set(foeCarriage.id, foeCarriage);
  assert.equal(mountMedescision(p, foeCarriage, foe, 1), true);
  me.position = { x: p.medescision.x, y: 0, z: p.medescision.z - 2 };
  applyRoomCommand(p, me, { type: 'siegeOperate' }, 1.5);
  assert.equal(me.operatingMedescisionId, p.medescision.id, 'Operate mounts the empty Practice Medescision');

  applyRoomCommand(p, me, { type: 'practiceSiege', action: 'dismantle', machine: 'medescision' }, 2);
  assert.equal(p.medescision, null);
  assert.equal(me.operatingMedescisionId, null);
});

test('a carriage harpoon meets a seated machine operator\'s machine, never plucks them out of it', () => {
  const p = room(GAME_MODES.PRACTICE);
  const op = human(p, 'op', null), driver = human(p, 'driver', null, { x: 0, z: -12 });
  const lab = createMedescision({ x: 0, z: 0, heading: 0 }); p.medescision = lab;
  assert.equal(mountMedescision(p, lab, op, 1), true);
  const ram = createSoFistication({ id: 'ram-1', x: 0, y: 0, z: -12, heading: Math.PI / 2 });
  p.addMachine(ram); ram.operatorId = driver.id; driver.operatingRamId = ram.id;
  const aim = () => { const mz = medescisionMuzzle(lab); op.input = { forward: 0, right: 0, yaw: Math.atan2(-(ram.x - mz.x), -(ram.z - mz.z)), pitch: -0.02, attack: false, guard: false }; };
  let t = 1;
  const dt = 1 / 60;
  for (let i = 0; i < 50; i++) { t += dt; aim(); stepRoom(p, dt, t, p.world); }
  applyRoomCommand(p, op, { type: 'attack', down: true }, t);
  for (let i = 0; i < 60; i++) { t += dt; aim(); stepRoom(p, dt, t, p.world); }
  assert.equal(driver.leftUnspeared ?? null, null, 'the driver is not speared');
  assert.equal(driver.operatingRamId, ram.id, 'still at the controls');
  if (lab.harpoon.attach) assert.equal(lab.harpoon.attach.kind, 'machine');
});

test('wound in on a machine, the carriage stops against its hull instead of passing into it', () => {
  // (before its wall pass met machines, five seconds of winding in left the carriage 1.8 m from a broadside ram's
  // centre, inside it; now it stops nose to flank, about 3.5 m, and stays there)
  const p = room(GAME_MODES.PRACTICE);
  const op = human(p, 'op', null);
  const lab = createMedescision({ x: 0, z: 0, heading: 0 }); p.medescision = lab;
  assert.equal(mountMedescision(p, lab, op, 1), true);
  const ram = createSoFistication({ id: 'ram-1', x: 0, y: 0, z: -13, heading: Math.PI / 2 }); p.addMachine(ram);
  const aim = (attack) => { const mz = medescisionMuzzle(lab); op.input = { forward: 0, right: 0, yaw: Math.atan2(-(ram.x - mz.x), -(ram.z - mz.z)), pitch: -0.02, attack, guard: false }; };
  let t = 1; const dt = 1 / 60;
  for (let i = 0; i < 50; i++) { t += dt; aim(false); stepRoom(p, dt, t, p.world); }
  applyRoomCommand(p, op, { type: 'attack', down: true }, t);
  for (let i = 0; i < 40; i++) { t += dt; aim(false); stepRoom(p, dt, t, p.world); }
  assert.equal(lab.harpoon.state, 'embedded', `the harpoon held the ram (${lab.harpoon.state})`);
  let closest = Infinity;
  for (let i = 0; i < 300; i++) { t += dt; aim(true); stepRoom(p, dt, t, p.world); closest = Math.min(closest, Math.hypot(lab.x - ram.x, lab.z - ram.z)); }
  assert.ok(Math.hypot(lab.x - ram.x, lab.z - ram.z) < 5, 'it was hauled all the way');
  assert.ok(closest > 3.1, `it stopped at the hull (closest ${closest.toFixed(2)} m between centres)`);
});

test('Practice: Dr. Mal Practice summons on a carriage of his own, harpoons the player, and leaves cleanly', async () => {
  const { stepPracticeActors } = await import('../../shared/sim/practice.mjs');
  const r = new Room('MALP', { mode: GAME_MODES.PRACTICE, worldId: 'castleward' });
  const a = r.addPlayer({ id: 'a', token: 't', name: 'Human' }, 0);
  r.armAutoStart(0); r.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(r, 0.05, t, r.world);
  let t = 4;
  assert.deepEqual(applyRoomCommand(r, a, { type: 'practiceSiegeOpponent', action: 'spawn', machine: MEDESCISION_ID, difficulty: 'skilled', skill: 'auto' }, t), {});
  const mal = [...r.players.values()].find(p => p.practiceSiegeOperator?.machine === MEDESCISION_ID);
  assert.equal(mal?.name, 'Dr. Mal Practice');
  const m = [...r.medescisions.values()][0];
  assert.equal(m.operatorId, mal.id); assert.equal(m.model, MEDESCISION_DEFAULT_MODEL); assert.equal(r.medescision ?? null, null, 'the player\'s own lab carriage is untouched');
  assert.ok(applyRoomCommand(r, a, { type: 'practiceSiegeOpponent', action: 'spawn', machine: MEDESCISION_ID, difficulty: 'skilled' }, t).rejected, 'one at a time');
  const struck = [];
  for (let i = 0; i < 480; i++) {
    // (the human stands still to be harpooned, and is kept standing: a skilled Dr. Mal on the quicker-turning carriage
    // of December 2026 can finish a target that never moves well inside these twelve seconds)
    t += 0.025; a.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; a.health = Math.max(a.health, 100);
    stepPracticeActors(r, t, r.world); stepRoom(r, 0.025, t, r.world);
    for (const e of r.events.splice(0)) if (e.type === 'medescision' && e.kind === 'harpoonEmbedded') struck.push(e.targetId);
  }
  assert.ok(struck.includes(a.id), 'he harpooned the player: ' + struck);
  assert.ok(m.y > -1 && m.mode !== 'DESTROYED', 'and kept his carriage on the field');
  assert.deepEqual(applyRoomCommand(r, a, { type: 'practiceSiegeOpponent', action: 'reset', machine: MEDESCISION_ID, difficulty: 'learner', skill: 'infucision' }, t), {});
  const again = [...r.medescisions.values()];
  assert.equal(again.length, 1); assert.equal(again[0].skillId, 'infucision');
  assert.deepEqual(applyRoomCommand(r, a, { type: 'practiceSiegeOpponent', action: 'remove', machine: MEDESCISION_ID }, t), {});
  assert.equal(r.medescisions.size, 0);
  assert.ok(![...r.players.values()].some(p => p.practiceSiegeOperator), 'gone');
});

test('the harpoon goes where the crosshair is: a siegeTarget from the camera ray turns the launcher onto it from its pivot, drop allowed for', async () => {
  const { medescisionPredictShot } = await import('../../shared/sim/medescision.mjs');
  const r = room(GAME_MODES.PRACTICE);
  const op = human(r, 'op', null);
  const m = createMedescision({ x: 0, z: 0, heading: 0, model: 'v2.2' }); r.medescision = m; mountMedescision(r, m, op, 1);
  for (const goal of [{ x: 7, y: 0, z: -15 }, { x: -9, y: 0, z: -19 }, { x: 0, y: 0, z: -8 }]) {
    // (the camera's own look is elsewhere: the target is what decides)
    run(r, 1.2, 1, () => { op.input = { forward: 0, right: 0, yaw: 0.3, pitch: 0.2, siegeTarget: goal }; });
    const shot = medescisionPredictShot(m, r.world, []);
    assert.ok(Math.hypot(shot.point.x - goal.x, shot.point.z - goal.z) < 0.6, `lands on ${JSON.stringify(goal)}: ${shot.point.x.toFixed(2)}, ${shot.point.z.toFixed(2)}`);
  }
});

test('a machine\'s blow that reaches the seated operator meets the carriage frame: the hull takes most of it, the knight the jolt; a blade still reaches them', async () => {
  const { applyDamage } = await import('../../shared/sim/combat.mjs');
  const { r, players: [op, foe] } = siegeWith([['op', TEAMS.ATTACKERS, MEDESCISION_ID], ['foe', TEAMS.DEFENDERS, 'so-fist-ication']]);
  const m = [...r.medescisions.values()][0];
  op.spawnProtectionUntil = -Infinity;
  const hull0 = m.health;
  applyDamage(r, foe.id, op.id, 90, 'so-fist-piston', 20);
  assert.ok(op.health > 80, 'the knight took the jolt: ' + op.health.toFixed(1));
  assert.ok(hull0 - m.health > 60, 'the hull took the blow: ' + (hull0 - m.health).toFixed(1));
  // on foot, the same enemy's blade is not stopped by the frame
  r.dismountPlayerFromMachines?.(foe, 20, false);
  const before = op.health;
  applyDamage(r, foe.id, op.id, 20, 'sword', 20.1);
  assert.ok(before - op.health > 15, 'a blade reaches them: ' + (before - op.health).toFixed(1));
});

test('a SO-FIST driven into a parked carriage stops against its hull instead of passing into it', async () => {
  const { createSoFistication: makeRam, soFistEntry, mountSoFistication, stepSoFistication } = await import('../../shared/sim/soFistication.mjs');
  const { soFistSolids, machineryOverlap } = await import('../../shared/sim/soFistGeometry.mjs');
  const { medescisionHitVolumes } = await import('../../shared/sim/medescision.mjs');
  const r = room(GAME_MODES.PRACTICE);
  const op = r.addPlayer({ id: 'driver', token: 'd', name: 'driver' }, 0);
  const so = r.soFistication = makeRam({ x: 0, y: 0, z: 0, heading: 0 });
  op.position = soFistEntry(so, r.world); op.spawnProtectionUntil = 0;
  assert.equal(mountSoFistication(r, so, op, 0), true);
  const m = createMedescision({ id: 'parked', x: 0, z: -14, heading: Math.PI / 2, model: 'v2.2' }); r.medescisions.set(m.id, m);
  let into = 0, t = 0;
  for (let i = 0; i < 240; i++) {
    t += 1 / 30; op.input = { forward: 1, right: 0, sprint: false };
    stepSoFistication(r, so, 1 / 30, t, r.world);
    if (soFistSolids(so).some(a => medescisionHitVolumes(m).some(b => machineryOverlap(a, b)))) into++;
  }
  assert.ok(so.z < -6, 'it drove up to the carriage: ' + so.z.toFixed(1));
  assert.equal(into, 0, 'and never into it');
});

test("the lab's target buttons put targets on open ground the launcher can see: not behind a wall", () => {
  const wall = { id: 'stall', center: [0, 1.5, -8], size: [5, 3, 1] };
  const r = room(GAME_MODES.PRACTICE); r.world = { ...r.world, solids: [wall] };
  const op = human(r, 'op', null);
  const m = createMedescision({ x: 0, z: 0, heading: 0, model: 'v2.2' }); r.medescision = m; mountMedescision(r, m, op, 1);
  for (let i = 0; i < 3; i++) {
    const res = applyRoomCommand(r, op, { type: 'medescision', action: 'spawnTarget', affiliation: 'ally' }, 2);
    assert.ok(!res.rejected, JSON.stringify(res));
  }
  const muzzle = medescisionMuzzle(m);
  for (const p of [...r.players.values()].filter(p => p.medescisionLab)) {
    const d = { x: p.position.x - muzzle.x, z: p.position.z - muzzle.z };
    // (the wall spans x −2.5..2.5 at z −7.5..−8.5: the straight line to the target must pass beside it)
    const t = (-8 - muzzle.z) / d.z, xAt = muzzle.x + d.x * t;
    assert.ok(t > 1 || t < 0 || Math.abs(xAt) > 2.5, `${p.id} at ${p.position.x.toFixed(1)}, ${p.position.z.toFixed(1)} is in sight`);
  }
});

test('Medescision harpoon damages enemy siege machines, and Spearer of Bad News hits & flashes So-Fist-ication Fist', () => {
  const { r, players: [medic, foe] } = siegeWith([['medic', TEAMS.ATTACKERS, MEDESCISION_ID], ['foe', TEAMS.DEFENDERS, 'so-fist-ication']]);
  const m = r.getMachineForPlayer(medic.id);
  const ram = r.getMachineForPlayer(foe.id);
  Object.assign(m, { x: 0, y: 0, z: 0, heading: 0 });
  Object.assign(ram, { x: 0, y: 0, z: -10, heading: Math.PI }); // facing Medescision so Fist sticks out toward z = -4.2
  const aimRam = () => {
    const mz = medescisionMuzzle(m);
    medic.input = { forward: 0, right: 0, yaw: Math.atan2(-(ram.x - mz.x), -(ram.z - mz.z)), pitch: 0, attack: false, guard: false };
  };
  let t = run(r, 0.5, 8, aimRam);
  const fist0 = ram.components.Fist.health;
  const hull0 = ram.health;
  applyRoomCommand(r, medic, { type: 'attack', down: true }, t);
  t = run(r, 0.5, t, aimRam);
  assert.ok(ram.components.Fist.health < fist0 || ram.health < hull0, 'harpoon impact deals damage to an opposing siege machine');

  // Switch cleanly to Spearer of Bad News at close range facing the Fist
  if (m.harpoon.state === 'embedded') {
    applyRoomCommand(r, medic, { type: 'guard', down: true }, t);
    t = run(r, 0.9, t, aimRam);
  } else {
    t = run(r, 1.5, t, aimRam);
  }
  Object.assign(m, { x: 0, z: -0.5, heading: 0 });
  Object.assign(ram, { x: 0, z: -5.2, heading: Math.PI });
  m.skillId = 'spearerOfBadNews';
  m.harpoon.state = 'ready';
  m.harpoon.reloadUntil = 0;
  r.events.length = 0;
  applyRoomCommand(r, medic, { type: 'siegeSkill' }, t);
  assert.equal(m.spearer.active, true);
  const fistBefore = ram.components.Fist.health;
  t = run(r, 0.8, t, () => {
    aimRam();
    medic.input.attack = true;
  });
  assert.ok(ram.components.Fist.health < fistBefore, `Spearer damaged So-Fist-ication Fist (${fistBefore} -> ${ram.components.Fist.health})`);
  const fistHit = r.events.find((e) => e.type === 'soFistDamaged' && e.componentId === 'Fist' && e.source === 'medescision-thrust');
  assert.ok(fistHit, 'emits soFistDamaged targeting Fist');
  assert.equal(fistHit.steel, 1, 'armored Fist carries Steel strength 1 for silver hit feedback');
  assert.ok(fistHit.point, 'includes impact point for hit VFX');
});

test('Frost Ballista Bolt deals normal single-bolt damage to Medescision instead of double-hitting operator and carriage', async () => {
  const { fireBiByeMobile, BI_BYE_LLISTA_CONFIG } = await import('../../shared/sim/biByeLlista.mjs');
  const { r, players: [gunner, medic] } = siegeWith([
    ['gunner', TEAMS.ATTACKERS, 'bi-bye-llista'],
    ['medic', TEAMS.DEFENDERS, MEDESCISION_ID],
  ]);
  const bl = r.getMachineForPlayer(gunner.id);
  const med = r.medescisions.get(medic.operatingMedescisionId);
  assert.ok(bl && med);
  bl.x = 0; bl.y = 0; bl.z = 0; bl.heading = 0; bl.baseYaw = 0; bl.yaw = 0; bl.pitch = -0.09; bl.upperYaw = 0; bl.upperPitch = -0.09; bl.mainYaw = 0; bl.mainPitch = -0.09; bl.terrainInitialized = false;
  med.x = 0; med.y = 0; med.z = -12; med.heading = 0;
  let t = run(r, 0.2, 7.5, () => {
    gunner.input = { forward: 0, right: 0, yaw: 0, pitch: -0.09 };
    medic.input = { forward: 0, right: 0, yaw: 0, pitch: 0 };
  });
  const med0 = med.health;
  const op0 = medic.health;
  assert.equal(fireBiByeMobile(r, bl, t), true);
  t = run(r, 1.2, t, () => {
    gunner.input = { forward: 0, right: 0, yaw: 0, pitch: -0.09 };
    medic.input = { forward: 0, right: 0, yaw: 0, pitch: 0 };
  });
  const medLost = med0 - med.health;
  const opLost = op0 - medic.health;
  assert.ok(medLost > 0 && medLost <= BI_BYE_LLISTA_CONFIG.shotI.directDamage,
    `Medescision hull took ${medLost} (must be <= directDamage ${BI_BYE_LLISTA_CONFIG.shotI.directDamage}, never double-dipped)`);
  assert.equal(opLost, 0, 'operator inside carriage does not take duplicate Frost bolt damage');
});
