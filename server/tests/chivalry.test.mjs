import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import * as combat from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { STAGGER } from '../../shared/src/stagger.mjs';

const world = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [60, 0.2, 60], y: 0 }],
  ramps: [], solids: [], abyssY: -9,
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: -Math.PI / 2 }, { x: 1.8, y: 0, z: 0, yaw: Math.PI / 2 }],
};
const aim = { x: 1, y: 0, z: 0 };
function duel(preparedSpells = ['fireball', 'frostfire', 'gale']) {
  const room = new Room('CHIV'); room.world = world;
  const a = room.addPlayer({ id: 'a', name: 'A', token: 'a', ultimate: 'chivalry', preparedSpells }, 0);
  const b = room.addPlayer({ id: 'b', name: 'B', token: 'b' }, 0);
  room.startMatch(3);
  a.spawnProtectionUntil = b.spawnProtectionUntil = 0;
  room.events.length = 0;
  return { room, a, b };
}
function tick(room, now) { combat.stepRoom(room, 0.01, now, world); }
function active(room, a, at = 10) {
  a.prowess = 100;
  assert.equal(combat.tryUltimate(room, 'a', at), true);
  tick(room, at + 0.65);
  assert.equal(a.ultimateState?.id, 'chivalry');
  assert.equal(a.ultimateState?.phase, 'active');
}
function command(room, a, type, spell, at, extra = {}) {
  return applyRoomCommand(room, a, { type, spell, direction: aim, ...extra }, at);
}
function run(room, from, until) { for (let now = from; now <= until + 1e-8; now += 0.01) tick(room, now); }

test('Chivalry owns startup for 0.65 seconds and opens concurrent actions for ten seconds', () => {
  const { room, a } = duel(); a.prowess = 100;
  combat.beginAttack(room, 'a', 9.8); combat.setGuard(room, 'a', true, 9.9);
  a.input.attack = a.input.guard = true;
  assert.equal(combat.tryUltimate(room, 'a', 10), true);
  assert.equal(a.attackActive, false); assert.equal(a.guarding, false);
  tick(room, 10.64); assert.equal(a.prowess, 100); assert.equal(a.ultimateState.phase, 'startup');
  tick(room, 10.65); assert.equal(a.prowess, 0); assert.equal(a.ultimateState.until, 20.65);
  assert.equal(a.guarding, true); assert.equal(a.attackActive, true);
  tick(room, 20.65); assert.equal(a.ultimateState, null);
});

test('activation cancels a gathering spell and current Dash without consuming extra charge', () => {
  const { room, a } = duel(); combat.tryCastSpell(room, 'a', aim, 10);
  combat.tryDash(room, 'a', { x: 1, z: 0 }, 10); a.prowess = 100;
  assert.equal(combat.tryUltimate(room, 'a', 10.1), true);
  assert.equal(a.pendingSpell, null); assert.equal(a.castEndsAt, 0); assert.ok(a.dashUntil <= 10.1);
});

test('startup allows cooling preselection while refusing every precommit cast', () => {
  const { room, a } = duel(); a.prowess = 100; combat.tryUltimate(room, 'a', 10);
  a.spellReadyById = { frostfire: 30 };
  command(room, a, 'selectPreparedSpell', 'frostfire', 10.2);
  assert.equal(a.spell, 'frostfire'); assert.equal(a.startingSpell, 'fireball');
  command(room, a, 'castPreparedSpell', 'gale', 10.3);
  assert.equal(a.spell, 'gale'); assert.equal(a.pendingSpell, null);
  tick(room, 10.65); assert.equal(a.spell, 'gale');
});

test('all four coexist and further actions preserve the accepted strike and gather clocks', () => {
  const { room, a, b } = duel(); b.position.x = 15; active(room, a);
  combat.setGuard(room, 'a', true, 10.7);
  combat.beginAttack(room, 'a', 10.71);
  command(room, a, 'castPreparedSpell', 'frostfire', 10.72);
  const began = a.attackStartedAt; const ends = a.castEndsAt; const pending = a.pendingSpell;
  assert.equal(combat.tryDash(room, 'a', { x: 0, z: 1 }, 10.73), true);
  combat.setGuard(room, 'a', true, 10.74);
  combat.beginAttack(room, 'a', 10.75);
  command(room, a, 'castPreparedSpell', 'fireball', 10.76);
  assert.equal(a.guarding, true); assert.equal(a.attackActive, true); assert.ok(a.dashUntil > 10.73);
  assert.equal(a.attackStartedAt, began); assert.equal(a.castEndsAt, ends); assert.equal(a.pendingSpell, pending);
  assert.equal(a.spell, 'fireball'); assert.equal(a.pendingSpell.spell, 'frostfire'); assert.equal(a.guardStartedAt, 10.65);
  tick(room, ends); tick(room, ends + 0.01);
  assert.equal(room.events.filter((e) => e.type === 'projectileSpawned').length, 1);
});

