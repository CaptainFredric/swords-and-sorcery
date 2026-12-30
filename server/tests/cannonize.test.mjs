// Cannonize: all of a knight's Prowess as one cannonball (shared/src/cannonize.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { staggerBy, stepRoom, tryCastSpell } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { CANNONIZE, cannonKick, cannonRefusal, cannonShare } from '../../shared/src/cannonize.mjs';
import { keepsProwess } from '../../shared/src/greatSunder.mjs';
import { SPELLS, shotFrom } from '../../shared/src/spells.mjs';

const AHEAD = { x: 0, y: 0, z: -1 };
function field(prowess, pitch = 0) {
  const room = new Room({ code: 'CANNON', mode: GAME_MODES.DUEL });
  room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true });
  Object.assign(a, { spell: 'cannonize', spellReadyAt: 0, prowess, yaw: 0, pitch });
  b.position = { x: a.position.x, y: a.position.y, z: a.position.z - 4 };
  const said = []; let now = 10;
  const run = (until) => { while (now < until - 1e-9) { now += 1 / 60; for (const p of [a, b]) p.input = { ...p.input, forward: 0, right: 0, jump: false, sprint: false, yaw: p.yaw, pitch: p === a ? pitch : 0 }; room.events.length = 0; stepRoom(room, 1 / 60, now); said.push(...room.events.map((e) => ({ ...e }))); } };
  return { room, a, b, run, types: (type) => said.filter((e) => e.type === type), now: () => now };
}
const struck = (prowess) => { const f = field(prowess); assert.ok(tryCastSpell(f.room, 'a', AHEAD, 10)); f.run(11.2); return f; };

test('the more Prowess, the bigger, harder and wider', () => {
  const least = shotFrom({ spell: 'cannonize', share: 0 }), half = shotFrom({ spell: 'cannonize', share: 0.5 }), full = shotFrom({ spell: 'cannonize', share: 1 });
  for (const k of ['directDamage', 'edgeDamage', 'radius', 'shove', 'size']) assert.ok(least[k] < half[k] && half[k] < full[k], k);
  assert.equal(full.directDamage, SPELLS.cannonize.directDamage); assert.equal(cannonShare(CANNONIZE.least), 0); assert.equal(cannonShare(100), 1);
  const small = struck(25), big = struck(100);
  assert.ok(100 - big.b.health > 2 * (100 - small.b.health)); assert.ok(big.b.health > 0, 'never a whole life from full health');
  assert.equal(big.types('projectileImpact')[0].radius, full.radius);
});

test('all of it goes as it is fired, and none comes back', () => {
  const f = struck(80); assert.equal(f.types('cannonFired').length, 1); assert.ok(f.b.health < 100); assert.equal(f.a.prowess, 0);
  assert.equal(cannonRefusal({ prowess: 19 }), 'prowess'); assert.equal(cannonRefusal({ prowess: 19 }, { free: true }), null); assert.equal(cannonRefusal({ prowess: 100, ultimateState: {} }), 'busy');
  const poor = field(10); assert.ok(!tryCastSpell(poor.room, 'a', AHEAD, 10)); assert.equal(poor.a.prowess, 10);
});

test('staggered while it gathers, the shot is lost and the Prowess kept; and nobody can take it', () => {
  const f = field(100); tryCastSpell(f.room, 'a', AHEAD, 10); f.run(10.2); staggerBy(f.room, f.a, 500, f.now(), 'b'); f.a.pendingSpell = f.a.staggerUntil > f.now() ? null : f.a.pendingSpell; f.run(11.2);
  assert.equal(f.types('cannonFired').length, 0); assert.equal(f.a.prowess, 100); assert.ok(keepsProwess(f.a));
});

test('it kicks: back, or up off the ground if that is where it is fired', () => {
  assert.ok(cannonKick(AHEAD, 1).z > cannonKick(AHEAD, 0).z && cannonKick(AHEAD, 1).y === 0); assert.ok(cannonKick({ x: 0, y: -1, z: 0 }, 1).y > 5);
  const f = field(100); const z = f.a.position.z; tryCastSpell(f.room, 'a', AHEAD, 10); f.run(11.2); assert.ok(f.a.position.z > z + 0.3);
  const up = field(100, -1.5); const y = up.a.position.y; let top = y; tryCastSpell(up.room, 'a', { x: 0, y: -1, z: 0 }, 10); for (let t = 10.4; t < 11.4; t += 0.05) { up.run(t); top = Math.max(top, up.a.position.y); } assert.ok(top > y + 1.2, `${top - y}`);
});

test('its size is told to everyone who sees it', () => {
  const f = field(60); f.b.position.z -= 30; tryCastSpell(f.room, 'a', AHEAD, 10); f.run(10.62);
  assert.equal(serializeSnapshot(f.room, f.now()).projectiles[0].share, cannonShare(60));
});
