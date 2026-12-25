import test from 'node:test';
import assert from 'node:assert/strict';
import { MARCH_BATTLES, battleOrders, marchAfter, marchNote, nextBattle, readMarch, saveMarch, marchPast } from './march.mjs';
import { arenasForMode } from '../../shared/src/modes.mjs';

const store = () => { const kept = new Map(); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; };
const fight = (march, won, random) => { const battle = nextBattle(march, random); return { battle, march: marchAfter(march, { ...battle, won }) }; };

test('a first march goes through every kind of battle once, the duel first and the great siege last', () => {
  let march = readMarch(store());
  const seen = [];
  for (let i = 0; i < MARCH_BATTLES.length; i++) { const step = fight(march, false); seen.push(step.battle.mode); march = step.march; }
  assert.deepEqual(seen, [...MARCH_BATTLES]);
});

test('the machines come second, and a march begun when they came third still reaches them next', () => {
  assert.deepEqual(MARCH_BATTLES.slice(0, 2), ['BOT_DUEL', 'SIEGE_BLADES']);
  const begun = { ...readMarch(null), fought: 2, recent: ['BOT_DUEL', 'BREAKTHROUGH'] };
  assert.equal(nextBattle(begun).mode, 'SIEGE_BLADES');
});

test('no kind of battle comes round again within three, and every battlefield is one its mode is fought on', () => {
  let march = readMarch(store());
  const seen = [];
  let n = 7;
  const random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  for (let i = 0; i < 200; i++) {
    const step = fight(march, i % 3 !== 0, random);
    assert.ok(arenasForMode(step.battle.mode).includes(step.battle.worldId));
    assert.ok(!seen.slice(-3).includes(step.battle.mode), `${step.battle.mode} again at ${i}`);
    seen.push(step.battle.mode); march = step.march;
  }
  assert.equal(new Set(seen).size, MARCH_BATTLES.length);
});

test('rivals rise after two wins running and ease after two losses, and a draw changes nothing', () => {
  let march = readMarch(store());
  assert.equal(nextBattle(march).botSkill, 'squire');
  const before = march = fight(march, true).march;
  march = fight(march, true).march;
  assert.equal(nextBattle(march).botSkill, 'knight');
  assert.equal(marchNote(before, march), '2 won in a row. You face Knights now.');
  assert.equal(marchAfter(march, { mode: 'HIGH_GROUNDS', worldId: 'high-grounds', won: false, drawn: true }).streak, 2);
  march = fight(march, false).march;
  assert.equal(nextBattle(march).botSkill, 'knight', 'one loss is only a loss');
  march = fight(march, false).march;
  assert.equal(nextBattle(march).botSkill, 'squire');
  for (let i = 0; i < 20; i++) march = fight(march, true).march;
  assert.equal(nextBattle(march).botSkill, 'spellblade');
});

test('the march is remembered, and a spoiled record begins another instead of failing', () => {
  const storage = store();
  const march = fight(readMarch(storage), true).march;
  saveMarch(storage, march);
  assert.deepEqual(readMarch(storage), march);
  for (const spoiled of ['{', '7', '{"rung":99,"recent":"x","fought":-2}']) {
    storage.setItem('ss-march', spoiled);
    assert.ok(MARCH_BATTLES.includes(nextBattle(readMarch(storage)).mode));
  }
});

test('every battle on the march says what it is for, to each side that fights it', () => {
  for (const mode of MARCH_BATTLES) for (const team of ['ATTACKERS', 'DEFENDERS']) assert.ok(battleOrders(mode, team).length > 20, `${mode} ${team}`);
  assert.equal(battleOrders('PRACTICE'), '');
});

test('after a battle chosen by hand, the march offers neither that one again nor the duel meant for a first visit', () => {
  const fresh = readMarch(null);
  for (const mode of ['EDGE_OF_VICTORY', 'SIEGE_BLADES', 'HIGH_GROUNDS', 'RENOWN_TRIALS']) for (const random of [() => 0, () => 0.5, () => 0.99]) {
    const next = nextBattle(marchPast(fresh, mode), random).mode;
    assert.notEqual(next, mode); assert.notEqual(next, 'BOT_DUEL', mode);
  }
  assert.equal(nextBattle(fresh).mode, 'BOT_DUEL', 'PLAY itself still begins with it');
});
