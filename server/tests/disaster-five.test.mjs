// An All-Natural Disaster's combinations: Steel in a Full Lightning step rams whoever it goes through, Steel in the Gale
// wave carries them off, and all five elements stay on the sword for its next five cuts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom, tryUltimate, releaseOneHitCharge, beginAttack } from '../../shared/sim/combat.mjs';
import { STEP_RAM, stepRamStrength } from '../../shared/src/stepRam.mjs';
import { WEATHERED_BLADE, carriesAllFive, nextWeather, weatherLeft } from '../../shared/src/weatheredBlade.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { PROWESS } from '../../shared/src/prowess.mjs';

const DT = 1 / 30;
const world = { floors: [{ id: 'ground', center: [0, -.1, 0], size: [240, .2, 240], y: 0 }], solids: [], ramps: [], abyssY: -30,
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: -Math.PI / 2 }] };

function yard(tiers, others, terrain = world) {
  const room = new Room('FIVE', { mode: 'FFA' }); room.world = terrain;
  const ids = ['a', ...Object.keys(others)];
  for (const id of ids) room.addPlayer({ id, token: id, name: id }, 0);
  for (const id of ids) room.setReady(id, true, 0);
  room.tick(3.1); room.state = 'PLAYING';
  const a = room.players.get('a');
  a.position = { x: 0, y: 0, z: 0 }; a.yaw = a.input.yaw = -Math.PI / 2; a.pitch = a.input.pitch = 0; a.grounded = true;
  for (const id of ids) room.players.get(id).spawnProtectionUntil = 0;
  for (const [id, at] of Object.entries(others)) Object.assign(room.players.get(id), { position: { y: 0, ...at }, grounded: true, health: 1000 });
  a.ultimate = 'one_hit_of_wonders'; a.prowess = PROWESS.full;
  a.oneHitInfusions = { fire: 0, frost: 0, gale: 0, lightning: 0, steel: 0, ...tiers };
  room.events.length = 0;
  let t = 9;
  const run = (seconds) => { const until = t + seconds; for (; t < until - 1e-9; t += DT) stepRoom(room, DT, t + DT, terrain); };
  return { room, a, run, now: () => t, of: (id) => room.players.get(id), said: (type) => room.events.filter((e) => e.type === type) };
}
function step(tiers, others, { hold = .7, before = () => {}, terrain = world } = {}) {
  const y = yard(tiers, others, terrain);
  before(y);
  assert.equal(tryUltimate(y.room, 'a', y.now(), { held: true }), true);
  y.run(hold);
  assert.equal(releaseOneHitCharge(y.room, 'a', y.now()), true);
  return y;
}

test('it takes Full Lightning and Steel, and Half Steel rams half as hard', () => {
  assert.deepEqual([{ lightning: 2 }, { lightning: 1, steel: 2 }, { lightning: 2, steel: 1 }, { lightning: 2, steel: 2 }].map(stepRamStrength), [0, 0, .5, 1]);
  assert.equal(step({ lightning: 2 }, { b: { x: 3, z: 0 } }).of('b').health, 1000);
  const half = step({ lightning: 2, steel: 1 }, { b: { x: 3, z: 0 } }), full = step({ lightning: 2, steel: 2 }, { b: { x: 3, z: 0 } });
  assert.equal(1000 - half.of('b').health, STEP_RAM.damage / 2);
  // (Full Steel brings them along instead, and it is the slam that has them)
  assert.equal(full.said('stepRam').length, 0);
  assert.deepEqual(full.said('oneHitCarried').map((e) => [e.targetId, e.by]), [['b', 'step']]);
  assert.ok(1000 - full.of('b').health > 40);
  assert.ok(full.of('b').position.x > 8, 'set down where he came out');
});

test('he goes through every one of them, once each, and throws them off the way to the side they stood on', () => {
  const y = step({ lightning: 2, steel: 1 }, { b: { x: 2, z: .4 }, c: { x: 3.5, z: -.4 }, d: { x: 3, z: 3 } });
  assert.deepEqual(y.said('stepRam').map((e) => e.targetId), ['b', 'c'], 'in the order he came to them');
  assert.ok(y.a.position.x > 8, 'and nobody stopped him');
  assert.ok(y.of('b').impulse.z > 1 && y.of('c').impulse.z < -1, 'thrown apart');
  assert.equal(y.of('d').health, 1000);
  y.run(.5);
  assert.equal(y.said('stepRam').length, 2);
});

test('whoever the slam catches takes the slam and not the ram', () => {
  const far = step({ lightning: 2, steel: 2 }, { b: { x: 60, z: 60 } }).a.position.x;
  const y = step({ lightning: 2, steel: 2 }, { b: { x: far - 1.5, z: 0 } });
  assert.equal(y.said('stepRam').length, 0);
  assert.equal(y.room.events.filter((e) => e.type === 'damage' && e.source === 'one_hit_of_wonders').length, 1);
});

test('a Guard toward where he came from braces against it; a back does not; a wall between them hides them', () => {
  const guard = (yaw) => ({ before: (y) => Object.assign(y.of('b'), { yaw, guarding: true, guardStartedAt: 0, guardStamina: 100, input: { ...y.of('b').input, yaw, guard: true } }) });
  const met = step({ lightning: 2, steel: 2 }, { b: { x: 3, z: 0 } }, guard(Math.PI / 2));
  assert.equal(met.said('stepRam')[0].guarded, true);
  assert.equal(met.of('b').health, 1000);
  assert.ok(met.of('b').guardStamina < 100);
  assert.equal(step({ lightning: 2, steel: 1 }, { b: { x: 3, z: 0 } }, guard(-Math.PI / 2)).said('stepRam')[0].guarded, false);
  const wall = { ...world, solids: [{ id: 'w', center: [3, 1.5, .6], size: [2, 3, .1] }] };
  assert.equal(step({ lightning: 2, steel: 1 }, { b: { x: 3, z: .95 } }).said('stepRam').length, 1);
  for (const steel of [1, 2]) {
    const hidden = step({ lightning: 2, steel }, { b: { x: 3, z: .95 } }, { terrain: wall });
    assert.equal(hidden.said('stepRam').length + hidden.said('oneHitCarried').length, 0);
  }
});

