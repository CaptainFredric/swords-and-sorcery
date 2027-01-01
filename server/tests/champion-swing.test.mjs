// How a champion of Stabborn fights (shared/src/champion.mjs): strikes that are out at once with a gap between them, and a
// Dash that is a bolt. The server and the arms ahead of it must have the same strikes at the same moments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { stepRoom, tryDash, tryUltimate } from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { CHAMPION, CHAMPION_AIR, CHAMPION_BOLT, CHAMPION_MOVE, CHAMPION_SWING } from '../../shared/src/champion.mjs';
import { CHIVALRY_CHAIN, strikeContact, swiftAge } from '../../shared/src/combat.mjs';
import { MOVEMENT, SPRINT } from '../../shared/src/movement.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { LocalSwordChain } from '../../client/game/localSwordChain.mjs';

const T = 10, DT = 1 / 60, FREE = T + CHAMPION.freeSec + 0.2;
function champion({ endhanced = true } = {}) {
  const room = new Room({ code: 'SWIFT', mode: GAME_MODES.DUEL }); room.state = 'PLAYING';
  room.world = { floors: [{ center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], solids: [], ramps: [], abyssY: -30, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }] };
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100, yaw: 0, pitch: 0 });
  Object.assign(a, { spell: 'endhance', spellReadyAt: 0, ultimate: 'chivalry', preparedSpells: ['fireball', 'frostfire', 'gale'], prowess: 100, endhanced }); Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, { x: 0, y: 0, z: -40 });
  assert.ok(tryUltimate(room, 'a', T)); let now = T; const events = [];
  const step = () => { now += DT; stepRoom(room, DT, now); events.push(...room.events.splice(0)); return now; };
  while (now < FREE - 1e-9) step();
  if (a.ultimateState.champion) a.ultimateState.champion.spent = { attack: true, dash: true, spell: true, technique: true }; // (the first of each is a scene: champion-firsts.test.mjs)
  return { room, a, b, step, events, now: () => now };
}
function play(presses, seconds, more = {}) {
  const f = champion(more), arms = new LocalSwordChain(), mine = [], served = [], ages = []; arms.swift = true; arms.hymnZero = T + CHAMPION.freeSec; arms.form = CHIVALRY_CHAIN; arms.oneTempo = true;
  const button = presses.flatMap(([down, up]) => [[down, true], [up, false]]), from = f.now(); let was = 0, key = null, seen = '';
  while (f.now() < from + seconds) {
    const now = f.now() + DT;
    while (button.length && from + button[0][0] <= now) { const [at, down] = button.shift(); arms[down ? 'press' : 'release'](from + at); applyRoomCommand(f.room, f.a, { type: 'attack', down, clientTime: from + at }, now); }
    const chain = arms.step(now); if (chain && chain.key !== key) { key = chain.key; was = 0; } if (chain && chain.landed > was) { mine.push(now - from); was = chain.landed; }
    f.step(); const count = f.a.attackLanded ?? 0, mark = `${f.a.attackKey}:${count}`; if (count && mark !== seen) { seen = mark; served.push(now - from); }
    if (f.a.attackActive) ages.push({ key: f.a.attackKey, now, told: serializeSnapshot(f.room, now).players.find((p) => p.id === 'a') });
  }
  return { ...f, mine, served, ages, from };
}
const gaps = (list) => list.slice(1).map((t, i) => t - list[i]);

test('a strike is out at once, and the next not before its gap is over, held or hammered', () => {
  for (const presses of [[[0, 4]], Array.from({ length: 40 }, (_, i) => [i * 0.1, i * 0.1 + 0.05])]) {
    const { served } = play(presses, 4);
    assert.ok(served[0] <= 0.12, `first ${served[0]}`); assert.ok(served.length >= 6, String(served));
    if (presses.length === 1) {
      for (const t of served.slice(1)) assert.ok(Math.abs((t+.2)/.66-Math.round((t+.2)/.66)) < .04, String(served));
    } else assert.ok(gaps(served).some(g => g < .51));
  }
  // (an ordinary Spells & Chivalry is as it was)
  const plain = play([[0, 4]], 4, { endhanced: false }).served; assert.ok(plain[0] > 0.38, String(plain[0]));
});

test('pressed again once he is done, it is out at once again', () => {
  const { served } = play([[0, 0.05], [1, 1.05], [2, 2.05]], 3); assert.equal(served.length, 3, String(served));
  served.forEach((at, i) => assert.ok(at - i <= 0.12, String(served)));
});

test('the arms and the server have the same strikes at the same moments', () => {
  let seed = 11; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 25; round += 1) {
    const presses = []; let t = 0; while (t < 3) { const held = random() < 0.6 ? 0.04 + random() * 0.1 : 0.2 + random(); presses.push([t, t + held]); t += held + 0.05 + random() * 0.5; }
    const { mine, served } = play(presses, 4.5); assert.equal(mine.length, served.length, `${mine} / ${served}`); mine.forEach((at, i) => assert.ok(Math.abs(at - served[i]) < 0.035, `${mine} / ${served}`));
  }
});

test('whoever is told of him a moment late sees his chain go forward and never back', () => {
  const { ages } = play([[0, 3]], 3); let last = -1, key = null;
  for (let i = 0; i < ages.length; i += 3) for (let k = 0; k < 3; k += 1) {
    const { told, now } = ages[i]; if (told.attackKey !== key) { key = told.attackKey; last = -1; }
    const age = swiftAge(told, now + k * DT); assert.ok(age >= last - 0.03, `${last} -> ${age}`); last = Math.max(last, age);
  }
  for (const { told } of ages) if (told.attackLanded === told.attackCommitted) { const at = strikeContact(told, told.attackCommitted - 1); assert.ok(Number.isFinite(at)); }
});

