// Whirl Like the Wind through the real room: it goes on through machines and walls, cuts a machine once each turn, and
// its blade guards the stretch of the circle it is in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { whirlWards } from '../../shared/sim/swordTechnique.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { createSoFistication } from '../../shared/sim/soFistication.mjs';
import { createBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { createFightFlight } from '../../shared/sim/fightFlight.mjs';
import { createMedescision } from '../../shared/sim/medescision.mjs';

const WHIRL = SWORD_TECHNIQUE_CONTRACTS.whirl_wind, DT = 1 / 30;
const FLAT = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [120, 0.2, 120], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9 };

function match({ world = FLAT, prowess = 100, foe = { x: 0, y: 0, z: -60 } } = {}) {
  const room = new Room('WW1', { mode: 'FFA', worldId: 'castleward' });
  const a = room.addPlayer({ id: 'a', token: 'a', name: 'A', technique: 'whirl_wind' }, 0);
  const b = room.addPlayer({ id: 'b', token: 'b', name: 'B' }, 0);
  room.startMatch(10);
  let t = 10;
  while (room.state !== 'PLAYING' && t < 30) { t += DT; stepRoom(room, DT, t, room.world); }
  room.world = world;
  const place = (p, at, yaw) => {
    Object.assign(p, { position: { ...at }, velocity: { x: 0, y: 0, z: 0 }, impulse: { x: 0, z: 0 }, grounded: true, yaw, spawnProtectionUntil: 0, health: 1e6, maxHealth: 1e6 });
    p.input = { ...p.input, yaw, pitch: 0, forward: 0, right: 0, jump: false };
  };
  place(a, { x: 0, y: 0, z: 0 }, 0);
  a.prowess = prowess;
  place(b, foe, Math.atan2(foe.x, foe.z));   // facing him
  room.events.length = 0;
  const seen = [];
  const run = (seconds, each = () => {}) => {
    for (let i = 0; i < Math.round(seconds / DT); i += 1) { t += DT; each(t); stepRoom(room, DT, t, room.world); seen.push(...room.events.splice(0)); }
  };
  const command = (player, message) => applyRoomCommand(room, player, message, t);
  return { room, a, b, run, command, seen, place, now: () => t };
}

const MACHINES = {
  'the ram': (room, at) => { room.soFistication = createSoFistication({ ...at, heading: 0 }); return room.soFistication; },
  'the ballista': (room, at) => { room.biByeLlista = createBiByeLlista({ ...at, heading: 0 }); return room.biByeLlista; },
  'the flier': (room, at) => { room.fightFlight = createFightFlight({ ...at, heading: 0 }); return room.fightFlight; },
  'Medescision': (room, at) => { const m = createMedescision({ id: 'm1', team: null, ...at, heading: 0 }, 0); room.medescisions ??= new Map(); room.medescisions.set(m.id, m); return m; },
};
// what is left of a machine, all its parts counted
const whole = (m) => JSON.stringify([m.health, m.components, m.parts, m.piston, m.launcher, m.hp], (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));

for (const [name, build] of Object.entries(MACHINES)) {
  test(`a held Whirl beside ${name} damages it every turn and never stops for it`, () => {
    const y = match();
    const m = build(y.room, { x: 0, y: 0, z: name === 'the flier' ? -1.7 : -2.6 });   // (the flier is a metre wide)
    const before = whole(m);
    y.command(y.a, { type: 'technique', down: true });
    let most = 0;
    const states = new Set([before]);
    y.run(2.4, () => { y.place(y.a, { x: 0, y: 0, z: 0 }, 0); most = Math.max(most, y.a.swordTechnique?.revolutions ?? 0); states.add(whole(m)); });
    const cuts = y.seen.filter((e) => e.type === 'swordTechniqueWorld' && e.machine);
    assert.ok(most >= 5, `${most} turns`);
    assert.ok(cuts.length >= most - 1 && cuts.length <= most + 1, `${cuts.length} cuts over ${most} turns`);
    assert.ok(states.size >= most - 1, `${states.size - 1} times it was hurt over ${most} turns`);
    for (let i = 1; i < cuts.length; i += 1) assert.ok(cuts[i].at - cuts[i - 1].at > WHIRL.revolutionSeconds * 0.7);
  });
}

test('a wall still shelters whoever is behind it, however long the spin', () => {
  const wall = { id: 'stone', center: [0, 1, -1], size: [4, 2, 0.15] };
  const y = match({ world: { ...FLAT, solids: [wall] }, foe: { x: 0, y: 0, z: -1.7 } });
  y.command(y.a, { type: 'technique', down: true });
  y.run(2);
  assert.ok(y.seen.some((e) => e.type === 'swordTechniqueWorld' && !e.machine), 'the blade rings off the wall');
  assert.equal(y.seen.filter((e) => e.type === 'swordTechniqueHit').length, 0);
});

test('a knight is cut every turn while the Whirl is held', () => {
  const y = match({ foe: { x: 0, y: 0, z: -1.7 } });
  y.command(y.a, { type: 'technique', down: true });
  y.run(3.6, () => { y.b.position = { x: 0, y: 0, z: -1.7 }; });
  const hits = y.seen.filter((e) => e.type === 'swordTechniqueHit');
  assert.equal(hits.length, 7, 'seven turns on a full meter');
});