test('Full Steel in the Gale wave takes whoever it strikes along to where it ends; a Guard is left behind', () => {
  const y = yard({ gale: 2, steel: 2 }, { b: { x: 8, z: 0 }, c: { x: 12, z: .5 }, d: { x: 10, z: -.6 } });
  Object.assign(y.of('d'), { yaw: Math.PI / 2, guarding: true, guardStartedAt: 0, input: { ...y.of('d').input, yaw: Math.PI / 2, guard: true } });
  tryUltimate(y.room, 'a', y.now(), { held: true }); releaseOneHitCharge(y.room, 'a', y.now());
  const seen = [];
  for (let i = 0; i < 120 && !y.said('oneHitImpact').some((e) => e.form === 'aerial'); i += 1) {
    y.run(DT);
    const wave = y.room.oneHitWaves?.[0], b = y.of('b');
    if (wave?.carried?.includes('b')) { seen.push(Math.hypot(b.position.x - wave.position.x, b.position.z - wave.position.z)); assert.ok(b.waveCarry); }
  }
  const end = y.said('oneHitImpact').find((e) => e.form === 'aerial').point;
  assert.deepEqual(y.said('oneHitCarried').map((e) => e.targetId).sort(), ['b', 'c']);
  assert.ok(seen.length > 5 && Math.max(...seen) < 1.6, 'on its edge all the way');
  for (const id of ['b', 'c']) {
    assert.ok(Math.hypot(y.of(id).position.x - end.x, y.of(id).position.z - end.z) < 2, id + ' was brought to it');
    assert.equal(y.room.events.filter((e) => e.type === 'damage' && e.victimId === id && e.source === 'one_hit_of_wonders').length, 1);
    assert.equal(y.room.events.filter((e) => e.type === 'damage' && e.victimId === id && e.source === 'one_hit_delivery').length, 1);
    assert.equal(y.of(id).waveCarry, null);
  }
  assert.ok(y.of('d').position.x < 14, 'the one who guarded is shoved, not carried');
  y.run(.4); assert.ok(y.of('b').position.x > end.x, 'and thrown on by it');
});

test('charging, he can leave the ground', () => {
  for (const tiers of [{}, { lightning: 2 }, { gale: 2 }]) {
    const y = yard(tiers, { b: { x: 40, z: 0 } });
    tryUltimate(y.room, 'a', y.now(), { held: true }); y.run(.1);
    y.a.input = { ...y.a.input, jump: true }; y.run(.2);
    assert.ok(y.a.position.y > .5, JSON.stringify(tiers) + ' ' + y.a.position.y);
    assert.equal(y.a.ultimateState.phase, 'startup');
  }
});

test('Steel in the Gale wave carries off whoever it strikes, the harder for more of it', () => {
  const thrown = (steel) => {
    const y = yard({ gale: 2, steel }, { b: { x: 8, z: 0 } });
    assert.equal(tryUltimate(y.room, 'a', y.now(), { held: true }), true);
    releaseOneHitCharge(y.room, 'a', y.now());
    for (let i = 0; i < 90 && y.of('b').health === 1000; i += 1) y.run(DT);
    assert.ok(y.of('b').health < 1000, 'struck');
    const from = y.of('b').position.x; y.run(1.2);
    return y.of('b').position.x - from;
  };
  const [none, half, full] = [0, 1, 2].map(thrown);
  assert.ok(half > none * 1.2 && full > half * 1.1, `${none} ${half} ${full}`);
});

test('all five leave themselves on the sword: five cuts, one each, in order; a miss spends none; it wears off', () => {
  assert.equal(carriesAllFive({ fire: 1, frost: 1, gale: 1, lightning: 1, steel: 0 }), false);
  const five = { fire: 1, frost: 1, gale: 1, lightning: 1, steel: 1 };
  const y = yard(five, { b: { x: 40, z: 40 } });
  assert.equal(tryUltimate(y.room, 'a', y.now(), { held: true }), true);
  releaseOneHitCharge(y.room, 'a', y.now());
  y.run(3);
  assert.equal(weatherLeft(y.a.weatheredBlade, y.now()), 5);
  assert.deepEqual(serializeSnapshot(y.room, y.now(), 'a').players.find((p) => p.id === 'a').weatheredBlade.spent, 0);
  const cut = () => { beginAttack(y.room, 'a', y.now()); y.run(1.6); };
  cut();
  assert.equal(y.a.weatheredBlade.spent, 0, 'a cut at the air');
  const b = y.of('b'), kinds = [];
  for (let i = 0; i < 12 && weatherLeft(y.a.weatheredBlade, y.now()); i += 1) {
    y.a.weatheredBlade.until = y.now() + 9;
    b.position = { x: y.a.position.x + 1.6, y: 0, z: y.a.position.z }; b.impulse = { x: 0, z: 0 }; b.velocity = { x: 0, y: 0, z: 0 }; b.health = 1000;
    y.room.events.length = 0; cut();
    kinds.push(...y.said('elementalSlash').map((e) => e.element));
  }
  assert.deepEqual(kinds, WEATHERED_BLADE.order);
  assert.equal(nextWeather({ until: 5, spent: 0 }, 6), null);
});
