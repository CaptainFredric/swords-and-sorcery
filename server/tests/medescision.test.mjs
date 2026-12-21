import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { MEDESCISION, MEDESCISION_MODELS, medescisionPoint, medescisionAimAt, medescisionMuzzle, createMedescision } from '../../shared/sim/medescision.mjs';
import { burstOf } from '../../shared/sim/medescisionInfusions.mjs';

// Medescision, the experimental medical carriage (shared/sim/medescision.mjs), in a real Practice room: every
// command goes through the room's own command path, and the room's own step moves it.

const openWorld = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }],
  ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9,
};
const wallWorld = { ...openWorld, solids: [{ id: 'wall', center: [0, 2, -24], size: [30, 4, 1] }] };

function lab(world = openWorld) {
  const room = new Room('MEDLAB', { mode: 'PRACTICE' });room.realSiegeLimits=true;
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
  const seat = medescisionPoint(m, MEDESCISION_MODELS['v2.1'].seat);
  assert.ok(Math.hypot(a.position.x - seat.x, a.position.z - seat.z) < 0.6, 'the operator rides in the seat');
  const h0 = m.heading;
  run(1.5, { forward: 1, right: 1 });
  assert.ok(m.heading < h0 - 0.4, 'steering right turns it right');
});

test('the harpoon wounds the ally it spears, the winch hauls them in, and the bed treats them to full (30 HP/s)', () => {
  const { room, a, m, cmd, run } = lab();
  const ally = target(room, m, cmd, 'ally', { health: 40 });
  ally.position = { x: m.x, y: 0, z: m.z - 12 };
  press(room, a, 'attack', 4);
  run(0.6);
  assert.equal(m.harpoon.state, 'embedded');
  assert.equal(m.harpoon.attach.id, ally.id);
  assert.equal(ally.health, 40 - MEDESCISION.harpoonDamage, 'the harpoon injures the one it rescues');
  assert.ok(ally.leftUnspeared?.machineId === m.id, 'Left Unspeared while the harpoon is in');
  for (let i = 0; i < 40 && !m.patient; i++) run(0.1, { attack: true });
  assert.equal(m.patient?.id, ally.id, 'wound in and laid in the cradle');
  assert.equal(ally.leftUnspeared, null, 'the harpoon comes out as they are laid in');
  assert.equal(ally.medescisionPatientOf, m.id);
  const bed = medescisionPoint(m, MEDESCISION_MODELS['v2.1'].cradle);
  assert.ok(Math.hypot(ally.position.x - bed.x, ally.position.z - bed.z) < 0.2, 'lying in the cradle');
  const before = ally.health;
  run(0.5);
  assert.ok(Math.abs(ally.health - before - 15) < 2, 'about 30 HP a second: ' + before.toFixed(0) + ' → ' + ally.health.toFixed(0));
  run(3);
  assert.equal(m.patient, null, 'discharged once full');
  const ended = room.events.find(e => e.type === 'medescision' && e.kind === 'treatmentEnded');
  assert.equal(ended.reason, 'completed');
  assert.ok(Math.abs(ally.health - 100) < 0.5, 'treated to full: ' + ally.health.toFixed(1));
});

test('an ordinary harpoon winds an enemy in by itself, and lets them go up close; let go sooner, they keep their momentum', () => {
  const { room, a, m, cmd, run, clock } = lab();
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 14 };
  press(room, a, 'attack', clock.t);
  run(0.6);
  assert.equal(m.harpoon.attach?.id, foe.id);
  const from = m.harpoon.rope.length;
  run(0.4); // (nothing held)
  assert.ok(m.harpoon.rope.length < from - 2, 'winding: ' + from.toFixed(1) + ' to ' + m.harpoon.rope.length.toFixed(1));
  press(room, a, 'guard', clock.t);
  assert.equal(foe.leftUnspeared, null);
  assert.ok(Math.hypot(foe.impulse.x, foe.impulse.z) > 1, 'released with the momentum the rope gave them');
  run(2);
  foe.position = { x: m.x, y: 0, z: m.z - 12 }; foe.impulse = { x: 0, z: 0 };
  press(room, a, 'attack', clock.t);
  run(4);
  assert.equal(m.patient, null, 'enemies are not treated');
  assert.equal(foe.leftUnspeared, null, 'and not held at the bumper');
  assert.equal(m.harpoon.state, 'ready', 'home again by itself');
  assert.ok(room.events.some((e) => e.kind === 'tetherReleased' && e.reason === 'retrieved'));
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
  foe.position = { x: m.x + 30, y: 0, z: m.z }; // (out of the way of the next shot)
  run(MEDESCISION.reload.severed + 0.2);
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
  const line = m.harpoon.rope.length;
  cmd('skill');
  assert.equal(m.harpoon.rope.length, line + MEDESCISION.entrench.slack);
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
  run(MEDESCISION.reload.severed - 0.5);
  assert.notEqual(m.harpoon.state, 'ready');
  run(0.8);
  assert.equal(m.harpoon.state, 'ready');
  void clock;
});

