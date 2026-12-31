// The greater Spells & Chivalry: becoming a champion of Stabborn (shared/src/champion.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { applyDamage, beginAttack, killPlayer, rustKnight, setGuard, staggerBy, stepRoom, tryUltimate } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { proofRefusal } from '../../shared/src/greatSunder.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { CHAMPION, CHAMPION_EXTEND, CHAMPION_SHATTER, championImmune, championOf, championScene, championShatterHp } from '../../shared/src/champion.mjs';

function field(more = {}) {
  const room = new Room({ code: 'CHAMP', mode: GAME_MODES.DUEL }); room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100 });
  Object.assign(a, { spell: 'endhance', spellReadyAt: 0, ultimate: 'chivalry', preparedSpells: ['fireball', 'frostfire', 'gale'], prowess: 100, endhanced: true, yaw: 0 }, more);
  b.position = { x: a.position.x + 60, y: a.position.y, z: a.position.z };
  const said = []; let now = 10;
  const run = (until, input = {}) => { while (now < until - 1e-9) { now += 1 / 60; for (const p of [a, b]) p.input = { ...p.input, forward: 0, right: 0, jump: false, sprint: false, yaw: p.yaw, pitch: 0, ...(p === a ? input : {}) }; said.push(...(stepRoom(room, 1 / 60, now) ?? []), ...room.events.splice(0)); } };
  return { room, a, b, run, types: (type) => said.filter((e) => e.type === type), now: () => now };
}

test('Endhance takes Spells & Chivalry, and what comes of it is the champion', () => {
  assert.equal(proofRefusal({ ultimate: 'chivalry', prowess: 100 }), null);
  const f = field(); assert.ok(tryUltimate(f.room, 'a', 10)); assert.ok(championOf(f.a)); f.run(10.2);
  assert.equal(serializeSnapshot(f.room, f.now()).players.find((p) => p.id === 'a').ultimateState.champion.yaw, 0);
  const plain = field({ endhanced: false }); tryUltimate(plain.room, 'a', 10); assert.equal(championOf(plain.a), null);
  plain.run(12); assert.ok(Math.abs(plain.a.ultimateState.until - plain.a.ultimateState.commitAt - ULTIMATES.chivalry.activeSec) < 1e-6);
});

test('it is staggered out of until the blade has passed, both measures kept; not after', () => {
  const early = field(); tryUltimate(early.room, 'a', 10); early.run(10.5); staggerBy(early.room, early.a, 500, early.now(), 'b'); early.run(10.7);
  assert.equal(early.a.ultimateState, null); assert.equal(early.a.prowess, 100); assert.equal(early.a.endhanced, true);
  const late = field(); tryUltimate(late.room, 'a', 10); late.run(10 + CHAMPION.passSec + 0.1);
  assert.equal(late.a.prowess, 0); assert.equal(late.a.endhanced, false);
  staggerBy(late.room, late.a, 500, late.now(), 'b'); late.run(10 + CHAMPION.freeSec - 0.05); assert.ok(championOf(late.a));
});

test('whoever is close as it passes is thrown clear, unhurt; whoever is not, is not', () => {
  for (const [away, thrown] of [[1.6, true], [7, false]]) {
    const f = field(); f.b.position = { ...f.a.position, z: f.a.position.z + 7 }; tryUltimate(f.room, 'a', 10); f.run(10 + CHAMPION.passSec - 0.1);
    f.b.position = { x: f.a.position.x, y: f.a.position.y, z: f.a.position.z - away }; f.b.velocity = { x: 0, y: 0, z: 0 }; f.run(10 + CHAMPION.passSec + 0.5);
    assert.equal(f.b.health, 100); assert.equal(f.types('drivenBack').some((e) => e.targets.includes('b')), thrown);
    assert.equal(Math.abs(f.b.position.z - f.a.position.z) > away + 0.8, thrown);
  }
});

test('his body is not his own until the sword is over; then his Guard is up and he fights, for as long as the hymn lasts', () => {
  const f = field(); tryUltimate(f.room, 'a', 10); const at = { ...f.a.position }; f.run(10 + CHAMPION.freeSec - 0.1, { forward: 1 });
  assert.ok(championScene(f.a, f.now())); assert.ok(Math.hypot(f.a.position.x - at.x, f.a.position.z - at.z) < 0.05); assert.ok(!f.a.guarding);
  setGuard(f.room, 'a', true, f.now()); assert.ok(!f.a.guarding); beginAttack(f.room, 'a', f.now()); assert.ok(!f.a.attackActive);
  f.run(10 + CHAMPION.freeSec + 0.3, { forward: 1 }); assert.equal(championScene(f.a, f.now()), null); assert.ok(f.a.guarding);
  assert.ok(Math.hypot(f.a.position.x - at.x, f.a.position.z - at.z) > 0.2);
  assert.ok(Math.abs(f.a.ultimateState.until - (f.a.ultimateState.commitAt + CHAMPION.activeSec)) < 1e-6);
  f.run(f.a.ultimateState.until + 0.1); assert.equal(championOf(f.a), null); assert.equal(f.types('ultimateEnded').at(-1).champion, true);
});

