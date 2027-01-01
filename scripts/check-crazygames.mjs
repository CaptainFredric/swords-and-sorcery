// Plays the CrazyGames build in a real Chrome, as its reviewers would meet it: what loads before the first fight, whether
// the site's SDK hears of it, every battle PLAY can lead to, and text too small to read in their smallest frame.
//   node scripts/check-crazygames.mjs first | tutorial | renown | menus | siege-blades | breakthrough | high-grounds | edge-of-victory | restless-day
// (after scripts/export-crazygames.mjs; CHROME_BIN names the browser. One part at a time, so they can run side by side.)
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';
import { CdpClient } from './browser-cdp.mjs';
import { launchAcceptanceChrome } from './acceptance-chrome.mjs';

const part = process.argv[2] ?? 'first';
const BATTLES = ['bot-duel', 'siege-blades', 'breakthrough', 'high-grounds', 'edge-of-victory', 'restless-day'];
assert(['first', 'tutorial', 'renown', 'menus', ...BATTLES.slice(1)].includes(part), `no such part: ${part}`);
const root = path.resolve('dist/crazygames/site');
const shots = path.resolve('dist/crazygames/pictures');
await fs.rm(shots, { recursive: true, force: true });
await fs.mkdir(shots, { recursive: true });
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'crazygames-'));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
// (text is gzipped, as any CDN does; the packed models are served as they are)
const server = http.createServer(async (req, res) => {
  try {
    const file = path.resolve(root, decodeURIComponent(new URL(req.url, 'http://x').pathname.replace(/^\/nested\/game\//, '')) || 'index.html');
    if (!req.url.startsWith('/nested/game/') || !file.startsWith(root + path.sep)) { res.writeHead(404).end(); return; }
    const type = mime[path.extname(file)] ?? 'application/octet-stream';
    const bytes = await fs.readFile(file);
    const zipped = /^text|json|svg/.test(type);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', ...(zipped ? { 'Content-Encoding': 'gzip' } : {}) }).end(zipped ? gzipSync(bytes) : bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/nested/game/index.html`;
const chrome = launchAcceptanceChrome(process.env.CHROME_BIN || 'google-chrome', path.join(temp, 'profile'), path.join(temp, 'chrome.log'), { width: 1216, height: 684 });
const cdp = new CdpClient((await chrome.target()).webSocketDebuggerUrl);
await cdp.connect();
const errors = [], failed = [], hosts = new Set(), result = {};
let loads = [];
cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: e }) => errors.push(e.exception?.description?.slice(0, 400) ?? e.text));
cdp.on('Runtime.consoleAPICalled', ({ type, args }) => { if (type === 'error') errors.push(args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); });
const urls = new Map();
cdp.on('Network.requestWillBeSent', ({ requestId, request }) => { urls.set(requestId, request.url); if (/^(https?|wss?):/.test(request.url)) hosts.add(new URL(request.url).host); });
cdp.on('Network.webSocketCreated', ({ url }) => hosts.add(`socket ${url}`));
cdp.on('Network.responseReceived', ({ response }) => { if (response.status >= 400) failed.push(`${response.status} ${response.url}`); });
cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => loads.push({ url: urls.get(requestId) ?? '', bytes: encodedDataLength }));
for (const domain of ['Page', 'Runtime', 'Network']) await cdp.send(`${domain}.enable`);
const evaluate = async (expression) => {
  const answer = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text);
  return answer.result?.value;
};
async function until(expression, label, timeout = 60_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await evaluate(`Boolean(${expression})`).catch(() => false)) return;
    await sleep(120);
  }
  await picture('stuck');
  throw new Error(`Timed out: ${label}; ${JSON.stringify(await evaluate('StabbornPortal.log').catch(() => null))}; ${errors.slice(0, 5).join(' | ')}`);
}
const visible = (selector) => `(()=>{const e=document.querySelector('${selector}');return e&&!e.hidden&&!e.classList.contains('hidden')&&e.getBoundingClientRect().height>0})()`;
async function picture(name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 60 });
  await fs.writeFile(path.join(shots, `${name}.jpg`), Buffer.from(data, 'base64'));
}
async function press(selector) {
  // (on slow graphics a panel can still be sliding: press once the button stands still and nothing covers it)
  await until(`(()=>{const e=document.querySelector('${selector}');if(!e)return false;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect(),at=[r.x,r.y,r.width,r.height].map(Math.round).join(),still=globalThis.__pressAt===at;globalThis.__pressAt=at;return still&&r.height>0&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`, `${selector} standing still`, 20_000);
  const point = await evaluate(`(()=>{const e=document.querySelector('${selector}');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
}
const total = (list = loads) => +(list.reduce((sum, load) => sum + load.bytes, 0) / 1e6).toFixed(1);
const size = (width, height) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
// letters under 11 px anywhere on what shows now (CrazyGames' floor, at 800 x 450)
const small = () => evaluate(`(()=>{const out={};const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){const text=walk.currentNode.nodeValue.trim(),e=walk.currentNode.parentElement;if(!text||!e?.checkVisibility?.({opacityProperty:true,visibilityProperty:true}))continue;
  const r=e.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)continue;
  const px=parseFloat(getComputedStyle(e).fontSize);if(px<10.95){const k=e.id?'#'+e.id:(e.closest('[id]')?.id??'')+' '+e.tagName.toLowerCase()+'.'+e.className;out[k]??=[Math.round(px*10)/10,text.slice(0,30)];}}
  return out})()`);

try {
  await size(1216, 684);
  if (part === 'first') {
    // --- a first visit on a middling home connection (20 Mb/s), from nothing to the first swing
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 2.5e6, uploadThroughput: 1e6 });
    await cdp.send('Page.navigate', { url: base });
    await until("window.StabbornPortal?.log.some(e=>e.event==='loaded')", 'the loading screen lifting', 200_000);
    const atMenu = total();
    await until(`StabbornPortal.log.some(e=>e.event==='open:duel') && ${visible('#lobby')}`, 'the first duel waiting');
    await sleep(1500);
    await picture('1-first-screen');
    assert(await evaluate(visible('#first-keys')), 'the controls are not shown');
    assert(await evaluate(`(()=>{const a=document.querySelector('#first-keys').getBoundingClientRect(),b=document.querySelector('#copy-link').getBoundingClientRect();return a.left>b.right||a.right<b.left||a.top>b.bottom||a.bottom<b.top})()`), 'the controls cover the start button');
    const clicked = await evaluate('performance.now()');
    await press('#copy-link');
    await until('StabbornPortal.playing', 'the first duel starting');
    const before = loads.slice();
    result.firstVisit = { ...await evaluate('({log:StabbornPortal.log,startedAt:Math.round(StabbornPortal.startedAt)})'), clicked: Math.round(clicked),
      menuMB: atMenu, downloadMB: total(before), requests: before.length,
      biggest: before.sort((x, y) => y.bytes - x.bytes).slice(0, 14).map((load) => `${(load.bytes / 1e6).toFixed(2)} ${load.url.split('/nested/game/')[1] ?? load.url}`) };
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await sleep(2500);
    await picture('2-first-duel');
    await size(800, 450); await sleep(600);
    await picture('3-first-duel-small-frame');
    result.smallText = { duel: await small() };
    assert(result.firstVisit.log.some((entry) => entry.event === 'sdk:local'), 'the CrazyGames SDK did not start');
  } else if (part === 'tutorial') {
    // --- the other opening on offer (FIRST_VISIT=tutorial), on the same build
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: "(()=>{let own;Object.defineProperty(globalThis,'STABBORN_PORTAL',{configurable:true,get:()=>own,set:(value)=>{own={...value,first:'tutorial'}}})})()" });
    await cdp.send('Page.navigate', { url: `${base}?debug` });
    await until("window.StabbornPortal?.log.some(e=>e.event==='open:tutorial')", 'the tutorial being opened', 90_000);
    await until(`${visible('#hud')} && !${visible('#menu')} && Boolean(window.__ssRuntime)`, 'the tutorial starting', 90_000);
    await sleep(6000);
    await picture('tutorial');
    result.tutorial = { mode: await evaluate('__ssRuntime.latestSnapshot?.mode'), world: await evaluate('__ssRuntime.worldId'), downloadMB: total(), log: await evaluate('StabbornPortal.log') };
  } else if (part === 'renown') {
    // --- the first duel lost, the tutorial offered, Renown paid, spent, worn and still there on the next visit
    const duel = async (won) => {
      await until(`${visible('#copy-link')} && window.__ssLink?.local.room`, 'a duel waiting');
      await press('#copy-link');
      await until("__ssRuntime?.latestSnapshot?.roomState==='PLAYING'", 'the duel starting', 90_000);
      await evaluate(`(()=>{const l=__ssLink.local,r=l.room,me=l.player,foe=[...r.players.values()].find(p=>p!==me);r.matchStartedAt-=300;(${won}?me:foe).kills=10;(${won}?foe:me).deaths=10;r.finish((${won}?me:foe).id,l.now())})()`);
      await until(visible('#end-screen'), 'the end of the duel');
      await sleep(1500);
    };
    const shown = `(()=>{const b=document.querySelector('#first-lesson');return {offered:!!b&&!b.hidden&&b.getBoundingClientRect().height>0,first:b?.parentElement.classList.contains('lesson-first')??false,reward:document.querySelector('#renown-reward').textContent,next:document.querySelector('#renown-next').innerText}})()`;
    const saves = `JSON.parse(localStorage.getItem('ss-wallet'))`;
    await cdp.send('Page.navigate', { url: `${base}?debug` });
    await duel(false);
    result.lost = await evaluate(shown);
    await picture('lost');
    await size(800, 450); await sleep(400); await picture('lost-small-frame'); result.smallText = { end: await small() }; await size(1216, 684);
    assert(result.lost.offered && result.lost.first && /\+4\d RENOWN.*daily bonus/s.test(result.lost.reward) && /ready to unlock|of 40 Renown/.test(result.lost.next), JSON.stringify(result.lost));
    await press('#first-lesson');
    await until("StabbornPortal.log.some(e=>e.event==='open:lesson') && __ssRuntime?.worldId==='greener-pastures'", 'the tutorial after the duel', 90_000);
    // --- the next visit: a duel from the menu, won
    await cdp.send('Page.navigate', { url: `${base}?debug&again` });
    await until("StabbornPortal?.log.some(e=>e.event==='open:menu')", 'the menu on a second visit', 90_000);
    await sleep(1500);
    await press('#duel-button'); await sleep(900);
    await evaluate("[...document.querySelectorAll('#solo-menu button')].find(b=>b.textContent.includes('START BOT DUEL')).click()");
    await duel(true);
    result.won = await evaluate(shown);
    await picture('won');
    assert(!result.won.offered && /\+6\d RENOWN.*victory/s.test(result.won.reward), JSON.stringify(result.won));
    const earned = (await evaluate(saves)).balance;
    assert(earned >= 100 && earned < 110, String(earned));
    await press('#end-armory'); await until(visible('#armory-menu'), 'the Armory'); await sleep(900);
    await press('#armory-renown-pill'); await sleep(900);
    const action = (words) => `document.querySelector('#cloth-action').textContent.startsWith('${words}')`;
    await press('[data-cloth="azure"]'); await until(action('UNLOCK'), 'Azure being chosen', 20_000);
    await press('#cloth-action'); await until(`${saves}.owned.includes('azure') && ${action('EQUIP ')}`, 'Azure being unlocked', 20_000);
    await press('#cloth-action'); await until(`${saves}.equipped==='azure'`, 'Azure being worn', 20_000); await sleep(1500);
    await picture('armory-azure');
    for (const id of ['orange', 'gold']) { await press(`[data-cloth="${id}"]`); await sleep(900); await picture(`cloth-${id}`); }
    await size(800, 450); await sleep(500); result.smallText.armory = await small(); await picture('armory-small-frame'); await size(1216, 684);
    result.armory = await evaluate("document.querySelector('.heraldry-inspector').innerText");
    // --- and a Rampage's first wave, cleared here
    await cdp.send('Page.navigate', { url: `${base}?debug&third` });
    await until("StabbornPortal?.log.some(e=>e.event==='open:menu')", 'the menu on a third visit', 90_000);
    result.kept = await evaluate(`(({balance,owned,equipped})=>({balance,owned,equipped}))(${saves})`);
    assert.deepEqual(result.kept, { balance: earned - 40, owned: ['crimson', 'azure'], equipped: 'azure' });
    // --- a battle that is no duel pays too
    await evaluate("__ssLink.startSolo('HIGH_GROUNDS','Stabborn','high-grounds')");
    await until("__ssRuntime?.latestSnapshot?.roomState==='PLAYING'", 'High Grounds starting', 90_000);
    await evaluate("(()=>{const l=__ssLink.local,r=l.room;r.matchStartedAt-=600;r.finish(l.player.team,l.now(),'territory')})()");
    await until(visible('#end-screen'), 'the end of High Grounds'); await sleep(1500);
    result.highGrounds = await evaluate(shown); await picture('won-high-grounds');
    assert(/\+1\d\d RENOWN/.test(result.highGrounds.reward), JSON.stringify(result.highGrounds));
    await evaluate("__ssLink.startSolo('RENOWN_TRIALS','Stabborn','court-of-merit')");
    await until("__ssLink.local.room?.renownTrial?.wave", 'the first wave', 90_000);
    await evaluate("(()=>{for(const p of __ssLink.local.room.players.values())if(p.trialRunId)p.alive=false})()");
    await until(`${saves}.bonus.fought===3 && ${saves}.lastReward.reason==='renown-trial'`, 'the wave being paid');
    result.rampage = { balance: (await evaluate(saves)).balance, ledger: await evaluate('__ssLink.local.room.renownTrial.ledger') };
    result.copy = await evaluate("Boolean(CrazyGames?.SDK?.data?.getItem('stabborn-save'))").catch(() => null);
  } else {
    await evaluate('1'); // (storage belongs to the site's address: opened once, set, and opened again)
    await cdp.send('Page.navigate', { url: base.replace('index.html', 'platform.js') });
    await sleep(300);
    await evaluate(`localStorage.setItem('ss-march',JSON.stringify({fought:${Math.max(1, BATTLES.indexOf(part))},recent:[],lastWorld:null,rung:0,won:0,lost:0,streak:0,best:0}));localStorage.setItem('ss-tutorial-1','{"version":1,"status":"skipped"}')`);
    loads = [];
    await cdp.send('Page.navigate', { url: `${base}?debug` });
    await until("window.StabbornPortal?.log.some(e=>e.event==='open:menu')", 'the menu', 90_000);
    await sleep(2500);
  }
  if (part === 'menus') {
    await picture('4-menu');
    await size(800, 450); await sleep(500);
    result.smallText = { menu: await small() };
    await picture('5-menu-small-frame');
    const words = {};
    for (const [button, screen] of [['#duel-button', '#solo-menu'], ['#solo-button', '#solo-menu'], ['#siege-blades-button', '#siege-blades-menu'], ['#breakthrough-button', '#breakthrough-menu'], ['#armory-button', '#armory-menu']]) {
      await evaluate(`document.querySelector('${button}').click()`);
      await until(visible(screen), screen);
      await sleep(900);
      const name = button.slice(1, -7);
      result.smallText[name] = await small();
      await picture(`menu-${name}`);
      words[name] = await evaluate(`document.querySelector('${screen}').innerText`);
      await evaluate(`document.querySelector('${screen} .back-button').click()`);
      await sleep(400);
    }
    await evaluate("document.querySelector('[data-open-credits]').click()"); await sleep(500);
    words.credits = await evaluate("document.querySelector('#credits').innerText");
    // (nothing in them asks for a server or leads off the site)
    result.promises = Object.entries(words).flatMap(([name, text]) => (text.match(/[^\n]*\b(online|multiplayer|itch\.io|coffee|youtube|room code|friends)\b[^\n]*/gi) ?? []).map((line) => `${name}: ${line}`));
  } else if (!['first', 'tutorial', 'renown'].includes(part)) {
    // --- a battle PLAY leads to
    await press('#play-button');
    await sleep(1200);
    // (a siege opens on the choice of machine; a duel or a team battle on its lobby)
    if (await evaluate(visible('#lobby'))) {
      const start = await evaluate(`${visible('#start-match')}?'#start-match':${visible('#copy-link')}?'#copy-link':null`);
      if (start) await press(start);
    }
    await until(`${visible('#hud')} && window.__ssRuntime?.latestSnapshot?.roomState==='PLAYING'`, 'the battle', 75_000);
    await sleep(6000);
    await picture(`battle-${part}`);
    result.battle = { mode: await evaluate('__ssRuntime.latestSnapshot.mode'), world: await evaluate('__ssRuntime.worldId'), downloadMB: total(),
      draw: await evaluate('(()=>{const r=__ssRuntime.renderer,i=r.info;const was=i.autoReset;i.autoReset=false;i.reset();return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const o={calls:i.render.calls/2|0,triangles:i.render.triangles/2|0,textures:i.memory.textures,geometries:i.memory.geometries};i.autoReset=was;done(o)})))})()') };
  }
  result.hosts = [...hosts];
  result.failed = failed;
  result.errors = [...new Set(errors)];
  console.log(`RESULT ${part} ${JSON.stringify(result)}`);
  assert.deepEqual(result.hosts.filter((host) => !/^127\.0\.0\.1|(^|\.)crazygames\.com$/.test(host)), [], 'something outside CrazyGames was asked for');
  assert.deepEqual(failed.filter((line) => line.includes('/nested/game/')), [], 'files are missing from the build');
} finally {
  console.log(`SO FAR ${JSON.stringify({ failed, errors: [...new Set(errors)].slice(0, 12) })}`);
  cdp.close(); chrome.child.kill('SIGTERM'); server.close();
}