test('Spearer of Bad News: tapped, the harpoon meets incoming projectiles, paying Charge, until the Charge runs out', () => {
  const { room, m, cmd, run } = lab();
  cmd('selectSkill', { skill: 'spearerOfBadNews' });
  assert.deepEqual(cmd('skill'), {});
  assert.ok(m.spearer.active);
  cmd('volley', { count: 6, spacing: 0.25 });
  run(3);
  assert.ok(m.spearer.interceptions >= 5, 'intercepted ' + m.spearer.interceptions);
  assert.ok(m.charge < MEDESCISION.spearer.chargeMax - 25, 'each one costs Charge: ' + m.charge.toFixed(1));
  m.charge = 1;
  run(1);
  assert.equal(m.spearer.active, false, 'it winds down when the Charge is spent');
  void room;
});

test('Spearer of Bad News: held fire thrusts, wounding what is in reach, without propelling the carriage forward', () => {
  const { room, m, cmd, run } = lab();
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 4.5 };
  const z0 = foe.position.z;
  cmd('selectSkill', { skill: 'spearerOfBadNews' }); cmd('skill');
  run(1, { attack: true });
  assert.ok(m.spearer.thrusts >= 5);
  assert.ok(foe.health < 100 - 9, 'repeated thrusts (1.5–3.5 each, by where on the stroke: measured in the physics tests): ' + foe.health);
  // each that lands drives them back along it (felt, and seen), and shakes their balance
  assert.ok(foe.position.z < z0 - 0.15, 'driven back: ' + (z0 - foe.position.z).toFixed(2) + ' m');
  assert.ok(foe.stagger?.level > 5, 'shaken: ' + foe.stagger?.level);
  assert.ok(Math.abs(m.speed) < 0.05, 'held thrusting does not propel the carriage forward: ' + m.speed.toFixed(2));
});

test('Infucision: a harpoon winding home still carries its loads, and a load made meanwhile joins them, at their price', () => {
  const { room, a, m, cmd, run, clock } = lab();
  cmd('selectSkill', { skill: 'infucision' });
  m.infusions = ['fire', 'frost'];
  const I = MEDESCISION.infucision;
  for (let i = 0; i < 2; i++) { m.infusionReadyAt = 0; assert.deepEqual(cmd('skill'), {}); }
  // a miss: the harpoon flies its range and winds home with both aboard
  m.aim.pitch = 0.6; press(room, a, 'attack', clock.t);
  for (let i = 0; i < 200 && m.harpoon.state !== 'retracting'; i++) run(0.02);
  assert.equal(m.harpoon.state, 'retracting');
  m.infusionReadyAt = 0; m.supply = 200;
  assert.deepEqual(cmd('skill'), {});
  assert.equal(m.supply, 200 - 2 * I.supplyCost, 'a second Fire, the first still on its way home: twice the Supply');
  for (let i = 0; i < 200 && m.harpoon.state === 'retracting'; i++) run(0.02);
  assert.deepEqual(m.prepared?.loads, ['fire', 'frost', 'fire'], 'home with all three');
});

test('Infucision: all five ride one harpoon; repeats cost more each time, so Supply runs out rather than a count', () => {
  const { m, cmd, run } = lab();
  cmd('selectSkill', { skill: 'infucision' });
  m.infusions = ['fire', 'frost', 'gale', 'steel', 'spark'];
  const I = MEDESCISION.infucision, supply = m.supply;
  for (let i = 0; i < 5; i++) { assert.deepEqual(cmd('skill'), {}); run(I.cooldownSec + 0.05); }
  assert.deepEqual(m.prepared.loads, ['fire', 'frost', 'gale', 'steel', 'spark']);
  assert.ok(supply - m.supply > 5 * I.supplyCost - 5 * I.cooldownSec * MEDESCISION.bed.supplyRegen - 1, 'five loads paid for');
  // one element over and over: 25, 50, 75, 100 … outruns what the tank refills between loads
  const b = lab(); b.cmd('selectSkill', { skill: 'infucision' }); b.m.infusions = ['spark'];
  let n = 0; while (n < 20 && !b.cmd('skill').rejected) { n += 1; b.run(I.cooldownSec + 0.05); }
  assert.ok(n >= 3 && n <= 4, 'loads of one element before the Supply is gone: ' + n);
});

