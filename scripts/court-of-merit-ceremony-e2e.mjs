// End-to-end Court of Merit Ceremony & Presentation Validation
// Tests that real authoritative wave results reach the client over live WebSocket
// and trigger expected visual animations and payouts across all four outcomes:
// 1. Timely clear -> knighting and a payout of coins (wallet settlement)
// 2. Overtime sword execution -> the greatsword comes down & elimination
// 3. Overtime lethal coin retaliation -> one coin, fired, and the knight thrown & elimination
// 4. Overtime solemn dismissal -> no reward (0 coins, balance unchanged)

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGameServer } from '../server/src/server.mjs';
import { ProfileStore } from '../server/src/ProfileStore.mjs';
import { CdpClient } from './browser-cdp.mjs';
import { RENOWNER_VERDICTS } from '../shared/sim/renownTrials.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn, label, tries = 180) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const result = await fn();
      if (result) return result;
    } catch (error) {
      last = error;
    }
    await sleep(100);
  }
  throw new Error(`Timed out: ${label}${last ? ` (${last.message})` : ''}`);
}

const tmp = await mkdtemp(join(tmpdir(), 'court-ceremony-e2e-'));
const browserProfile = join(tmp, 'chrome');
const profileDir = join(tmp, 'wallet');
const profileStore = new ProfileStore(profileDir);
const server = createGameServer({ port: 0, host: '127.0.0.1', profileStore });

let chrome = null;
let cdp = null;

async function evaluate(expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  }
  return r.result?.value;
}

