import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom, tryUltimate } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { BALLET, balletTornado, balletWind } from '../../shared/src/ballet.mjs';
import { CONJURED } from '../../shared/src/spells.mjs';
import { PROWESS } from '../../shared/src/prowess.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { blusterSeverity } from '../../shared/src/oneHitStatus.mjs';

// Blister Ballet in its three elements. Fire is the ultimate as it was (vortex.test.mjs); here, what ice and wind do.
const field = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [160, 0.2, 160], y: 0 }], ramps: [], solids: [],
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 3, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
const V = ULTIMATES.vortex, commit = 9 + V.startupSec + 0.02;

function dance(spell, at = [3.5, 0], held = {}) {
  const room = new Room('BALET', { mode: 'FFA' });
  room.addPlayer({ id: 'a', token: 'ta', name: 'A', ultimate: 'vortex' }, 0); room.addPlayer({ id: 'b', token: 'tb', name: 'B' }, 0);
  room.setReady('a', true, 0); room.setReady('b', true, 0); room.tick(3.1);
  const a = room.players.get('a'), b = room.players.get('b');
  Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, { x: at[0], y: 0, z: at[1] });
  a.yaw = a.input.yaw = 0; a.spawnProtectionUntil = b.spawnProtectionUntil = 0; a.spell = spell; a.prowess = PROWESS.full;
  assert.ok(tryUltimate(room, 'a', 9)); Object.assign(a.input, held);
  room.events.length = 0;
  return { room, a, b, run: (from, to, each) => { for (let t = from; t <= to + 1e-9; t += 0.02) { stepRoom(room, 0.02, t, field); each?.(t); } } };
}
const shoot = (room, position, velocity, spell = 'fireball') => { const id = `shot${Math.random()}`; room.projectiles.set(id, { id, ownerId: 'b', spell, position, velocity, bornAt: commit }); return room.projectiles.get(id); };

test('the spell in hand as it is begun is what it is danced in, and everyone is told', () => {
  for (const [spell, element] of [['fireball', 'fire'], ['steel', 'fire'], ['frostfire', 'frost'], ['gale', 'gale']]) {
    const { room, run } = dance(spell, [30, 30]); run(9, commit);
    assert.equal(serializeSnapshot(room, commit).players.find((p) => p.id === 'a').ultimateState.element, element);
  }
});

test('in ice its balls strike a little lighter than fire, and slow; its cuts chill and never scorch', () => {
  const { room, b, run } = dance('frostfire', [0, -7]); run(9, commit + 1.5);
  const shots = new Set(room.events.filter((e) => e.type === 'projectileSpawned').map((e) => e.projectile.spell));
  assert.deepEqual([...shots], ['sleet']);
  assert.ok(b.health < 100 && b.chill && b.speedScale < 1 && !b.burn);
  for (const [ice, fire] of [['frostMote', 'ember'], ['sleet', 'vortexFire'], ['hailstone', 'vortexBlaze']]) assert.ok(CONJURED[ice].directDamage < CONJURED[fire].directDamage && CONJURED[ice].chill.slow > 0);
  const near = dance('frostfire', [1.5, 0]); let chilled = false;
  near.run(9, commit + 0.5, () => { Object.assign(near.b.position, { x: 1.5, y: 0, z: 0 }); chilled ||= Boolean(near.b.chill); });
  assert.ok(chilled && !near.b.burn);
});

test('in wind it throws nothing: what stands near is slowed, Blustered and worn at for as long as it is there, and it goes where he goes', () => {
  const { room, a, b, run } = dance('gale'); let slowest = 1;
  run(9, commit + 2, () => { Object.assign(b.position, { x: a.position.x + 3.5, z: a.position.z }); slowest = Math.min(slowest, b.speedScale); });
  assert.equal(room.events.some((e) => e.type === 'projectileSpawned'), false);
  assert.ok(slowest < 0.7 && blusterSeverity(b.blustered, commit + 2) > 0.3);
  const lost = 100 - b.health; assert.ok(lost > 6 && lost < 14, `${lost}`);
  a.position.x += 20; const was = b.health; run(commit + 2.02, commit + 2.6, () => { Object.assign(b.position, { x: 3.5, z: 0 }); });
  assert.ok(b.health >= was - 1e-6, 'and out of it he is out of it');
});