test('the blade guards a third of the circle, ahead of itself more than behind, and all the way round in a turn', () => {
  const y = match();
  y.command(y.a, { type: 'technique', down: true });
  y.run(DT);
  const s = y.a.swordTechnique, from = (deg, d = 2) => ({ x: Math.sin(deg * Math.PI / 180) * d, y: 0, z: -Math.cos(deg * Math.PI / 180) * d });
  const pose = { position: { x: 0, y: 0, z: 0 }, yaw: 0 };
  // (the turn begins with the blade ahead, to his left by a hair, and goes round by his right)
  const at = s.startedAt;
  assert.ok(whirlWards(y.a, from(0), at, pose), 'in front, where the blade is');
  assert.ok(whirlWards(y.a, from(60), at, pose), 'where it is about to be');
  assert.ok(!whirlWards(y.a, from(-70), at, pose), 'not where it has been');
  assert.ok(!whirlWards(y.a, from(180), at, pose), 'not behind him');
  assert.ok(whirlWards(y.a, from(180), at + WHIRL.revolutionSeconds / 2, pose), 'half a turn on, behind him');
  assert.ok(!whirlWards(y.a, from(0, 6), at, pose), 'nothing from out of reach');
  let guarded = 0;
  for (let deg = 0; deg < 360; deg += 1) if (whirlWards(y.a, from(deg), at + 0.2, pose)) guarded += 1;
  assert.ok(Math.abs(guarded - 120) <= 2, `${guarded} degrees`);
  for (let deg = 0; deg < 360; deg += 15) {
    let share = 0;
    for (let i = 0; i < 90; i += 1) if (whirlWards(y.a, from(deg), at + (i / 90) * WHIRL.revolutionSeconds, pose)) share += 1 / 90;
    assert.ok(share > 0.28 && share < 0.39, `${deg} degrees: guarded ${share.toFixed(2)} of the time`);
  }
  y.a.guardStamina = 0;
  assert.ok(!whirlWards(y.a, from(0), at, pose), 'nothing without guard left to do it with');
});

test('a sword that meets the turning blade is blocked, costs guard, and the spin goes on; one that comes in behind it lands', () => {
  let blocked = 0, landed = 0;
  // the same cut, begun at each of 24 moments through the spin's turn
  for (let i = 0; i < 24; i += 1) {
    const y = match({ foe: { x: 0, y: 0, z: -1.9 } });
    y.b.spawnProtectionUntil = 1e9;   // (only his blow is under test: he is not cut by the spin)
    const hold = () => { y.place(y.a, { x: 0, y: 0, z: 0 }, 0); y.b.position = { x: 0, y: 0, z: -1.9 }; };
    y.command(y.a, { type: 'technique', down: true });
    y.run(i * WHIRL.revolutionSeconds / 24 + DT / 2, hold);
    const stamina = y.a.guardStamina;
    y.command(y.b, { type: 'attack', down: true });
    y.run(0.7, (t) => { hold(); if (t > 0) y.command(y.b, { type: 'attack', down: false }); });
    const block = y.seen.find((e) => e.type === 'block' && e.defenderId === 'a');
    const hit = y.seen.find((e) => e.type === 'damage' && e.victimId === 'a');
    if (block) {
      blocked += 1;
      assert.ok(block.whirlBlade && block.point, 'said to be the blade\'s doing');
      assert.ok(y.a.guardStamina < stamina, 'it costs guard');
      assert.ok(y.a.swordTechnique, 'and the spin goes on');
    } else if (hit) landed += 1;
  }
  assert.ok(blocked >= 5 && landed >= 10, `${blocked} blocked, ${landed} landed of 24`);
});

test('guard spent by the turning blade breaks, and ends the spin', () => {
  const y = match({ foe: { x: 0, y: 0, z: -1.9 } });
  y.b.spawnProtectionUntil = 1e9;
  y.command(y.a, { type: 'technique', down: true });
  y.command(y.b, { type: 'attack', down: true });
  y.run(3, () => { y.place(y.a, { x: 0, y: 0, z: 0 }, 0); y.b.position = { x: 0, y: 0, z: -1.9 }; if (y.a.swordTechnique) y.a.guardStamina = Math.min(y.a.guardStamina, 5); });
  assert.ok(y.seen.some((e) => e.type === 'guardBreak' && e.defenderId === 'a' && e.whirlBlade));
  assert.equal(y.a.swordTechnique, null);
});

test('a death says whether more than one turn of the same Whirl caught them, for the feed\'s blender', () => {
  for (const [health, turns] of [[1, false], [60, true]]) {
    const y = match({ foe: { x: 0, y: 0, z: -1.7 } });
    y.b.health = y.b.maxHealth = health;
    y.command(y.a, { type: 'technique', down: true });
    y.run(3, () => { if (y.b.alive) { y.a.position = { x: 0, y: 0, z: 0 }; y.b.position = { x: 0, y: 0, z: -1.7 }; y.b.impulse = { x: 0, z: 0 }; } });
    const death = y.seen.find((e) => e.type === 'death' && e.victimId === 'b');
    assert.ok(death, `${health} health: felled`);
    assert.equal(Boolean(death.whirled), turns, `${health} health`);
  }
});