test('atomic cast validates membership and casts the requested identity with current authoritative aim', () => {
  const { room, a, b } = duel(); b.position.x = 20; active(room, a);
  command(room, a, 'castPreparedSpell', 'steel', 10.7); assert.equal(a.spell, 'fireball'); assert.equal(a.steel, null);
  command(room, a, 'castPreparedSpell', 'frostfire', 10.71, { yaw: 0, pitch: 0.4 });
  assert.equal(a.spell, 'frostfire'); assert.equal(a.pendingSpell.spell, 'frostfire');
  tick(room, 11.02);
  const p = room.events.find((e) => e.type === 'projectileSpawned').projectile;
  assert.equal(p.spell, 'frostfire'); assert.ok(p.velocity.y > 0); assert.ok(p.velocity.z < 0);
  assert.ok(Math.abs(p.velocity.x) < 1e-9);
});

test('projectile gate survives identity swaps and full identity cooldown survives expiry', () => {
  const { room, a, b } = duel(); b.position.x = 20; active(room, a);
  command(room, a, 'castPreparedSpell', 'fireball', 10.7); tick(room, 11);
  command(room, a, 'selectPreparedSpell', 'frostfire', 11.1);
  command(room, a, 'castPreparedSpell', 'frostfire', 11.41); assert.equal(a.pendingSpell, null);
  command(room, a, 'castPreparedSpell', 'frostfire', 11.42); assert.equal(a.pendingSpell.spell, 'frostfire');
  assert.equal(a.spellReadyById.fireball, 14.7); assert.equal(a.spellReadyById.frostfire, 15.92);
  tick(room, 11.73); command(room, a, 'castPreparedSpell', 'fireball', 12.15);
  assert.equal(a.pendingSpell.spell, 'fireball'); assert.equal(a.spellReadyById.fireball, 16.15);
  a.ultimateState.until = 12.2; tick(room, 12.2);
  tick(room, 12.46); assert.equal(combat.tryCastSpell(room, 'a', aim, 12.47), false);
  assert.equal(a.spell, 'fireball');
});

test('Gale and Steel keep ordinary identity cooldowns and cooling Q creates no gauntlet', () => {
  for (const spell of ['gale', 'steel']) {
    const { room, a, b } = duel(['fireball', 'gale', 'steel']); b.position.x = 20; active(room, a);
    command(room, a, 'castPreparedSpell', spell, 10.7); tick(room, 11.21);
    command(room, a, 'selectPreparedSpell', 'fireball', 11.22);
    command(room, a, 'selectPreparedSpell', spell, 11.23);
    const casts = room.events.filter((e) => e.type === 'spellCast' || e.type === 'steelOn').length;
    assert.equal(combat.tryCastOrGauntlet(room, 'a', aim, 11.5), false);
    assert.equal(a.gauntlet, null);
    assert.equal(room.events.filter((e) => e.type === 'spellCast' || e.type === 'steelOn').length, casts);
    assert.ok(a.spellReadyById[spell] > 11.5);
  }
});

test('ordinary parry defeats contact but permits action while a real Balance break stops all actions', () => {
  for (const balance of [0, STAGGER.max - 1]) {
    const { room, a, b } = duel(); active(room, a); a.stagger.level = balance;
    combat.beginAttack(room, 'a', 10.7); combat.setGuard(room, 'a', true, 10.71);
    combat.tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10.99);
    combat.setGuard(room, 'b', true, 11.02);
    run(room, 11.02, 11.12);
    assert.ok(room.events.some((e) => e.type === 'parry')); assert.equal(b.health, 100);
    assert.equal(a.ultimateState.phase, 'active');
    if (balance === 0) { assert.ok(a.staggerUntil < 11.1); assert.equal(a.guarding, true); assert.ok(a.pendingSpell); }
    else { assert.ok(a.staggerUntil > 11.1); assert.equal(a.attackActive, false); assert.equal(a.guarding, false); assert.equal(a.pendingSpell, null); }
  }
});