test('Infucision: each press loads the next infusion chosen in the Armory, one every few seconds, for Supply; they all ride the next strike', () => {
  const { room, a, m, cmd, run, clock } = lab();
  cmd('selectSkill', { skill: 'infucision' });
  m.infusions = ['fire', 'frost'];
  const I = MEDESCISION.infucision, supply = m.supply;
  assert.deepEqual(cmd('skill'), {});
  assert.deepEqual(m.prepared.loads, ['fire']);
  assert.match(cmd('skill').rejected ?? '', /still drawing/, 'one every few seconds');
  run(I.cooldownSec + 0.05);
  assert.deepEqual(cmd('skill'), {});
  assert.deepEqual(m.prepared.loads, ['fire', 'frost'], 'the next in the Armory order');
  run(I.cooldownSec + 0.05);
  assert.deepEqual(cmd('skill'), {});
  assert.deepEqual(m.prepared.loads, ['fire', 'frost', 'fire'], 'round again');
  { const before = m.supply; m.prepared.loads.pop(); m.nextInfusion -= 1; m.infusionReadyAt = 0; cmd('skill'); assert.equal(before - m.supply, 2 * I.supplyCost, 'twice the Supply for a second Fire'); }
  // the strike: the burst first, then the harm (two Fires: the burn lasts longer, no harder)
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  const bystander = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 10 }; bystander.position = { x: m.x + 1.5, y: 0, z: m.z - 10.5 };
  press(room, a, 'attack', clock.t); run(0.5);
  assert.equal(m.harpoon.attach?.id, foe.id);
  assert.ok(foe.burn?.licksLeft >= 6, 'a longer burn: ' + foe.burn?.licksLeft);
  assert.ok(foe.chill && foe.chill.until > clock.t, 'chilled');
  assert.equal(bystander.health, 100 - burstOf(2).damage, 'the burst caught the one beside them (two Fires: a bigger, harder burst)');
  const order = room.events.filter(e => e.type === 'medescision' && ['infucisionDelivered', 'harpoonEmbedded'].includes(e.kind)).map(e => e.kind);
  assert.deepEqual(order.slice(-2), ['infucisionDelivered', 'harpoonEmbedded'], 'the payload resolves where it lands, before the wound');
  assert.equal(m.prepared, null, 'spent on the strike');
  // an ally: the treatment, and with Fire aboard it lands faster
  press(room, a, 'guard', clock.t); run(1.5);
  for (const p of [foe, bystander]) p.position = { x: m.x + 30, y: 0, z: m.z }; // (out of the way)
  m.supply = MEDESCISION.bed.supplyMax; m.infusionReadyAt = 0; m.nextInfusion = 0;
  assert.deepEqual(cmd('skill'), {});
  const friend = target(room, m, cmd, 'ally', { health: 20 });
  friend.position = { x: m.x, y: 0, z: m.z - 9 };
  friend.chill = { slow: 0.4, startedAt: clock.t, until: clock.t + 9 };
  press(room, a, 'attack', clock.t); run(0.5);
  assert.equal(friend.chill, null, 'Fire clears a Chill');
  run(I.fireDeliverSec + 0.2);
  assert.ok(friend.health >= 20 - MEDESCISION.harpoonDamage + I.treatment - 1, 'a whole treatment, at range, in ' + I.fireDeliverSec + ' s: ' + friend.health.toFixed(1));
});

// --- Infucision: Fire goes off where it lands; what the world gives the hook -----------------------------------------
const loaded = (m, loads) => { m.prepared = { treatment: 70, loads: [...loads], tethered: true }; };
const aimAt = (m, point) => { const aim = medescisionAimAt(m, point); return { yaw: aim.yaw, pitch: aim.pitch }; };
const medEvents = (room, kind) => room.events.filter(e => e.type === 'medescision' && e.kind === kind);

test('Infucision: Fire that lands beside an enemy goes off there (burst and Burn); with no enemy near it stays aboard', () => {
  {
    const { room, a, m, cmd, run, clock } = lab();
    cmd('selectSkill', { skill: 'infucision' }); loaded(m, ['fire', 'frost']);
    const foe = target(room, m, cmd, 'enemy', { health: 100 });
    foe.position = { x: m.x + 1.5, y: 0, z: m.z - 9 };
    const aim = aimAt(m, { x: m.x, y: 0, z: m.z - 9 });
    run(0.2, aim); press(room, a, 'attack', clock.t); run(0.6, aim);
    const [burst] = medEvents(room, 'infucisionBurst');
    assert.ok(burst && burst.on === 'ground' && burst.struck.includes(foe.id), 'it went off on the ground beside them: ' + JSON.stringify(burst));
    assert.equal(foe.health, 100 - burstOf(1).damage);
    assert.ok(foe.burn?.licksLeft > 0, 'and they caught fire');
    assert.deepEqual(m.harpoon.payload?.loads, ['frost'], 'the Fire is spent; the Frost rides on');
  }
  {
    const { room, a, m, cmd, run, clock } = lab();
    cmd('selectSkill', { skill: 'infucision' }); loaded(m, ['fire']);
    const foe = target(room, m, cmd, 'enemy', { health: 100 });
    foe.position = { x: m.x + 12, y: 0, z: m.z - 9 };
    const aim = aimAt(m, { x: m.x, y: 0, z: m.z - 9 });
    run(0.2, aim); press(room, a, 'attack', clock.t); run(0.6, aim);
    assert.equal(medEvents(room, 'infucisionBurst').length, 0, 'nobody near: no burst');
    assert.equal(foe.health, 100);
    assert.deepEqual(m.harpoon.payload?.loads, ['fire'], 'kept aboard for a better moment');
  }
  // a bigger burst for more Fire: further and harder
  assert.ok(burstOf(3).radius > burstOf(1).radius + 1 && burstOf(3).damage > 2 * burstOf(1).damage - 1);
});

