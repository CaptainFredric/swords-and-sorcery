// The greater Spells & Chivalry: becoming a champion of Stabborn (shared/src/champion.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { applyDamage, beginAttack, cancelChampion, killPlayer, rustKnight, setGuard, staggerBy, stepRoom, tryDash, tryUltimate } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { proofRefusal } from '../../shared/src/greatSunder.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { CHAMPION, CHAMPION_BOLT_SLAM, CHAMPION_EXTEND, CHAMPION_FIRSTS, CHAMPION_MANTLE, boltSlamForce, championImmune, championMantle, championOf, championScene } from '../../shared/src/champion.mjs';

function field(more = {}) {
  const room = new Room({ code: 'CHAMP', mode: GAME_MODES.DUEL }); room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100 });
  Object.assign(a, { spell: 'endhance', spellReadyAt: 0, ultimate: 'chivalry', preparedSpells: ['fireball', 'frostfire', 'gale'], prowess: 100, endhanced: true, yaw: 0 }, more);
  b.position = { x: a.position.x + 60, y: a.position.y, z: a.position.z };
  const said = []; let now = 10;
  const run = (until, input = {}) => { while (now < until - 1e-9) { now += 1 / 60; for (const p of [a, b]) p.input = { ...p.input, forward: 0, right: 0, jump: false, sprint: false, yaw: p.yaw, pitch: 0, ...(p === a ? input : {}) }; stepRoom(room, 1 / 60, now); said.push(...room.events.splice(0)); } };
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

test('Mantle HP absorbs damage, breaks Paragone early leaving base HP intact, and abyss still kills', () => {
  const f = field(); tryUltimate(f.room, 'a', 10); f.run(10 + CHAMPION.freeSec + 0.2);
  assert.equal(championMantle(f.a), CHAMPION_MANTLE.start);
  applyDamage(f.room, 'b', 'a', 20, 'sword', f.now());
  assert.ok(championOf(f.a));
  assert.equal(championMantle(f.a), CHAMPION_MANTLE.start - 20);
  assert.equal(f.a.health, 100, 'base HP untouched while Mantle holds');
  applyDamage(f.room, 'b', 'a', 50, 'sword', f.now());
  assert.equal(f.a.alive, true);
  assert.equal(championOf(f.a), null, 'broken Mantle ends Paragone early');
  assert.equal(f.a.health, 100, 'base HP stays intact when Mantle breaks');
  assert.ok(f.room.events.some((e) => e.type === 'championShattered' && e.playerId === 'a'));
  assert.ok(f.room.events.some((e) => e.type === 'ultimateEnded' && e.champion && e.shattered));

  // Abyss still kills cleanly
  const fall = field(); tryUltimate(fall.room, 'a', 10); fall.run(10 + CHAMPION.freeSec + 0.2);
  killPlayer(fall.room, 'a', null, 'abyss', fall.now());
  assert.equal(fall.a.alive, false);
});

test('past the bell soft debuffs slide off, while non-soft stagger and Sunder Rust still affect him', () => {
  const f = field(); tryUltimate(f.room, 'a', 10); f.run(10 + CHAMPION.freeSec + 0.2);
  assert.ok(championImmune(f.a, f.now()));
  f.a.burn = { attackerId: 'b', perLick: 5, licksLeft: 3, interval: 0.2, nextAt: f.now() };
  f.a.chill = { until: f.now() + 5, speed: 0.6 };
  f.a.shaken = { at: f.now(), severity: 1 };
  f.a.leftUnspeared = { ownerId: 'b' };
  f.a.steel = { calledAt: f.now(), strength: 1 };
  rustKnight(f.room, f.a, 'b', { part: 'sword', taken: 20 }, f.now());
  assert.ok(f.room.events.some((e) => e.type === 'rusted' && e.playerId === 'a'), 'Rust still bites Paragone');
  assert.equal(staggerBy(f.room, f.a, 999, f.now(), 'b'), true, 'Heavy stagger still breaks Paragone between swings');
  f.run(f.now() + 0.2);
  assert.equal(f.a.burn, null);
  assert.equal(f.a.chill, null);
  assert.equal(f.a.shaken, null);
  assert.equal(f.a.leftUnspeared, null);
  assert.ok(f.a.steel, 'positive Steel buff remains');
});