test('expiry keeps committed gather and Dash tails but new actions follow ordinary exclusivity', () => {
  const { room, a, b } = duel(); b.position.x = 20; active(room, a); a.ultimateState.until = 11;
  combat.beginAttack(room, 'a', 10.8); combat.setGuard(room, 'a', true, 10.81);
  combat.tryCastSpell(room, 'a', aim, 10.85); combat.tryDash(room, 'a', { x: 0, z: 1 }, 10.9);
  tick(room, 11); assert.equal(a.ultimateState, null); assert.ok(a.pendingSpell); assert.ok(a.dashUntil > 11);
  tick(room, 11.16); assert.ok(room.events.some((e) => e.type === 'projectileSpawned'));
  combat.setGuard(room, 'a', false, 11.17); combat.setGuard(room, 'a', true, 11.18);
  assert.equal(a.attackActive, false); combat.beginAttack(room, 'a', 11.19); assert.equal(a.guarding, false);
});

test('death clears concurrent actions and temporary gate, respawn preserves current, new match restores starting', () => {
  const { room, a } = duel(); active(room, a); command(room, a, 'castPreparedSpell', 'frostfire', 10.7);
  combat.beginAttack(room, 'a', 10.71); combat.setGuard(room, 'a', true, 10.72); combat.tryDash(room, 'a', { x: 1, z: 0 }, 10.73);
  combat.killPlayer(room, 'a', null, 'test', 10.74);
  assert.equal(a.ultimateState, null); assert.equal(a.pendingSpell, null); assert.equal(a.guarding, false);
  assert.equal(a.attackActive, false); assert.ok(a.dashUntil <= 10.74); assert.equal(a.chivalryProjectileReadyAt, 0);
  tick(room, 13.75); assert.equal(a.alive, true); assert.equal(a.spell, 'frostfire');
  room.startMatch(20); assert.equal(a.spell, 'fireball'); assert.deepEqual(a.spellReadyById, {});
});

test('startup death and true Stagger retain Prowess and apply a 2.5 second retry lockout', () => {
  for (const death of [false, true]) {
    const { room, a } = duel(); a.prowess = 100; combat.tryUltimate(room, 'a', 10);
    if (death) combat.killPlayer(room, 'a', null, 'test', 10.2);
    else { combat.staggerBy(room, a, 100, 10.2); tick(room, 10.2); }
    assert.equal(a.ultimateState, null); assert.equal(a.prowess, 100); assert.equal(a.ultimateLockedUntil, 12.7);
  }
});

test('snapshot exposes saved, prepared, current and identity availability without aliasing server state', () => {
  const { room, a } = duel(); active(room, a); command(room, a, 'castPreparedSpell', 'frostfire', 10.7);
  const snapshot = serializeSnapshot(room, 10.71).players.find((p) => p.id === 'a');
  assert.equal(snapshot.startingSpell, 'fireball'); assert.equal(snapshot.spell, 'frostfire');
  assert.deepEqual(snapshot.preparedSpells, ['fireball', 'frostfire', 'gale']);
  assert.equal(snapshot.spellReadyById.frostfire, 15.2); assert.equal(snapshot.chivalryProjectileReadyAt, 11.42);
  snapshot.preparedSpells.push('steel'); snapshot.spellReadyById.fireball = 99;
  assert.equal(a.preparedSpells.length, 3); assert.equal(a.spellReadyById.fireball, 0);
});