test('Infucision: Fire goes off on an enemy siege machine (harpoon and burst both); on its own side\'s it does not', () => {
  for (const [id, enemy] of [['hostile-medescision-test', true], ['friendly-carriage', false]]) {
    const { room, a, m, cmd, run, clock } = lab();
    cmd('selectSkill', { skill: 'infucision' }); loaded(m, ['fire']);
    const other = createMedescision({ id, x: m.x, y: 0, z: m.z - 12, heading: 0 }, clock.t);
    room.medescisions ??= new Map(); room.medescisions.set(other.id, other);
    const before = other.health, aim = aimAt(m, { x: other.x, y: 1.2, z: other.z });
    run(0.2, aim); press(room, a, 'attack', clock.t); run(0.6, aim);
    assert.equal(m.harpoon.attach?.kind, 'machine', 'hooked the other carriage');
    const burst = medEvents(room, 'infucisionBurst');
    if (enemy) {
      assert.ok(burst.length === 1 && burst[0].on === 'machine');
      assert.equal(before - other.health, MEDESCISION.harpoonDamage + burstOf(1).damage, 'the harpoon and the burst');
      assert.equal(m.harpoon.payload, null, 'spent');
    } else {
      assert.equal(burst.length, 0, 'not on one with nobody hostile in it');
      assert.deepEqual(m.harpoon.payload?.loads, ['fire']);
    }
  }
});

test('Infucision: a Fireball caught on the harpoon\'s head in flight is taken aboard (and gone), and goes off where the harpoon lands', () => {
  const { room, a, m, cmd, run, clock } = lab();
  cmd('selectSkill', { skill: 'infucision' });
  const caster = target(room, m, cmd, 'enemy', { health: 100 }), foe = target(room, m, cmd, 'enemy', { health: 100 });
  caster.position = { x: m.x + 30, y: 0, z: m.z - 30 };
  foe.position = { x: m.x, y: 0, z: m.z - 14 };
  const mz = medescisionMuzzle(m), aim = aimAt(m, { x: foe.position.x, y: 1, z: foe.position.z });
  run(0.2, aim);
  // a Fireball hanging in the harpoon's path (as if just arriving there)
  const from = medescisionMuzzle(m), d = { x: foe.position.x - from.x, y: 1 - from.y, z: foe.position.z - from.z }, l = Math.hypot(d.x, d.y, d.z);
  room.projectiles.set('fb-test', { id: 'fb-test', ownerId: caster.id, spell: 'fireball', position: { x: from.x + d.x / l * 5, y: from.y + d.y / l * 5, z: from.z + d.z / l * 5 }, velocity: { x: 0, y: 0, z: 0 }, bornAt: clock.t });
  press(room, a, 'attack', clock.t); run(0.6, aim);
  assert.ok(!room.projectiles.has('fb-test'), 'the Fireball is gone');
  assert.ok(medEvents(room, 'spellCaught').some(e => e.projectileId === 'fb-test'));
  assert.ok(medEvents(room, 'infucisionGained').some(e => e.infusion === 'fire' && e.how === 'caught'));
  assert.equal(m.harpoon.attach?.id, foe.id, 'and the harpoon flew on into them');
  assert.ok(foe.burn?.licksLeft > 0 && foe.health <= 100 - burstOf(1).damage, 'with the Fire it caught');
  void mz;
});