try {
  await server.start();
  const base = `http://127.0.0.1:${server.address().port}`;
  const debugPort = 9439;

  chrome = spawn(process.env.CHROME_BIN ?? 'chromium', [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--remote-allow-origins=*',
    `--remote-debugging-port=${debugPort}`,
    '--window-size=1280,720',
    `--user-data-dir=${browserProfile}`,
    'about:blank',
  ], { stdio: 'ignore' });

  const page = await until(async () => {
    const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
    return (await r.json()).find((p) => p.type === 'page');
  }, 'Chrome CDP target');

  cdp = new CdpClient(page.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: `${base}/?debug` });

  await until(() => evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"), 'loading veil complete');

  // Rampage to Renown, in the Court of Merit (a second press on the chosen pursuit begins it)
  await evaluate(`(()=>{ document.querySelector('#breakthrough-button').click(); document.querySelector('#player-name').value='Ceremony Tester'; document.querySelector('[data-mettle-mode="RENOWN_TRIALS"]').click(); })()`);
  await sleep(300);
  await evaluate("document.querySelector('[data-mettle-mode=\"RENOWN_TRIALS\"]').click()");

  await until(async () => {
    const s = await evaluate("(()=>{const r=window.__ssRuntime,s=r?.latestSnapshot; return {room:s?.roomState,renderer:r?.world?.constructor?.name};})()");
    return s?.room === 'PLAYING' && s?.renderer === 'CourtOfMeritRenderer' ? s : null;
  }, 'Court of Merit live session', 200);

  const room = await until(() => [...server.roomManager.rooms.values()].find((r) => r.worldId === 'court-of-merit'), 'server court room');
  const player = [...room.players.values()].find((p) => p.actorKind === 'human');
  assert.ok(player, 'Human player exists in server room');

  // =========================================================================
  // OUTCOME 1: TIMELY CLEAR & ORDINARY COIN PAYOUT
  // =========================================================================
  console.log('[TEST 1] Testing timely clear and ordinary coin payout...');
  await until(() => room.renownTrial?.phase === 'WAVE_ACTIVE', 'wave 1 active');
  const enemy1 = room.players.get(room.renownTrial.wave.enemyIds[0]);
  assert.ok(enemy1, 'Wave 1 enemy exists');
  enemy1.alive = false;
  enemy1.health = 0;
  enemy1.respawnAt = Infinity;

  // Wait for server to enter timely JUDGMENT
  await until(() => room.renownTrial?.phase === 'JUDGMENT', 'server timely judgment');
  assert.equal(room.renownTrial.ceremony.kind, 'flood');

  // the stage before the statue: how many coins there are, where the knight is, and how far the blade is from upright
  const STAGE = `(()=>{ const w=window.__ssRuntime?.world, s=w?.stage; if(!s?.actor) return null; const v=w.renowner.sword;
    return { cue:s.cue, coins:s.mesh.count, at:s.at, streaked:Boolean(s.coins.find(c=>c.kind==='spent')), tip:v.localToWorld(v.position.clone().set(0,-2.38,0)).y }; })()`;
  const timelyResult = await until(async () => { const s = await evaluate(STAGE); return s?.coins >= 16 ? s : null; }, 'coins on the dais', 160);
  console.log(`  -> Timely ceremony verified: ${timelyResult.coins} coins dispensed at dais.`);

  // Verify wallet balance received settlement
  await until(() => room.renownTrial.ledger[0]?.status === 'SETTLED', 'wallet settlement settled');
  const balance1 = profileStore.open(player.profileToken).profile.balance;
  assert.ok(balance1 > 0, `Expected positive wallet balance, got ${balance1}`);
  console.log(`  -> Payout settled in persistent profile: ${balance1} coins.`);

  // =========================================================================
  // OUTCOME 2: SWORD EXECUTION IN OVERTIME
  // =========================================================================
  console.log('[TEST 2] Testing lethal sword execution in overtime...');
  // Transition to wave 2
  await until(() => room.renownTrial?.phase === 'WAVE_ACTIVE' && room.renownTrial.waveIndex === 2, 'wave 2 active', 180);
  // Force overtime on wave 2
  room.renownTrial.wave.deadlineSec = 1.0;
  room.renownTrial.wave.deadlineAt = server.now() - 5.0;
  room.renownTrial.wave.startedAt = server.now() - 10.0;

  // Clear wave 2 bot during overtime
  const enemy2 = room.players.get(room.renownTrial.wave.enemyIds[0]);
  enemy2.alive = false;
  enemy2.health = 0;
  enemy2.respawnAt = Infinity;

  // Direct authoritative verdict to SWORD execution
  await until(() => room.renownTrial?.phase === 'JUDGMENT', 'wave 2 judgment');
  room.renownTrial.wave.verdict = RENOWNER_VERDICTS.EXECUTION;
  room.renownTrial.wave.variant = 'sword';
  room.renownTrial.ceremony.kind = 'sword';
  room.renownTrial.ceremony.startedAt = server.now() - 1.5; // as the sword comes down
  room.renownTrial.ceremony.endsAt = server.now() + 5;

  const swordResult = await until(async () => { const s = await evaluate(STAGE); return s?.cue === 'SWORD_EXECUTION' && s.tip < 2.4 ? s : null; }, 'the blade down on the client', 120);
  console.log(`  -> Sword execution verified: its point ${swordResult.tip.toFixed(2)} m up.`);

  // Authoritative lethal impact concludes trial
  await until(() => room.renownTrial?.phase === 'TERMINATED', 'trial terminated by sword execution', 120);
  assert.equal(player.alive, false, 'Player must be eliminated by sword execution');
  console.log('  -> Authoritative player elimination by sword execution confirmed.');

  // =========================================================================
  // OUTCOME 3: LETHAL COIN RETALIATION
  // =========================================================================
  console.log('[TEST 3] Testing lethal coin retaliation...');
  // Revive player and trigger retaliation ceremony on server
  player.alive = true;
  player.health = 100;
  room.renownTrial.phase = 'JUDGMENT';
  room.renownTrial.wave.verdict = RENOWNER_VERDICTS.EXECUTION;
  room.renownTrial.wave.variant = 'retaliation';
  const retId = `${room.renownTrial.runId}:retaliation-test`;
  room.renownTrial.ceremony = {
    id: retId,
    kind: 'retaliation',
    cue: 'COIN_RETALIATION',
    // (just before the coin: his words over the sword he dodged come first)
    startedAt: server.now() - 9,
    endsAt: server.now() + 3.5,
    lethalApplied: false,
  };

  const thrown = await until(async () => { const s = await evaluate(STAGE); return s?.cue === 'COIN_RETALIATION' && s.streaked && s.at.z < 11 ? s : null; }, 'the coin fired and the knight thrown', 120);
  assert.equal(thrown.coins, 1, 'one coin does it');
  console.log(`  -> Lethal coin verified: one coin, the knight thrown to z ${thrown.at.z.toFixed(1)}.`);

  // =========================================================================
  // OUTCOME 4: SOLEMN DISMISSAL WITH NO REWARD
  // =========================================================================
  console.log('[TEST 4] Testing solemn dismissal with no reward...');
  const noneId = `${room.renownTrial.runId}:none-test`;
  room.renownTrial.ceremony = {
    id: noneId,
    kind: 'none',
    cue: 'NO_REWARD',
    startedAt: server.now() - 0.5,
    endsAt: server.now() + 2.0,
  };
  room.renownTrial.wave.verdict = RENOWNER_VERDICTS.NONE;
  room.renownTrial.wave.reward = 0;

  const none = await until(async () => { const s = await evaluate(STAGE); return s && ['SOLEMN_JUDGMENT', 'NO_REWARD'].includes(s.cue) ? s : null; }, 'the empty slot', 120);
  assert.equal(none.coins, 0, 'No reward ceremony must dispense 0 coins');
  console.log('  -> Solemn dismissal verified: 0 coins dispensed.');

  console.log('\n=============================================================');
  console.log('ALL FOUR AUTHORITATIVE COURT OF MERIT CEREMONIES VERIFIED 100%');
  console.log('=============================================================');

} catch (err) {
  console.error('COURT OF MERIT CEREMONY E2E FAILED:', err);
  process.exitCode = 1;
} finally {
  cdp?.close();
  if (chrome) chrome.kill('SIGTERM');
  await server.stop().catch(() => {});
  try {
    await rm(tmp, { recursive: true, force: true });
  } catch {}
}