test('a Guard Break in Chivalry breaks only the guard: the sword and the spell carry on, and Guard waits to be raised again', () => {
  const { room, a, b } = duel(); active(room, a);
  // Outside automatic frontal defense but inside the ordinary Guard cone.
  a.yaw+=50*Math.PI/180;a.input.yaw=a.yaw;
  combat.beginAttack(room, 'b', 10.7);
  combat.beginAttack(room, 'a', 10.9);
  combat.setGuard(room, 'a', true, 10.91); a.guardStartedAt = 9; a.guardStamina = 1;
  combat.tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10.99);
  const gather = a.castEndsAt;
  run(room, 11.01, 11.12);
  assert.ok(room.events.some((e) => e.type === 'guardBreak' && e.defenderId === 'a'));
  assert.equal(a.guarding, false, 'the guard is what broke');
  assert.equal(a.attackActive, true, 'the sword carries on');
  assert.ok(a.pendingSpell && a.castEndsAt === gather, 'the gathering spell carries on');
  assert.ok(!(a.staggerUntil > 11.0), 'no reel: nothing else is locked out');
  assert.equal(a.ultimateState?.phase, 'active'); assert.equal(a.prowess, 0);
  // it cannot be raised again at once, and it does not come back by itself
  assert.equal(combat.setGuard(room, 'a', true, 11.15), false);
  run(room, 11.13, 13); assert.equal(a.guarding, false);
  assert.equal(room.events.filter(e => e.type === 'guardStarted' && e.playerId === 'a').length, 1);
  // once it has recovered, raised again by hand
  a.guardStamina = 50;
  assert.equal(combat.setGuard(room, 'a', true, 13.01), true);
  assert.equal(a.guarding, true);
  // and a fresh attack is never refused for it
  combat.cancelAttack(room, 'a', 13.02);
  run(room, 13.02, 13.4);
  assert.equal(combat.beginAttack(room, 'a', 13.41), true);
});

test('Chivalry\'s automatic raise ends with it: Guard stays up only if it is really held', () => {
  // never touched: the raise was the ultimate's, and goes with it
  const loose = duel(); active(loose.room, loose.a); loose.a.input.guard = false;
  assert.equal(loose.a.guarding, true);
  run(loose.room, 10.66, 20.8);
  assert.equal(loose.a.ultimateState, null);
  assert.equal(loose.a.guarding, false, 'no Guard left stuck after the ultimate');
  assert.ok(loose.room.events.some((e) => e.type === 'guardEnded' && e.playerId === 'a'));
  // held through the end: it stays up, as an ordinary guard
  const held = duel(); active(held.room, held.a); held.a.input.guard = true;
  run(held.room, 10.66, 20.8);
  assert.equal(held.a.ultimateState, null);
  assert.equal(held.a.guarding, true);
  // raised by hand during it and let go before the end: down, as the hand says
  const own = duel(); active(own.room, own.a);
  combat.setGuard(own.room, 'a', false, 11); combat.setGuard(own.room, 'a', true, 12);
  own.a.input.guard = true; combat.setGuard(own.room, 'a', false, 15); own.a.input.guard = false;
  run(own.room, 15.01, 20.8);
  assert.equal(own.a.guarding, false);
});

test('a Sunder body hit cuts the concurrent kit while committed Chivalry stays spent and active', () => {
  const { room, a, b } = duel(); active(room, a);
  b.ultimateState = { id: 'sunder', phase: 'active', until: 20 };
  combat.beginAttack(room, 'b', 10.7);
  combat.beginAttack(room, 'a', 10.95);
  combat.setGuard(room, 'a', true, 10.96); a.yaw = 0; a.input.yaw = 0;
  combat.tryCastSpell(room, 'a', aim, 10.98);
  run(room, 11, 11.16);
  assert.ok(room.events.some((e) => e.type === 'actionInterrupted' && e.playerId === 'a'));
  assert.equal(a.attackActive, false); assert.equal(a.pendingSpell, null); assert.equal(a.guarding, false);
  assert.equal(a.ultimateState?.phase, 'active'); assert.ok(a.prowess < 100);
  combat.cancelAttack(room, 'b', 11.17); run(room, 11.17, 12);
  assert.equal(a.guarding, false);
  assert.equal(room.events.filter(e => e.type === 'guardStarted' && e.playerId === 'a').length, 1);
});

test('spell selection is rejected outside startup or active, on death, and for malformed identities', () => {
  const { room, a } = duel();
  for (const id of ['frostfire', '__proto__', {}, 1, null]) {
    command(room, a, 'selectPreparedSpell', id, 10);
    command(room, a, 'castPreparedSpell', id, 10);
    assert.equal(a.spell, 'fireball'); assert.equal(a.pendingSpell, null);
  }
  active(room, a); a.alive = false;
  command(room, a, 'selectPreparedSpell', 'frostfire', 10.7);
  command(room, a, 'castPreparedSpell', 'frostfire', 10.7);
  assert.equal(a.spell, 'fireball'); assert.equal(a.pendingSpell, null);
});

