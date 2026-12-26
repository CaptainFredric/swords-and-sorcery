import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { applyDamage, killPlayer, stepRoom } from '../../shared/sim/combat.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { EDGE_DUEL, edgeDuelOf } from '../../shared/sim/edgeDuels.mjs';
import { edgePresentedRingOf } from '../../shared/src/edgeBoundary.mjs';
import { edgeBotGoal, stepBotControllers } from '../../shared/sim/BotController.mjs';

const TICK = 1 / 30;
const open = { floors: [{ center: [0, -.1, 0], size: [400, .2, 400], y: 0 }], ramps: [], solids: [], navigation: { nodes: [] }, abyssY: -20 };

/** An open field, everyone still, two of them `x` and `x + 3` metres out from the middle of an `r` metre ring. */
function field({ r = 30, x = 24 } = {}) {
  const room = new Room('DUEL1', { mode: GAME_MODES.EDGE_OF_VICTORY, worldId: 'ruined-keep' });
  room.addPlayer({ id: 'one', token: 'a', name: 'One' }, 0);
  room.addPlayer({ id: 'two', token: 'b', name: 'Two' }, 0);
  room.addPlayer({ id: 'three', token: 'c', name: 'Three' }, 0);
  room.startMatch(0);
  const edge = room.edgeOfVictory, c = edge.center;
  edge.config = { ...edge.config, stages: [{ second: 0, radius: r }, { second: 999, radius: r }] };
  edge.radius = r;
  const put = (id, dx, dz = 0) => { const p = room.players.get(id); p.position = { x: c.x + dx, y: 0, z: c.z + dz }; p.grounded = true; p.velocity = { x: 0, y: 0, z: 0 }; p.input = { ...p.input, forward: 0, right: 0 }; return p; };
  const one = put('one', x), two = put('two', x + 3), three = put('three', 0, 4);
  for (const p of room.players.values()) if (!['one', 'two', 'three'].includes(p.id)) killPlayer(room, p.id, null, 'sword', .1);
  room.world = open;
  let now = 10;
  const run = (sec, each = null) => { for (const end = now + sec; now < end - 1e-6;) { now += TICK; each?.(now); room.world = open; stepRoom(room, TICK, now, open); } };
  const hurt = (by, whom, amount = 2) => applyDamage(room, by, whom, amount, 'sword', now);
  return { room, edge, c, one, two, three, put, run, hurt, now: () => now };
}
const far = (p, c) => Math.hypot(p.position.x - c.x, p.position.z - c.z);

test('it takes both of them to start one, close together and near the ring', () => {
  const one = field(); one.hurt('one', 'two'); one.run(.2);
  assert.equal(one.edge.duels.length, 0, 'one of them has only been hit');
  one.hurt('two', 'one'); one.run(.1);
  assert.deepEqual([...one.edge.duels[0].pair].sort(), ['one', 'two']);
  const middle = field({ x: 2 }); middle.hurt('one', 'two'); middle.hurt('two', 'one'); middle.run(.2);
  assert.equal(middle.edge.duels.length, 0, 'out in the middle there is no boundary to feel');
  const apart = field(); apart.put('one', 14); apart.hurt('one', 'two'); apart.hurt('two', 'one'); apart.run(.2);
  assert.equal(apart.edge.duels.length, 0, 'across the field from each other');
  const late = field(); late.hurt('one', 'two'); late.run(EDGE_DUEL.mutualSec + .5); late.hurt('two', 'one'); late.run(.2);
  assert.equal(late.edge.duels.length, 0, 'a blow long since answered');
});

test('it closes on the two of them, holds both, and hurts neither', () => {
  const f = field(); f.hurt('one', 'two'); f.hurt('two', 'one'); f.run(.1);
  const duel = f.edge.duels[0], health = [f.one.health, f.two.health], wide = duel.radius;
  // one of them walks away the whole time, and the other touches him now and then only in passing
  f.run(20, (now) => { duel.touchedAt = now; f.one.input = { ...f.one.input, forward: 1, yaw: Math.PI / 2 }; });
  assert.ok(duel.radius < wide - 2, `${wide} to ${duel.radius}`);
  assert.ok(far(f.one, duel.center) <= duel.radius + .05, `held: ${far(f.one, duel.center)} of ${duel.radius}`);
  assert.ok(far(f.two, duel.center) <= duel.radius + .05);
  assert.ok(f.one.health >= health[0] && f.two.health >= health[1]);
});

