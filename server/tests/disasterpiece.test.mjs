// Disasterpiece: one All-Natural Disaster after another (shared/src/disasterpiece.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { beginAttack, endAttack, setGuard, staggerBy, stepRoom, tryCastSpell, tryDash } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { swordInHand } from '../../shared/src/thrownSword.mjs';
import { proofRefusal } from '../../shared/src/greatSunder.mjs';
import { PIECE, pieceBeats, pieceLeft, pieceLit, pieceScene, pieceSlams } from '../../shared/src/disasterpiece.mjs';

const none = { fire: 0, frost: 0, gale: 0, lightning: 0, steel: 0 }, full = { fire: 2, frost: 2, gale: 2, lightning: 2, steel: 2 };
function field(tiers = {}, more = {}) {
  const room = new Room({ code: 'PIECE', mode: GAME_MODES.DUEL }); room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100 });
  Object.assign(a, { spell: 'endhance', spellReadyAt: 0, ultimate: 'one_hit_of_wonders', prowess: 100, yaw: 0, oneHitInfusions: { ...none, ...tiers } }, more);
  Object.assign(b, { position: { x: a.position.x + 60, y: a.position.y, z: a.position.z } });
  a.yaw = Math.atan2(a.position.x, a.position.z); // (toward the middle: there is room to go)
  const said = [], hold = { forward: 0, right: 0, jump: false, sprint: false }; let now = 10;
  const run = (until, each = null) => { while (now < until - 1e-9) { now += 1 / 60; a.input = { ...a.input, ...hold, yaw: a.yaw, pitch: a.pitch ?? 0 }; b.input = { ...b.input, forward: 0, right: 0, jump: false, sprint: false, yaw: b.yaw, pitch: 0 }; each?.(now); room.events = []; stepRoom(room, 1 / 60, now); said.push(...room.events); room.events = []; } };
  const beats = pieceBeats({ ...none, ...tiers });
  return { room, a, b, run, hold, beats, blow: 10 + beats.blow, begin: () => tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10), types: (type) => said.filter((e) => e.type === type), now: () => now,
    press: (sec = 0.05) => { room.events = []; const ok = beginAttack(room, 'a', now); said.push(...room.events); run(now + sec); room.events = []; endAttack(room, 'a', now); said.push(...room.events); return ok; } };
}

test('one Disaster, and one more for every element, Half or Full; the scene is the longer for each', () => {
  assert.equal(pieceSlams(none), 1); assert.equal(pieceSlams({ ...none, fire: 1 }), 2); assert.equal(pieceSlams({ ...none, fire: 2, gale: 1 }), 3); assert.equal(pieceSlams(full), 6);
  const lengths = [none, { ...none, fire: 1 }, { ...none, fire: 1, frost: 1, lightning: 1 }, full].map((t) => pieceBeats(t).blow);
  assert.ok(lengths.every((l, i) => !i || l > lengths[i - 1])); assert.ok(lengths[0] > 1.8 && lengths[3] < 6, String(lengths));
  assert.equal(pieceBeats(full).tense.at(-1).element, 'steel'); assert.ok(pieceBeats(full).spin && !pieceBeats({ ...full, steel: 0 }).spin);
  assert.deepEqual(pieceLit(full, PIECE.stanceSec + 0.01), { fire: 2 });
});

test('its key wants a full measure, All-Natural Disaster to put it into, and feet on the ground', () => {
  assert.equal(proofRefusal({ ultimate: 'one_hit_of_wonders', prowess: 100, grounded: true }), null);
  assert.equal(proofRefusal({ ultimate: 'vortex', prowess: 100 }), 'ultimate'); assert.equal(proofRefusal({ ultimate: 'one_hit_of_wonders', prowess: 99 }), 'prowess');
  assert.equal(proofRefusal({ ultimate: 'one_hit_of_wonders', prowess: 100, grounded: false }), 'air');
  const f = field({}, { prowess: 60 }); assert.ok(!f.begin()); assert.equal(f.a.prowess, 60); assert.ok(swordInHand(f.a));
});

