import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProfileStore, matchReward } from '../src/ProfileStore.mjs';

test('wallet persists, never double pays or double charges, and enforces ownership', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renown-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let store = new ProfileStore(dir);
  const { token, profile } = store.open();
  assert.equal(profile.balance, 0);
  assert.throws(() => store.purchase(token, 'azure'), /Renown/);
  assert.throws(() => store.equip(token, 'azure'), /owned/);
  store.reward(token, 'match1', 30);
  store.reward(token, 'match1', 30);
  store.reward(token, 'match2', 20);
  assert.equal(store.purchase(token, 'azure').balance, 10);
  assert.equal(store.purchase(token, 'azure').balance, 10);
  store.equip(token, 'azure');
  store = new ProfileStore(dir);
  assert.equal(store.open(token).profile.equipped, 'azure');
  assert.equal(store.open(token).profile.balance, 10);
  assert.throws(() => store.open('forged'), /profile/i);
  assert.throws(() => store.purchase(token, 'unknown'), /cloth/i);
});

test('rewards require a completed scored fight and participation', () => {
  const player = { id: 'a', actorKind: 'human', connected: true, kills: 1, deaths: 0, parries: 0 };
  const room = { state: 'FINISHED', mode: 'BOT_DUEL', matchStartedAt: 0, winnerId: 'a', finishReason: 'score' };
  assert.equal(matchReward(room, player, 60), 30);
  assert.equal(matchReward({ ...room, winnerId: 'b' }, player, 60), 20);
  assert.equal(matchReward(room, player, 12), 0);
  assert.equal(matchReward({ ...room, mode: 'PRACTICE' }, player, 60), 0);
  assert.equal(matchReward({ ...room, finishReason: 'forfeit' }, player, 60), 0);
  assert.equal(matchReward(room, { ...player, kills: 0 }, 60), 0);
  assert.equal(matchReward(room, { ...player, connected: false }, 60), 0);
});

test('failed persistence leaves wallet unchanged; corrupt profiles are never silently replaced', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renown-errors-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ProfileStore(path.join(dir, 'profiles'));
  const { token } = store.open();
  store.reward(token, 'match', 30);
  const good = store.directory;
  store.directory = path.join(dir, 'blocked');
  fs.writeFileSync(store.directory, 'not a directory');
  assert.throws(() => store.reward(token, 'retry', 30));
  assert.equal(store.open(token).profile.balance, 30);
  store.directory = good;
  assert.equal(store.reward(token, 'retry', 30).balance, 60);
  const file = path.join(good, `${store.key(token)}.json`);
  fs.writeFileSync(file, '{corrupt');
  assert.throws(() => new ProfileStore(good).open(token), /profile unavailable/);
  assert.equal(fs.readFileSync(file, 'utf8'), '{corrupt');
});

import { assessMatchReward } from '../src/ProfileStore.mjs';
test('reward explanation reflects the actual eligibility failure', () => {
  const player = { id: 'a', actorKind: 'human', connected: true, kills: 1, deaths: 0, parries: 0 };
  const room = { state: 'FINISHED', mode: 'DUEL', matchStartedAt: 0, winnerId: 'a', finishReason: 'score' };
  assert.equal(assessMatchReward(room, player, 10).reason, 'short');
  assert.equal(assessMatchReward({ ...room, finishReason: 'forfeit' }, player, 60).reason, 'forfeit');
  assert.equal(assessMatchReward(room, { ...player, kills: 0 }, 60).reason, 'inactive');
  assert.deepEqual(assessMatchReward(room, player, 60), { amount: 30, reason: 'earned', completion: 20, victory: 10 });
});

