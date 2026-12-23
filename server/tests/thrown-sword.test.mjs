// To the Point: the sword thrown, everything that can happen to it on the way, and every way back to the hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { beginAttack, killPlayer, pressButton, setGuard, stepRoom, tryUltimate } from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { SWORD_THROW, fistHand, swordAwayView, swordInHand, throwDraw, throwForce } from '../../shared/src/thrownSword.mjs';
import { createSoFistication } from '../../shared/sim/soFistication.mjs';

const TICK = 1 / 30;
const WORLD = { id: 'bare', spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], solids: [], floors: [{ id: 'f', center: [0, -0.05, 0], size: [200, 0.1, 200], y: 0 }], hazards: [], abyssY: -9 };

function duel({ d = 8, spell = 'fireball', foeSpell = 'fireball', world = WORLD, mode = 'FFA', pitch = -0.04 } = {}) {
  const room = new Room('TTP1', { mode, nowSec: 0, world });
  room.addPlayer({ id: 'a', token: 'a', name: 'Thrower', spell, technique: 'to_the_point' }, 0);
  room.addPlayer({ id: 'b', token: 'b', name: 'Foe', spell: foeSpell }, 0);
  room.state = 'PLAYING'; room.world = world;
  const a = room.players.get('a'), b = room.players.get('b'), at = { now: 10 }, log = [];
  const place = (p, x, z, yaw, tilt = 0) => { p.position = { x, y: 0, z }; p.yaw = yaw; p.pitch = tilt; p.input = { forward: 0, right: 0, yaw, pitch: tilt }; p.history = []; p.spawnProtectionUntil = 0; p.alive = true; p.grounded = true; p.velocity = { x: 0, y: 0, z: 0 }; };
  place(a, 0, 0, 0, pitch); place(b, 0, -d, Math.PI);
  const run = (sec, each = null) => { for (let i = 0; i < Math.round(sec / TICK); i += 1) { at.now += TICK; room.events.length = 0; each?.(); stepRoom(room, TICK, at.now, room.world); log.push(...room.events.map((e) => ({ ...e }))); } };
  run(0.1);
  const key = (down) => applyRoomCommand(room, a, { type: 'technique', down }, at.now);
  const toss = (held = 0, after = 1) => { key(true); if (held) run(held); key(false); run(after); };
  const find = (type) => log.find((e) => e.type === type);
  return { room, a, b, at, run, log, place, key, toss, find, count: (type) => log.filter((e) => e.type === type).length };
}

test('a tap throws at the crosshair and it stays in him; held back first, it is harder and faster', () => {
  const tap = duel(); tap.toss();
  assert.equal(tap.b.health, 100 - SWORD_THROW.damage[0]);
  assert.equal(tap.a.looseSword.body.mode, 'lodged');
  assert.equal(tap.a.looseSword.body.hostId, 'b');
  assert.equal(swordInHand(tap.a), false);
  const full = duel(); full.toss(SWORD_THROW.drawSec + 0.2);
  assert.equal(full.b.health, 100 - SWORD_THROW.damage[1]);
  assert.ok(throwForce(1).speed > throwForce(0).speed && throwDraw(0) === 0 && throwDraw(5) === 1);
});

test('it goes where the crosshair is, near and far', () => {
  for (const d of [4, 12, 25]) { const g = duel({ d, pitch: -0.4 / d }); g.toss(0, 1.5); assert.ok(g.b.health < 100, `at ${d} m`); }
  const wide = duel(); wide.b.position.x = 2.2; wide.toss(); assert.equal(wide.b.health, 100);
});

test('from close by it breaks off what he was doing; from far it only shakes his balance', () => {
  const near = duel({ d: 4 }); beginAttack(near.room, 'b', near.at.now); near.toss();
  assert.ok(near.find('swordStruck').close && near.find('actionInterrupted')?.playerId === 'b');
  const far = duel({ d: 12 }); far.toss();
  assert.equal(far.find('swordStruck').close, false);
  assert.equal(far.count('actionInterrupted'), 0);
});

