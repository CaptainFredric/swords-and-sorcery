import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { applyDamage, beginAttack, stepRoom } from '../../shared/sim/combat.mjs';
import { WHITE_FLAG, setWhiteFlagDefeatChance } from '../../shared/src/whiteFlag.mjs';

const world = { floors: [{ id: 'floor', center: [0, -.1, 0], size: [80, .2, 80], y: 0 }], ramps: [], solids: [], abyssY: -9 };
const TICK = 1 / 30;
function surrendered({ apart = 2.2, guard = false, attack = false, health = 60 } = {}) {
  const room = new Room('GFLAG');
  for (const id of ['a', 'b']) room.addPlayer({ id, token: id, name: id }, 0);
  room.startMatch(1);
  const a = room.players.get('a'), b = room.players.get('b');
  for (const p of [a, b]) { p.spawnProtectionUntil = 0; p.history = []; }
  Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, { x: 0, y: 0, z: -apart });
  a.yaw = a.input.yaw = 0; a.health = health; a.lastDamageAt = -Infinity;
  let now = 10;
  stepRoom(room, TICK, now, world);
  applyDamage(room, 'a', 'b', 500, 'sword', now);
  b.respawnAt = Infinity;
  const seen = [], kills = a.kills;
  for (let i = 0; i < 170; i += 1) {
    now += TICK;
    if (attack && !a.attackActive) beginAttack(room, 'a', now);
    if (guard) { a.guarding = true; a.guardStartedAt ??= now; a.stamina = 100; }
    stepRoom(room, TICK, now, world);
    seen.push(...room.events.splice(0));
  }
  return { room, a, b, kills, hits: seen.filter((e) => e.type === 'flagHit'), seen };
}

test('a knight with the white flag fights on: his flag lands and does nothing, not even to hold back their healing', () => {
  try {
    setWhiteFlagDefeatChance(1);
    const { a, hits, seen } = surrendered();
    const swats = hits.filter((e) => e.playerId === 'b' && e.targetId === 'a');
    assert.ok(swats.length >= 3, `${swats.length} in five seconds`);
    assert.ok(swats.every((e) => e.outcome === 'swat'));
    for (let i = 1; i < swats.length; i += 1) assert.ok(Math.abs(swats[i].at - swats[i - 1].at - WHITE_FLAG.swingEvery) < 0.15);
    assert.ok(a.health > 60, `healing all the while (${a.health.toFixed(1)})`);
    assert.equal(seen.filter((e) => e.type === 'damage' && e.victimId === 'a').length, 0);
    assert.ok(surrendered({ guard: true }).hits.every((e) => e.outcome === 'guarded'));
    assert.equal(surrendered({ apart: 6 }).hits.length, 0, 'out of reach, he only waves');
  } finally { setWhiteFlagDefeatChance(null); }
});

test('and can be fought: cuts at him land or are parried, and are worth nothing', () => {
  try {
    setWhiteFlagDefeatChance(1);
    const { a, b, kills, hits } = surrendered({ attack: true });
    const cuts = hits.filter((e) => e.playerId === 'a');
    assert.ok(cuts.length >= 3, `${cuts.length}`);
    assert.ok(cuts.every((e) => ['struck', 'parried'].includes(e.outcome)));
    assert.equal(a.kills, kills); assert.equal(b.alive, false);
    setWhiteFlagDefeatChance(0);
    assert.equal(surrendered({ attack: true }).hits.length, 0, 'the ordinary dead are left alone');
  } finally { setWhiteFlagDefeatChance(null); }
});
