import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLO_RECORD_KEY, SOLO_REPORTS_KEY, countsForSolo, readSoloReports, soloDuelReport, mergedChallenges, readSoloRecord, rivalRecordText, settleSoloDuel, soloResultText } from './soloRecord.mjs';
import { LocalHost } from '../network/LocalHost.mjs';
import { GameLink } from '../network/GameLink.mjs';
import { recordChallengeFact } from '../../shared/sim/challenges.mjs';
import { rewardText } from '../menu/renownView.mjs';
import { challengeRewardView } from '../menu/ChallengesController.mjs';

function shelf() {
  const held = new Map();
  return { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, String(v)), held };
}
function duel({ storage = shelf(), skill = 'knight' } = {}) {
  let now = 100;
  const host = new LocalHost({ now: () => now, every: () => 1, cancel() {}, later: (fn) => fn(), storage });
  host.startSolo('BOT_DUEL', 'Ada', 'sky-ring', skill);
  const run = (seconds) => { for (let i = 0; i < seconds * 30; i += 1) { now += 1 / 30; host.tick(); } };
  const rival = () => [...host.room.players.values()].find((p) => p.actorKind === 'bot');
  host.arenaReady(true);
  run(8);
  assert.equal(host.room.state, 'PLAYING');
  return { host, run, rival, storage, at: () => now, wait: (s) => { now += s; } };
}

test('a duel won against a bot is remembered, and said so when it ends', () => {
  const match = duel();
  const heard = [];
  match.host.on('soloRecord', (m) => heard.push(m));
  match.host.player.kills = match.host.room.scoreToWin - 1;
  match.host.room.recordKill(match.host.player.id, match.rival().id, match.at());
  match.run(0.1);
  assert.equal(match.host.room.state, 'FINISHED');
  assert.equal(heard.length, 1, 'entered once, however long the end screen stands');
  match.run(1);
  assert.equal(heard.length, 1);
  assert.deepEqual(readSoloRecord(match.storage.getItem(SOLO_RECORD_KEY)).duels.knight, { fought: 1, won: 1, streak: 1, best: 1 });
  const snapshot = match.host.latestSnapshot;
  assert.equal(rewardText(null, snapshot, true, match.host.playerId), 'First victory over the Knight. Your record: 1 won, 0 lost. Its Renown is paid the next time you are online.');
});

test('a feat is judged by the rules the server judges by, kept once, and pays no Renown', () => {
  const match = duel();
  const me = match.host.player.id, foe = match.rival().id;
  recordChallengeFact(match.host.room, { type: 'parry', defenderId: me, attackerId: foe, at: match.at() });
  recordChallengeFact(match.host.room, { type: 'death', killerId: me, victimId: foe, source: 'sword', at: match.at() + 1 });
  match.host.player.kills = match.host.room.scoreToWin - 1;
  match.host.room.recordKill(me, foe, match.at());
  match.run(0.1);
  const snapshot = match.host.latestSnapshot;
  assert.deepEqual(snapshot.soloResult.feats, ['turnabout']);
  const view = challengeRewardView(null, snapshot, true);
  assert.match(view.text, /TURNABOUT · RENOWN WHEN NEXT ONLINE/);
  assert.equal(view.amount, 0);
  assert.equal(match.host.profile?.balance ?? 0, 0);
  // done again, it is not news
  const again = settleSoloDuel(match.host.soloRecord, { matchId: 'x', skill: 'knight', won: false, progress: { turnabout: 1 } });
  assert.deepEqual(again.result.feats, []);
});

test('practice, the tutorial, forfeits, idling and inspected matches are not entered', () => {
  const player = { actorKind: 'human', kills: 1, deaths: 0, parries: 0 };
  const room = { mode: 'BOT_DUEL', state: 'FINISHED', finishReason: 'score', matchStartedAt: 3 };
  assert.equal(countsForSolo(room, player), true);
  assert.equal(countsForSolo({ ...room, mode: 'PRACTICE' }, player), false);
  assert.equal(countsForSolo({ ...room, localTutorial: true }, player), false);
  assert.equal(countsForSolo({ ...room, finishReason: 'forfeit' }, player), false);
  assert.equal(countsForSolo(room, { ...player, kills: 0 }), false);
  assert.equal(countsForSolo(room, player, { tampered: true }), false);
});

test('a spoiled record is read for what is sound in it', () => {
  assert.deepEqual(readSoloRecord('{nonsense'), { version: 1, duels: {}, feats: {}, progress: {} });
  const read = readSoloRecord({ duels: { knight: { fought: 2, won: 9, best: 40, streak: 40 }, king: { fought: 1 } }, feats: { turnabout: 5, invented: 5 }, progress: { three_part_argument: 99 } });
  assert.deepEqual(read.duels, { knight: { fought: 2, won: 2, streak: 2, best: 2 } });
  assert.deepEqual(read.feats, { turnabout: 5 });
  assert.deepEqual(read.progress, { three_part_argument: 3 });
});