test('it lands on whoever is there, for what a strike of his ever does', () => {
  const f = champion(); Object.assign(f.b.position, { x: 0, y: 0, z: -1.9 }); f.b.yaw = Math.PI; f.b.guarding = false; const at = f.now();
  applyRoomCommand(f.room, f.a, { type: 'attack', down: true, clientTime: at }, at); while (f.now() < at + 0.3) f.step();
  const hit = f.events.find((e) => e.type === 'swordHit' && e.targetId === 'b'); assert.ok(hit, f.events.map((e) => e.type).join()); assert.ok(hit.at - at < 0.2, String(hit.at - at)); assert.ok(f.b.health < 85 && f.b.health > 60, String(f.b.health));
});

test('his Dash is a bolt: straight on, much further, and soon again', () => {
  const run = (more) => { const f = champion(more), z = f.a.position.z, at = f.now(); assert.ok(tryDash(f.room, 'a', { x: 0, z: -1 }, at)); while (f.now() < at + 0.5) f.step(); return { ...f, far: z - f.a.position.z, at }; };
  const bolt = run(), plain = run({ endhanced: false });
  assert.ok(bolt.far > plain.far * 1.4 && bolt.far > MOVEMENT.dashDistance * 1.7, `${bolt.far} / ${plain.far}`); assert.ok(!bolt.a.dashFlip);
  assert.equal(bolt.events.find((e) => e.type === 'dash').bolt, true); assert.equal(plain.events.find((e) => e.type === 'dash').bolt, undefined);
  assert.ok(!tryDash(bolt.room, 'a', { x: 0, z: -1 }, bolt.now())); while (bolt.now() < bolt.at + CHAMPION_BOLT.cooldown + 0.05) bolt.step(); assert.ok(tryDash(bolt.room, 'a', { x: 0, z: -1 }, bolt.now()));
  assert.ok(CHAMPION_SWING.every > 0.5);
});

test('his base pace beats normal walk and sprint matches normal sprint (leaving Dash meaningful)', () => {
  assert.ok(CHAMPION_MOVE.runSpeed > 7.5 && CHAMPION_MOVE.runSpeed < SPRINT.speed);
  assert.ok(CHAMPION_MOVE.sprintSpeed === SPRINT.speed);
  const stride = (more, sprint) => {
    const f = champion(more), z0 = f.a.position.z, at = f.now();
    f.a.input = { forward: 1, right: 0, jump: false, crouch: false, sprint, yaw: 0, pitch: 0 };
    while (f.now() < at + 1.0) f.step();
    return z0 - f.a.position.z;
  };
  const plainRun = stride({ endhanced: false }, false);
  const champRun = stride({ endhanced: true }, false);
  const champSprint = stride({ endhanced: true }, true);
  assert.ok(champRun > plainRun * 1.15, `run ${champRun} vs ${plainRun}`);
  assert.ok(champSprint > champRun * 1.15, `sprint ${champSprint} vs ${champRun}`);
});

test('his bolt Dash travels in any 3D direction in space, while ordinary Dash stays horizontal', () => {
  // Sideways-upward 3D bolt vaults cleanly without rocketing into space
  const f = champion(), at = f.now();
  assert.ok(tryDash(f.room, 'a', { x: 0.7, y: 0.6, z: -0.3 }, at));
  assert.ok(f.a.dashBolt && f.a.dashDir.y > 0.45 && f.a.dashDir.x > 0.45, JSON.stringify(f.a.dashDir));
  while (f.now() < at + 0.16) f.step();
  assert.ok(f.a.position.x > 2.5 && f.a.position.y > 2.0 && f.a.position.y < 6.0 && f.a.position.z < -1.0, JSON.stringify(f.a.position));
  while (f.now() < at + 0.25) f.step();
  assert.ok(f.a.velocity.y <= CHAMPION_AIR.exitUp + 0.05, `exit vy ${f.a.velocity.y}`);
  // Straight-up bolt stays bounded well below orbital launch
  const up = champion(), uAt = up.now();
  assert.ok(tryDash(up.room, 'a', { x: 0, y: 1, z: 0 }, uAt));
  let maxY = 0;
  while (up.now() < uAt + 1.2) { up.step(); if (up.a.position.y > maxY) maxY = up.a.position.y; }
  assert.ok(maxY > 3.0 && maxY < 6.5, `maxY=${maxY}`);
  // Airborne downward dive bolt
  const dive = champion(), dAt = dive.now();
  dive.a.position.y = 8; dive.a.grounded = false;
  assert.ok(tryDash(dive.room, 'a', { x: 0, y: -0.8, z: -0.6 }, dAt));
  while (dive.now() < dAt + 0.15) dive.step();
  assert.ok(dive.a.position.y < 3.5 && dive.a.position.z < -3.0, JSON.stringify(dive.a.position));
  // Ordinary non-champion dash ignores vertical component
  const plain = champion({ endhanced: false }), pAt = plain.now();
  assert.ok(tryDash(plain.room, 'a', { x: 0, y: 0.9, z: -0.4 }, pAt));
  assert.equal(plain.a.dashBolt, false);
  assert.equal(plain.a.dashDir.y, undefined);
});

test('the fourth bar is three mirrored cuts on the server clock', () => {
  const {events} = play([[0,5.2]],5.2);
  const arcs = events.filter(e=>e.type==='championFlurry');
  assert.deepEqual(arcs.map(e=>e.index), [0,1,2,0,1,2]);
  arcs.forEach(({at},i)=> assert.ok(Math.abs(at-T-CHAMPION.freeSec-(3+4*Math.floor(i/3))*.66+.0825-(i%3)*.2475)<1e-6));
  assert.ok(!play([[0,4]],4,{endhanced:false}).events.some(e=>e.type==='championFlurry'));
});
