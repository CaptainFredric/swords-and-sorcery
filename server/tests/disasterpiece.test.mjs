// Disasterpiece: one All-Natural Disaster after another (shared/src/disasterpiece.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { applyDamage, beginAttack, endAttack, setGuard, staggerBy, stepRoom, tryCastSpell, tryDash, tryUltimate, releaseOneHitCharge } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { swordInHand } from '../../shared/src/thrownSword.mjs';
import { proofRefusal } from '../../shared/src/greatSunder.mjs';
import { LIMBS, limbMove, limbsLit, nextToBurn } from '../../shared/src/pieceLimbs.mjs';
import { steelStrength } from '../../shared/src/steel.mjs';
import { pieceEnds, PIECE, pieceBeats, pieceLeft, pieceLit, pieceScene, pieceSlams } from '../../shared/src/disasterpiece.mjs';

const none = { fire: 0, frost: 0, gale: 0, lightning: 0, steel: 0 }, full = { fire: 2, frost: 2, gale: 2, lightning: 2, steel: 2 };
function field(tiers = {}, more = {}) {
  const room = new Room({ code: 'PIECE', mode: GAME_MODES.DUEL }); room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100 });
  Object.assign(a, { spell: 'endhance', spellReadyAt: 0, ultimate: 'one_hit_of_wonders', prowess: 100, endhanced: true, yaw: 0, oneHitInfusions: { ...none, ...tiers } }, more);
  Object.assign(b, { position: { x: a.position.x + 60, y: a.position.y, z: a.position.z } });
  a.yaw = Math.atan2(a.position.x, a.position.z); // (toward the middle: there is room to go)
  const said = [], hold = { forward: 0, right: 0, jump: false, sprint: false }; let now = 10;
  const run = (until, each = null) => { while (now < until - 1e-9) { now += 1 / 60; a.input = { ...a.input, ...hold, yaw: a.yaw, pitch: a.pitch ?? 0 }; b.input = { ...b.input, forward: 0, right: 0, jump: false, sprint: false, yaw: b.yaw, pitch: 0 }; each?.(now); room.events = []; stepRoom(room, 1 / 60, now); said.push(...room.events); room.events = []; } };
  const beats = pieceBeats({ ...none, ...tiers });
  return { room, a, b, run, hold, beats, blow: 10 + beats.blow, begin: () => tryUltimate(room, 'a', 10, { held: true }), types: (type) => said.filter((e) => e.type === type), now: () => now,
    hit: (sec = 0.02) => { room.events = []; const ok = beginAttack(room, 'a', now); said.push(...room.events); run(now + sec); endAttack(room, 'a', now); return ok; },
    press: (sec = 0.05) => { room.events = []; const ok = tryUltimate(room, 'a', now, { held: true }); said.push(...room.events); run(now + sec); room.events = []; releaseOneHitCharge(room, 'a', now); said.push(...room.events); return ok; } };
}

test('one Disaster, and one more for every element, Half or Full; the scene is the longer for each', () => {
  assert.equal(pieceSlams(none), 1); assert.equal(pieceSlams({ ...none, fire: 1 }), 2); assert.equal(pieceSlams({ ...none, fire: 2, gale: 1 }), 3); assert.equal(pieceSlams(full), 6);
  const lengths = [none, { ...none, fire: 1 }, { ...none, fire: 1, frost: 1, lightning: 1 }, full].map((t) => pieceBeats(t).blow);
  assert.ok(lengths.every((l, i) => !i || l > lengths[i - 1])); assert.ok(lengths[0] > 1.8 && lengths[3] < 6, String(lengths));
  assert.equal(pieceBeats(full).tense.at(-1).element, 'steel'); assert.ok(pieceBeats(full).spin && !pieceBeats({ ...full, steel: 0 }).spin);
  assert.deepEqual(pieceLit(full, PIECE.stanceSec + 0.01), { fire: 2 });
});

