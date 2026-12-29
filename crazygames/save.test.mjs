// The CrazyGames version's own wallet and save: what a duel pays without a server, and which copy of a save wins.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { BrowserWallet, WALLET_KEY, readWallet } from './BrowserWallet.mjs';
import { CLOTH } from './cosmetics.mjs';
import { battlePay, nextColor } from './renownPay.mjs';
import { CLOTH as WEBSITE } from '../shared/src/cosmetics.mjs';

const store = (values = {}) => {
  const kept = new Map(Object.entries(values));
  return { kept, getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, String(value)); }, removeItem: (key) => { kept.delete(key); } };
};
const duel = (n, won = true) => ({ id: `0000000${n}-0000-4000-8000-000000000000`, mode: 'BOT_DUEL', durationSec: 300, won, kills: 10, deaths: 3, parries: 1, progress: {} });
const settle = () => new Promise((resolve) => { setTimeout(resolve, 5); });

const today = new Date(2026, 11, 29, 12).getTime();

test('a battle pays by its length, more for a win, and more again for the first ones of a day', () => {
  const pay = (battle, fought = 9) => battlePay({ mode: 'HIGH_GROUNDS', durationSec: 300, ...battle }, fought).amount;
  assert.deepEqual([pay({}), pay({ won: true }), pay({ durationSec: 720 }), pay({ durationSec: 36_000 })], [20, 30, 48, 52]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 40].map((fought) => pay({}, fought)), [40, 40, 40, 30, 30, 30, 20, 20]);
  assert.deepEqual([pay({ durationSec: 20 }), pay({ mode: 'BOT_DUEL' })], [0, 0]);
});

test('battles pay once, buy a cloth, and are still there on the next visit', () => {
  const storage = store(), wallet = new BrowserWallet(storage);
  assert.equal(wallet.settleBattle(duel(1), { now: today }).balance, 60);
  assert.equal(wallet.settleBattle(duel(1), { now: today }).balance, 60);
  assert.throws(() => wallet.purchase(null, 'gold'), /Earn more Renown/);
  wallet.settleBattle(duel(2, false), { now: today });
  wallet.purchase(null, 'teal');
  wallet.equip(null, 'teal');
  const again = new BrowserWallet(storage);
  assert.deepEqual([again.current.balance, again.current.owned, again.current.equipped], [0, ['crimson', 'teal'], 'teal']);
  again.settleBattle(duel(3), { now: today });
  assert.equal(again.settleBattle(duel(4), { now: today }).lastReward.bonus, 15);
  assert.equal(again.settleBattle(duel(5), { now: today + 24 * 3600e3 }).lastReward.bonus, 30);
});

test('a save from before the new pay keeps its Renown and colors, and is never paid twice', () => {
  const before = { version: 2, balance: 27, owned: ['crimson', 'azure'], equipped: 'azure', receipts: [`solo:${duel(1).id}`], solo: { day: '2026-12-29', paid: 150 },
    challenges: { version: 1, progress: {}, completed: {}, rewarded: [] } };
  const wallet = new BrowserWallet(store({ [WALLET_KEY]: JSON.stringify(before) }));
  assert.deepEqual([wallet.current.balance, wallet.current.owned, wallet.current.equipped], [27, ['crimson', 'azure'], 'azure']);
  assert.equal(wallet.settleBattle(duel(1)).balance, 27);
  assert.equal(wallet.settleBattle(duel(2), { now: today }).balance, 87);
});

test('the next color is the cheapest one left, and the website keeps its own', () => {
  assert.deepEqual([nextColor({ balance: 20, owned: ['crimson'] }).text, nextColor({ balance: 20, owned: ['crimson'] }).share], ['20 of 40 Renown to Azure Standard', 0.5]);
  assert.match(nextColor({ balance: 60, owned: ['crimson', 'azure'] }).text, /Verdant Oath is ready/);
  assert.equal(nextColor({ balance: 0, owned: Object.keys(CLOTH) }), null);
  assert.deepEqual([Object.keys(WEBSITE).length, Object.keys(CLOTH).length], [6, 12]);
});

test('a broken save begins a new one, and a closed store still plays', () => {
  for (const raw of [null, '{', '[]', '{"version":2,"balance":-4}', '{"version":2,"balance":5,"owned":["azure"],"equipped":"azure","receipts":[]}']) assert.equal(readWallet(raw).balance, 0);
  const closed = new BrowserWallet({ getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); } });
  assert.equal(closed.settleBattle(duel(1)).balance, 60);
  assert.equal(closed.current.balance, 60);
});

