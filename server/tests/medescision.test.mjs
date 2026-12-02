import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { MEDESCISION, medescisionPoint } from '../../shared/sim/medescision.mjs';

// Medescision, the experimental medical carriage (shared/sim/medescision.mjs), in a real Practice room: every
// command goes through the room's own command path, and the room's own step moves it.

const openWorld = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }],
  ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9,
};
const wallWorld = { ...openWorld, solids: [{ id: 'wall', center: [0, 2, -24], size: [30, 4, 1] }] };

function lab(world = openWorld) {
  const room = new Room('MEDLAB', { mode: 'PRACTICE' });
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Rowan' }, 0);
  room.armAutoStart(0);
  room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, world);
  assert.equal(room.state, 'PLAYING');
  a.spawnProtectionUntil = 0;
  a.position = { x: 0, y: 0, z: 0 }; a.yaw = 0;
  const cmd = (action, extra = {}, at = clock.t) => applyRoomCommand(room, a, { type: 'medescision', action, ...extra }, at);
  const clock = { t: 4 };
  const run = (sec, input = {}) => {
    for (const end = clock.t + sec; clock.t < end - 1e-9; clock.t += 0.02) {
      a.input = { forward: 0, right: 0, yaw: 0, pitch: -0.06, jump: false, attack: false, guard: false, ...input };
      stepRoom(room, 0.02, clock.t, world);
    }
  };
  assert.deepEqual(cmd('spawn'), {});
  const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 };
  assert.deepEqual(cmd('mount'), {});
  return { room, a, m, cmd, run, clock, world };
}
const press = (room, a, type, at) => { applyRoomCommand(room, a, { type, down: true }, at); applyRoomCommand(room, a, { type, down: false }, at); };
// (natural regeneration paused on the test's targets, so what is measured is the machine's doing)
const target = (room, m, cmd, affiliation, extra = {}) => { cmd('spawnTarget', { affiliation, ...extra }); const p = [...room.players.values()].filter(q => q.medescisionLab).at(-1); p.coreRegenPausedUntil = Infinity; return p; };

test('only Practice can build it, and its operator sits in the seat and drives it, steering on its front wheels', () => {
  const duel = new Room('DUEL', { mode: 'DUEL' });
  const p = duel.addPlayer({ id: 'p', token: 't', name: 'P' }, 0);
  assert.ok(applyRoomCommand(duel, p, { type: 'medescision', action: 'spawn' }, 0).rejected);
  const { a, m, run } = lab();
  assert.equal(a.operatingMedescisionId, m.id);
  const start = { x: m.x, z: m.z };
  run(3, { forward: 1 });
  assert.ok(m.z < start.z - 15, 'drives forward (−z at heading 0)');
  assert.ok(m.speed <= MEDESCISION.maxSpeed + 1e-9 && m.speed > 9, 'up to its top speed: ' + m.speed.toFixed(2));
  const seat = medescisionPoint(m, MEDESCISION.seat);
  assert.ok(Math.hypot(a.position.x - seat.x, a.position.z - seat.z) < 0.6, 'the operator rides in the seat');
  const h0 = m.heading;
  run(1.5, { forward: 1, right: 1 });
  assert.ok(m.heading < h0 - 0.4, 'steering right turns it right');
});

test('the harpoon wounds the ally it spears, the winch hauls them in, and the cradle treats them to the end of a session', () => {
  const { room, a, m, cmd, run } = lab();
  const ally = target(room, m, cmd, 'ally', { health: 40 });
  ally.position = { x: m.x, y: 0, z: m.z - 12 };
  press(room, a, 'attack', 4);
  run(0.6);
  assert.equal(m.harpoon.state, 'embedded');
  assert.equal(m.harpoon.attach.id, ally.id);
  assert.equal(ally.health, 40 - MEDESCISION.harpoonDamage, 'the harpoon injures the one it rescues');
  assert.ok(ally.leftUnspeared?.machineId === m.id, 'Left Unspeared while the harpoon is in');
  run(3, { attack: true });
  assert.equal(m.patient?.id, ally.id, 'wound in and laid in the cradle');
  assert.equal(ally.leftUnspeared, null, 'the harpoon comes out as they are laid in');
  assert.equal(ally.medescisionPatientOf, m.id);
  const bed = medescisionPoint(m, MEDESCISION.cradle);
  assert.ok(Math.hypot(ally.position.x - bed.x, ally.position.z - bed.z) < 0.2, 'lying in the cradle');
  const before = ally.health;
  run(3);
  assert.ok(ally.health > before + 25, 'treatment restores health over time');
  run(6);
  assert.equal(m.patient, null, 'discharged at the end of the session');
  const ended = room.events.find(e => e.type === 'medescision' && e.kind === 'treatmentEnded');
  assert.equal(ended.reason, 'completed');
  assert.equal(ended.healed, MEDESCISION.sessionHeal, 'one whole session');
  assert.ok(Math.abs(ally.health - (40 - MEDESCISION.harpoonDamage + MEDESCISION.sessionHeal)) < 0.5, 'speared, then treated: ' + ally.health.toFixed(1));
});

