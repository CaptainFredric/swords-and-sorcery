// The March, end to end in headless Chrome: PLAY on the front door, then NEXT BATTLE after each fight, through every
// kind of battle on it. Each fight is ended by the host's own finish (won, then lost, by turns), so a whole march takes
// about a minute. Fails if a battle does not start from one press, starts as the wrong thing, or the next is not offered.
//   SS_URL=http://127.0.0.1:3000 node scripts/march-browser.mjs --out previews/march [--mobile] [--battles 7]
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CdpClient } from './browser-cdp.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const base = process.env.SS_URL ?? 'http://127.0.0.1:3000';
const out = arg('out', 'previews/march');
const mobile = process.argv.includes('--mobile');
const battles = Number(arg('battles', 7));
const from = Number(arg('from', 0)); // begin so many battles along a first march (5: straight to Restless Day)
const chromeBin = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9400 + Math.floor(Math.random() * 400);
const size = mobile ? [844, 390] : [1280, 800];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await mkdir(out, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'ss-march-'));
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--remote-allow-origins=*',
  `--window-size=${size[0]},${size[1] + 143}`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let cdp;
const errors = [];
async function until(fn, label, ms = 40000) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (e) { last = e; } await sleep(60); }
  throw new Error(`timed out: ${label}${last ? ` (${last.message})` : ''}`);
}
async function evaluate(expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, 60000);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
}
async function shot(name) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }, 60000);
  await writeFile(join(out, `${name}.jpg`), Buffer.from(r.data, 'base64'));
}
const seen = (selector) => evaluate(`(()=>{const e=document.querySelector('${selector}');return Boolean(e&&e.offsetParent!==null&&!e.disabled)})()`);
// (a real press, where the button really is: it must be on the screen, uncovered, and it is what the pointer lock needs)
async function press(selector) {
  await cdp.send('Page.bringToFront');
  const at = await evaluate(`(()=>{const e=document.querySelector('${selector}');e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();
    const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,covered:!e.contains(document.elementFromPoint(x,y))}})()`);
  if (at.covered) { await shot('covered'); throw new Error(`${selector} is covered or off the screen`); }
  for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
}