test('the field may close past them while they are at it, and anyone else comes and goes', () => {
  const f = field(); f.hurt('one', 'two'); f.hurt('two', 'one'); f.run(.1);
  const duel = f.edge.duels[0];
  f.edge.config.stages = [{ second: 0, radius: 12 }, { second: 999, radius: 12 }];
  f.run(4, (now) => { duel.touchedAt = now; });
  assert.ok(far(f.one, f.c) > 18 && far(f.two, f.c) > 18, 'neither has been brought in');
  f.edge.config.stages = [{ second: 0, radius: 30 }, { second: 999, radius: 30 }];
  f.put('three', 25.5, 1);
  f.run(3, (now) => { duel.touchedAt = now; f.three.input = { ...f.three.input, forward: 1, yaw: Math.PI / 2 }; });
  assert.ok(far(f.three, duel.center) > duel.radius + 1, 'a third walks straight out of it');
});

test('whoever is left belongs to the field again', () => {
  const f = field(); f.hurt('one', 'two'); f.hurt('two', 'one'); f.run(.1);
  killPlayer(f.room, 'two', 'one', 'sword', f.now());
  f.room.events.length = 0;
  f.edge.config.stages = [{ second: 0, radius: 12 }, { second: 999, radius: 12 }];
  f.run(.1);
  assert.equal(f.edge.duels.length, 0);
  f.run(8);
  assert.ok(far(f.one, f.c) <= 12, `back inside: ${far(f.one, f.c)}`);
});

test('nobody hides in one: left alone, it lets go, and not again at once', () => {
  const f = field(); f.hurt('one', 'two'); f.hurt('two', 'one'); f.run(.1);
  f.run(EDGE_DUEL.stallSec + .3);
  assert.equal(f.edge.duels.length, 0);
  f.hurt('one', 'two'); f.hurt('two', 'one'); f.run(.2);
  assert.equal(f.edge.duels.length, 0, 'the same two, straight away');
  const g = field(); g.hurt('one', 'two'); g.hurt('two', 'one'); g.run(.1);
  g.run(EDGE_DUEL.mostSec + .5, (now) => { for (const d of g.edge.duels) d.touchedAt = now; });
  assert.equal(g.edge.duels.length, 0, 'nor by tapping at each other for ever');
});

test('everyone is told of it, and the two of them predict their own ring', () => {
  const f = field(); f.hurt('one', 'two'); f.hurt('two', 'one'); f.run(1);
  const seen = serializeSnapshot(f.room, f.now(), 'three').edgeOfVictory;
  assert.equal(seen.duels.length, 1);
  const own = edgePresentedRingOf(seen, 'one', f.now()), field_ = edgePresentedRingOf(seen, 'three', f.now());
  assert.ok(Math.abs(own.radius - edgeDuelOf(f.edge, 'one').radius) < .05);
  assert.equal(field_.radius, 30);
  assert.equal(edgeBotGoal(f.room, f.one, ['human', 'bot'], f.now()), null, 'a bot in one has nowhere else to be');
});

test('a whole match of them still finishes, on every ground', () => {
  for (const [worldId, bots] of [['standing-ground', 11], ['ruined-keep', 3]]) {
    const room = new Room('DUEL2', { mode: GAME_MODES.EDGE_OF_VICTORY, worldId });
    room.addPlayer({ id: 'me', token: 'x', name: 'Me' }, 0);
    room.provisionModeActors(0);
    room.startMatch(0);
    room.players.get('me').actorKind = 'bot';
    let now = 0, seed = 7, duels = 0;
    const ended = {}, random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    while (room.state === 'PLAYING' && now < 420) {
      now += TICK;
      stepBotControllers(room, now, room.world, { random, targetKinds: ['human', 'bot'] });
      stepRoom(room, TICK, now, room.world);
      for (const e of room.events) if (e.type === 'edgeDuel') duels += 1; else if (e.type === 'edgeDuelEnded') ended[e.reason] = (ended[e.reason] ?? 0) + 1;
      room.events.length = 0;
    }
    if (process.env.EDGE_DUEL_REPORT) console.log(worldId, room.state, now.toFixed(0), 'duels', duels, ended);
    assert.equal(room.state, 'FINISHED', `${worldId} with ${bots} bots after ${now.toFixed(0)} s`);
  }
});