import { CLOTH } from '../../shared/src/cosmetics.mjs';
test('every catalog standard can be bought and equipped; collection survives store restart', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renown-collection-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ProfileStore(dir);
  const { token } = store.open();
  for (let i = 0; i < 10; i++) store.reward(token, `earned-${i}`, 30);
  let spent = 0;
  for (const item of Object.values(CLOTH)) {
    spent += item.price;
    assert.equal(store.purchase(token, item.id).balance, 300 - spent);
    assert.equal(store.equip(token, item.id).equipped, item.id);
  }
  const restored = new ProfileStore(dir).open(token).profile;
  assert.equal(restored.balance, 20);
  assert.deepEqual(restored.owned, Object.keys(CLOTH));
  assert.equal(restored.equipped, 'charcoal');
});

test('a bot duel fought in the browser is paid once, by a hosted duel\'s rules, within the day\'s allowance', async (t) => {
  const { SOLO_DAILY_RENOWN, assessSoloDuelReport } = await import('../src/ProfileStore.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renown-solo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ProfileStore(dir);
  const { token } = store.open();
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const duel = (extra = {}) => ({ id: id(), durationSec: 95, won: true, kills: 5, deaths: 2, parries: 3, skill: 'knight', ...extra });
  const day = Date.parse('2026-12-15T12:00:00Z');

  const won = duel();
  assert.equal(store.settleSoloDuel(token, won, { now: day }).balance, 30);
  assert.equal(store.settleSoloDuel(token, won, { now: day }).balance, 30, 'the same report pays once');
  const lost = store.settleSoloDuel(token, duel({ won: false }), { now: day });
  assert.equal(lost.balance, 50);
  assert.deepEqual([lost.lastReward.completion, lost.lastReward.victory], [20, 0]);
  assert.equal(store.settleSoloDuel(token, duel({ durationSec: 12 }), { now: day }).lastReward.reason, 'short');
  assert.equal(store.settleSoloDuel(token, duel({ kills: 0, deaths: 0, parries: 0 }), { now: day }).lastReward.reason, 'inactive');
  for (const bad of [{ id: 'not-a-uuid' }, { kills: -1 }, { kills: 1.5 }, { durationSec: 1e9 }, { parries: 99999 }])
    assert.equal(assessSoloDuelReport(duel(bad)), null, JSON.stringify(bad));
  assert.throws(() => store.settleSoloDuel(token, duel({ id: 'nope' }), { now: day }), /Invalid solo duel report/);

  // the allowance: what is left of it is paid, then nothing, until the next day
  let balance = 50;
  for (let paid = 50; paid < SOLO_DAILY_RENOWN;) {
    const profile = store.settleSoloDuel(token, duel(), { now: day });
    const amount = profile.balance - balance; balance = profile.balance; paid += amount;
    assert.ok(amount > 0 && amount <= 30);
  }
  assert.equal(balance, SOLO_DAILY_RENOWN);
  const capped = store.settleSoloDuel(token, duel(), { now: day });
  assert.equal(capped.balance, SOLO_DAILY_RENOWN);
  assert.equal(capped.lastReward.reason, 'solo-allowance');
  const tomorrow = store.settleSoloDuel(token, duel(), { now: day + 86400e3 });
  assert.equal(tomorrow.balance, SOLO_DAILY_RENOWN + 30);

  // a feat seen in the browser is mastered and its Renown paid, once, and not held to the allowance
  for (let i = 0; i < 4; i += 1) store.settleSoloDuel(token, duel(), { now: day + 86400e3 });
  const spent = store.open(token).profile.balance;
  assert.equal(spent, 2 * SOLO_DAILY_RENOWN, 'the second day\'s allowance spent');
  const feat = store.settleSoloDuel(token, duel({ progress: { turnabout: 1 } }), { now: day + 86400e3 });
  assert.ok(feat.challenges.completed.turnabout);
  assert.ok(feat.lastReward.challengeAmount > 0);
  assert.equal(feat.balance, spent + feat.lastReward.challengeAmount);
  const again = store.settleSoloDuel(token, duel({ progress: { turnabout: 1 } }), { now: day + 86400e3 });
  assert.equal(again.lastReward.challengeAmount, 0);
});
