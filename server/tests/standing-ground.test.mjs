import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { killPlayer, stepRoom } from '../../shared/sim/combat.mjs';
import { stepBotControllers } from '../../shared/sim/BotController.mjs';
import { navGraph, routeBetween } from '../../shared/sim/botNav.mjs';
import { edgeStagesToward } from '../../shared/sim/edgeOfVictory.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { EDGE_RESOLVE, edgeCenterAt, edgeNextRing, edgeRadiusAt, edgeResolve } from '../../shared/src/edgeBoundary.mjs';
import { edgePlace, ordinal } from '../../shared/src/edgePlaces.mjs';
import { arenasForMode } from '../../shared/src/modes.mjs';
import { createMovementState, movePlayer } from '../../shared/src/movement.mjs';
import { getWorld } from '../../shared/worlds/registry.mjs';
import { ROAD_LINES, STANDING_GROUND as W } from '../../shared/worlds/standingGround.mjs';
import { knightToWatch, killerCamPolicy } from '../../client/game/deathCam.mjs';
import { ARRIVAL_MS, createArrival } from '../../client/game/arrivalView.mjs';

const match = (code = 'FIELD1') => {
  const room = new Room(code, { mode: 'EDGE_OF_VICTORY', worldId: W.id });
  room.addPlayer({ id: 'me', token: 't', name: 'Me' }, 0);
  room.provisionModeActors(0);
  room.startMatch(0);
  return room;
};
const above = (s, y) => s.center[1] + s.size[1] / 2 > y + 0.1;

test('the Standing Ground is the mode\'s first ground and seats twelve, each on his own road, facing in', () => {
  assert.equal(arenasForMode('EDGE_OF_VICTORY')[0], W.id);
  assert.equal(getWorld(W.id), W);
  const room = match();
  assert.equal(room.players.size, 12);
  const roads = new Set();
  for (const p of room.players.values()) {
    const at = W.spawnPoints.find((s) => Math.hypot(s.x - p.position.x, s.z - p.position.z) < 0.01);
    roads.add(at.road);
    const inward = -Math.sin(p.yaw) * -p.position.x + -Math.cos(p.yaw) * -p.position.z;
    assert.ok(inward > 100, `${at.road} looks down its road`);
  }
  assert.equal(roads.size, 12);
});

test('a knight comes by another road in another match', () => {
  const road = (code) => { const p = match(code).players.get('me').position; return `${p.x},${p.z}`; };
  assert.ok(new Set(['A1', 'B2', 'C3', 'D4', 'E5', 'F6'].map(road)).size > 2);
});

test('nothing blocks a road, a find or a place to arrive, no two things share a space, and every place can be walked to', () => {
  // (what is over a knight's head blocks nothing)
  const walls = W.solids.filter((s) => !['terrace', 'cheek'].includes(s.kind) && s.center[1] - s.size[1] / 2 < 2.2);
  const gap = (s, x, z) => Math.hypot(Math.max(0, Math.abs(x - s.center[0]) - s.size[0] / 2), Math.max(0, Math.abs(z - s.center[2]) - s.size[2] / 2));
  for (const { name, points } of ROAD_LINES) points.slice(1).forEach(([x, z], i) => {
    const [a, b] = points[i], n = Math.ceil(Math.hypot(x - a, z - b));
    for (let k = 0; k <= n; k += 1) assert.deepEqual(walls.filter((s) => gap(s, a + (x - a) * k / n, b + (z - b) * k / n) < 1.4).map((s) => s.id), [], name);
  });
  const places = [...W.edge.finds, ...W.spawnPoints];
  for (const p of places) assert.deepEqual(W.solids.filter((s) => gap(s, p.x, p.z) < 0.6 && above(s, p.y ?? 0) && s.center[1] - s.size[1] / 2 < (p.y ?? 0) + 2).map((s) => s.id), [], `${p.x},${p.z}`);
  const share = (a, b) => [0, 1, 2].every((i) => Math.abs(a.center[i] - b.center[i]) < (a.size[i] + b.size[i]) / 2 - 0.05);
  walls.forEach((a, i) => walls.slice(i + 1).forEach((b) => assert.ok(!share(a, b), `${a.id} × ${b.id}`)));
  const graph = navGraph(W), seen = new Set([0]), queue = [0];
  while (queue.length) for (const { to } of graph.links[queue.pop()]) if (!seen.has(to)) { seen.add(to); queue.push(to); }
  assert.equal(seen.size, graph.nodes.length);
  for (const p of places) assert.ok(routeBetween(W, W.spawnPoints[0], p), `a way to ${p.x},${p.z}`);
});

test('every coming ring lies wholly inside the one before it, wherever the last ground is', () => {
  for (const ground of W.edge.lastGrounds) {
    const stages = edgeStagesToward(W.edge.stages, W.edge.center, ground);
    for (let t = 1; t <= 260; t += 1) {
      const a = edgeCenterAt(t - 1, stages), b = edgeCenterAt(t, stages);
      assert.ok(Math.hypot(b.x - a.x, b.z - a.z) + edgeRadiusAt(t, stages) <= edgeRadiusAt(t - 1, stages) + 1e-6, `${JSON.stringify(ground)} at ${t}s`);
    }
    const last = edgeCenterAt(999, stages);
    assert.ok(Math.hypot(last.x - ground.x, last.z - ground.z) < 0.01);
    assert.equal(edgeNextRing(999, stages), null);
    const next = edgeNextRing(0, stages);
    assert.equal(next.radius, 86);
    assert.equal(next.closesAt, 30, 'the coming ring is told while this one holds');
  }
});

