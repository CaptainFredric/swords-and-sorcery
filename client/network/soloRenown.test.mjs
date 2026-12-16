// A bot duel won in this browser, reported to a real server, paid in Renown, and the report forgotten once paid.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GameLink } from './GameLink.mjs';
import { GameSocket } from './GameSocket.mjs';
import { LocalHost } from './LocalHost.mjs';
import { createGameServer } from '../../server/src/server.mjs';
import { ProfileStore } from '../../server/src/ProfileStore.mjs';
import { rewardText } from '../menu/renownView.mjs';

function shelf() {
  const held = new Map();
  return { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, String(v)), removeItem: (k) => held.delete(k) };
}

test('a duel won in the browser earns its Renown from the server, once', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renown-solo-e2e-'));
  const server = createGameServer({ port: 0, host: '127.0.0.1', profileStore: new ProfileStore(dir) });
  await server.start();
  const origin = globalThis.location;
  globalThis.location = { protocol: 'http:', host: `127.0.0.1:${server.address().port}` };
  const storage = shelf();
  let now = 100;
  const local = new LocalHost({ now: () => now, every: () => 1, cancel() {}, later: (fn) => fn(), storage });
  const link = new GameLink({ remote: new GameSocket({ storage }), local });
  t.after(async () => { link.disconnect?.(); await server.stop(); globalThis.location = origin; fs.rmSync(dir, { recursive: true, force: true }); });

  const paid = new Promise((resolve) => link.on('profile', (message) => { if (message.soloReceipt) resolve(message); }));
  link.startSolo('BOT_DUEL', 'Ada', 'sky-ring', 'knight');
  const run = (seconds) => { for (let i = 0; i < seconds * 30; i += 1) { now += 1 / 30; local.tick(); } };
  local.arenaReady(true);
  run(8);
  assert.equal(local.room.state, 'PLAYING');
  now += 40; run(0.1);
  const me = local.player, rival = [...local.room.players.values()].find((p) => p.actorKind === 'bot');
  me.kills = local.room.scoreToWin - 1;
  local.room.recordKill(me.id, rival.id, now);
  run(0.1);
  assert.equal(local.room.state, 'FINISHED');
  const [report] = local.soloReports;

  const { profile, soloReceipt } = await paid;
  assert.equal(soloReceipt, report.id);
  assert.equal(profile.balance, 30);
  assert.equal(profile.lastReward.matchId, `solo:${report.id}`);
  assert.deepEqual(local.soloReports, [], 'the paid report no longer waits');
  assert.match(rewardText(profile, local.latestSnapshot, true, local.playerId), /\+30 RENOWN · 20 completion \+ 10 victory · Balance 30$/);
});