test('Infucision: a hook flown through a gust as it blows takes Gale; an enemy wound in while chilled hands it Frost; another Skill gains nothing', () => {
  {
    const { room, a, m, cmd, run, clock } = lab();
    cmd('selectSkill', { skill: 'infucision' });
    const caster = target(room, m, cmd, 'enemy', { health: 100 });
    // casting a Gale across the harpoon's path, from the side
    caster.position = { x: m.x + 5, y: 0, z: m.z - 6 }; caster.yaw = Math.PI / 2; caster.pitch = 0;
    caster.gust = { ultimate: false, mode: 'cone', spell: 'gale', bornAt: clock.t, until: clock.t + 5, caught: [] };
    const aim = aimAt(m, { x: m.x, y: 1, z: m.z - 20 });
    run(0.2, aim); press(room, a, 'attack', clock.t); run(0.3, aim);
    assert.ok(medEvents(room, 'infucisionGained').some(e => e.infusion === 'gale' && e.how === 'area'), 'Gale from the gust');
  }
  {
    const { room, a, m, cmd, run, clock } = lab();
    cmd('selectSkill', { skill: 'infucision' });
    const foe = target(room, m, cmd, 'enemy', { health: 100 });
    foe.position = { x: m.x, y: 0, z: m.z - 7 };
    const aim = aimAt(m, { x: foe.position.x, y: 1, z: foe.position.z });
    run(0.2, aim);
    press(room, a, 'attack', clock.t); run(0.3, { ...aim, attack: true });
    assert.equal(m.harpoon.attach?.id, foe.id);
    foe.chill = { slow: 0.3, until: clock.t + 30, appliedAt: clock.t };
    run(4, { ...aim, attack: true });
    assert.ok(medEvents(room, 'infucisionGained').some(e => e.infusion === 'frost' && e.how === 'dragged'), 'wound all the way in: ' + JSON.stringify(medEvents(room, 'infucisionGained')));
    run(3, aim);
    assert.deepEqual(m.prepared?.loads, ['frost'], 'and home, it waits in the breech');
  }
  {
    const { room, a, m, cmd, run, clock } = lab();
    cmd('selectSkill', { skill: 'spearerOfBadNews' });
    const caster = target(room, m, cmd, 'enemy', { health: 100 });
    caster.position = { x: m.x + 5, y: 0, z: m.z - 6 }; caster.yaw = Math.PI / 2; caster.pitch = 0;
    caster.gust = { ultimate: false, mode: 'cone', spell: 'gale', bornAt: clock.t, until: clock.t + 5, caught: [] };
    const aim = aimAt(m, { x: m.x, y: 1, z: m.z - 20 });
    run(0.2, aim); press(room, a, 'attack', clock.t); run(0.3, aim);
    assert.equal(medEvents(room, 'infucisionGained').length, 0, 'not Infucision: the hook takes nothing');
  }
});