test('his own stride fails him toward the edge, never away from it or along it, and nobody else pushes him slower', () => {
  const edge = { center: { x: 0, z: 0 }, radius: 100 };
  assert.equal(edgeResolve({ x: 50, z: 0 }, edge), 1);
  assert.ok(edgeResolve({ x: 99, z: 0 }, edge) < 0.5);
  assert.ok(edgeResolve({ x: 99.9, z: 0 }, edge) >= EDGE_RESOLVE.least - 1e-9);
  const open = { id: 'open', solids: [], floors: [{ id: 'f', center: [0, -0.5, 0], size: [400, 1, 400], y: 0 }], ramps: [], bounds: { minX: -200, maxX: 200, minZ: -200, maxZ: 200 }, edgeBoundary: edge };
  const walk = (input) => {
    let s = createMovementState({ x: 97, y: 0, z: 0 });
    for (let i = 0; i < 12; i += 1) s = movePlayer(s, { forward: 1, right: 0, jump: false, sprint: false, ...input }, 1 / 30, i / 30, open);
    return s.position;
  };
  const out = walk({ yaw: -Math.PI / 2 }).x - 97, back = 97 - walk({ yaw: Math.PI / 2 }).x, along = Math.abs(walk({ yaw: 0 }).z);
  assert.ok(out < back * 0.8, `out ${out.toFixed(2)} m, back ${back.toFixed(2)} m`);
  assert.ok(along > back * 0.95);
});

test('once every player is out the field is watched a while, then the places are told as they stand', () => {
  const room = match();
  killPlayer(room, 'me', [...room.players.values()].find((p) => p.actorKind === 'bot').id, 'sword', 1);
  assert.equal(edgePlace(serializeSnapshot(room, 1, 'me').edgeOfVictory, 'me'), 12);
  let t = 1;
  for (; t < 60 && room.state === 'PLAYING'; t += 1 / 30) stepRoom(room, 1 / 30, t, room.world);
  assert.equal(room.state, 'FINISHED');
  assert.equal(room.finishReason, 'the-field-fights-on');
  assert.equal(room.winnerId, null);
  assert.ok(t > 40 && t < 50, `after ${t.toFixed(1)} s`);
});

test('or as soon as they have seen enough of it; not before they are out', () => {
  const room = match(), say = (at) => applyRoomCommand(room, room.players.get('me'), { type: 'edgeSeen' }, at);
  say(0.5);
  killPlayer(room, 'me', [...room.players.values()].find((p) => p.actorKind === 'bot').id, 'sword', 1);
  let t = 1;
  for (; t < 6; t += 1 / 30) stepRoom(room, 1 / 30, t, room.world);
  assert.equal(room.state, 'PLAYING');
  assert.ok(serializeSnapshot(room, t, 'me').edgeOfVictory.watchedFrom > 0);
  say(t);
  stepRoom(room, 1 / 30, t, room.world);
  assert.equal(room.finishReason, 'the-field-fights-on');
});

test('eleven rivals fight it out to one, inside the ring', { timeout: 60000 }, () => {
  const room = match('BOTS7');
  Object.assign(room.players.get('me'), { actorKind: 'bot', botSkill: 'knight', rivalIndex: 0 });
  let t = 0;
  for (; t < 300 && room.state === 'PLAYING'; t += 1 / 30) {
    stepBotControllers(room, t, room.world, { targetKinds: ['human', 'bot'] });
    stepRoom(room, 1 / 30, t, room.world);
    room.events.length = 0;
    const edge = room.edgeOfVictory;
    for (const p of room.players.values()) if (p.alive) assert.ok(Math.hypot(p.position.x - edge.center.x, p.position.z - edge.center.z) <= edge.radius + 0.5);
  }
  assert.equal(room.finishReason, 'last-knight-standing');
  assert.ok(t > 45, `the opening is not a brawl (${t.toFixed(0)} s)`);
});

test('places, whom the fallen watch, and the way he arrives', () => {
  const edge = { eliminated: [{ id: 'a' }, { id: 'b' }], remaining: ['c', 'd'] };
  assert.deepEqual(['a', 'b', 'c'].map((id) => edgePlace(edge, id)), [4, 3, 1]);
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal), ['1ST', '2ND', '3RD', '4TH', '11TH', '12TH', '13TH', '21ST']);
  const at = (id, alive = true) => ({ id, alive, position: { x: 0, y: 0, z: 0 } });
  assert.equal(killerCamPolicy('EDGE_OF_VICTORY').then, 'standing');
  assert.equal(knightToWatch([at('me', false), at('x'), at('k')], { id: 'me' }, null, 'k').id, 'k');
  assert.equal(knightToWatch([at('me', false), at('x'), at('k', false)], { id: 'me' }, 'k', 'k').id, 'x');
  for (const s of W.spawnPoints) {
    const view = createArrival({ spot: s, yaw: s.yaw, radius: 130 });
    const end = view.sample(ARRIVAL_MS - 1);
    assert.ok(Math.hypot(end.pos.x - s.x, end.pos.z - s.z) < 6, 'it comes down to his own shoulders');
    for (let ms = 0; ms < ARRIVAL_MS; ms += 60) assert.ok(view.sample(ms).pos.y > 2);
    assert.equal(view.sample(ARRIVAL_MS), null);
  }
});