test('Endhance keeps a full measure by; with another, the ultimate is the greater one, and wants feet on the ground', () => {
  assert.equal(proofRefusal({ ultimate: 'one_hit_of_wonders', prowess: 100 }), null); assert.equal(proofRefusal({ ultimate: 'one_hit_of_wonders', prowess: 100, endhanced: true }), 'kept');
  assert.equal(proofRefusal({ ultimate: 'vortex', prowess: 100 }), 'ultimate'); assert.equal(proofRefusal({ ultimate: 'one_hit_of_wonders', prowess: 99 }), 'prowess');
  const key = (f) => tryCastSpell(f.room, 'a', { x: 0, y: 0, z: -1 }, f.now());
  const f = field({}, { prowess: 60, endhanced: false }); assert.ok(!key(f)); assert.equal(f.a.prowess, 60);
  f.a.prowess = 100; assert.ok(key(f)); assert.equal(f.a.prowess, 0); assert.ok(f.a.endhanced); assert.ok(serializeSnapshot(f.room, 10).players.find((p) => p.id === 'a').endhanced);
  assert.ok(!f.begin(), 'it takes another'); assert.ok(swordInHand(f.a)); f.a.prowess = 100; assert.ok(f.begin()); assert.ok(f.a.ultimateState.piece); assert.ok(f.a.endhanced, 'kept until it has really begun');
  f.run(f.blow + 0.1); assert.ok(!f.a.endhanced); assert.equal(f.a.prowess, 0);
  const plain = field({}, { endhanced: false }); assert.ok(plain.begin()); assert.ok(!plain.a.ultimateState.piece);
  const air = field(); air.a.grounded = false; assert.ok(!air.begin()); assert.equal(air.a.ultimateState, null); air.a.grounded = true; air.run(10.1); assert.ok(air.a.ultimateState?.piece, 'the moment they are');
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
  assert.equal(early.a.ultimateState, null); assert.equal(early.a.prowess, 100); assert.ok(early.a.endhanced); assert.equal(early.a.oneHitInfusions.fire, 2); assert.ok(swordInHand(early.a));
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

test('between them he guards with his fists and dashes; nearing expiration it auto-fires any remaining slam, then ends cleanly', () => {
  const f = field({ fire: 1, frost: 1 }); f.begin(); f.run(f.blow + 0.1); assert.ok(!setGuard(f.room, 'a', true, f.now()), 'not in the scene');
  f.run(f.blow + 0.4); assert.ok(setGuard(f.room, 'a', true, f.now())); assert.ok(f.a.guarding); assert.ok(f.press()); assert.ok(!f.a.guarding); f.run(f.now() + 0.5);
  assert.ok(tryDash(f.room, 'a', 'forward', f.now())); const last = f.a.ultimateState.piece.auraAt; f.run(last + PIECE.auraSec - 0.25); assert.equal(pieceLeft(f.a), 1);
  // QoL: when the timer is about to run out with a slam still remaining, it automatically triggers instead of being lost.
  f.run(last + PIECE.auraSec + 0.05); assert.ok(f.a.ultimateState?.phase === 'startup' || pieceLeft(f.a) === 0);
  f.run(last + PIECE.auraSec + PIECE.slamSec + PIECE.endSec + 1.0); assert.equal(f.a.ultimateState, null); assert.ok(swordInHand(f.a));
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

const hit = (f, sec) => f.hit(sec);
const moves = (f) => f.types('limbStrike').map((e) => e.move);

test('Attack is whichever limbs are alight: one after another on the ground, his boots in the air, and one out of a dash', () => {
  const p = (tiers, used = 1) => ({ tiers: { ...none, ...tiers }, used, slams: pieceSlams(tiers) }), chain = (piece, more = {}) => [0, 1, 2, 3].map((step) => limbMove(piece, { step, ...more })?.id);
  assert.deepEqual(chain(p(full)), ['flamePunch', 'coldRise', 'galeRound', 'barge']); assert.deepEqual(chain(p(full), { grounded: false }), ['boltRound', 'galeRound', 'boltRound', 'galeRound']);
  assert.equal(limbMove(p(full), { dashing: true }).id, 'boltDash'); assert.equal(limbMove(p({ lightning: 1 })).id, 'boltRound'); assert.equal(limbMove(p({ fire: 1 }), { grounded: false }).id, 'flamePunch'); assert.equal(limbMove(p({})), null);
  for (const m of Object.values(LIMBS.moves)) assert.ok(m.damage >= 12 && m.damage <= 18, `${m.id}: lighter than his sword`);
});

test('the first slam burns nothing out; each after it takes a limb, in the order they came, and what it did goes with it', () => {
  const f = field(full); f.begin(); f.run(f.blow + 0.4); const piece = () => f.a.ultimateState.piece;
  assert.deepEqual(limbsLit(piece()), PIECE.order); assert.equal(nextToBurn(piece()), 'fire');
  f.press(); f.run(f.now() + 0.5); assert.deepEqual(limbsLit(piece()), PIECE.order.slice(1)); assert.equal(limbMove(piece()).id, 'coldRise');
  f.press(); f.run(f.now() + 0.5); f.press(); f.run(f.now() + 0.5); assert.deepEqual(limbsLit(piece()), ['gale', 'steel']); assert.ok(f.types('oneHitCommitted').every((e) => e.tiers.fire === 2), 'and every slam is whole');
});

test('a blow of one hurts, does what is in it, pays no Prowess, and puts the end off by a little', () => {
  const f = field(full); f.a.position = { x: 0, y: 0, z: -5 }; f.a.yaw = 0; f.begin(); f.run(f.blow + 0.8); const ends = f.a.ultimateState.until; f.room.oneHitFields = []; f.room.burnZones = []; // (off the ground his slam left)
  const beside = () => Object.assign(f.b, { position: { x: f.a.position.x, y: 0, z: f.a.position.z - 1.4 }, velocity: { x: 0, y: 0, z: 0 }, impulse: { x: 0, z: 0 }, grounded: true, health: 100, burn: null, spawnProtectionUntil: 0, oneHitFrostSlow: null, stagger: null, staggerUntil: 0 });
  beside(); assert.ok(hit(f)); f.run(f.now() + 0.16); assert.equal(f.types('limbHit').at(-1).move, 'flamePunch'); assert.ok(f.b.health <= 86 && f.b.health > 78); assert.ok(f.b.burn); assert.equal(f.a.prowess, 0);
  f.run(f.now() + 0.2); beside(); hit(f); f.run(f.now() + 0.18); assert.equal(f.types('limbHit').at(-1).move, 'coldRise'); assert.ok(f.b.oneHitFrostSlow); assert.ok(!((f.b.oneHitFrozenUntil ?? 0) > f.now()), 'never frozen by it');
  f.run(f.now() + 0.25); beside(); hit(f); f.run(f.now() + 0.7); assert.equal(f.types('limbHit').at(-1).move, 'galeRound'); assert.ok(f.a.position.z - f.b.position.z > 2.6, 'thrown');
  assert.ok(Math.abs(f.a.ultimateState.until - ends - 3 * PIECE.limbBackSec) < 1e-6); assert.equal(f.a.ultimateState.piece.used, 1);
});

test('a guard takes a blow of one, and Full Steel goes through it; held down, they go on; and not before the scene is over', () => {
  const f = field({ steel: 2 }); f.a.position = { x: 0, y: 0, z: -5 }; f.a.yaw = 0; f.b.position = { x: 0, y: 0, z: 12 }; f.begin(); f.run(11); assert.ok(!hit(f)); f.run(f.blow + 0.8);
  Object.assign(f.b, { position: { x: f.a.position.x, y: 0, z: f.a.position.z - 1.5 }, velocity: { x: 0, y: 0, z: 0 }, impulse: { x: 0, z: 0 }, grounded: true, health: 100, yaw: Math.PI, staggerUntil: 0, stagger: null }); f.run(f.now() + 0.05); setGuard(f.room, 'b', true, f.now());
  f.run(f.now() + 0.4); hit(f); f.run(f.now() + 0.25); const met = f.types('limbHit').at(-1); assert.ok(met.guarded && met.broken, JSON.stringify(met)); assert.equal(f.b.health, 100); assert.ok(!f.b.guarding);
  const g = field({ fire: 2, frost: 2 }); g.begin(); g.run(g.blow + 0.6); g.hit(1.4); assert.deepEqual(moves(g).slice(0, 3), ['flamePunch', 'coldRise', 'flamePunch']); const n = moves(g).length; g.run(g.now() + 0.8); assert.ok(moves(g).length <= n + 1);
});

test('out of a dash it is the lightning boot; in the air it goes round', () => {
  const f = field({ lightning: 2, fire: 1 }); f.begin(); f.run(f.blow + 0.8); assert.ok(tryDash(f.room, 'a', 'forward', f.now())); f.run(f.now() + 0.05); hit(f); assert.deepEqual(moves(f), ['boltDash']);
  f.run(f.now() + 0.8); f.hold.jump = true; f.run(f.now() + 0.15); f.hold.jump = false; assert.ok(!f.a.grounded); hit(f); assert.equal(moves(f).at(-1), 'boltRound');
});

test('with Steel in him he is sheathed in it: Full, all through; Half, made good by every slam; and without, not', () => {
  const at = (f) => steelStrength(f.a.steel, f.now());
  const f = field({ steel: 2 }); f.begin(); f.run(10.5); assert.equal(at(f), 0); f.run(f.blow + 4); assert.equal(at(f), 1); f.run(f.blow + PIECE.auraSec + 4); assert.equal(at(f), 0);
  const half = field({ steel: 1 }); half.begin(); half.run(half.blow + 0.5); assert.equal(at(half), 1); half.run(half.blow + 3); assert.ok(at(half) > 0.1 && at(half) < 0.8); half.press(); half.run(half.now() + 0.5); assert.equal(at(half), 1);
  const bare = field({ fire: 2 }); bare.begin(); bare.run(bare.blow + 1); assert.equal(at(bare), 0);
});

test('a limb that meets nobody, or a guard, brings back nothing of what is round him', () => {
  const f = field(full); f.a.position = { x: 0, y: 0, z: -5 }; f.a.yaw = 0; f.b.position = { x: 0, y: 0, z: 12 }; f.begin(); f.run(f.blow + 1.2); f.room.oneHitFields = []; f.room.burnZones = [];
  const piece = f.a.ultimateState.piece, first = pieceEnds(piece); f.hit(0.5); assert.equal(pieceEnds(piece), first);
  Object.assign(f.b, { position: { x: f.a.position.x, y: 0, z: f.a.position.z - 1.4 }, yaw: Math.PI, health: 100, guardStamina: 100, staggerUntil: 0 }); setGuard(f.room, 'b', true, f.now()); f.run(f.now() + 0.3); f.hit(0.5);
  assert.ok(f.types('limbHit').at(-1)?.guarded); assert.equal(pieceEnds(piece), first);
});

test('Disasterpiece Elemental Shell shoves crowding foes and deflects incoming projectiles during follow-up gather', () => {
  const f = field({ fire: 2, frost: 2 }); f.begin(); f.run(f.blow + 0.8);
  f.b.position = { x: f.a.position.x, y: f.a.position.y, z: f.a.position.z - 2.2 };
  f.b.velocity = { x: 0, y: 0, z: 0 }; f.b.impulse = { x: 0, z: 0 }; f.b.grounded = true; f.b.spawnProtectionUntil = 0;
  const beforeDist = Math.hypot(f.b.position.x - f.a.position.x, f.b.position.z - f.a.position.z);
  // Spawn an incoming fireball headed straight at the Disasterpiece knight while gathering
  f.room.projectiles.set('inc-fb', { id: 'inc-fb', ownerId: 'b', spell: 'fireball', position: { x: f.a.position.x, y: f.a.position.y + 1.2, z: f.a.position.z - 2.2 }, velocity: { x: 0, y: 0, z: 18 }, bornAt: f.now() });
  assert.ok(tryUltimate(f.room, 'a', f.now(), { held: false }));
  const gather = f.room.events.find((e) => e.type === 'pieceGather');
  assert.ok(gather?.point && gather.reach === PIECE.shell.deflectRadius && gather.shellSec > 0 && gather.tiers?.fire === 2, 'pieceGather carries shell visual metadata');
  const pushed = Math.hypot(f.b.impulse.x, f.b.impulse.z) + Math.hypot(f.b.velocity.x, f.b.velocity.z);
  assert.ok(pushed >= PIECE.shell.shove * 0.8, `shell applied outward shove: impulse=${JSON.stringify(f.b.impulse)} vel=${JSON.stringify(f.b.velocity)}`);
  f.run(f.now() + 0.15);
  const deflected = f.types('pieceDeflected');
  assert.equal(deflected.length, 1, 'incoming projectile shattered by Elemental Shell');
  assert.ok(deflected[0].tiers?.fire === 2 && deflected[0].ownerPos, 'pieceDeflected carries element palette and owner position');
  assert.equal(f.room.projectiles.has('inc-fb'), false);
  assert.ok(Math.hypot(f.b.position.x - f.a.position.x, f.b.position.z - f.a.position.z) >= beforeDist, 'crowding foe pushed away');
  // Also shatters incoming Great Sunder rock shards while the shell is active
  f.room.sunderRocks = [{ id: 'sr-test', ownerId: 'b', position: { x: f.a.position.x, y: f.a.position.y + 0.9, z: f.a.position.z - 2.0 }, origin: { x: f.a.position.x, y: f.a.position.y + 0.9, z: f.a.position.z - 2.0 }, velocity: { x: 0, y: 0, z: 19 }, bornAt: f.now(), traveled: 2.5 }];
  f.run(f.now() + 0.08);
  assert.ok(f.types('pieceDeflected').some((e) => e.rock && e.projectileId === 'sr-test'), 'Elemental Shell shatters incoming Sunder rock');
  assert.equal(f.room.sunderRocks.length, 0);
});

test('Disasterpiece startup stance grants reduced damage (still killable & interruptible)', () => {
  const f = field({ fire: 2, frost: 2 }); f.begin(); f.run(10.4);
  const before = f.a.health;
  applyDamage(f.room, 'b', 'a', 40, 'sword', f.now());
  assert.equal(before - f.a.health, Math.round(40 * PIECE.startupResist), 'startup resists burst damage without invulnerability');
});