test('Paragone extends and grows Mantle on enemy hits and defeats; Practice hold-cancel ends it cleanly', () => {
  const f = field(); f.b.position = { x: f.a.position.x + 8, y: f.a.position.y, z: f.a.position.z };
  tryUltimate(f.room, 'a', 10); f.run(10 + CHAMPION.freeSec + 0.2);
  f.b.alive = true; f.b.health = 100; f.b.spawnProtectionUntil = 0;
  const baseUntil = f.a.ultimateState.until, baseMantle = championMantle(f.a);
  applyDamage(f.room, 'a', 'b', 20, 'sword', f.now());
  const afterHit = f.a.ultimateState.until;
  assert.equal(afterHit, baseUntil);
  assert.ok(f.a.ultimateState.champion.balance > CHAMPION.activeSec - CHAMPION.hymnAfter);
  assert.equal(championMantle(f.a), baseMantle + CHAMPION_MANTLE.perHit);
  killPlayer(f.room, 'b', 'a', 'sword', f.now());
  const afterKill = f.a.ultimateState.until;
  assert.ok(afterKill > afterHit && afterKill - afterHit <= CHAMPION_EXTEND.killSec[0] + 1e-6);
  assert.equal(championMantle(f.a), Math.min(CHAMPION_MANTLE.max, baseMantle + CHAMPION_MANTLE.perHit + CHAMPION_MANTLE.perKill));
  for (let i = 0; i < 12; i += 1) {
    f.b.alive = true; f.b.health = 100;
    killPlayer(f.room, 'b', 'a', 'sword', f.now());
  }
  assert.ok(f.a.ultimateState.until - baseUntil <= CHAMPION_EXTEND.maxExtraSec + 1e-6);
  assert.equal(championMantle(f.a), CHAMPION_MANTLE.max);
  // Cancel only works in Practice
  assert.equal(cancelChampion(f.room, 'a', f.now()), false);
  f.room.mode = GAME_MODES.PRACTICE;
  assert.equal(cancelChampion(f.room, 'a', f.now()), true);
  assert.equal(championOf(f.a), null);
});

test('Mantle cap stays restrained (<=85), drains continuously when idle after grace, and Practice keeps Paragone past 0', () => {
  assert.ok(CHAMPION_MANTLE.max <= 85, `max=${CHAMPION_MANTLE.max}`);
  assert.ok(CHAMPION_MANTLE.perHit <= 4 && CHAMPION_MANTLE.perKill <= 12);
  // Outside Practice: standing idle past grace drains Mantle to the idle floor
  const duel = field();
  assert.ok(tryUltimate(duel.room, 'a', 10));
  duel.run(10 + CHAMPION.freeSec + 0.5);
  const startMantle = championMantle(duel.a);
  assert.equal(startMantle, CHAMPION_MANTLE.start);
  duel.run(10 + CHAMPION.freeSec + 1.5);
  assert.equal(championMantle(duel.a), startMantle, 'no drain during opening grace moments');
  duel.run(10 + CHAMPION.freeSec + CHAMPION_MANTLE.graceSec + 2.5);
  assert.ok(championMantle(duel.a) < startMantle, 'drains steadily once idle past grace');
  duel.run(10 + CHAMPION.freeSec + CHAMPION_MANTLE.graceSec + 14.0);
  assert.equal(championMantle(duel.a), CHAMPION_MANTLE.idleFloor);
  championOf(duel.a).mantle = 4;
  duel.run(duel.now() + 0.5);
  assert.equal(championMantle(duel.a), 4);
  // In Practice: idle drain stops at 10 and heavy hits still keep his Paragone form intact
  const prac = field();
  prac.room.mode = GAME_MODES.PRACTICE;
  assert.ok(tryUltimate(prac.room, 'a', 10));
  prac.run(10 + CHAMPION.freeSec + CHAMPION_MANTLE.graceSec + 14.0);
  assert.equal(championMantle(prac.a), CHAMPION_MANTLE.idleFloor);
  assert.ok(championOf(prac.a), 'keeps Paragone form at the floor in Practice');
  applyDamage(prac.room, 'b', 'a', 999, 'sword', prac.now());
  assert.ok(championOf(prac.a), 'keeps Paragone form even past lethal damage in Practice');
  assert.equal(prac.a.alive, true);
});

test('Paragone startup: reduced damage, close foes forced to watch, far foes can still interrupt', () => {
  const f = field();
  const far = f.room.addPlayer({ id: 'c', name: 'c' }, 0);
  Object.assign(far, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100 });
  Object.assign(f.b, { position: { x: f.a.position.x, y: f.a.position.y, z: f.a.position.z - 6 } }); // inside 14m awe radius
  Object.assign(far, { position: { x: f.a.position.x, y: f.a.position.y, z: f.a.position.z - 20 } }); // outside 14m awe radius
  assert.ok(tryUltimate(f.room, 'a', 10));
  assert.ok(f.b.championWatch, 'close enemy forced to watch transformation');
  assert.ok(!far.championWatch, 'far enemy stays free');
  assert.ok(serializeSnapshot(f.room, 10.1).players.find((p) => p.id === 'b').championWatch, 'sent on wire snapshot');
  assert.equal(beginAttack(f.room, 'b', 10.1), false, 'awed enemy cannot attack during cutscene');
  // Startup armor reduces HP damage (55%) before the bell, still killable!
  applyDamage(f.room, 'c', 'a', 40, 'fireball', 10.2);
  assert.equal(f.a.health, 100 - Math.round(40 * CHAMPION.startupResist));
  // Stagger from outside 14m interrupts before the bell AND immediately frees forced watcher
  staggerBy(f.room, f.a, 100, 10.5, 'c');
  f.run(10.6);
  assert.equal(championOf(f.a), null);
  assert.equal(f.b.championWatch, null, 'interrupting Paragone immediately frees forced watchers');
});