test('an enemy is hauled up to the front but not laid in the cradle; letting go leaves them their momentum', () => {
  const { room, a, m, cmd, run } = lab();
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 12 };
  press(room, a, 'attack', 4);
  run(0.6);
  assert.equal(m.harpoon.attach?.id, foe.id);
  run(3, { attack: true });
  assert.equal(m.patient, null, 'enemies are not treated');
  assert.equal(m.harpoon.state, 'embedded');
  assert.ok(m.harpoon.length <= MEDESCISION.minLength + 1e-6, 'held at the shortest line');
  run(1.2, { forward: 1 });
  press(room, a, 'guard', 6);
  assert.equal(foe.leftUnspeared, null);
  assert.ok(Math.hypot(foe.impulse.x, foe.impulse.z) > 1, 'released with the momentum the tether gave them');
});

test('a plain harpoon can be ripped out by Dashing away, at a cost; Don\'t Take It Out!\'s prongs hold', () => {
  const { room, a, m, cmd, run, clock } = lab();
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 10 };
  press(room, a, 'attack', 4); run(0.5);
  const hp = foe.health;
  foe.dashUntil = clock.t + 0.3; foe.velocity = { x: 0, y: 0, z: -9 };
  run(0.04);
  assert.equal(m.harpoon.state === 'embedded', false, 'ripped out');
  assert.equal(foe.health, hp - MEDESCISION.ripOutDamage);
  run(MEDESCISION.severReloadSec + 0.2);
  const foe2 = target(room, m, cmd, 'enemy', { health: 100 });
  foe2.position = { x: m.x + 0.1, y: 0, z: m.z - 10 };
  press(room, a, 'attack', clock.t); run(0.5);
  assert.equal(m.harpoon.attach?.id, foe2.id);
  assert.deepEqual(cmd('skill'), {});
  assert.ok(m.harpoon.entrenched && foe2.leftUnspeared.entrenched);
  foe2.dashUntil = clock.t + 0.3; foe2.velocity = { x: 0, y: 0, z: -9 };
  run(0.04);
  assert.equal(m.harpoon.state, 'embedded', 'the prongs keep it in');
});

test('Don\'t Take It Out!: more line, a target dragged behind the moving carriage takes damage, and it lets go in time', () => {
  const { room, a, m, cmd, run } = lab();
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 8 };
  press(room, a, 'attack', 4); run(0.5);
  const line = m.harpoon.length;
  cmd('skill');
  assert.equal(m.harpoon.length, line + MEDESCISION.entrench.slack);
  const hp = foe.health;
  run(3.5, { forward: -1 }); // reversing hauls the target along the ground
  assert.ok(foe.health < hp, 'dragging hurts: ' + hp + ' → ' + foe.health);
  run(MEDESCISION.entrench.maxSec);
  assert.notEqual(m.harpoon.state, 'embedded', 'an entrenched line does not hold forever');
  assert.ok(room.events.some(e => e.type === 'medescision' && e.kind === 'tetherReleased' && e.reason === 'entrenchExpired'));
});

test('a harpoon in a wall holds the carriage: winding in hauls Medescision to the anchor instead', () => {
  const { room, a, m, run } = lab(wallWorld);
  press(room, a, 'attack', 4);
  run(1.2, { pitch: 0.02 });
  assert.equal(m.harpoon.attach?.kind, 'world');
  const z0 = m.z;
  run(2, { attack: true, pitch: 0.02 });
  assert.ok(m.z < z0 - 8, 'the carriage is drawn toward the wall: ' + z0.toFixed(1) + ' → ' + m.z.toFixed(1));
});

test('a severed tether loses the harpoon: the launcher takes the longer reload', () => {
  const { room, a, m, cmd, run, clock } = lab();
  const foe = target(room, m, cmd, 'enemy');
  foe.position = { x: m.x, y: 0, z: m.z - 10 };
  press(room, a, 'attack', 4); run(0.5);
  assert.deepEqual(cmd('sever'), {});
  assert.equal(foe.leftUnspeared, null);
  run(0.1);
  assert.equal(m.harpoon.state, 'reloading');
  run(MEDESCISION.severReloadSec - 0.5);
  assert.notEqual(m.harpoon.state, 'ready');
  run(0.8);
  assert.equal(m.harpoon.state, 'ready');
  void clock;
});