test('explicit gauntlet keeps ordinary sword commitment and recovery constraints', () => {
  const { room, a, b } = duel(); b.position.x = 15; active(room, a);
  combat.beginAttack(room, 'a', 10.7);
  assert.equal(combat.tryGauntletStrike(room, 'a', 10.71), false);
  combat.cancelAttack(room, 'a', 10.72);
  assert.equal(combat.tryGauntletStrike(room, 'a', 10.73), true);
  const ready = a.gauntletReadyAt;
  assert.equal(combat.tryGauntletStrike(room, 'a', 10.74), false);
  assert.equal(a.gauntletReadyAt, ready);
});

test('concurrent sword contacts keep an ordinary cut\'s range of damage and cadence and earn no next charge', () => {
  const { room, a, b } = duel(); active(room, a); combat.beginAttack(room, 'a', 10.7);
  combat.setGuard(room, 'a', true, 10.8);
  run(room, 10.8, 11.15);
  const hits = room.events.filter((e) => e.type === 'damage' && e.source === 'sword');
  assert.equal(hits.length, 1); assert.ok(hits[0].amount >= 19 && hits[0].amount <= 30); assert.equal(hits[0].ultimate, true);
  assert.equal(a.prowess, 0); assert.ok(b.prowess > 0);
  assert.equal(room.events.filter((e) => e.type === 'swordSwing').length, 1);
});

test('Chivalry projectile and burn tails cannot fund a new charge after expiry', () => {
  const { room, a, b } = duel(); b.position.x = 5; active(room, a); a.ultimateState.until = 11;
  combat.tryCastSpell(room, 'a', aim, 10.85);
  run(room, 10.86, 13.1);
  assert.ok(room.events.some((e) => e.type === 'damage' && e.source === 'fireball'));
  assert.ok(room.events.some((e) => e.type === 'damage' && e.source === 'burn'));
  assert.equal(a.ultimateState, null); assert.equal(a.prowess, 0); assert.ok(b.prowess > 0);
});


test('valid atomic selection remains current while its ordinary ability cooldown refuses cast', () => {
  const { room, a } = duel(); active(room, a); a.spellReadyById.gale = 30;
  command(room, a, 'castPreparedSpell', 'gale', 10.7);
  assert.equal(a.spell, 'gale'); assert.equal(a.pendingSpell, null); assert.equal(a.spellReadyAt, 30);
});

test('snapshot carries an accepted gather independently from later selected spell', () => {
  const { room, a } = duel(); active(room, a); command(room, a, 'castPreparedSpell', 'frostfire', 10.7);
  command(room, a, 'selectPreparedSpell', 'gale', 10.8);
  const snapshot = serializeSnapshot(room, 10.8).players.find((p) => p.id === 'a');
  assert.equal(snapshot.spell, 'gale'); assert.equal(snapshot.castingSpell, 'frostfire');
  assert.equal(snapshot.castEndsAt, 11); assert.equal(snapshot.castStartedAt, 10.7);
});

test('commit raises Guard even if the physical hold was released during startup', () => {
  const { room, a } = duel(); a.input.guard = true; combat.setGuard(room, 'a', true, 9.9);
  a.prowess = 100; combat.tryUltimate(room, 'a', 10); combat.setGuard(room, 'a', false, 10.2);
  tick(room, 10.65); assert.equal(a.guarding, true);
  combat.setGuard(room, 'a', false, 10.7); tick(room, 10.8); assert.equal(a.guarding, false);
});

test('a fresh physical Guard and attack press held during startup become real at commit', () => {
  const { room, a, b } = duel(); b.position.x = 15;
  a.prowess = 100; combat.tryUltimate(room, 'a', 10);
  assert.equal(combat.setGuard(room, 'a', true, 10.3), false);
  assert.equal(combat.beginAttack(room, 'a', 10.4), false);
  tick(room, 10.65);
  assert.equal(a.guarding, true); assert.equal(a.attackActive, true); assert.equal(a.attackStartedAt, 10.65);
  assert.equal(room.events.filter((e) => e.type === 'guardStarted').length, 1);
});

test('the real sword sweeps during Dash and its contact is spent exactly once', () => {
  const { room, a, b } = duel(); active(room, a); combat.beginAttack(room, 'a', 10.7);
  run(room, 10.71, 11.01);
  assert.equal(combat.tryDash(room, 'a', { x: 1, z: 0 }, 11.02), true);
  run(room, 11.03, 11.12);
  const hits = room.events.filter((e) => e.type === 'damage' && e.source === 'sword');
  assert.equal(hits.length, 1); assert.ok(hits[0].at < a.dashUntil); 
  assert.equal(b.health, 100 - hits[0].amount);
});