test('reaching 0 HP shatters Paragone instead of killing him, keeping more HP when broken earlier (Option 2)', () => {
  const early = field(); tryUltimate(early.room, 'a', 10); early.run(10 + CHAMPION.freeSec + 0.2);
  const earlyExpected = championShatterHp(early.a, early.now());
  applyDamage(early.room, 'b', 'a', 500, 'sword', early.now());
  assert.equal(early.a.alive, true);
  assert.equal(championOf(early.a), null);
  assert.equal(early.a.health, earlyExpected);
  assert.ok(early.a.health > 40 && early.a.health <= CHAMPION_SHATTER.earlyHp, `early hp=${early.a.health}`);
  assert.ok(early.room.events.some((e) => e.type === 'championShattered' && e.playerId === 'a'));
  assert.ok(early.room.events.some((e) => e.type === 'ultimateEnded' && e.champion && e.shattered));

  const late = field(); tryUltimate(late.room, 'a', 10); late.run(10 + CHAMPION.passSec + CHAMPION.activeSec - 0.5);
  const lateExpected = championShatterHp(late.a, late.now());
  applyDamage(late.room, 'b', 'a', 500, 'sword', late.now());
  assert.equal(late.a.alive, true);
  assert.equal(late.a.health, lateExpected);
  assert.ok(late.a.health >= CHAMPION_SHATTER.lateHp && late.a.health < 20, `late hp=${late.a.health}`);

  // Abyss still kills cleanly
  const fall = field(); tryUltimate(fall.room, 'a', 10); fall.run(10 + CHAMPION.freeSec + 0.2);
  killPlayer(fall.room, 'a', null, 'abyss', fall.now());
  assert.equal(fall.a.alive, false);
});

test('past the bell he is immune to modern negative afflictions, while keeping positive Steel intact', () => {
  const f = field(); tryUltimate(f.room, 'a', 10); f.run(10 + CHAMPION.freeSec + 0.2);
  assert.ok(championImmune(f.a, f.now()));
  f.a.burn = { attackerId: 'b', perLick: 5, licksLeft: 3, interval: 0.2, nextAt: f.now() };
  f.a.chill = { until: f.now() + 5, speed: 0.6 };
  f.a.shaken = { at: f.now(), severity: 1 };
  f.a.leftUnspeared = { ownerId: 'b' };
  f.a.steel = { calledAt: f.now(), strength: 1 };
  assert.equal(staggerBy(f.room, f.a, 999, f.now(), 'b'), false);
  rustKnight(f.room, f.a, 'b', { part: 'sword', taken: 20 }, f.now());
  f.run(f.now() + 0.2);
  assert.equal(f.a.burn, null);
  assert.equal(f.a.chill, null);
  assert.equal(f.a.shaken, null);
  assert.equal(f.a.leftUnspeared, null);
  assert.ok(f.a.steel, 'positive Steel buff remains');
});

test('Paragone extends with diminishing returns on enemy hits and defeats, capped at maxExtraSec', () => {
  const f = field(); f.b.position = { x: f.a.position.x + 8, y: f.a.position.y, z: f.a.position.z };
  tryUltimate(f.room, 'a', 10); f.run(10 + CHAMPION.freeSec + 0.2);
  f.b.alive = true; f.b.health = 100; f.b.spawnProtectionUntil = 0;
  const baseUntil = f.a.ultimateState.until;
  applyDamage(f.room, 'a', 'b', 20, 'sword', f.now());
  const afterHit = f.a.ultimateState.until;
  assert.ok(afterHit > baseUntil && afterHit - baseUntil <= CHAMPION_EXTEND.hitBaseSec + 1e-6, `base=${baseUntil} afterHit=${afterHit} bHp=${f.b.health}`);
  killPlayer(f.room, 'b', 'a', 'sword', f.now());
  const afterKill = f.a.ultimateState.until;
  assert.ok(afterKill > afterHit && afterKill - afterHit <= CHAMPION_EXTEND.killSec[0] + 1e-6);
  for (let i = 0; i < 12; i += 1) {
    f.b.alive = true; f.b.health = 100;
    killPlayer(f.room, 'b', 'a', 'sword', f.now());
  }
  assert.ok(f.a.ultimateState.until - baseUntil <= CHAMPION_EXTEND.maxExtraSec + 1e-6);
});