test('the link answers the Armory from the wallet, and pays a Rampage wave once', async () => {
  globalThis.localStorage ??= store();
  const { GameLink } = await import('./SoloLink.mjs');
  const wallet = new BrowserWallet(store());
  const handlers = {}, storage = store();
  const local = { on(type, handler) { (handlers[type] ??= []).push(handler); }, storage, soloRecord: { progress: {} }, soloReports: [], setProfile(p) { this.profile = p; }, setProfileCloth(c) { this.cloth = c; }, settleSoloReport(id) { this.soloReports = this.soloReports.filter((r) => r.id !== id); } };
  const link = new GameLink({ wallet, local, remote: { on() {}, close() {} } });
  const heard = [], refused = [];
  link.on('profile', ({ profile }) => heard.push(profile));
  link.on('profileError', ({ message }) => refused.push(message));
  await settle();
  assert.equal(heard.at(-1).balance, 0);
  local.soloReports = [duel(1), duel(2)];
  for (const pay of handlers.soloReport) pay({});
  await settle();
  assert.equal(heard.at(-1).balance, 120);
  assert.deepEqual(local.soloReports, []);
  // any other battle, won or lost, and nothing for practice
  Object.assign(local, { player: { id: 'me', team: 'ATTACKERS' }, room: { mode: 'SIEGE_BLADES', matchStartedAt: 100 } });
  const end = (event) => { for (const hear of handlers.events) hear({ events: [{ type: 'matchEnded', at: 400, ...event }] }); };
  end({ winnerTeam: 'ATTACKERS', winnerId: 'ATTACKERS' });
  await settle();
  assert.deepEqual([heard.at(-1).lastReward.battle, heard.at(-1).lastReward.victory, heard.at(-1).balance], [20, 10, 180]);
  local.room.mode = 'PRACTICE'; end({ winnerId: 'me' });
  local.room.mode = 'HIGH_GROUNDS'; end({ winnerTeam: 'DEFENDERS', reason: 'forfeit' });
  await settle();
  assert.equal(heard.at(-1).balance, 180);
  link.remote.send({ type: 'purchaseCloth', cloth: 'charcoal' });
  link.remote.send({ type: 'purchaseCloth', cloth: 'ivory' });
  link.remote.send({ type: 'purchaseCloth', cloth: 'violet' });
  link.remote.send({ type: 'equipCloth', cloth: 'ivory' });
  await settle();
  assert.equal(refused.length, 1);
  assert.deepEqual([heard.at(-1).balance, local.cloth], [40, 'ivory']);
  assert.equal(local.payTrialWave('run', { wave: 1, reward: 10 }), 'SETTLED');
  assert.equal(local.payTrialWave('run', { wave: 1, reward: 10 }), 'SETTLED');
  assert.equal(wallet.current.balance, 50);
});

// --- platform.js, given a browser of its own
async function visit({ storage, site = null, late = false }) {
  class Storage { getItem(key) { return storage.getItem(key); } setItem(key, value) { storage.setItem(key, value); } removeItem(key) { storage.removeItem(key); } }
  const listeners = {}, element = () => ({ classList: { contains: () => false, toggle() {}, add() {} }, append() {}, addEventListener() {}, setAttribute() {}, dataset: {} });
  const sdk = { init: async () => { if (late) await new Promise((resolve) => { setTimeout(resolve, 2600); }); }, environment: 'crazygames', game: {}, data: site };
  const world = { Storage, localStorage: new Storage(), document: { baseURI: 'https://x/', readyState: 'complete', body: { ...element(), append: () => { world.started = true; } }, createElement: element, querySelector: () => null },
    location: { hash: '' }, navigator: {}, matchMedia: () => ({ matches: false }), performance, URL, Request, fetch, setTimeout, clearTimeout, setInterval: () => 0, structuredClone,
    addEventListener: (type, run) => { listeners[type] = run; }, STABBORN_PORTAL: { first: 'duel', packed: {} }, ...(site ? { CrazyGames: { SDK: sdk } } : {}) };
  world.globalThis = world;
  vm.runInNewContext(fs.readFileSync(new URL('./platform.js', import.meta.url), 'utf8'), world);
  for (let i = 0; i < 400 && !world.started; i += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
  if (late) await new Promise((resolve) => { setTimeout(resolve, 300); });
  assert.ok(world.started);
  return { play: (values) => { for (const [key, value] of Object.entries(values)) world.localStorage.setItem(key, value); }, leave: () => listeners.pagehide() };
}

test('progress follows a signed-in player to another computer, and the newer copy wins', async () => {
  const account = store(), home = store(), school = store();
  let there = await visit({ storage: home, site: account });
  there.play({ [WALLET_KEY]: 'one', 'ss-settings': 'mine' }); there.leave();
  there = await visit({ storage: school, site: account });
  assert.equal(school.getItem(WALLET_KEY), 'one');
  assert.equal(school.getItem('ss-settings'), null);
  there.play({ [WALLET_KEY]: 'two' }); there.leave();
  await visit({ storage: home, site: account });
  assert.equal(home.getItem(WALLET_KEY), 'two');
});

test('the next player on a shared computer starts afresh, and no site save changes nothing here', async () => {
  const mine = store(), shared = store();
  (await visit({ storage: shared, site: mine })).play({ [WALLET_KEY]: 'mine' });
  await new Promise((resolve) => { setTimeout(resolve, 300); });
  await visit({ storage: shared, site: mine });
  const other = store();
  await visit({ storage: shared, site: other });
  assert.equal(shared.getItem(WALLET_KEY), null);
  await visit({ storage: shared, site: mine });
  assert.equal(shared.getItem(WALLET_KEY), 'mine');
  const off = { getItem() { throw new Error('dataModuleDisabled'); }, setItem() { throw new Error('dataModuleDisabled'); } };
  await visit({ storage: shared, site: off });
  await visit({ storage: shared });
  assert.equal(shared.getItem(WALLET_KEY), 'mine');
});

test('a site that answers after the game has begun never overwrites what is being played', async () => {
  const account = store(), home = store();
  (await visit({ storage: store(), site: account })).play({ [WALLET_KEY]: 'theirs' });
  await new Promise((resolve) => { setTimeout(resolve, 300); });
  const before = account.getItem('stabborn-save');
  const there = await visit({ storage: home, site: account, late: true });
  there.play({ [WALLET_KEY]: 'played on' }); there.leave();
  assert.equal(home.getItem(WALLET_KEY), 'played on');
  assert.equal(account.getItem('stabborn-save'), before);
});