test('the Gale concurrency opportunity earns no damage or displacement charge', () => {
  const { room, a } = duel(); active(room, a);
  command(room, a, 'castPreparedSpell', 'gale', 10.7); run(room, 10.71, 11.4);
  assert.ok(room.events.some((e) => e.type === 'damage' && e.source === 'gale'));
  assert.equal(a.prowess, 0);
});

test('parry carries its authoritative reel decision through a later expiry snapshot', () => {
  for (const chivalry of [false, true]) {
    const { room, a, b } = duel();
    if (chivalry) { active(room, a); a.ultimateState.until = 11.13; }
    combat.beginAttack(room, 'a', 10.7);
    combat.setGuard(room, 'b', true, 11.02);
    run(room, 11.02, 11.12);
    const parry = room.events.find((e) => e.type === 'parry');
    assert.ok(parry); assert.equal(parry.suppressParryReel, chivalry);
    assert.equal(a.stagger.level, 14);
    tick(room, 11.14);
    assert.equal(a.ultimateState, null);
    assert.equal(parry.suppressParryReel, chivalry);
  }
});

test('active Chivalry can automatically parry successive frontal attacks without refreshing Guard age', () => {
  const { room, a, b } = duel();
  combat.beginAttack(room, 'b', 10.3); active(room, a);
  run(room, 10.66, 10.72);
  assert.equal(room.events.filter(e => e.type === 'parry' && e.defenderId === 'a').length, 1);
  combat.cancelAttack(room, 'b', 10.73);
  combat.beginAttack(room, 'b', 11.3); run(room, 11.31, 11.72);
  assert.equal(room.events.filter(e => e.type === 'parry' && e.defenderId === 'a').length, 2);
  assert.equal(room.events.some(e => e.type === 'block' && e.defenderId === 'a'),false);
  assert.equal(a.guardStartedAt, 10.65);
});

test('prepared slot selection validates authoritative order, preserves cooldowns and never casts', () => {
  const { room, a } = duel(['gale','fireball','steel']); active(room,a);
  a.spellReadyById.steel=30; combat.tryCastSpell(room,'a',aim,10.7);
  const pending=a.pendingSpell, release=a.castEndsAt, clocks={...a.spellReadyById};
  command(room,a,'selectPreparedSlot',null,10.71,{slot:3});
  assert.equal(a.spell,'steel'); assert.equal(a.spellReadyAt,30);
  assert.equal(a.pendingSpell,pending); assert.equal(a.castEndsAt,release); assert.deepEqual(a.spellReadyById,clocks);
  assert.equal(a.preparedSpellSelected,true);
  for(const slot of [0,4,-1,1.5,'2',null,{},Infinity]) command(room,a,'selectPreparedSlot',null,10.72,{slot});
  assert.equal(a.spell,'steel');
  a.alive=false; command(room,a,'selectPreparedSlot',null,10.73,{slot:1}); assert.equal(a.spell,'steel');
});

test('select then immediate current cast uses the selected spell before any snapshot acknowledgement', () => {
  const {room,a}=duel(); active(room,a);
  command(room,a,'selectPreparedSlot',null,10.7,{slot:2});
  assert.equal(a.pendingSpell,null);
  command(room,a,'castCurrentSpell',null,10.71,{yaw:Math.PI/2,pitch:.3});
  assert.equal(a.spell,'frostfire'); assert.equal(a.pendingSpell?.spell,'frostfire');
  tick(room,11.02);
  const shot=room.events.find(e=>e.type==='projectileSpawned').projectile;
  assert.ok(shot.velocity.x<0 && shot.velocity.y>0);
});

test('a selected cooling spell never falls back to a gauntlet after expiry or same match respawn', () => {
  const {room,a}=duel(); active(room,a);
  command(room,a,'selectPreparedSlot',null,10.7,{slot:3}); a.spellReadyAt=a.spellReadyById.gale=30;
  a.ultimateState.until=10.8; tick(room,10.8);
  command(room,a,'castCurrentSpell',null,10.9); command(room,a,'cast',null,10.91);
  assert.equal(a.pendingSpell,null); assert.equal(a.gauntlet,null); assert.equal(a.spell,'gale');
  combat.killPlayer(room,'a',null,'test',11); tick(room,14.1);
  assert.equal(a.alive,true); assert.equal(a.spell,'gale'); assert.equal(a.preparedSpellSelected,true);
  command(room,a,'cast',null,14.2); assert.equal(a.gauntlet,null);
  room.startMatch(40); assert.equal(a.spell,'fireball'); assert.equal(a.preparedSpellSelected,false);
  command(room,a,'selectPreparedSlot',null,40.1,{slot:2}); assert.equal(a.spell,'fireball');
});