test('without it Attack is his fists, weaker and shorter; held, they go on; there is no Technique', () => {
  const g = duel({ d: 1.4 }); g.a.looseSword = { state: 'lost', backAt: 1e9, body: null };
  pressButton(g.room, 'a', 'attack', true, g.at.now); beginAttack(g.room, 'a', g.at.now); g.run(1.6, () => { g.b.position = { x: 0, y: 0, z: -1.4 }; });
  const blows = g.log.filter((e) => e.type === 'gauntletStrike');
  // (the first of them went with the press itself, before this log began)
  assert.deepEqual(blows.slice(0, 3).map((e) => e.hand), ['R', 'L', 'L']);
  assert.equal(g.a.attackActive, false);
  assert.ok(g.b.health < 100 && g.b.health > 40);
  g.key(true); assert.equal(g.a.swordTechnique, null);
  assert.deepEqual([0, 1, 2].map((n) => fistHand(n, { swordAway: true, shieldHeld: true })), ['R', 'shield', 'R']);
});

test('walked up to, it is his again, and only then does the cooldown run', () => {
  const g = duel(); g.b.position.x = 20; g.toss(0, 1.5);
  assert.equal(g.a.looseSword.body.mode, 'standing');
  assert.ok(g.a.swordTechniqueReadyAt <= g.at.now + 7);
  g.run(3);
  const { position } = g.a.looseSword.body; g.a.position = { ...position, y: 0 }; g.run(0.1);
  assert.equal(swordInHand(g.a), true);
  assert.ok(g.a.swordTechniqueReadyAt > g.at.now + 6.5);
});

test('a fist into the one who has it pulls it out of him', () => {
  const g = duel(); g.toss(); g.b.staggerUntil = -Infinity;
  g.a.position = { ...g.b.position, z: g.b.position.z + 1.3 }; g.run(0.1);
  beginAttack(g.room, 'a', g.at.now); g.run(0.4);
  assert.equal(g.find('swordTaken')?.pulled, true);
  assert.equal(swordInHand(g.a), true);
});

test('left in him he shakes it loose; dead, he drops it; over the edge with it, it comes home', () => {
  const g = duel(); g.toss(0, SWORD_THROW.lodgeSec + 2);
  assert.equal(g.count('swordShaken'), 1); assert.equal(g.a.looseSword.body.mode, 'standing');
  const h = duel(); h.toss(); killPlayer(h.room, 'b', 'a', 'fireball', h.at.now); h.run(0.8);
  assert.equal(h.a.looseSword.body.mode, 'standing');
  const e = duel(); e.toss(); e.b.position = { x: 0, y: -8.9, z: -12 }; e.run(1.5);
  assert.equal(swordInHand(e.a), true);
});

test('over an edge it is lost, for a long while; the Practice Yard is kinder', () => {
  const brink = { ...WORLD, floors: [{ id: 'f', center: [0, -0.05, 47], size: [200, 0.1, 100], y: 0 }] };
  for (const [mode, wait] of [['FFA', SWORD_THROW.lostSec], ['PRACTICE', SWORD_THROW.practiceLostSec]]) {
    const g = duel({ world: brink, mode }); g.b.position = { x: 20, y: 0, z: 5 }; g.toss(0, 3.4);
    assert.equal(g.a.looseSword?.state, 'lost', mode);
    g.run(wait - 3.4); assert.equal(swordInHand(g.a), false);
    g.run(3.4); assert.equal(swordInHand(g.a), true);
  }
});