test('nobody crowds him while he shows what he has: thrown off as he takes his stance and with every element, not hurt by it', () => {
  const f = field({ frost: 2, steel: 1 }); f.a.position = { x: 0, y: 0, z: -5 }; f.a.yaw = 0; f.b.position = { x: 1.4, y: 0, z: -5 }; f.begin();
  const off = () => Math.hypot(f.b.position.x - f.a.position.x, f.b.position.z - f.a.position.z);
  f.run(10.7); assert.ok(off() > 3, `his stance: ${off().toFixed(2)} m`); assert.equal(f.b.health, 100);
  f.b.position = { x: 0, y: 0, z: -3.6 }; f.b.impulse = { x: 0, z: 0 }; f.b.velocity = { x: 0, y: 0, z: 0 }; setGuard(f.room, 'b', true, f.now());
  f.run(11.25); assert.ok(off() > 3, `on his guard too: ${off().toFixed(2)} m`);
  f.run(f.blow - 0.1); assert.deepEqual(f.types('pieceFlare').map((e) => e.element), [null, 'frost', 'steel']);
});

test('with all five he goes round once, and all of it going off throws them off him once more', () => {
  const f = field({ fire: 2, frost: 2, lightning: 2, gale: 2, steel: 2 }); f.a.position = { x: 0, y: 0, z: -5 }; f.a.yaw = 0; f.begin();
  assert.ok(f.beats.spin < f.beats.burst && f.beats.burst < f.beats.back); f.run(10 + f.beats.burst - 0.05);
  f.b.position = { x: 0, y: 0, z: -3.8 }; f.b.impulse = { x: 0, z: 0 }; f.b.velocity = { x: 0, y: 0, z: 0 }; f.run(10 + f.beats.back + 0.2);
  assert.equal(f.types('pieceFlare').at(-1).element, 'all'); assert.ok(Math.hypot(f.b.position.x, f.b.position.z + 5) > 2.4); assert.equal(f.b.health, 100);
});

test('staggered while he shows what he has, he loses it and keeps his Prowess and his elements; not once he runs', () => {
  const early = field({ fire: 2, frost: 1 }); assert.ok(early.begin()); assert.ok(!swordInHand(early.a));
  early.run(10.9); staggerBy(early.room, early.a, 500, early.now(), 'b'); early.run(11.1);
  assert.equal(early.a.ultimateState, null); assert.equal(early.a.prowess, 100); assert.equal(early.a.oneHitInfusions.fire, 2); assert.ok(swordInHand(early.a));
  const late = field({ fire: 2 }); late.begin(); late.run(10 + late.beats.back + 0.1); staggerBy(late.room, late.a, 500, late.now(), 'b'); late.run(late.blow + 0.05);
  assert.equal(late.types('oneHitCommitted').length, 1); assert.equal(late.a.prowess, 0);
});

test('with nothing, one; with three elements, four, wherever he likes, each with everything in it, and then his sword', () => {
  const one = field(); one.begin(); one.run(one.blow + 0.1); assert.equal(one.types('oneHitCommitted').length, 1); assert.equal(pieceLeft(one.a), 0);
  one.run(one.blow + 0.5); assert.ok(!one.press()); one.run(one.blow + PIECE.endSec + 0.2); assert.equal(one.a.ultimateState, null); assert.ok(swordInHand(one.a));
  const f = field({ fire: 1, frost: 1, steel: 1 }); f.begin(); f.run(f.blow + 0.4); assert.equal(pieceLeft(f.a), 3);
  const from = { ...f.a.position };
  for (let i = 0; i < 3; i += 1) { f.hold.forward = 1; f.run(f.now() + 0.5); f.hold.forward = 0; assert.ok(f.press(), `blow ${i + 2}`); f.run(f.now() + 0.45); }
  assert.equal(f.types('oneHitCommitted').length, 4); assert.ok(f.types('oneHitCommitted').every((e) => e.tiers.fire === 1 && e.tiers.steel === 1));
  assert.ok(Math.hypot(f.a.position.x - from.x, f.a.position.z - from.z) > 3, 'he walked between them'); assert.ok(!f.press());
  f.run(f.now() + PIECE.endSec + 0.3); assert.ok(swordInHand(f.a)); assert.equal(f.a.ultimateState, null);
});

