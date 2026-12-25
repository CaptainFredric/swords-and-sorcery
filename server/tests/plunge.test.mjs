import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { beginAttack, cancelAttack, setGuard, stepRoom } from '../../shared/sim/combat.mjs';
import { requestSwordTechnique } from '../../shared/sim/swordTechniqueLive.mjs';
import { PLUNGE, plungeForce } from '../../shared/src/plunge.mjs';
import { movePlayer } from '../../shared/src/movement.mjs';
import { rust, lackingIntegrity, rustedBlow } from '../../shared/src/rust.mjs';
import { applyDamage } from '../../shared/sim/combat.mjs';

const field = { floors: [{ id: 'f', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 3, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
function duel({ up = 5, off = 1, technique = 'rigid_riposte' } = {}) {
  const room = new Room('PLG', { mode: 'FFA' });
  room.addPlayer({ id: 'a', token: 'a', name: 'A', technique }, 0); room.addPlayer({ id: 'b', token: 'b', name: 'B' }, 0);
  room.setReady('a', true, 0); room.setReady('b', true, 0); room.tick(3.1);
  const a = room.players.get('a'), b = room.players.get('b');
  Object.assign(a, { position: { x: 0, y: up, z: 0 }, grounded: up === 0, velocity: { x: 0, y: 0, z: 0 }, spawnProtectionUntil: 0, technique }); a.yaw = a.input.yaw = 0;
  Object.assign(b, { position: { x: 0, y: 0, z: -off }, spawnProtectionUntil: 0 }); b.yaw = b.input.yaw = Math.PI;
  let t = 9;
  const run = (secs, each) => { const end = t + secs; for (; t < end - 1e-9; t += 1 / 60) { each?.(t); stepRoom(room, 1 / 60, t, field); } };
  return { room, a, b, run, now: () => t, saw: (type) => room.events.filter((e) => e.type === type) };
}

test('Crouch in the air: he comes down on his sword far faster than he falls, and hurts who is there', () => {
  const d = duel(); d.a.input.crouch = true; const from = d.now(); let landed = null;
  d.run(1, (t) => { if (landed === null && d.a.grounded) landed = t - from; });
  assert.ok(landed < 0.42, `down in ${landed}`); // (5 m is 0.75 s of falling)
  assert.equal(d.saw('plungeBegan').length, 1); assert.equal(d.saw('plungeLanded').length, 1);
  assert.ok(d.b.health < 85 && d.b.health > 60, `health ${d.b.health}`);
  assert.equal(d.a.plunge, null);
});

test('a plunge needs air under him, a sword, and Crouch pressed in the air rather than carried up into it', () => {
  const low = duel({ up: 0.5 }); low.a.input.crouch = true; low.run(0.5); assert.equal(low.saw('plungeBegan').length, 0);
  const carried = duel({ up: 4 }); carried.a.crouchHeld = true; carried.a.input.crouch = true; carried.run(0.5); assert.equal(carried.saw('plungeBegan').length, 0);
  const bare = duel({ up: 4 }); bare.a.looseSword = { state: 'lost', backAt: 99, body: null }; bare.a.input.crouch = true; bare.run(0.5); assert.equal(bare.saw('plungeBegan').length, 0);
});

test('the higher and the nearer, the harder; a hop\'s plunge is a light one', () => {
  assert.ok(plungeForce(1).damage < plungeForce(3).damage && plungeForce(3).damage < plungeForce(7).damage);
  assert.equal(plungeForce(30).damage, PLUNGE.damage[1]);
  const hurt = (o) => { const d = duel(o); d.a.input.crouch = true; d.run(0.8); return 100 - d.b.health; };
  assert.ok(hurt({ off: 0.6 }) > hurt({ off: 2.2 })); assert.ok(hurt({ off: 2.2 }) > 0); assert.equal(hurt({ off: 4 }), 0);
});

test('a raised Guard takes a plunge at a price; raised just then it parries it, and the one who came down reels', () => {
  const held = duel(); setGuard(held.room, 'b', true, 8.2); held.b.input.guard = true; held.a.input.crouch = true; held.run(0.6);
  assert.equal(held.saw('plungeStruck')[0].turned, 'guard'); assert.equal(held.b.health, 100); assert.ok(held.b.guardStamina < 80);
  const timed = duel(); timed.a.input.crouch = true; timed.run(0.24); setGuard(timed.room, 'b', true, timed.now()); timed.run(0.2);
  assert.equal(timed.saw('plungeStruck')[0].turned, 'parry'); assert.equal(timed.b.health, 100); assert.ok(timed.a.staggerUntil > timed.now());
});

test('he can do nothing else on the way down, and an Attack held through it is his as he gets up', () => {
  const d = duel({ off: 30 }); d.a.input.crouch = true; d.run(0.1);
  assert.equal(beginAttack(d.room, 'a', d.now()), false); assert.equal(setGuard(d.room, 'a', true, d.now()), false);
  d.run(1); assert.equal(d.a.attackActive, true);
});

const sunder = (d) => { d.a.ultimate = 'sunder'; d.a.ultimateState = { id: 'sunder', phase: 'active', startedAt: 8, commitAt: 8.6, until: 16.6 }; };
const arcs = (event) => event.fissures.map((f) => Math.atan2(f.dir.x, f.dir.z)).sort((x, y) => x - y);
const allRound = (event) => { const at = arcs(event); assert.ok(at.length >= 7); for (let i = 0; i < at.length; i += 1) assert.ok(((at[(i + 1) % at.length] - at[i] + Math.PI * 2) % (Math.PI * 2)) < 1.4, 'no side of it is whole'); };

test('Sundering, a plunge tears the ground open all the way round, and rusts', () => {
  const d = duel(); sunder(d); d.a.input.crouch = true; d.run(1);
  allRound(d.saw('rupture')[0]); assert.ok(d.b.rust, 'and whoever it catches is rusted');
});

test('Sundering, his sword may be thrown: where it lands the ground opens all round it, once, and it comes back to be thrown again', () => {
  const d = duel({ up: 0, off: 60, technique: 'to_the_point' }); sunder(d); d.a.pitch = d.a.input.pitch = -0.35;
  beginAttack(d.room, 'a', d.now()); d.a.attackHeld = false; d.run(0.1); // (out of the middle of a slam)
  assert.equal(requestSwordTechnique(d.room, 'a', true, d.now(), { cutIn: (p) => cancelAttack(d.room, p.id, d.now()) }), true);
  d.run(0.05); requestSwordTechnique(d.room, 'a', false, d.now()); d.run(0.8);
  const split = d.saw('rupture'); assert.equal(split.length, 1); allRound(split[0]);
  assert.ok(Math.hypot(split[0].origin.x - d.a.position.x, split[0].origin.z - d.a.position.z) > 2, 'round the sword, not round him');
  d.run(2); assert.equal(d.a.looseSword, null); assert.equal(d.saw('rupture').length, 1);
  assert.ok(d.a.swordTechniqueReadyAt - d.now() < 1.7);
});

test('thrown into somebody, a Sundering sword rusts him, splits the ground under him, and does not stay in him', () => {
  const d = duel({ up: 0, off: 6, technique: 'to_the_point' }); sunder(d);
  requestSwordTechnique(d.room, 'a', true, d.now()); d.run(0.05); requestSwordTechnique(d.room, 'a', false, d.now()); d.run(0.45);
  assert.ok(d.b.rust); assert.ok(d.b.health < 70); allRound(d.saw('rupture')[0]); d.run(2.2); assert.equal(d.a.looseSword, null);
});

test('without Sunder, a thrown sword splits nothing', () => {
  const d = duel({ up: 0, off: 60, technique: 'to_the_point' }); d.a.pitch = d.a.input.pitch = -0.35;
  requestSwordTechnique(d.room, 'a', true, d.now()); d.run(0.05); requestSwordTechnique(d.room, 'a', false, d.now()); d.run(1);
  assert.equal(d.saw('rupture').length, 0); assert.ok(d.a.looseSword);
});

test('lacking integrity, his own blows are the feebler for it, and his spells are not', () => {
  const d = duel({ up: 0 }); const hit = (source) => { d.b.health = 100; applyDamage(d.room, 'a', 'b', 30, source, d.now()); return 100 - d.b.health; };
  assert.equal(hit('sword'), 30); rust(d.a, { taken: 20, part: 'slam' }); const once = hit('sword'); assert.ok(once < 30 && once > 22);
  for (let i = 0; i < 6; i += 1) rust(d.a, { taken: 20, part: 'slam' });
  assert.equal(lackingIntegrity(d.a), 1); assert.equal(hit('sword'), Math.round(30 * rustedBlow(d.a))); assert.ok(hit('sword') >= 12); assert.ok(hit('gauntlet') < 30); assert.equal(hit('fireball'), 30);
});

// the slide, off a held Jump (movement.mjs)
function hop({ hold = true, slides = true } = {}) {
  let s = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: -9 }, dashDir: { x: 0, y: 0, z: 0 }, dashUntil: -1, dashReadyAt: -1, grounded: true, jumpHeld: false, sprinting: true, sprintBlend: 1, canSlide: slides }, t = 0;
  const step = (input, secs) => { for (const end = t + secs; t < end - 1e-9; t += 1 / 60) s = movePlayer(s, { forward: 1, right: 0, yaw: 0, sprint: true, ...input }, 1 / 60, t, field); return s; };
  step({ jump: true }, 0.1); step({ jump: hold }, 0.8); return { state: () => s, step };
}
test('with a shield, Jump kept held off a sprint lands him riding it, and he may let go', () => {
  const h = hop(); assert.ok(h.state().slide?.own); assert.equal(h.state().crouched, true);
  h.step({ jump: false }, 0.5); assert.ok(h.state().slide, 'it goes on by itself');
  h.step({ jump: false }, 2); assert.equal(h.state().slide, null); assert.equal(h.state().crouched, false, 'and he is on his feet at the end of it');
});
test('a tapped Jump is only a jump; without a shield so is a held one; pulling back steps off the ride', () => {
  assert.ok(!hop({ hold: false }).state().slide); assert.ok(!hop({ slides: false }).state().slide);
  for (const off of [{ forward: -1 }, { guard: true }, { crouch: true }]) { const h = hop(); h.step({ jump: false, ...off }, 0.1); assert.equal(h.state().slide, null, JSON.stringify(off)); }
});