try {
  const page = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'), 'chrome');
  cdp = new CdpClient(page.webSocketDebuggerUrl);
  await cdp.connect();
  cdp.on('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') errors.push(e.args.map((a) => a.description ?? a.value).join(' ').slice(0, 600)); });
  cdp.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text));
  await cdp.send('Runtime.enable'); await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: mobile ? 2 : 1, mobile });
  if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cdp.send('Page.navigate', { url: `${base}/?debug` });
  await until(() => evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"), 'menu', 90000);
  await evaluate("(()=>{const o=document.querySelector('[data-tutorial-onboarding-skip]');if(o&&o.offsetParent)o.click();return true})()");
  if (from) await evaluate(`localStorage.setItem('ss-march','{"fought":${from}}')`);
  await sleep(1500);
  await shot('00-menu');
  let button = '#play-button', promised = null, last = null;
  const march = [];
  for (let i = 0; i < battles; i++) {
    const tag = String(i + 1).padStart(2, '0');
    await press(button);
    const pressed = Date.now();
    const card = await until(() => evaluate("(()=>{const e=document.querySelector('#lobby-orders');return e&&e.offsetParent!==null&&e.textContent})()"), `countdown ${tag}`, 20000).catch(() => null);
    if (card) await shot(`${tag}-countdown`);
    await until(() => evaluate("!document.querySelector('#arena-gate').classList.contains('hidden')"), `gate ${tag}`);
    await sleep(900);
    await shot(`${tag}-gate`);
    const match = await until(() => evaluate(`(()=>{const s=window.__ssRuntime?.latestSnapshot;if(s?.roomState!=='PLAYING')return null;const room=window.__ssLink.local.room;
      const me=s.players.find(p=>p.id===window.__ssLink.playerId);if(!me)return null;return {mode:s.mode,worldId:s.worldId,team:me.team,room:s.roomCode,orders:document.querySelector('#arena-gate-orders').textContent,
        bots:s.players.length-1,startSec:0}})()`), `battle ${tag}`, 15000);
    match.startSec = +((Date.now() - pressed) / 1000).toFixed(1);
    if (!match.orders) throw new Error(`${match.mode} says nothing of what it is for`);
    // (what the button said is what is fought, and where)
    const plain = (id) => id.toUpperCase().replace(/[-_]/g, ' ').replace(/\bTHE /g, '');
    for (const part of promised ?? []) if (![match.mode, match.worldId].some((id) => plain(id) === plain(part))) throw new Error(`promised ${promised.join(' · ')}, given ${match.mode} · ${match.worldId}`);
    if (last === match.mode) throw new Error(`${match.mode} twice running`);
    last = match.mode;
    const won = i % 4 !== 3;
    await evaluate(`(()=>{const room=window.__ssLink.local.room,me=room.players.get(window.__ssLink.playerId);
      const foe=[...room.players.values()].find(p=>p.id!==me.id&&(!me.team||p.team!==me.team));
      if(room.mode==='RESTLESS_DAY'){room.structures.entities['rightful-renowner'].health=0;room.events.push({type:'renownerDestroyed',at:window.__ssLink.serverNow()});}
      room.finish(room.policy.teamMode?(${won}?me.team:foe.team):(${won}?me.id:foe.id),window.__ssLink.serverNow(),room.mode==='RESTLESS_DAY'?'renowner-destroyed':'score');return true})()`);
    // (its closing scene plays in the clear before the scores; a key press then brings them)
    if (match.mode === 'RESTLESS_DAY') { await sleep(4500); await shot(`${tag}-ending`); if (await seen('#end-next')) throw new Error('the scores cover the ending'); for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); }
    await until(() => seen('#end-next'), `end ${tag}`, 45000);
    await sleep(500);
    await shot(`${tag}-end`);
    const end = await evaluate(`({title:document.querySelector('#winner-title').textContent,next:document.querySelector('#end-next-copy').textContent,note:document.querySelector('#march-note').textContent,
      saved:JSON.parse(localStorage.getItem('ss-march'))})`);
    march.push({ ...match, won, ...end });
    if (end.saved?.fought !== from + i + 1) throw new Error(`the march counts ${end.saved?.fought} battles after ${i + 1}`);
    console.log(`${tag} ${match.mode} · ${match.worldId} · ${match.team ?? 'alone'} · ${match.bots} bots · fighting ${match.startSec}s after the press · ${won ? 'won' : 'lost'} → ${end.next}${end.note ? ` (${end.note})` : ''}`);
    button = '#end-next';
    promised = end.next.split(' · ');
  }
  await writeFile(join(out, 'march.json'), JSON.stringify({ march, errors }, null, 2));
  if (errors.length) throw new Error(`${errors.length} page errors: ${errors[0]}`);
  console.log(`MARCH OK: ${battles} battles, one press each`);
} catch (error) {
  console.error('[MARCH FAILED]', error.message, ...[...new Set(errors)].slice(0, 3));
  if (cdp) await shot('failure').catch(() => {});
  if (cdp) console.error(JSON.stringify(await evaluate(`(()=>{const r=window.__ssRuntime,s=r?.latestSnapshot,l=window.__ssLink;return {snap:window.__ssSnapshot&&{st:window.__ssSnapshot.roomState,code:window.__ssSnapshot.roomCode},fault:l.local.lastSimulationFault,frozen:l.local.inspectionFrozen,disposed:r?.disposed,same:r?.socket===l,runtime:Boolean(r),state:s?.roomState,mode:s?.mode,world:r?.world?.constructor?.name,children:r?.world?.group?.children.length,me:l.playerId,players:s?.players?.map(p=>[p.id,p.alive,p.position]),room:l.local.room?.state,now:l.serverNow(),frame:r?.renderer?.info.render.frame}})()`).catch((e) => e.message)));
  process.exitCode = 1;
} finally {
  cdp?.close(); chrome.kill('SIGTERM'); await sleep(400); await rm(profile, { recursive: true, force: true }).catch(() => {});
}