test('the Ledger tells what was done in solo from what the server has paid for', () => {
  const merged = mergedChallenges({ completed: { turnabout: 1 }, progress: {} }, { feats: { turnabout: 2, not_yet: 2 }, progress: { three_part_argument: 2 } });
  assert.deepEqual([...merged.soloOnly], ['not_yet']);
  assert.equal(merged.completed.turnabout, 1);
  assert.equal(merged.progress.three_part_argument, 2);
});

test('the verdict names the best thing about the duel', () => {
  const base = { skill: 'champion', fought: 5, won: 3, streak: 3, best: 3, parries: 0 };
  assert.match(soloResultText({ ...base, won: 3, newBest: true }), /^3 in a row against the Champion: your longest run\. Your record: 3 won, 2 lost\.$/);
  assert.match(soloResultText({ ...base, untouched: true }), /^You did not fall once to the Champion\./);
  assert.match(soloResultText({ ...base, won: 0, streak: 0, parries: 1 }), /^1 parry against the Champion\. Your record: 0 won, 5 lost\.$/);
  assert.equal(rivalRecordText({ duels: {} }, 'squire'), 'Not yet fought.');
});

test('a match against bots stops dead when paused, and goes on from the same moment', () => {
  const match = duel();
  const { host } = match;
  const left = () => host.latestSnapshot.serverTime;
  assert.equal(host.pausable, true);
  assert.equal(host.setPaused(true), true);
  const tick = host.room.tickNumber, clock = host.now(), at = left();
  const where = [...host.room.players.values()].map((p) => ({ ...p.position }));
  match.run(20);
  assert.equal(host.room.tickNumber, tick);
  assert.equal(host.now(), clock);
  assert.equal(left(), at);
  assert.deepEqual([...host.room.players.values()].map((p) => ({ ...p.position })), where);
  host.setPaused(false);
  match.run(1);
  assert.ok(host.now() - clock < 1.1, 'none of the twenty seconds were spent');
  assert.ok(host.room.tickNumber > tick);
});

test('only a match in this browser can be stopped', () => {
  const remote = { on() {}, roomCode: 'ABCDE', serverNow: () => 0 };
  const local = new LocalHost({ now: () => 0, every: () => 1, cancel() {}, later: (fn) => fn(), storage: shelf() });
  const link = new GameLink({ remote, local });
  assert.equal(link.canPause, false);
  assert.equal(link.setSoloPaused(true), false);
  assert.equal(link.soloPaused, false);
});

test('a counted duel waits in this browser to be reported; the server\'s answer is what the end screen shows', () => {
  const match = duel();
  match.wait(40);
  match.run(0.1);
  match.host.player.kills = match.host.room.scoreToWin - 1;
  match.host.room.recordKill(match.host.player.id, match.rival().id, match.at());
  match.run(0.1);
  const [report, ...rest] = match.host.soloReports;
  assert.equal(rest.length, 0);
  assert.match(report.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(report.won, true);
  assert.ok(report.durationSec >= 30, `${report.durationSec}`);
  assert.deepEqual(readSoloReports(match.storage.getItem(SOLO_REPORTS_KEY)), [report], 'kept across a reload');
  const snapshot = match.host.latestSnapshot;
  assert.equal(snapshot.soloResult.reportId, report.id);
  const profile = { balance: 30, lastReward: { matchId: `solo:${report.id}`, amount: 30, reason: 'earned', completion: 20, victory: 10, challengeAmount: 0, challenges: [] } };
  assert.equal(rewardText(profile, snapshot, true, match.host.playerId),
    'First victory over the Knight. Your record: 1 won, 0 lost. +30 RENOWN · 20 completion + 10 victory · Balance 30');
  match.host.settleSoloReport(report.id);
  assert.deepEqual(match.host.soloReports, []);
  assert.deepEqual(readSoloReports(match.storage.getItem(SOLO_REPORTS_KEY)), []);
});

test('the link sends every waiting report when it connects, with the record\'s feats, and forgets it once answered', async () => {
  const sent = [];
  const handlers = new Map();
  const remote = { on: (type, fn) => { handlers.set(type, fn); return () => {}; }, roomCode: null, serverNow: () => 0,
    connect: async () => {}, send: (m) => sent.push(m), loadout() {}, close() {} };
  const local = new LocalHost({ now: () => 0, every: () => 1, cancel() {}, later: (fn) => fn(), storage: shelf() });
  const report = soloDuelReport({ durationSec: 60, won: false, kills: 2, deaths: 5, parries: 1, skill: 'squire' });
  local.soloReports = [report];
  local.soloRecord = { ...local.soloRecord, progress: { turnabout: 1 } };
  const link = new GameLink({ remote, local });
  assert.equal(await link.ensureConnected(), true);
  assert.deepEqual(sent, [{ type: 'soloDuelReport', report: { ...report, progress: { turnabout: 1 } } }]);
  handlers.get('*')({ type: 'soloDuelRefused', payload: { id: report.id, retry: true } });
  assert.equal(local.soloReports.length, 1, 'a storage fault is tried again');
  handlers.get('*')({ type: 'profile', payload: { profile: { balance: 20, owned: ['crimson'], equipped: 'crimson' }, soloReceipt: report.id } });
  assert.deepEqual(local.soloReports, []);
});