test('the cradle still takes a Burn out of its patient, but it no longer rides the harpoon', () => {
  const { room, a, m, cmd, run } = lab();
  cmd('selectSkill', { skill: 'infucision' });
  const burnt = target(room, m, cmd, 'ally', { health: 40 });
  burnt.position = { x: m.x, y: 0, z: m.z - 6 };
  burnt.burn = { attackerId: null, perLick: 3, licksLeft: 5, interval: 0.5, nextAt: 99, until: 99 };
  press(room, a, 'attack', 4); run(0.4); run(2, { attack: true });
  assert.equal(m.patient?.id, burnt.id);
  assert.equal(burnt.burn, null, 'treatment takes the burn out');
  assert.equal(m.prepared, null);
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

// --- the patient's say, and the hull -------------------------------------------------------------------------------

// A real input command, as a client sends it (wire.mjs 'input'), for a player or a lab target driven by hand.
const send = (room, who, at, fields = {}) => applyRoomCommand(room, who, { type: 'input', seq: (who.lastInputSeq ?? 0) + 1, forward: 0, right: 0, yaw: who.yaw ?? 0, pitch: 0, jump: false, ...fields }, at);
const step = (env, sec, each = () => {}) => {
  const { room, a, clock, world } = env;
  for (const end = clock.t + sec; clock.t < end - 1e-9; clock.t += 0.02) {
    a.input = { forward: 0, right: 0, yaw: 0, pitch: -0.06, jump: false, attack: false, guard: false, ...(env.op ?? {}) };
    each(clock.t);
    stepRoom(room, 0.02, clock.t, world);
  }
};

test('Jump leaves the cradle only after a moment in it, and for a while the carriage cannot take that patient back', () => {
  const env = lab(); const { room, a, m, cmd } = env;
  cmd('selectPace', { pace: 'current' }); // (a slow bed, so the session is still running when they leave)
  const ally = target(room, m, cmd, 'ally', { health: 40, motion: 'manual' });
  ally.position = { x: m.x, y: 0, z: m.z - 10 };
  press(room, a, 'attack', env.clock.t);
  env.op = { attack: true };
  step(env, 3, (t) => send(room, ally, t));
  assert.equal(m.patient?.id, ally.id);
  const since = m.patient.since;
  env.op = {};
  // a Jump in the first 0.4 s does not throw them out (a held Space as they land is not a decision)
  step(env, 0.2, (t) => send(room, ally, t, { jump: t - since < MEDESCISION.patientExitSec - 0.05 }));
  assert.equal(m.patient?.id, ally.id, 'still in the cradle inside the first moment');
  step(env, 0.5, (t) => send(room, ally, t, { jump: true }));
  assert.equal(m.patient, null, 'Jump after the first moment leaves the cradle');
  assert.equal(ally.medescisionPatientOf, null);
  const ended = room.events.filter(e => e.kind === 'treatmentEnded').at(-1);
  assert.equal(ended.reason, 'selfDismissed'); assert.equal(ended.early, true);
  // the operator fires straight back at them: the harpoon passes them by while they are protected
  step(env, 1, (t) => send(room, ally, t));
  const fired = env.clock.t;
  m.aim.yaw = Math.atan2(-(ally.position.x - m.x), -(ally.position.z - m.z)) - m.heading;
  press(room, a, 'attack', fired);
  step(env, 0.5, (t) => send(room, ally, t));
  assert.notEqual(m.harpoon.attach?.id, ally.id, 'no allied attachment while protected');
  assert.ok(room.players.get(ally.id).medescisionDeclinedUntil > fired);
});

test('a speared ally can decline the rescue with a fresh Jump, even entrenched; the wound stays, the line goes', () => {
  const env = lab(); const { room, a, m, cmd } = env;
  const ally = target(room, m, cmd, 'ally', { health: 60, motion: 'manual' });
  ally.position = { x: m.x, y: 0, z: m.z - 12 };
  // Space already held as the harpoon strikes is not a decision
  press(room, a, 'attack', env.clock.t);
  step(env, 0.6, (t) => send(room, ally, t, { jump: true }));
  assert.equal(m.harpoon.state, 'embedded', 'a Jump held through the strike does not decline');
  assert.equal(ally.health, 60 - MEDESCISION.harpoonDamage);
  assert.equal(ally.leftUnspeared?.ally, true, 'Left Unspeared knows it is an ally\'s line');
  cmd('skill'); // Don't Take It Out!
  assert.equal(m.harpoon.entrenched, true);
  step(env, 0.1, (t) => send(room, ally, t));
  step(env, 0.1, (t) => send(room, ally, t, { jump: true }));
  assert.notEqual(m.harpoon.state, 'embedded', 'a fresh Jump declines, entrenched or not');
  assert.equal(ally.leftUnspeared, null);
  assert.equal(ally.health, 60 - MEDESCISION.harpoonDamage, 'declining keeps the wound and costs nothing more');
  const declined = room.events.find(e => e.kind === 'rescueDeclined');
  assert.ok(declined && declined.entrenched === true && declined.targetId === ally.id);
  // Spearer of Bad News thrusts pass them by while they are protected
  step(env, 1);
  cmd('selectSkill', { skill: 'spearerOfBadNews' }); cmd('resupply');
  ally.position = { x: m.x, y: 0, z: m.z - 3 };
  m.aim.yaw = 0; m.aim.pitch = -0.1;
  cmd('skill');
  const before = ally.health;
  env.op = { attack: true };
  step(env, 0.5, (t) => send(room, ally, t));
  assert.equal(ally.health, before, 'no allied harm while protected');
});

test('an enemy cannot decline: Jump does nothing to their harpoon; the established counterplay (Dash) still works', () => {
  const env = lab(); const { room, a, m, cmd } = env;
  const foe = target(room, m, cmd, 'enemy', { health: 100, motion: 'manual' });
  foe.position = { x: m.x, y: 0, z: m.z - 12 };
  press(room, a, 'attack', env.clock.t);
  step(env, 0.6, (t) => send(room, foe, t));
  assert.equal(m.harpoon.attach?.id, foe.id);
  step(env, 0.1, (t) => send(room, foe, t, { jump: true }));
  assert.equal(m.harpoon.attach?.id, foe.id, 'a foe\'s Jump does not let them off');
  assert.equal(room.events.some(e => e.kind === 'rescueDeclined'), false);
});

test('the hull: an enemy blade or spell on the carriage only damages it (no pause, no winch slip); its crew cannot hurt it; at nothing it throws both riders out', async () => {
  const { damageFleetMachine, raycastFleet, getFleetHitVolumes } = await import('../../shared/sim/fleetGeometry.mjs');
  const env = lab(); const { room, a, m, cmd } = env;
  cmd('selectPace', { pace: 'current' }); // (the slow bed: the patient is still being treated when the sword lands)
  const ally = target(room, m, cmd, 'ally', { health: 30 });
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x + 6, y: 0, z: m.z };
  ally.position = { x: m.x, y: 0, z: m.z - 9 };
  press(room, a, 'attack', env.clock.t);
  env.op = { attack: true };
  step(env, 3);
  assert.equal(m.patient?.id, ally.id);
  env.op = {};
  // the fleet sees it: blades meet its body, a spell's ray finds it
  const volumes = getFleetHitVolumes(room, null, env.clock.t).filter(v => v.machineId === m.id);
  assert.ok(volumes.some(v => v.componentId === 'body') && volumes.every(v => v.axes && v.size), 'oriented boxes in the fleet');
  const ray = raycastFleet(room, { x: m.x + 6, y: 0.9, z: m.z }, { x: m.x - 6, y: 0.9, z: m.z }, { attackerId: foe.id, nowSec: env.clock.t });
  assert.equal(ray?.targetMachine, m, 'a spell from the side meets the hull');
  assert.equal(raycastFleet(room, { x: m.x + 6, y: 0.9, z: m.z }, { x: m.x - 6, y: 0.9, z: m.z }, { attackerId: a.id, nowSec: env.clock.t }), null, 'not its own operator\'s');
  // a real sword from the enemy, through the room's own blade path
  foe.position = { x: m.x + 2.2, y: 0, z: m.z }; foe.yaw = Math.PI / 2; foe.pitch = -0.35;
  const hullBefore = m.health;
  let atHit = null;
  applyRoomCommand(room, foe, { type: 'attack', down: true }, env.clock.t);
  step(env, 1.4, (t) => {
    foe.input = { forward: 0, right: 0, yaw: Math.PI / 2, pitch: -0.35, jump: false, attack: false, guard: false };
    const hit = room.events.find(e => e.kind === 'hullHit' && e.source === 'sword');
    if (hit && !atHit) atHit = { t, healed: m.patient.healed };
    if (atHit && t - atHit.t < 0.45) atHit.inside = m.patient.healed;
  });
  applyRoomCommand(room, foe, { type: 'attack', down: false }, env.clock.t);
  assert.ok(atHit, 'the sword met the carriage: ' + JSON.stringify(room.events.filter(e => e.type === 'medescision').map(e => e.kind)));
  assert.ok(m.health < hullBefore, 'the hull took it');
  assert.ok(atHit.inside - atHit.healed > 0.5, 'the treatment carries on through a hit on the hull: ' + JSON.stringify({ atHit, patientHits: room.events.filter(e => e.type === 'damage' && e.victimId === ally.id).map(e => e.source + ':' + e.amount), p: m.patient }));
  assert.equal(serializeSnapshot(room, env.clock.t).medescision.winchStalled, undefined, 'and the winch never slips');
  // its crew and allies cannot hurt it
  assert.equal(damageFleetMachine(room, m, 50, a.id, 'sword', env.clock.t), false);
  assert.equal(damageFleetMachine(room, m, 50, ally.id, 'sword', env.clock.t), false);
  // wrecked: the harpoon is lost, the patient and operator are thrown out
  assert.equal(damageFleetMachine(room, m, 5000, foe.id, 'fireball', env.clock.t), true);
  assert.equal(m.mode, 'DESTROYED');
  assert.equal(m.patient, null); assert.equal(ally.medescisionPatientOf, null);
  assert.equal(m.operatorId, null); assert.equal(a.operatingMedescisionId, null);
  assert.ok(room.events.some(e => e.kind === 'wrecked'));
  assert.deepEqual(cmd('repair'), {});
  assert.equal(m.health, m.maxHealth);
});

test('the brisk pace (lab variant): the same session in half the time, and natural regeneration may start when it ends', () => {
  const env = lab(); const { room, a, m, cmd } = env;
  assert.deepEqual(cmd('selectPace', { pace: 'brisk' }), {});
  const ally = target(room, m, cmd, 'ally', { health: 25 });
  ally.position = { x: m.x, y: 0, z: m.z - 9 };
  press(room, a, 'attack', env.clock.t);
  env.op = { attack: true };
  step(env, 3);
  assert.equal(m.patient?.id, ally.id);
  env.op = {};
  ally.coreRegenPausedUntil = env.clock.t + 6; // (as the harpoon's hit would leave it)
  step(env, 3.7);
  assert.ok(m.patient === null || m.patient.healed >= 69, 'a full session in about 3.5 s');
  assert.ok(ally.coreRegenPausedUntil <= env.clock.t, 'the regeneration delay is lifted on completion');
  assert.ok(cmd('selectPace', { pace: 'nonsense' }).rejected);
});

test('the V2.2 candidate: its own geometry, and the head lifts over its wheels and rails as it comes round', async () => {
  const { MEDESCISION_MODELS, medescisionPitchFloor, medescisionMuzzle } = await import('../../shared/sim/medescision.mjs');
  const env = lab(); const { m, cmd } = env;
  assert.deepEqual(cmd('selectModel', { model: 'v2.1' }), {});
  const muzzle21 = medescisionMuzzle(m);
  assert.deepEqual(cmd('selectModel', { model: 'v2.2' }), {});
  assert.equal(m.model, 'v2.2');
  assert.ok(medescisionMuzzle(m).y < muzzle21.y - 0.2, 'the V2.2 launcher sits lower');
  assert.equal(medescisionPitchFloor(m, 0), MEDESCISION.aimPitchMin, 'full depression ahead');
  assert.ok(medescisionPitchFloor(m, 100 * Math.PI / 180) > -0.2 && medescisionPitchFloor(m, 140 * Math.PI / 180) > 0, 'lifted over the wheels and at the rear');
  assert.ok(medescisionPitchFloor(m, 130 * Math.PI / 180) < -0.2, 'but the rear flank still aims well below level');
  env.op = { yaw: m.heading + 2.4, pitch: -0.35 };
  step(env, 1.5);
  assert.ok(m.aim.pitch >= medescisionPitchFloor(m, m.aim.yaw) - 1e-9, 'never below the floor');
  assert.equal(MEDESCISION_MODELS['v2.1'].rearPitch, null);
  assert.ok(cmd('selectModel', { model: 'v9' }).rejected);
});

test('Medescision harpoon stays permanently Sheathed in Steel covered, clears prior sword technique on mount, and non-Flight seats never start sword swings', async () => {
  const { beginAttack, setGuard } = await import('../../shared/sim/combat.mjs');
  const { damageFleetMachine } = await import('../../shared/sim/fleetGeometry.mjs');
  const { resetPracticePlayer } = await import('../../shared/sim/practice.mjs');
  const { steelStrength } = await import('../../shared/src/steel.mjs');
  const env = lab(); const { room, a, m, cmd } = env;
  // Advance past the ordinary 10s Steel timer: the harpoon remains permanently full Steel.
  step(env, 25);
  assert.equal(steelStrength(m.harpoon.steel, env.clock.t), 1, 'harpoon remains full Sheathed in Steel after >25s');
  const foe = target(room, m, cmd, 'enemy', { health: 100 });
  foe.position = { x: m.x, y: 0, z: m.z - 14 };
  press(room, a, 'attack', env.clock.t);
  step(env, 0.45);
  assert.equal(m.harpoon.state, 'embedded', 'harpoon launches and embeds normally');
  const beforeHp = m.harpoon.health;
  assert.equal(damageFleetMachine(room, m, 30, foe.id, 'sword', env.clock.t, { componentId: 'harpoon' }), true);
  const hitEv = room.events.filter((e) => e.type === 'medescision' && e.kind === 'harpoonHit').at(-1);
  assert.equal(hitEv?.steel, 1, 'harpoonHit reports full Steel strength');
  const { GAME } = await import('../../shared/src/combat.mjs');
  assert.equal(beforeHp - m.harpoon.health, GAME.swordGlance, 'harpoon mitigates incoming damage to Steel minimum (swordGlance)');
  // Destroying and reloading the harpoon restores permanent Steel coverage.
  damageFleetMachine(room, m, 9999, foe.id, 'sword', env.clock.t, { componentId: 'harpoon' });
  step(env, MEDESCISION.reload.destroyed + 0.2);
  assert.equal(m.harpoon.state, 'ready');
  assert.equal(steelStrength(m.harpoon.steel, env.clock.t + 60), 1, 'reloaded harpoon also has permanent Steel');
  // Mounting with an active Sword Technique clears it so firing works immediately and never blocks attack.
  assert.equal(beginAttack(room, a.id, env.clock.t), false, 'operating Medescision never starts a sword swing');
  assert.equal(setGuard(room, a.id, true, env.clock.t), false, 'operating Medescision never raises personal sword Guard');
  // Resetting Practice player cleanly dismounts Medescision.
  assert.equal(resetPracticePlayer(room, a.id, env.clock.t), true);
  assert.equal(a.operatingMedescisionId, null);
  assert.equal(m.operatorId, null);
  a.swordTechnique = { id: 'rigid_riposte', phase: 'lunge' };
  a.position = { x: m.x, y: m.y, z: m.z + 2 };
  assert.deepEqual(cmd('mount'), {});
  assert.equal(a.swordTechnique, null, 'mounting Medescision clears any prior swordTechnique');
  press(room, a, 'attack', env.clock.t);
  assert.equal(m.harpoon.state, 'launched', 'harpoon launches immediately after mounting');
});

test('V2.1: driving and aiming are independent: the launcher holds a world bearing while the carriage turns under it', () => {
  const env = lab(); const { m } = env;
  const bearing = m.heading + 0.9; // off to the left, held still while the carriage drives and steers
  env.op = { yaw: bearing, pitch: 0.1, forward: 1, right: 0.45 }; // (a gentle turn: the carriage swings round fast now)
  step(env, 1);
  const samples = [];
  step(env, 2, () => { if (Math.abs(Math.atan2(Math.sin(bearing - m.heading), Math.cos(bearing - m.heading))) < MEDESCISION.aimYawLimit - 0.1) samples.push(Math.atan2(Math.sin(m.heading + m.aim.yaw - bearing), Math.cos(m.heading + m.aim.yaw - bearing))); });
  assert.ok(m.speed > 5, 'it was driving');
  assert.ok(samples.length > 50);
  assert.ok(Math.max(...samples.map(Math.abs)) < 0.12, 'the launcher keeps the bearing while the heading changes: ' + Math.max(...samples.map(Math.abs)).toFixed(3));
  assert.ok(Math.abs(m.aim.pitch - 0.1) < 0.02, 'and its pitch');
});