test('Paragone downward bolt creates a mild velocity-scaled slam wave capped below Plunge', () => {
  assert.equal(boltSlamForce(CHAMPION_BOLT_SLAM.minDownSpeed - 0.1), null, 'shallow dives do not trigger');
  const gentle = boltSlamForce(16);
  const steep = boltSlamForce(50);
  assert.ok(gentle && steep);
  assert.ok(steep.power > gentle.power && steep.radius > gentle.radius && steep.damage > gentle.damage && steep.shove > gentle.shove);
  assert.ok(steep.radius < CHAMPION_FIRSTS.plunge.impact.radius, 'smaller than Plunge Exemplify');
  assert.ok(steep.damage < CHAMPION_FIRSTS.plunge.impact.damage, 'weaker than Plunge Exemplify');
  assert.ok(steep.stagger < CHAMPION_FIRSTS.plunge.impact.stagger, 'much softer stagger than Plunge Exemplify');

  // Horizontal bolt does not trigger a slam wave
  const horiz = field();
  tryUltimate(horiz.room, 'a', 10);
  horiz.run(10 + CHAMPION.freeSec + 0.1);
  assert.ok(tryDash(horiz.room, 'a', { x: 0, y: 0, z: -1 }, horiz.now()));
  horiz.run(horiz.now() + 0.35);
  assert.equal(horiz.types('championBoltSlam').length, 0, 'horizontal bolt should not slam');

  // Steep downward bolt from the air hits an enemy once, scaling milder than Plunge, and keeps Paragone un-locked
  const steepRoom = field();
  tryUltimate(steepRoom.room, 'a', 10);
  steepRoom.run(10 + CHAMPION.freeSec + 0.1);
  // Consume the Exemplify dash first? No, Exemplify only triggers when armed; regular dash is a bolt
  const groundY = steepRoom.a.position.y;
  steepRoom.a.position.y = groundY + 4.0;
  steepRoom.a.grounded = false;
  Object.assign(steepRoom.b, { alive: true, health: 100, spawnProtectionUntil: 0, position: { x: steepRoom.a.position.x + 1.5, y: groundY, z: steepRoom.a.position.z } });
  assert.ok(tryDash(steepRoom.room, 'a', { x: 0, y: -1, z: 0 }, steepRoom.now()));
  steepRoom.run(steepRoom.now() + 0.35);
  const slams = steepRoom.types('championBoltSlam');
  assert.equal(slams.length, 1, 'single downward bolt slams once');
  assert.ok(slams[0].power > 0.8, 'steep bolt produces strong relative power');
  assert.ok(slams[0].struck.includes('b'), 'nearby foe is caught by slam wave');
  assert.ok(steepRoom.b.health < 100 && steepRoom.b.health >= 100 - CHAMPION_BOLT_SLAM.damage[1], 'damage stays mild and capped');

  // Shallow downward bolt produces a noticeably smaller, weaker wave than a steep bolt
  const shallowRoom = field();
  tryUltimate(shallowRoom.room, 'a', 10);
  shallowRoom.run(10 + CHAMPION.freeSec + 0.1);
  shallowRoom.a.position.y = shallowRoom.a.position.y + 1.5;
  shallowRoom.a.grounded = false;
  assert.ok(tryDash(shallowRoom.room, 'a', { x: 0, y: -0.3, z: -0.95 }, shallowRoom.now()));
  shallowRoom.run(shallowRoom.now() + 0.35);
  const shallowSlams = shallowRoom.types('championBoltSlam');
  assert.equal(shallowSlams.length, 1, 'shallow airborne dive still slams on landing');
  assert.ok(shallowSlams[0].radius < slams[0].radius, 'shallow bolt wave is smaller than steep bolt wave');
  assert.ok(shallowSlams[0].power < slams[0].power, 'shallow bolt power is lower than steep bolt power');

  // Post-bolt dive grace: a downward bolt that ends just above ground still triggers when gravity finishes the drop
  const graceRoom = field();
  tryUltimate(graceRoom.room, 'a', 10);
  graceRoom.run(10 + CHAMPION.freeSec + 0.1);
  graceRoom.a.position.y = graceRoom.a.position.y + 11.0;
  graceRoom.a.grounded = false;
  assert.ok(tryDash(graceRoom.room, 'a', { x: 0, y: -1, z: 0 }, graceRoom.now()));
  graceRoom.run(graceRoom.now() + 0.45);
  const graceSlams = graceRoom.types('championBoltSlam');
  assert.equal(graceSlams.length, 1, 'downward bolt ending slightly airborne still slams on touchdown');
});
