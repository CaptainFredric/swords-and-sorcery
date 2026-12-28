// End-to-end Chrome acceptance: actual Castleward HTML/WebGL client, live
// websocket-backed Solo trial, real sword commands and persistent profile.
// The second wave's deadline is shortened by the TEST SERVER solely to
// exercise overtime without waiting for its provisional full playtest target.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGameServer } from '../server/src/server.mjs';
import { ProfileStore } from '../server/src/ProfileStore.mjs';
import { overtimeVerdictWeights, serializeRenownTrial } from '../shared/sim/renownTrials.mjs';
import { CdpClient } from './browser-cdp.mjs';

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label, tries=160) {
  let last;
  for (let i=0; i<tries; i++) {
    try { const result=await fn(); if(result)return result; }
    catch (error) { last=error; }
    await sleep(140);
  }
  throw new Error('Timed out: '+label+(last?' ('+last.message+')':''));
}
// What a ceremony shows is up for a few seconds, and on a slow machine one look at the page can take that long. So the
// page itself watches, frame by frame, and remembers having seen it: `seen` is still only ever true of what was there.
const watchFor = (name, condition) => evaluate(`(() => {
  const seen = window.__seen ??= {}; seen[${JSON.stringify(name)}] = false;
  const look = () => { try { if (${condition}) { seen[${JSON.stringify(name)}] = true; return; } } catch {} requestAnimationFrame(look); };
  look(); return true;
})()`);
const seen = (name) => until(() => evaluate(`window.__seen[${JSON.stringify(name)}]`), name, 400);
const alternate = process.argv.includes('--castleward');
const touch = process.argv.includes('--touch');
const verdict = process.env.RENOWNER_VERDICT;
assert.ok(!verdict || ['sword','retaliation'].includes(verdict));
const out = 'output/playwright/renown-trials' + (alternate ? '/castleward' : '/court') + (verdict ? '-' + verdict : '');
const tmp=await mkdtemp(join(tmpdir(),'castleward-renown-trials-'));
const browserProfile=join(tmp,'chrome');
const profileDir=join(tmp,'wallet');
await mkdir(out,{recursive:true});
const profileStore=new ProfileStore(profileDir);
const server=createGameServer({port:0,host:'127.0.0.1',profileStore});
let chrome,cdp;
const serverCues=[];
async function evaluate(expression) {
  const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
  return r.result?.value;
}
const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+')?.click(),true');
async function shot(name){
  const r=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(out,name+'.png'),Buffer.from(r.data,'base64'));
}
// The server starts each wave on its own clock, whether or not a slow (software-rendered) page has drawn the one
// before it. Hold the wave's rivals still from the moment it starts, alongside whatever the script is waiting on in
// the page: an idle knight left to them while the page catches up is killed, and the trial ends early.
function holdWave(index, label, tries) {
  const held = until(() => {
    const r = [...server.roomManager.rooms.values()].find(r => r.mode === 'RENOWN_TRIALS');
    if (r?.renownTrial?.waveIndex !== index || r.renownTrial.phase !== 'WAVE_ACTIVE') return null;
    r.inspectionFrozenActors = new Set(r.renownTrial.wave.enemyIds);
    return r;
  }, label, tries);
  held.catch(() => {}); // (awaited by the caller; a page failure first is reported as itself)
  return held;
}
// A ceremony is over in three or four seconds of the server's clock (its coins fall for a second or two), and a page slow
// enough draws no frame in it. Hold it `at` seconds in until it is let go: the page still has to draw it all itself.
function holdCeremony(trial, at) {
  const timer = setInterval(() => {
    const c = trial.ceremony, late = c ? server.now() - c.startedAt - at : 0;
    if (late > 0) { c.startedAt += late; c.endsAt += late; }
  }, 20);
  return () => clearInterval(timer);
}
async function swordDefeat(room, player, bot) {
  // Set up reproducible standing contact without replacing combat resolution:
  // the live browser's sword command must actually kill the server's bot.
  room.inspectionFrozenActors = new Set([bot.id]);
  bot.health = 1;
  bot.guardStamina = 0;
  bot.guarding = false;
  bot.spawnProtectionUntil = -Infinity;
  player.alive = true;
  player.health = 100;
  player.spawnProtectionUntil = -Infinity;
  player.staggerUntil = -Infinity;
  player.recoverUntil = -Infinity;
  if (player.position.y < -1) {
    player.position = { x: 0, y: 0, z: -5 };
    player.velocity = { x: 0, y: 0, z: 0 };
  }

  function syncBotGeometry() {
    const yaw = player.yaw;
    bot.position = {
      x: player.position.x - Math.sin(yaw) * 1.45,
      y: player.position.y,
      z: player.position.z - Math.cos(yaw) * 1.45,
    };
    bot.velocity = { x: 0, y: 0, z: 0 };
    const nowSec = room.timeSec ?? server.now();
    bot.history = [
      { at: nowSec - 1, position: { ...bot.position }, yaw: bot.yaw, pitch: 0, crouched: false },
      { at: nowSec + 1, position: { ...bot.position }, yaw: bot.yaw, pitch: 0, crouched: false },
    ];
  }

  for (let attempt = 0; attempt < 8 && bot.alive; attempt++) {
    syncBotGeometry();
    player.attackRestartAt = -Infinity;
    player.staggerUntil = -Infinity;
    player.recoverUntil = -Infinity;

    // Dispatch real player attack from browser
    await evaluate('window.__ssLink.attack(true), true');

    // Synchronize with authoritative combat tick and sword-contact interval
    const startSec = room.timeSec ?? server.now();
    for (let t = 0; t < 50 && bot.alive; t++) {
      syncBotGeometry();
      if (!bot.alive || bot.health <= 0) break;
      const nowSec = room.timeSec ?? server.now();
      if ((player.attackNextStrike > 0 || !player.attackActive) && nowSec > startSec + 0.45 && player.attackSweep === null) {
        break;
      }
      await sleep(40);
    }

    // Cleanly release real player attack from browser
    await evaluate('window.__ssLink.attack(false), true');
    for (let t = 0; t < 30 && player.attackButton; t++) await sleep(30);
    if (bot.alive && player.attackActive) {
      for (let t = 0; t < 30 && player.attackActive; t++) await sleep(30);
    }
  }

  assert.equal(bot.alive, false, 'Real sword input must defeat the actual server Spellblade');
  assert.ok(player.kills > 0, 'Real combat must credit a kill');
  room.inspectionFrozenActors.clear();
}
try {
  await server.start();
  const base='http://127.0.0.1:'+server.address().port;
  const debugPort=9427;
  chrome=spawn(process.env.CHROME_BIN??'chromium',[
    '--headless=new','--no-sandbox','--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader','--remote-allow-origins=*',
    '--remote-debugging-port='+debugPort,'--window-size=1450,900',
    '--user-data-dir='+browserProfile,'about:blank'],{stdio:'ignore'});
  const page=await until(async()=>{
    const r=await fetch('http://127.0.0.1:'+debugPort+'/json/list');
    return (await r.json()).find(page=>page.type==='page');
  },'Chrome CDP',430);
  cdp=new CdpClient(page.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  if (touch) {
    await cdp.send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  }
  await cdp.send('Page.navigate',{url:base+'/?debug'});
  await until(()=>evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"),
    'full Three.js main menu',190);
  await click('#breakthrough-button');
  await evaluate("document.querySelector('#player-name').value='Trial Knight',true");
  await click('[data-mettle-mode="RENOWN_TRIALS"]');
  assert.equal(await evaluate("document.querySelector('[data-mettle-mode=RENOWN_TRIALS]').classList.contains('selected')"),true);
  assert.equal(await evaluate("document.querySelector('#mettle-renown-arena [aria-checked=true]').dataset.renownArena"), 'court-of-merit');
  if (alternate) await click('#mettle-renown-arena [data-renown-arena="castleward"]');
  await shot('00-launch');
  await click('[data-mettle-mode="RENOWN_TRIALS"]'); // second activation launches actual selected pursuit
  // (from the launch: the server can start the wave before a slow page has even joined its room; the wait spans the
  // join's 240 tries and the wave's own 160)
  const firstWave=holdWave(1,'live first wave',400);
  await until(()=>evaluate("window.__ssLink?.hosting==='remote' && window.__ssLink?.roomCode"),
    'server-authored trial join',240);
  await until(() => evaluate("!document.querySelector('#arena-gate').classList.contains('hidden') && document.querySelector('#arena-gate-sub').textContent==='VS. JUDGMENT'"), 'Judgment introduction');
  await shot('00b-introduction');
  const room=await firstWave;
  assert.equal(room.renownTrial.wave.count,1);
  assert.equal(room.players.size,2);
  const battlefield = alternate ? 'castleward' : 'court-of-merit';
  await until(() => evaluate(`window.__ssSnapshot?.worldId === '${battlefield}'`), 'requested combat world');
  const player=[...room.players.values()].find(p=>p.actorKind==='human');
  assert.equal(player.profileToken?.length,64,'trial must have a connected persistent guest identity');
  assert.equal(room.renownTrial.phase,'WAVE_ACTIVE','the knight is still in the first wave');
  await until(()=>evaluate("document.querySelector('#renown-trial-hud')?.hidden===false"),'trial HUD visible in Three.js arena');
  await until(() => evaluate("document.querySelector('#renown-trial-hud').dataset.cue==='COMBAT'"), 'combat ribbon');
  const combat = await evaluate(`(() => {
    const el=document.querySelector('#renown-trial-hud');
    const r=el.getBoundingClientRect();
    return { width:r.width, height:r.height, top:r.top, text:el.innerText };
  })()`);
  assert.ok(combat.width < 420 && combat.height < 54 && combat.top < 145, JSON.stringify(combat));
  assert.doesNotMatch(combat.text, /RENOWN|REHEARSAL|REWARD/);
  if (touch) {
    assert.equal(await evaluate("document.body.classList.contains('touch-ui')"), true);
    await until(() => evaluate("document.querySelector('#arena-gate').classList.contains('hidden')"), 'arena opened');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:422,y:195}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await until(() => evaluate("document.querySelector('.touch-controls')?.classList.contains('active')"), 'real touch focus');
  }
  await shot('01-live-wave');
  const enemy=room.players.get(room.renownTrial.wave.enemyIds[0]);
  await watchFor('Court podium, sword and animated reward coins', `(() => {
    const r=window.__ssRuntime;
    const court=${alternate} ? r.trialCutawayWorld : r.world;
    return r.trialJudgmentCamera && court?.renowner?.model?.visible && court.renowner.sword?.visible
      && court.stage?.actor && court.stage.mesh.count > 0;
  })()`);
  await swordDefeat(room,player,enemy);
  await until(()=>room.renownTrial?.phase==='JUDGMENT','authoritative timely victory');
  const letCoinsFall=holdCeremony(room.renownTrial,3.9);
  // (it follows the ceremony: as long again as that may be held)
  const secondWave=holdWave(2,'second wave after nonfatal ceremony',550);
  await until(()=>room.renownTrial.ledger[0]?.status==='SETTLED','durable server wallet award');
  const balanceAfterWave1=profileStore.open(player.profileToken).profile.balance;
  assert.ok(balanceAfterWave1>0);
  assert.equal(room.renownTrial.ledger[0].reward,balanceAfterWave1);
  try { await seen('Court podium, sword and animated reward coins'); } finally { letCoinsFall(); }
  await shot('02-timely-ceremony');
  await secondWave;
  room.renownTrial.maxWaves=2;
  const second=room.renownTrial.wave;
  // Force the server's test deadline into the past. The production director
  // still runs at 30Hz and the client's combat remains real and controllable.
  second.startedAt=server.now()-second.deadlineSec-5;
  second.deadlineAt=server.now()-5;
  await until(()=>room.renownTrial.phase==='WAVE_OVERTIME','live overtime without forced defeat');
  assert.equal(room.state,'PLAYING');
  assert.ok(room.renownTrial.wave.overtimeSec>0);
  const overtimeHUD = await until(async () => {
    const text = await evaluate("document.querySelector('#renown-trial-hud')?.textContent");
    return /OVERTIME/.test(text) ? text : null;
  }, 'client HUD displays OVERTIME');
  assert.match(overtimeHUD,/OVERTIME/);
  await shot('03-overtime-combat');
  if (touch) await shot('04-mobile-overtime-hud');
  const secondEnemy=room.players.get(second.enemyIds[0]);
  const tick=room.tick;
  if(verdict){
    await evaluate(`(()=>{
      window.__renownerCues=[];
      window.__ssLink.on('snapshot',snapshot=>{
        const stage=snapshot.renownTrial?.ceremony?.cue;
        if(snapshot.renownTrial?.waveIndex===2 && stage && !window.__renownerCues.includes(stage))
          window.__renownerCues.push(stage);
      });
    })()`);
    room.tick=function(now){
      // Pin the draw only during the test room's second-wave tick. Use the
      // same simulation clock as the director and restore normal randomness
      // before the next room or asynchronous operation can run.
      const random=Math.random;
      if(second.endedAt===null) {
        const overtime=Math.max(0,now-second.startedAt-second.deadlineSec);
        Math.random=()=>overtimeVerdictWeights(overtime).execution*(verdict==='sword' ? 0.05 : 0.75);
      }
      let result;
      try { result=tick.call(this,now); }
      finally { Math.random=random; }
      const ceremony=serializeRenownTrial(this,now)?.ceremony;
      if(ceremony?.cue && !serverCues.some(entry=>entry.cue===ceremony.cue))
        serverCues.push({cue:ceremony.cue,at:now,alive:player.alive});
      return result;
    };
  }
  await watchFor('late ceremony on screen', "document.querySelector('#renown-trial-hud').classList.contains('ceremony')");
  const letItEnd=holdCeremony(room.renownTrial,1);
  await swordDefeat(room,player,secondEnemy);
  await until(()=>room.renownTrial?.phase==='JUDGMENT','single late verdict after last kill');
  if(verdict) assert.equal(room.renownTrial.wave.variant,verdict);
  // (one coin is a little Renown; anything else late is none; neither touches what was settled before)
  const late=room.renownTrial.wave.reward;
  assert.equal(late>0,room.renownTrial.wave.verdict==='COIN');
  if(late)await until(()=>room.renownTrial.ledger[1].status==='SETTLED','the one coin settled');
  else assert.equal(room.renownTrial.ledger[1].status,'NOT_AWARDED');
  assert.equal(profileStore.open(player.profileToken).profile.balance,balanceAfterWave1+late,
    'late judgment must not erase a previously settled reward');
  const ceremonyId=room.renownTrial.ceremony.id;
  assert.equal(room.events.filter(e=>e.type==='renownTrialCeremonyStarted'&&e.ceremonyId===ceremonyId).length<=1,true);
  try { await seen('late ceremony on screen'); } finally { letItEnd(); }
  await shot('05-late-ceremony');
  if(verdict){
    const cue=verdict==='sword' ? 'SWORD_EXECUTION' : 'COIN_RETALIATION';
    const mustSee=verdict==='sword' ? [cue] : ['SWORD_EVADED',cue];
    for(const target of mustSee){
      await until(()=>evaluate("window.__renownerCues.includes("+JSON.stringify(target)+")"),target+' reached browser');
      if(await evaluate("window.__ssSnapshot?.renownTrial?.ceremony?.cue==="+JSON.stringify(target)))
        await shot(target.toLowerCase());
    }
    assert.equal(player.alive,false);
  }
  await until(() => evaluate("document.querySelector('#final-scoreboard').textContent.includes('SETTLED TO PROFILE')"), 'rewarded results');
  room.tick=tick;
  await shot('06-results');
  await writeFile(join(out,'results.json'),JSON.stringify({
    verdict:room.renownTrial.wave.verdict,variant:room.renownTrial.wave.variant,ceremonyId,
    firstWaveRealSwordKill:true,secondWaveRealSwordKill:true,
    overtimeContinued:true,walletBalance:balanceAfterWave1,
    earlierAwardPreserved:true,headlessChrome:true,serverCues,
    browserCues:await evaluate('window.__renownerCues??[]')
  },null,2));
  console.log('PASS: actual Three.js Chrome + websocket Solo, real sword defeats, two wave transitions, durable award and continuing overtime');
}catch(error){
  console.error('RENOWN TRIALS BROWSER ACCEPTANCE FAILED:',error);
  if(verdict) console.error('CUES',JSON.stringify({serverCues,browser:await evaluate('window.__renownerCues??[]').catch(()=>[])}));
  process.exitCode=1;
}finally{
  cdp?.close();
  chrome?.kill('SIGTERM');
  await server.stop().catch(()=>{});
  await rm(tmp,{recursive:true,force:true,maxRetries:12,retryDelay:250}).catch(()=>{});
}
