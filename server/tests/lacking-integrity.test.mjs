import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { applyDamage, beginAttack, stepRoom, tryDash } from '../../shared/sim/combat.mjs';
import { requestSwordTechnique } from '../../shared/sim/swordTechniqueLive.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { RUST, bladeSnapped, rust, rustedSwing } from '../../shared/src/rust.mjs';
import { createBiByeLlista, damageBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { createSoFistication, damageSoFistication } from '../../shared/sim/soFistication.mjs';
import { createDragOon, damageDragOon } from '../../shared/sim/dragOon.mjs';
import { createFightFlight } from '../../shared/sim/fightFlight.mjs';
import { damageFightFlight } from '../../shared/sim/fightFlightComponents.mjs';
import { createMedescision, damageMedescision, serializeMedescision } from '../../shared/sim/medescision.mjs';
import { callSteel } from '../../shared/src/steel.mjs';
import { beginSiegeSteel } from '../../shared/sim/siegeSteel.mjs';
import { machineGaugeView } from '../../client/ui/machineGaugeView.mjs';

// What lacking integrity does to a knight in the room itself (the rules and their numbers: shared/src/rust.mjs)
const field = { floors: [{ id: 'f', center: [0, -0.1, 0], size: [60, 0.2, 60], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 3, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
function duel() {
  const room = new Room('LACKS', { mode: 'FFA' });
  for (const id of ['a', 'b']) room.addPlayer({ id, token: id, name: id }, 0);
  for (const id of ['a', 'b']) room.setReady(id, true, 0);
  room.tick(3.1);
  const [a, b] = ['a', 'b'].map((id) => room.players.get(id));
  Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, { x: 0, y: 0, z: -1.8 });
  a.yaw = a.input.yaw = 0; a.spawnProtectionUntil = b.spawnProtectionUntil = 0; room.events.length = 0;
  return { room, a, b };
}
const wear = (k, cracks) => { for (let i = 0; i < cracks; i += 1) { rust(k, { part: 'slam' }); } };
const contact = (cracks) => {
  const { room, a } = duel(); wear(a, cracks);
  beginAttack(room, 'a', 10);
  for (let t = 10; t < 11.5; t += 0.005) stepRoom(room, 0.005, t, field);
  const hit = room.events.find((e) => e.type === 'swordHit');
  return { at: hit.at - 10, pace: rustedSwing(a) };
};

test('his sword comes round later the more of him has gone, and still lands', () => {
  const whole = contact(0), worn = contact(4), gone = contact(12);
  assert.ok(Math.abs(whole.at - SWORD_STRIKE_TIMES[0]) < 0.09);
  assert.ok(worn.at > whole.at && gone.at > worn.at);
  assert.ok(Math.abs(worn.at - whole.at * worn.pace) < 0.02, `${worn.at} against ${whole.at * worn.pace}`);
});

test('the chain says how slow it is, only when it is', () => {
  const { room, a } = duel(); beginAttack(room, 'a', 10);
  assert.equal(serializeSnapshot(room, 10).players.find((p) => p.id === 'a').attackPace, undefined);
  const other = duel(); wear(other.a, 4); beginAttack(other.room, 'a', 10);
  assert.ok(serializeSnapshot(other.room, 10).players.find((p) => p.id === 'a').attackPace > 1);
});

test('once his Technique has broken off, there is none', () => {
  const { room, a } = duel(); a.technique = 'rigid_riposte'; wear(a, Math.ceil(RUST.fullCracks * RUST.breaks.technique));
  assert.equal(requestSwordTechnique(room, 'a', true, 10), false);
  const whole = duel(); whole.a.technique = 'rigid_riposte';
  assert.ok(requestSwordTechnique(whole.room, 'a', true, 10));
});

test('felled lacking integrity he goes to dust, by whatever it was; felled whole, only by what takes it', () => {
  const fall = (cracks, source) => {
    const { room, b } = duel(); wear(b, cracks); applyDamage(room, 'a', 'b', 500, source, 10);
    assert.equal(b.alive, false);
    return Boolean(serializeSnapshot(room, 10).players.find((p) => p.id === 'b').deathByRust);
  };
  assert.equal(fall(1, 'sword'), true); assert.equal(fall(0, 'sword'), false); assert.equal(fall(0, 'rupture'), true);
  assert.equal(fall(2, 'fireball'), false, 'fire has a death of its own');
});

test('the room enforces both integrity thresholds on actual action requests', () => {
  for (const [loss, dash, technique] of [[0.329, true, true], [0.33, false, true], [0.659, false, true], [0.66, false, false]]) {
    const { room, a } = duel(), other = duel();
    a.rust = { health: loss * 75 };
    other.a.rust = { worn: loss * 3.5 };
    other.a.technique = 'rigid_riposte';
    assert.equal(tryDash(room, 'a', { x: 1, z: 0 }, 10), dash);
    assert.equal(Boolean(requestSwordTechnique(other.room, 'a', true, 10)), technique);
  }
});

test('once the blade tip snaps off at 0.94, swings cannot reach distant targets but still land close', () => {
  const swingAt = (distance, wornLoss) => {
    const { room, a, b } = duel();
    a.rust = wornLoss ? { worn: wornLoss * 3.5 } : null;
    Object.assign(b.position, { x: 0, y: 0, z: -distance });
    beginAttack(room, 'a', 10);
    for (let t = 10; t < 11.5; t += 0.005) stepRoom(room, 0.005, t, field);
    return room.events.some((e) => e.type === 'swordHit');
  };
  // At 2.55 m (just inside 2.35 m blade + 0.45 m bodyRadius), a whole sword lands and a snapped stub misses
  assert.equal(swingAt(2.55, 0), true);
  assert.equal(swingAt(2.55, 0.94), false);
  // At 1.75 m (well inside 1.70 m snapped blade + 0.45 m bodyRadius), melee still lands cleanly
  assert.equal(swingAt(1.75, 0.94), true);
  assert.equal(bladeSnapped({ rust: { worn: 0.94 * 3.5 } }), true);
});

test('Sunder ground ruptures catch and rust an enemy Bi-Bye-llista and serialize rust state', () => {
  const { room, a } = duel();
  const bb = createBiByeLlista({ id: 'bb-1', x: 0, y: 0, z: -3.2, team: 'blue' });
  const baseMax = bb.maxHealth;
  room.biByeLlista = bb;
  room.ruptures = [{
    id: 'rup-1', ownerId: a.id, origin: { x: 0, y: 0, z: -1 },
    bornAt: 10, reached: 0, caught: [], rusts: true,
    fissures: [{ dir: { x: 0, z: -1 }, length: 8, core: 4 }],
  }];
  stepRoom(room, 0.05, 10.4, field);
  assert.ok(bb.maxHealth < baseMax, `expected ${bb.maxHealth} < ${baseMax}`);
  assert.ok(bb.rust && bb.rust.health > 0);
  const evt = room.events.find((e) => e.type === 'machineRusted' && e.machineId === 'bb-1');
  assert.ok(evt, 'expected machineRusted event');
  const snap = serializeSnapshot(room, 10.4);
  assert.equal(snap.bibyeBallista.baseMaxHealth, baseMax);
  assert.ok(snap.bibyeBallista.rust.health > 0);
});

test('component rust reduces max HP on So-Fistication, Fight & Flight, and Medescision; active Steel turns rust', () => {
  const { room, a, b } = duel();
  const ram = createSoFistication({ id: 'ram-1', x: 4, y: 0, z: 0, team: 'blue' });
  ram.operatorId = b.id;
  b.operatingRamId = ram.id;
  room.soFistication = ram;
  const ramBase = ram.maxHealth;
  const driveBase = ram.components.Drive.maxHealth;
  damageSoFistication(room, ram, 60, a.id, 'sword', 10, { componentId: 'Drive', rust: { part: 'slam', by: a.id } });
  assert.ok(ram.maxHealth < ramBase && ram.components.Drive.maxHealth < driveBase);

  // Active temporary Steel ward turns Sunder's rust
  const rustedMaxBeforeWard = ram.maxHealth;
  assert.equal(beginSiegeSteel(room, ram, 'ram', b, 10), true);
  damageSoFistication(room, ram, 40, a.id, 'sword', 10.05, { componentId: 'hull', rust: { part: 'slam', by: a.id } });
  assert.equal(ram.maxHealth, rustedMaxBeforeWard);

  // Fight & Flight component caps track in componentMaxHealth and surface in machineGaugeView
  const ff = createFightFlight({ id: 'ff-1', x: 8, y: 0, z: 0, team: 'blue' });
  const ffBase = ff.maxHealth;
  damageFightFlight(room, ff, 50, a.id, 'sword', 10, { componentId: 'braceL', rust: { part: 'slam', by: a.id } });
  assert.ok(ff.maxHealth < ffBase);
  assert.ok(ff.componentMaxHealth.braceL < 100);
  const gv = machineGaugeView({ alive: true, operatingFightFlightId: ff.id }, { fightFlight: ff }, 10);
  assert.equal(gv.braces.left.maxHealth, ff.componentMaxHealth.braceL);

  // Medescision launcher, rope, and harpoon rust cleanly and serialize updated caps
  const med = createMedescision({ id: 'med-1', x: -4, y: 0, z: 0, team: 'blue' }, 10);
  med.harpoon.state = 'embedded';
  const medBase = med.maxHealth, launchBase = med.launcherHealth, ropeBase = med.harpoon.ropeHealth, harpBase = med.harpoon.health;
  damageMedescision(room, med, 40, a.id, 'sword', 10, { componentId: 'launcher', rust: { part: 'slam', by: a.id } });
  damageMedescision(room, med, 20, a.id, 'sword', 10, { componentId: 'rope', rust: { part: 'slam', by: a.id } });
  damageMedescision(room, med, 25, a.id, 'sword', 10, { componentId: 'harpoon', rust: { part: 'slam', by: a.id } });
  assert.ok(med.maxHealth < medBase);
  assert.ok(med.launcherMaxHealth < launchBase);
  assert.ok(med.harpoon.ropeMaxHealth < ropeBase);
  assert.ok(med.harpoon.maxHealth < harpBase);
  const mSnap = serializeMedescision(room, 10, med);
  assert.equal(mSnap.baseMaxHealth, medBase);
  assert.equal(mSnap.launcher.max, med.launcherMaxHealth);
  assert.equal(mSnap.harpoon.ropeMax, med.harpoon.ropeMaxHealth);
  assert.equal(mSnap.harpoon.healthMax, med.harpoon.maxHealth);
});

test('DRAG-OON permanent hull armor mitigates damage yet still rusts proportionally without crew Steel ward', () => {
  const { room, a, b } = duel();
  const drg = createDragOon({ id: 'drg-1', x: 0, y: 0, z: 5, team: 'blue' });
  drg.operatorId = b.id;
  b.operatingDragOonId = drg.id;
  room.dragOon = drg;
  const baseMax = drg.maxHealth;
  damageDragOon(room, drg, 80, a.id, 'sword', 10, { componentId: 'hull', rust: { part: 'slam', by: a.id } });
  assert.ok(drg.maxHealth < baseMax, `expected Drag-oon maxHealth ${drg.maxHealth} < ${baseMax}`);
  assert.ok(room.events.some((e) => e.type === 'machineRusted' && e.machineId === 'drg-1'));

  const maxBeforeWard = drg.maxHealth;
  assert.equal(beginSiegeSteel(room, drg, 'dragoon', b, 10), true);
  damageDragOon(room, drg, 80, a.id, 'sword', 10.05, { componentId: 'hull', rust: { part: 'slam', by: a.id } });
  assert.equal(drg.maxHealth, maxBeforeWard, 'active temporary crew Steel ward should turn Sunder rust');
});

test('Bi-Bye-llista damageBiByeLlista rusts hull and component max HP', () => {
  const { room, a } = duel();
  const bb = createBiByeLlista({ id: 'bb-2', x: 0, y: 0, z: -5, team: 'blue' });
  const baseMax = bb.maxHealth;
  const compKey = Object.keys(bb.components)[0];
  const compBase = bb.components[compKey].maxHealth;
  damageBiByeLlista(room, bb, 55, a.id, 'sword', 10, { componentId: compKey, rust: { part: 'slam', by: a.id } });
  assert.ok(bb.maxHealth < baseMax);
  assert.ok(bb.components[compKey].maxHealth < compBase);
});