test('a foe beaten with his own hands leaves a sword that has been earned; one burnt does not', () => {
  const g = duel({ d: 1.4 }); g.a.looseSword = { state: 'lost', backAt: 1e9, body: null };
  killPlayer(g.room, 'b', 'a', 'gauntlet', g.at.now);
  assert.equal(g.a.looseSword.body.earned, true); g.run(1.2);
  assert.equal(swordInHand(g.a), false, 'he has still to go and get it, unless it is at his feet');
  g.a.position = { x: 0, y: 0, z: -1.4 }; g.run(0.2); assert.equal(g.find('swordTaken')?.earned, true);
  const f = duel(); f.a.looseSword = { state: 'lost', backAt: 1e9, body: null }; killPlayer(f.room, 'b', 'a', 'fireball', f.at.now);
  assert.equal(f.a.looseSword.state, 'lost');
});

test('a timed Guard parries it, a held one pays for it, a shield takes it, a Riposte turns it', () => {
  const p = duel(); p.key(true); p.key(false); p.run(0.2); p.run(0.08); setGuard(p.room, 'b', true, p.at.now); p.run(1);
  assert.equal(p.find('swordStruck').turned, 'parry'); assert.equal(p.b.health, 100);
  const h = duel(); setGuard(h.room, 'b', true, h.at.now); h.run(0.6); const before = h.b.guardStamina; h.toss();
  assert.equal(h.find('swordStruck').turned, 'guard'); assert.ok(h.b.guardStamina < before); assert.equal(h.b.health, 100);
  const s = duel({ foeSpell: 'heater' }); setGuard(s.room, 'b', true, s.at.now); s.run(0.4); s.toss();
  assert.equal(s.find('swordStruck').turned, 'shield'); assert.ok(s.b.shield.health < 100); assert.equal(s.b.health, 100);
  const r = duel(); r.key(true); r.key(false); r.run(0.2); applyRoomCommand(r.room, r.b, { type: 'technique', down: true }, r.at.now); r.run(1);
  assert.equal(r.find('swordStruck').turned, 'parry');
  for (const g of [p, h, s, r]) assert.notEqual(g.a.looseSword?.body?.mode, 'lodged');
});

test('a Guard raised puts a drawn throw down, and costs nothing', () => {
  const g = duel(); g.key(true); g.run(0.3); setGuard(g.room, 'a', true, g.at.now);
  assert.equal(g.a.swordTechnique, null); assert.equal(g.a.guarding, true); assert.equal(swordInHand(g.a), true);
  assert.ok((g.a.swordTechniqueReadyAt ?? 0) <= g.at.now); g.key(false); g.run(0.5); assert.equal(g.count('swordThrown'), 0);
});

test('a guard with no blade in it tires faster', () => {
  const cost = (bare) => { const g = duel({ d: 1.9 }); if (bare) g.a.looseSword = { state: 'lost', backAt: 1e9, body: null }; setGuard(g.room, 'a', true, g.at.now); g.run(0.5); const b = g.a.guardStamina; beginAttack(g.room, 'b', g.at.now); g.run(0.55); return b - g.a.guardStamina; };
  const armed = cost(false), bare = cost(true);
  assert.ok(armed > 0 && bare > armed * 1.3, `${armed} then ${bare}`);
});

test('high in a wall it works loose and drops; left lying it comes back by itself', () => {
  const wall = { ...WORLD, solids: [{ id: 'wall', center: [0, 4, -6.5], size: [12, 8, 1], material: 'stone' }] };
  const g = duel({ world: wall, d: 14, pitch: 0.35 }); g.b.position.x = 20; g.toss(0, 0.6);
  assert.ok(g.a.looseSword.body.position.y > 2.5); g.run(2.5);
  assert.ok(g.a.looseSword.body.position.y < 0.2, `at ${g.a.looseSword.body.position.y}`);
  g.run(SWORD_THROW.recallSec + 1); assert.equal(swordInHand(g.a), true);
});