test('a shot is slowed in the wind; drawn in by Guard, it is thrown back or blown apart', () => {
  const ease = dance('gale', [40, 0]); ease.run(9, commit);
  const slow = shoot(ease.room, { x: 0, y: 1, z: -3.5 }, { x: 0, y: 0, z: -20 }); ease.run(commit + 0.02, commit + 0.02);
  assert.ok(Math.abs(slow.position.z + 3.5) < 20 * 0.02 * 0.5);
  const close = dance('gale', [40, 0], { guard: true }); close.run(9, commit + 0.5);
  const shot = shoot(close.room, { x: 0, y: 1, z: -8 }, { x: 0, y: 0, z: 22 }); close.run(commit + 0.52, commit + 1.4);
  assert.equal(close.a.health, 100); assert.ok(!close.room.projectiles.has(shot.id) || shot.velocity.z < 22);
});

test('Guard and Jump together bear him up a little way, and no further', () => {
  const { a, run } = dance('gale', [40, 0], { guard: true, jump: true }); let highest = 0;
  run(9, commit + 7, () => { highest = Math.max(highest, a.position.y); });
  assert.ok(highest > 5 && highest < 12, `${highest}`);
  const fire = dance('fireball', [40, 0], { guard: true, jump: true }); let low = 0;
  fire.run(9, commit + 4, () => { low = Math.max(low, fire.a.position.y); }); assert.ok(low < 3, `${low}`);
});

test('the attack lets all of it go as one tornado: as great as what was left of it, and he is done', () => {
  const { room, a, b, run } = dance('gale', [0, -9], { attack: true }); let highest = 0;
  run(9, commit + 4, () => { highest = Math.max(highest, b.position.y); });
  const cast = room.events.find((e) => e.type === 'balletTornado'), out = room.events.find((e) => e.type === 'balletBurst');
  assert.ok(cast.power > 0.9 && cast.direction.z < -0.99 && out);
  assert.ok(out.point.z < -30 && out.point.z > -40, `${out.point.z}`);
  assert.ok(room.events.some((e) => e.type === 'balletCaught' && e.targetId === 'b'));
  assert.ok(highest > 2.5, `${highest}`); assert.ok(b.health < 85 && b.health > 20, `${b.health}`);
  assert.equal(a.ultimateState, null); assert.equal(room.balletStorms.length, 0);
  const late = dance('gale', [40, 0]); late.run(9, commit + V.activeSec - 0.6); late.a.input.attack = true; late.run(commit + V.activeSec - 0.58, commit + V.activeSec + 3);
  const weak = late.room.events.find((e) => e.type === 'balletTornado'); assert.ok(weak.power < 0.1 && balletTornado(weak.power).radius < 1.8);
});

test('a guard facing it is pushed and pays, but is not carried; and a wall ends it there', () => {
  const g = dance('gale', [0, -8], { attack: true }); g.b.yaw = g.b.input.yaw = Math.PI; g.b.input.guard = true; let up = 0;
  g.run(9, commit + 1.4, () => { g.b.guarding = g.b.guardStamina > 0; up = Math.max(up, g.b.position.y); });
  assert.ok(up < 1.2, `${up}`); assert.ok(g.b.guardStamina < 100 && g.b.position.z < -8.2);
  const w = dance('gale', [40, 0], { attack: true });
  const walled = { ...field, solids: [{ id: 'wall', center: [0, 3, -10], size: [20, 6, 1] }] };
  for (let t = 9; t < commit + 3; t += 0.02) stepRoom(w.room, 0.02, t, walled);
  const out = w.room.events.find((e) => e.type === 'balletBurst'); assert.ok(out.wall && out.point.z > -9.6, `${out.point.z}`);
});

test('the wind drawn in is smaller and worse to stand in', () => {
  assert.ok(balletWind(1).radius < balletWind(0).radius && balletWind(1).damagePerSec > balletWind(0).damagePerSec);
  assert.equal(balletWind(-1).radius, BALLET.gale.radius);
});
