// What Flight Like Hell leaves on the ground: narrow and lasting from low down, wide and brief from high up, longer the
// more it is burnt over, nobody else's fire on it, and only slow embers from too high for the fire to reach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from './Room.mjs';
import { GAME_MODES } from '../src/modes.mjs';
import { TEAMS } from '../src/teams.mjs';
import { DRAG_OON_TUNING } from '../src/dragOonConfig.mjs';
import { createDragOon } from './dragOon.mjs';
import { serializeSnapshot } from './wire.mjs';
import { stepDragOonInfernoCone } from './dragOonSkills.mjs';
import { createRazeField, hellScorchFrom, isPointSuppressedByDragOon, stepDragOonFields } from './dragOonFields.mjs';

const T = DRAG_OON_TUNING.flightLikeHell, TICK = 1 / 60;
const world = { id: 'flat', abyssY: -12, solids: [], floors: [{ center: [0, 0, 0], size: [240, 1, 240], y: 0 }], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }] };
function flight(y) {
  const room = new Room('hell-scorch', { mode: GAME_MODES.PRACTICE, worldId: 'high-grounds', isPrivate: true });
  room.world = world; room.state = 'PLAYING';
  const m = createDragOon({ id: 'hell', x: 0, y, z: 0, team: TEAMS.ATTACKERS });
  Object.assign(m, { y, grounded: false, cannonPitch: -Math.PI / 2, cannonYaw: 0, flightLikeHell: { active: true } });
  room.addMachine(m);
  const track = {};
  let now = 10;
  return { room, m, get now() { return now; },
    burn(seconds, vz = 0) { for (let i = 0; i < Math.round(seconds / TICK); i++) { now += TICK; m.z += vz * TICK; stepDragOonInfernoCone(room, m, track, now, world, { dpsNear: T.damagePerSec, dpsFar: T.damagePerSecFar, embers: T.embers }); stepDragOonFields(room, TICK, now, world); } },
    wait(seconds, each) { for (let i = 0; i < Math.round(seconds / TICK); i++) { now += TICK; stepDragOonFields(room, TICK, now, world); each?.(); } } };
}
function knight(room, x, z) {
  const p = room.addPlayer({ id: `k${x},${z}`, token: `t${x},${z}`, name: 'k', team: TEAMS.DEFENDERS }, 1);
  p.position = { x, y: 0, z }; p.spawnProtectionUntil = -Infinity; p.alive = true; p.health = 100;
  return p;
}
const left = (f, z) => z.expiresAt - f.now;

test('low: a narrow track that lasts; high: a wide one, soon cold', () => {
  const low = flight(2), high = flight(13);
  low.burn(TICK); high.burn(TICK);
  const [a] = low.room.dragOonSuppressionZones, [b] = high.room.dragOonSuppressionZones;
  assert.ok(b.radius > a.radius * 2, `${b.radius} against ${a.radius}`);
  assert.ok(left(low, a) > left(high, b) * 2.5, `${left(low, a)} against ${left(high, b)}`);
  for (let h = 2; h < 14; h++) assert.ok(hellScorchFrom(h + 1).radius > hellScorchFrom(h).radius && hellScorchFrom(h + 1).seconds < hellScorchFrom(h).seconds);
});

test('the more it is burnt over, the longer it lasts, to a limit', () => {
  const once = flight(2); once.burn(TICK);
  const held = flight(2); held.burn(2);
  assert.ok(left(held, held.room.dragOonSuppressionZones[0]) > left(once, once.room.dragOonSuppressionZones[0]) + 5, 'held above it');
  const twice = flight(2); twice.burn(TICK); twice.wait(1.5); twice.burn(TICK);
  assert.equal(twice.room.dragOonSuppressionZones.length, 1);
  assert.ok(left(twice, twice.room.dragOonSuppressionZones[0]) > left(once, once.room.dragOonSuppressionZones[0]) + 5, 'flown over again');
  held.burn(20);
  assert.ok(left(held, held.room.dragOonSuppressionZones[0]) <= T.scorch.maxSec + 1e-6);
});

test('a wide thin burn over a deep narrow one leaves the deep one to outlast it', () => {
  const f = flight(2); f.burn(TICK); f.m.y = 13; f.burn(TICK);
  assert.equal(f.room.dragOonSuppressionZones.length, 2);
  f.wait(7);
  assert.ok(isPointSuppressedByDragOon(f.room, { x: 0, y: 0, z: 0 }, f.now));
  assert.equal(isPointSuppressedByDragOon(f.room, { x: 5, y: 0, z: 0 }, f.now), false);
});

test('a low pass leaves an unbroken track, and no other fire takes on it', () => {
  const f = flight(2); f.burn(6, -4.5);
  assert.ok(f.room.dragOonSuppressionZones.length <= T.maxScorchZonesPerMachine);
  for (let z = 0; z >= -26; z -= 0.25) assert.ok(isPointSuppressedByDragOon(f.room, { x: 0, y: 0, z }, f.now), `burnt at ${z}`);
  assert.equal(isPointSuppressedByDragOon(f.room, { x: 4, y: 0, z: -10 }, f.now), false, 'and only where it flew');
  assert.equal(createRazeField(f.room, f.m, { x: 0, y: 0, z: -10 }, 4, { initialDamage: 10, burnDuration: 5, at: f.now }), null);
  assert.ok(createRazeField(f.room, f.m, { x: 12, y: 0, z: -10 }, 4, { initialDamage: 10, burnDuration: 5, at: f.now }));
});

test('too high: nothing at once, then embers, slight, and easily walked out of', () => {
  const f = flight(24), stays = knight(f.room, 0, 0), walks = knight(f.room, 1, 0);
  f.burn(1.5);
  assert.equal(stays.health, 100); assert.equal(f.room.dragOonSuppressionZones.length, 0);
  assert.ok(f.room.dragOonEmbers.length >= 2 && serializeSnapshot(f.room, f.now).dragOonEmbers.length === f.room.dragOonEmbers.length);
  // (walking, not running, from when they first show)
  const falling = f.room.dragOonEmbers[0].landsAt - f.now;
  assert.ok(falling > 1.5, `seen coming for ${falling} s`);
  f.wait(6, () => { walks.position.x += 4 * TICK; });
  assert.equal(walks.health, 100);
  assert.ok(stays.health < 100 && stays.health > 80, `slight: ${stays.health}`);
  assert.equal(stays.maxHealth ?? 100, 100);
  assert.equal(f.room.dragOonEmbers.length, 0);
});

test('a roof takes what falls on it', () => {
  const f = flight(24), under = knight(f.room, 0, 0);
  const roofed = { ...world, floors: [...world.floors, { center: [0, 6, 0], size: [20, 1, 20], y: 6 }] };
  f.room.world = roofed;
  let now = f.now; const track = {};
  for (let i = 0; i < 400; i++) { now += TICK; if (i < 60) stepDragOonInfernoCone(f.room, f.m, track, now, roofed, { embers: T.embers }); stepDragOonFields(f.room, TICK, now, roofed); }
  assert.equal(under.health, 100);
});