test('between them he guards with his fists and dashes; what is round him runs out, and with it whatever he had left', () => {
  const f = field({ fire: 1, frost: 1 }); f.begin(); f.run(f.blow + 0.1); assert.ok(!setGuard(f.room, 'a', true, f.now()), 'not in the scene');
  f.run(f.blow + 0.4); assert.ok(setGuard(f.room, 'a', true, f.now())); assert.ok(f.a.guarding); assert.ok(f.press()); assert.ok(!f.a.guarding); f.run(f.now() + 0.5);
  assert.ok(tryDash(f.room, 'a', 'forward', f.now())); const last = f.a.ultimateState.piece.auraAt; f.run(last + PIECE.auraSec - 0.1); assert.equal(pieceLeft(f.a), 1); f.run(last + PIECE.auraSec + 0.1);
  assert.equal(f.a.ultimateState, null); assert.ok(swordInHand(f.a));
});

test('each kills: it is a whole Disaster every time, on whoever is there', () => {
  const f = field({ fire: 1 }); const by = () => { Object.assign(f.b, { position: { x: f.a.position.x, y: f.a.position.y, z: f.a.position.z + 1.5 }, velocity: { x: 0, y: 0, z: 0 }, grounded: true, impulse: { x: 0, z: 0 } }); };
  f.begin(); f.run(f.blow - 0.02, by); const was = f.b.health; f.run(f.blow + 0.05); assert.ok(was - f.b.health >= 40, `${was - f.b.health}`);
  f.run(f.blow + 0.4, by); f.press(); f.run(f.now() + 0.4, by); assert.ok(!f.b.alive);
});

test('Full Lightning: let go at once it is where he stands; held, it takes him where he looks and is there', () => {
  const f = field({ lightning: 2, frost: 2 }); f.begin(); f.run(f.blow + 0.4); const from = { ...f.a.position };
  assert.ok(f.press(0.05)); f.run(f.now() + 0.6); assert.equal(f.types('oneHitTeleport').length, 0); assert.equal(f.types('oneHitCommitted').length, 2);
  assert.ok(f.press(0.5)); f.run(f.now() + 0.05); assert.equal(f.types('oneHitTeleport').length, 1); assert.equal(f.types('oneHitCommitted').length, 3);
  assert.ok(Math.hypot(f.a.position.x - from.x, f.a.position.z - from.z) > 2); assert.ok(f.room.oneHitFields.length >= 2, 'a field for each, and the way between them');
});

test('Full Gale: in the air it is a clap, and its wave goes where he looks', () => {
  const f = field({ gale: 2 }); f.begin(); f.run(f.blow + 0.4); f.hold.jump = true; f.run(f.now() + 0.2); f.hold.jump = false; assert.ok(!f.a.grounded);
  const waves = f.types('oneHitWave').length; assert.ok(f.press()); f.run(f.now() + 0.4); assert.equal(f.types('oneHitCommitted').at(-1).form, 'aerial'); assert.equal(f.types('oneHitWave').length, waves + 1);
});

test('everyone is told of it', () => {
  const f = field(full); f.begin(); f.run(12); const seen = serializeSnapshot(f.room, f.now()).players.find((p) => p.id === 'a');
  assert.equal(seen.ultimateState.piece.slams, 6); assert.equal(seen.ultimateState.piece.tiers.gale, 2); assert.equal(seen.looseSword.state, 'sheathed'); assert.ok(pieceScene(seen, f.now()));
});