test('atomic prepared slot selects authoritative repertoire and gathers with current aim', () => {
  const { room, a } = duel(['gale', 'frostfire', 'fireball']); active(room, a);
  command(room, a, 'castPreparedSlot', null, 10.7, { slot: 2, yaw: Math.PI / 2, pitch: .3 });
  assert.equal(a.spell, 'frostfire');
  assert.equal(a.pendingSpell?.spell, 'frostfire');
  assert.equal(a.yaw, Math.PI / 2);
  tick(room, 11.02);
  const shot = room.events.find(e => e.type === 'projectileSpawned')?.projectile;
  assert.ok(shot.velocity.x < 0 && shot.velocity.y > 0);
});

test('atomic slot respects startup, individual cooldown, ongoing gather and ultimate expiry', () => {
  const { room, a } = duel();
  a.prowess = 100; combat.tryUltimate(room, 'a', 10);
  command(room, a, 'castPreparedSlot', null, 10.1, { slot: 2 });
  assert.equal(a.spell, 'frostfire'); assert.equal(a.pendingSpell, null);
  tick(room, 10.65);
  a.spellReadyById.gale = 30;
  command(room, a, 'castPreparedSlot', null, 10.7, { slot: 3 });
  assert.equal(a.spell, 'gale'); assert.equal(a.pendingSpell, null); assert.equal(a.gauntlet, null);
  command(room, a, 'castPreparedSlot', null, 10.71, { slot: 2 });
  const pending = a.pendingSpell, ends = a.castEndsAt;
  command(room, a, 'castPreparedSlot', null, 10.72, { slot: 1 });
  assert.equal(a.spell, 'fireball'); assert.equal(a.pendingSpell, pending); assert.equal(a.castEndsAt, ends);
  for (const slot of [0, 4, 1.5, '2', null]) command(room, a, 'castPreparedSlot', null, 10.73, { slot });
  assert.equal(a.spell, 'fireball');
  a.ultimateState.until = 11; tick(room, 11.02);
  command(room, a, 'castPreparedSlot', null, 11.03, { slot: 3 });
  assert.equal(a.spell, 'fireball');
});

test('every swing in Chivalry readies the spell in hand again, and only that one', () => {
  const { room, a } = duel(); active(room, a);
  command(room, a, 'castPreparedSpell', 'frostfire', 10.7);
  command(room, a, 'castPreparedSpell', 'fireball', 10.75);
  run(room, 10.76, 11.3);
  command(room, a, 'castPreparedSpell', 'fireball', 11.45);
  const cooling = a.chivalryProjectileReadyAt, frost = a.spellReadyById.frostfire;
  assert.ok(cooling > 12, 'the shared projectile gate is running');
  room.events.length = 0;
  combat.beginAttack(room, 'a', 11.46);
  for (let now = 11.46; !room.events.some((e) => e.type === 'swordSwing') && now < 12.1; now += 0.01) tick(room, now);
  const swing = room.events.find((e) => e.type === 'swordSwing');
  assert.ok(swing.at < cooling); assert.equal(swing.refreshed, 'fireball');
  assert.ok(a.chivalryProjectileReadyAt <= swing.at); assert.ok(a.spellReadyById.fireball <= swing.at);
  assert.equal(a.spellReadyById.frostfire, frost, 'a spell not in hand keeps its own clock');
});

test('an ordinary swing readies nothing', () => {
  const { room, a } = duel();
  assert.equal(combat.tryCastSpell(room, 'a', aim, 10), true); run(room, 10, 10.6);
  const ready = a.spellReadyAt; combat.beginAttack(room, 'a', 10.7); run(room, 10.7, 11.5);
  assert.equal(a.spellReadyAt, ready);
  assert.ok(room.events.filter((e) => e.type === 'swordSwing').every((e) => !('refreshed' in e)));
});