test('Spearer of Bad News: the wound-up harpoon meets incoming projectiles in its arc, paying Charge, until the Charge runs out', () => {
  const { room, m, cmd, run } = lab();
  cmd('selectSkill', { skill: 'spearerOfBadNews' });
  assert.deepEqual(cmd('skill'), {});
  assert.ok(m.spearer.active);
  cmd('volley', { count: 6, spacing: 0.25 });
  run(3);
  assert.ok(m.spearer.interceptions >= 5, 'intercepted ' + m.spearer.interceptions);
  assert.ok(m.charge < MEDESCISION.spearer.chargeMax - 25, 'each one costs Charge: ' + m.charge.toFixed(1));
  m.charge = 3;
  run(1);
  assert.equal(m.spearer.active, false, 'it winds down when the Charge is spent');
});

test('Spearer of Bad News: held fire thrusts, wounding what is in reach, and a thrust straight ahead shoves the carriage on', () => {
  const { room, m, cmd, run } = lab();
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 4.5 };
  cmd('selectSkill', { skill: 'spearerOfBadNews' }); cmd('skill');
  run(1, { attack: true });
  assert.ok(m.spearer.thrusts >= 5);
  assert.ok(foe.health < 100 - 15, 'repeated thrusts: ' + foe.health);
  assert.ok(m.speed > 0.5, 'shoved forward: ' + m.speed.toFixed(2));
});

test('Infucision: what the cradle drew out of a patient rides the next harpoon; a foe gets the burn (and its burst first), an ally the treatment', () => {
  const { room, a, m, cmd, run } = lab();
  cmd('selectSkill', { skill: 'infucision' });
  const burnt = target(room, m, cmd, 'ally', { health: 40 });
  burnt.position = { x: m.x, y: 0, z: m.z - 6 };
  burnt.burn = { attackerId: null, perLick: 3, licksLeft: 5, interval: 0.5, nextAt: 99, until: 99 };
  press(room, a, 'attack', 4); run(0.4); run(2, { attack: true });
  assert.equal(m.patient?.id, burnt.id);
  assert.equal(burnt.burn, null, 'treatment takes the burn out');
  assert.deepEqual(m.reservoir.map(p => p.kind), ['burn']);
  press(room, a, 'guard', 7); // fling the patient out to make room
  run(1.5);
  burnt.position = { x: m.x + 40, y: 0, z: m.z }; // (out of the line of the next shot)
  assert.deepEqual(cmd('skill'), {});
  assert.deepEqual(m.prepared.properties.map(p => p.kind), ['burn']);
  assert.equal(m.reservoir.length, 0, 'spent from the reservoir, not copied');
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  const bystander = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 10 }; bystander.position = { x: m.x + 1.5, y: 0, z: m.z - 10.5 };
  press(room, a, 'attack', 9); run(0.5);
  assert.equal(m.harpoon.attach?.id, foe.id);
  assert.ok(foe.burn?.licksLeft === 5, 'the foe carries the burn now');
  assert.equal(bystander.health, 100 - MEDESCISION.infucision.burstDamage, 'the burst caught the one beside them');
  const order = room.events.filter(e => e.type === 'medescision' && ['infucisionDelivered', 'harpoonEmbedded'].includes(e.kind)).map(e => e.kind);
  assert.deepEqual(order.slice(-2), ['infucisionDelivered', 'harpoonEmbedded'], 'the payload resolves where it lands, before the wound');
  press(room, a, 'guard', 10); run(1.5);
  m.supply = MEDESCISION.supplyMax;
  assert.deepEqual(cmd('skill'), {});
  const friend = target(room, m, cmd, 'ally', { health: 20 });
  friend.position = { x: m.x, y: 0, z: m.z - 9 };
  press(room, a, 'attack', 12); run(0.5);
  run(MEDESCISION.infucision.deliverSec + 0.2);
  assert.ok(friend.health >= 20 - MEDESCISION.harpoonDamage + MEDESCISION.sessionHeal - 1, 'a whole session, at range: ' + friend.health.toFixed(1));
});

test('the snapshot carries the machine, its harpoon and Left Unspeared', () => {
  const { room, a, m, cmd, run } = lab();
  const foe = target(room, m, cmd, 'enemy');
  foe.position = { x: m.x, y: 0, z: m.z - 10 };
  press(room, a, 'attack', 4); run(0.5);
  const snap = serializeSnapshot(room, 5, 'a');
  assert.equal(snap.medescision.harpoon.state, 'embedded');
  assert.equal(snap.medescision.operatorId, 'a');
  assert.equal(snap.players.find(p => p.id === foe.id).leftUnspeared.machineId, m.id);
  assert.equal(snap.players.find(p => p.id === 'a').operatingMedescisionId, m.id);
});