test('an Ultimate that needs a blade calls it; Spells & Chivalry is had without, and throws through everyone', () => {
  const g = duel(); g.b.position.x = 20; g.toss(); g.a.ultimate = 'sunder'; g.a.prowess = 100;
  assert.ok(tryUltimate(g.room, 'a', g.at.now)); assert.equal(swordInHand(g.a), true);
  const c = duel(); c.room.addPlayer({ id: 'c', token: 'c', name: 'Second' }, 0); c.run(0.05);
  c.place(c.room.players.get('c'), 0, -11, Math.PI); c.a.ultimate = 'chivalry'; c.a.prowess = 100; tryUltimate(c.room, 'a', c.at.now); c.run(1.2);
  for (const p of [c.b, c.room.players.get('c')]) { p.spawnProtectionUntil = 0; p.health = 100; }
  c.toss(0, 2);
  assert.ok(c.b.health < 100 && c.room.players.get('c').health < 100);
  assert.equal(swordInHand(c.a), true, 'and home again');
});

test('it hurts a siege machine and glances off; a new life has a new sword; everyone is told where it is', () => {
  const g = duel({ d: 20 }); const m = createSoFistication({ id: 'm', x: 0, y: 0, z: -8, heading: 0, baseYaw: 0 }); g.room.machines = new Map([['m', m]]); g.b.position.x = 25;
  const hull = () => m.health + Object.values(m.components).reduce((s, c) => s + c.health, 0), before = hull(); g.toss();
  assert.ok(hull() < before); assert.equal(g.a.looseSword.body.mode, 'standing');
  const seen = serializeSnapshot(g.room, g.at.now).players.find((p) => p.id === 'a').looseSword;
  assert.equal(seen.body.mode, 'standing'); assert.ok(Number.isFinite(seen.body.position.x));
  assert.equal(swordAwayView({ looseSword: seen, position: g.a.position }, g.at.now).word, 'FETCH IT');
  killPlayer(g.room, 'a', 'b', 'fireball', g.at.now); g.run(3.5);
  assert.equal(g.a.alive, true); assert.equal(swordInHand(g.a), true);
});

test('Spells & Chivalry without the sword is fists too, faster and harder: a press kept through its brace is no cut', () => {
  const g = duel({ d: 1.6 }); g.a.looseSword = { state: 'lost', backAt: 1e9, body: null }; g.a.ultimate = 'chivalry'; g.a.prowess = 100;
  tryUltimate(g.room, 'a', g.at.now); g.run(0.1);
  pressButton(g.room, 'a', 'attack', true, g.at.now); beginAttack(g.room, 'a', g.at.now);
  g.run(2.2, () => { g.b.position = { x: 0, y: 0, z: -1.6 }; g.b.health = 100; assert.equal(g.a.attackActive, false); });
  const blows = g.log.filter((e) => e.type === 'gauntletStrike');
  assert.ok(blows.length >= 3 && blows.every((e) => e.chivalry), `${blows.length}`);
});

test('a Guard with no blade in it stops a blow, and some of it comes through; a parry, a sword or a shield lets none', () => {
  const met = ({ bare = true, held = true, foeSpell = 'fireball', health = 100 } = {}) => {
    const g = duel({ d: 1.9, spell: foeSpell });
    if (bare) g.a.looseSword = { state: 'lost', backAt: 1e9, body: null };
    g.a.health = health;
    if (held) { setGuard(g.room, 'a', true, g.at.now); g.run(0.6); }
    beginAttack(g.room, 'b', g.at.now);
    g.run(1.2, () => { if (!held && !g.a.guarding && g.room.players.get('b').attackActive) setGuard(g.room, 'a', true, g.at.now); });
    return g;
  };
  const bruised = met(), lost = 100 - bruised.a.health, blows = bruised.count('block');
  assert.ok(blows >= 1 && lost >= 5 * blows && lost <= 8 * blows, `${lost} over ${blows}`);
  assert.equal(bruised.find('damage').guarded, true);
  assert.equal(met({ bare: false }).a.health, 100);
  assert.equal(met({ foeSpell: 'heater' }).a.health, 100);
  assert.equal(Math.round(met({ health: 3 }).a.health), 1, 'never his last');
});
