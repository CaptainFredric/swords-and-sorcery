// Edge of Victory's second country: ten roads to a frozen lake, and more old siege machines than anybody remembers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { stepBotControllers } from '../../shared/sim/BotController.mjs';
import { navGraph, routeBetween } from '../../shared/sim/botNav.mjs';
import { arenasForMode } from '../../shared/src/modes.mjs';
import { getWorld } from '../../shared/worlds/registry.mjs';
import { COLD_SHOULDER as W, DWELLINGS, OLD_MACHINES, ROAD_LINES } from '../../shared/worlds/coldShoulder.mjs';
import { edgeCountry } from '../../shared/worlds/edgeCountries.mjs';

const match = (code) => {
  const room = new Room(code, { mode: 'EDGE_OF_VICTORY', worldId: W.id });
  room.addPlayer({ id: 'me', token: 't', name: 'Me' }, 0);
  room.provisionModeActors(0);
  room.startMatch(0);
  return room;
};
const gap = (s, x, z) => Math.hypot(Math.max(0, Math.abs(x - s.center[0]) - s.size[0] / 2), Math.max(0, Math.abs(z - s.center[2]) - s.size[2] / 2));

test('it can be chosen, and seats a knight to each of its roads, with nothing but a sword', () => {
  assert.ok(arenasForMode('EDGE_OF_VICTORY').includes(W.id));
  assert.equal(getWorld(W.id), W);
  assert.equal(edgeCountry(W.id).world, W);
  const room = match('COLD1');
  assert.equal(room.players.size, ROAD_LINES.length);
  assert.equal(new Set([...room.players.values()].map((p) => `${p.position.x},${p.position.z}`)).size, ROAD_LINES.length);
  for (const p of room.players.values()) assert.deepEqual([p.spell, p.technique, p.ultimate], [null, null, null]);
});

test('its roads are clear, no two walls share a space, and every find, road and room can be walked to', () => {
  const walls = W.solids.filter((s) => !['terrace', 'cheek'].includes(s.kind) && s.center[1] - s.size[1] / 2 < 2.2);
  for (const { name, points } of ROAD_LINES) points.slice(1).forEach(([x, z], i) => {
    const [a, b] = points[i], n = Math.ceil(Math.hypot(x - a, z - b));
    for (let k = 0; k <= n; k += 1) assert.deepEqual(walls.filter((s) => gap(s, a + (x - a) * k / n, b + (z - b) * k / n) < 1.4).map((s) => s.id), [], name);
  });
  const share = (a, b) => [0, 1, 2].every((i) => Math.abs(a.center[i] - b.center[i]) < (a.size[i] + b.size[i]) / 2 - 0.05);
  walls.forEach((a, i) => walls.slice(i + 1).forEach((b) => assert.ok(!share(a, b), `${a.id} × ${b.id}`)));
  const graph = navGraph(W), seen = new Set([0]), queue = [0];
  while (queue.length) for (const { to } of graph.links[queue.pop()]) if (!seen.has(to)) { seen.add(to); queue.push(to); }
  assert.equal(seen.size, graph.nodes.length);
  for (const p of [...W.edge.finds, ...W.spawnPoints]) assert.ok(routeBetween(W, W.spawnPoints[0], p), `a way to ${p.x},${p.z}`);
  for (const d of DWELLINGS) assert.ok(W.navigation.nodes.some((n) => n.id.startsWith(`${d.id}-`)), `a way into ${d.id}`);
});

test('its old machines stand clear of everything, and most of what is said about them is wrong', () => {
  for (const p of [...OLD_MACHINES.ballistas, ...OLD_MACHINES.rumours]) assert.deepEqual(W.solids.filter((s) => s.kind !== 'ceiling' && gap(s, p.x, p.z) < 2.9).map((s) => s.id), [], p.id);
  const rams = [...match('COLD2').machines.values()].filter((m) => /ram/.test(m.id));
  assert.ok(rams.length > 0 && rams.length < OLD_MACHINES.rumours.length, `${rams.length} of ${OLD_MACHINES.rumours.length}`);
});

test('ten knights fight it out to one', { timeout: 60000 }, () => {
  const room = match('COLD7');
  Object.assign(room.players.get('me'), { actorKind: 'bot', botSkill: 'knight', rivalIndex: 0 });
  let t = 0;
  for (; t < 300 && room.state === 'PLAYING'; t += 1 / 30) {
    stepBotControllers(room, t, room.world, { targetKinds: ['human', 'bot'] });
    stepRoom(room, 1 / 30, t, room.world);
    room.events.length = 0;
  }
  assert.equal(room.finishReason, 'last-knight-standing');
});
