#!/usr/bin/env node
// node scripts/medescision-two-client.mjs [url] [outdir]
//
// SCRIPTED CHECK in two real Chrome clients on a real game server (start it first: PORT=3051 node server/src/server.mjs).
// The host operates Medescision and the guest is the ally, in one Shared Practice room, both with ?medescision.
// Inputs are real where a player's would be: the host drives with held W/A/D keys and fires and winds in with the
// left mouse button; the guest cuts the line and leaves the cradle with Space, and swings a sword with the left
// mouse button. The host's aim is set on the game's own input yaw and pitch (what the mouse writes; DevTools cannot
// produce pointer-locked mouse movement). Each moment is screenshotted from both sides, and the rescue is recorded
// at normal speed from the host's chase camera and the guest's own view.
//
//   1. the host spears the guest; the guest sees "Jump to cut the line"; the guest presses Space and the line goes;
//      the host sees "<guest> cut the line"; a second harpoon at once passes the guest by
//   2. after the protection, a real rescue: speared, wound in with held LMB, laid in the cradle, the guest sees the
//      session and "Jump to leave"; the guest presses Space and leaves; the host sees them leave early
//   3. the guest leaves the crew and strikes the carriage: the hull takes it, the host sees "Hull hit"
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = (process.argv[2] ?? 'http://127.0.0.1:3051').replace(/\/$/, '');
const out = process.argv[3] ?? 'output/medescision-two-client';
mkdirSync(out, { recursive: true }); mkdirSync(join(out, 'frames'), { recursive: true });
const chromeBin = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[two-client]', ...a);
const results = { notes: [], moments: [] };

async function browser(label, port) {
  const profile = join(tmpdir(), `medescision-${label}-${process.pid}`);
  const child = spawn(chromeBin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1100,700',
    '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  let target; for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw Error(label + ': ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); if (r.result?.data) writeFileSync(join(out, `${name}-${label}.jpg`), Buffer.from(r.result.data, 'base64')); };
  const key = async (code, keyName, type) => send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: keyName === ' ' ? 32 : keyName.toUpperCase().charCodeAt(0) });
  const tap = async (code, keyName) => { await key(code, keyName, 'rawKeyDown'); await sleep(140); await key(code, keyName, 'keyUp'); };
  const mouse = async (type, button = 'left') => send('Input.dispatchMouseEvent', { type, x: 550, y: 350, button, clickCount: 1 });
  await send('Page.enable'); await send('Runtime.enable');
  return { label, child, profile, send, evaluate, shot, key, tap, mouse, close: () => { try { ws.close(); } catch {} child.kill('SIGTERM'); } };
}
async function until(fn, label, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch {} await sleep(120); }
  throw Error('timed out: ' + label);
}
const S = (b, expr) => b.evaluate(`(() => { const r = window.__ssRuntime, s = r?.latestSnapshot, m = s?.medescision, me = r?.localAuth; ${expr} })()`);
async function focus(b) {
  await b.send('Page.bringToFront');
  await b.evaluate("(() => { window.focus(); const r = window.__ssRuntime; if (r?.input?.enabled) return; const p = document.querySelector('#pause-menu'); const el = p && !p.classList.contains('hidden') ? document.querySelector('#resume-game') : r?.renderer?.domElement; el?.click?.(); })()");
  await sleep(250);
  if (!(await b.evaluate('Boolean(window.__ssRuntime?.input?.enabled)'))) { await b.mouse('mousePressed'); await b.mouse('mouseReleased'); await sleep(250); }
}
const moment = async (name, host, guest, facts) => { await Promise.all([host.shot(name), guest.shot(name)]); results.moments.push({ name, ...facts }); log(name, JSON.stringify(facts)); };

let host, guest;
try {
  host = await browser('host', 9611); guest = await browser('guest', 9612);
  for (const b of [host, guest]) {
    await b.send('Page.navigate', { url: url + '/?debug&medescision' });
    await until(() => b.evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"), b.label + ' menu', 90000);
    await b.evaluate("document.querySelector('#link-retry')?.click()");
    await until(() => b.evaluate("document.querySelector('[data-link-mark]')?.dataset?.tone==='online'"), b.label + ' online', 60000);
  }
  await host.evaluate("document.querySelector('#player-name').value='Rowan';document.querySelector('#solo-button').click()");
  await until(() => host.evaluate("!document.querySelector('#shared-practice-mode').disabled"), 'shared mode');
  await host.evaluate("document.querySelector('#shared-practice-mode').click(); document.querySelector('#solo-launch')?.click() || document.querySelector('#shared-practice-mode').click()");
  const code = await until(() => S(host, 'return s?.sharedPractice && s.roomCode && me?.id ? s.roomCode : null;'), 'host room', 60000);
  await guest.evaluate("document.querySelector('#player-name').value='Perry'; const p=document.querySelector('#private-name'); if(p){p.value='Perry'; p.dispatchEvent(new Event('input',{bubbles:true}));} document.querySelector('#private-button').click()");
  await guest.evaluate(`const rc=document.querySelector('#room-code'); rc.value='${code}'; rc.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#join-room').click()`);
  await until(() => S(guest, "return s?.sharedPractice && me?.id && s.players.filter(p => p.actorKind === 'human').length === 2;"), 'guest joined', 60000);
  await until(() => host.evaluate('Boolean(window.__medescisionLab) && Boolean(window.__medescisionLab.renderer.ready)'), 'host lab', 30000);
  await until(() => guest.evaluate('Boolean(window.__medescisionLab)'), 'guest lab', 30000);
  log('room', code);
  // both join the crew (Shared Practice has no teams); the guest is wounded to 35
  await host.evaluate("window.__medescisionLab.send('crew', { on: true })");
  await guest.evaluate("window.__medescisionLab.send('crew', { on: true }); window.__medescisionLab.send('woundSelf')");
  // the host builds it facing the guest, and mounts it with T
  const guestId = await S(guest, 'return me.id;'), hostId = await S(host, 'return me.id;');
  await S(host, `const g = s.players.find(p => p.id === '${guestId}'); if (g) r.input.yaw = Math.atan2(-(g.position.x - me.position.x), -(g.position.z - me.position.z)); return true;`);
  await sleep(300);
  await host.evaluate("window.__medescisionLab.send('spawn')");
  await until(() => S(host, 'return Boolean(m);'), 'carriage built', 15000);
  await focus(host);
  // walk to it if needed, then T
  for (let i = 0; i < 60 && !(await S(host, 'return Math.hypot(me.position.x - m.x, me.position.z - m.z) < 5.5;')); i++) {
    await S(host, 'r.input.yaw = Math.atan2(-(m.x - me.position.x), -(m.z - me.position.z)); return 1;');
    await host.key('KeyW', 'w', 'rawKeyDown'); await sleep(150); await host.key('KeyW', 'w', 'keyUp');
  }
  await host.tap('KeyT', 't');
  await until(() => S(host, 'return m?.operatorId === me.id;'), 'host operating (T)', 10000);
  results.notes.push('host mounted with a real T key');

  // the host drives to within 14 m of the guest with held keys: W, and A or D toward the guest
  const drive = async (wanted) => {
    for (let i = 0; i < 200; i++) {
      const st = await S(host, `const g = s.players.find(p => p.id === '${guestId}'); const d = Math.hypot(g.position.x - m.x, g.position.z - m.z); const want = Math.atan2(-(g.position.x - m.x), -(g.position.z - m.z)); const err = Math.atan2(Math.sin(want - m.heading), Math.cos(want - m.heading)); return { d, err, speed: m.speed };`);
      if (st.d <= wanted) return st;
      const steer = st.err > 0.12 ? ['KeyA', 'a'] : st.err < -0.12 ? ['KeyD', 'd'] : null;
      await host.key('KeyW', 'w', 'rawKeyDown'); if (steer) await host.key(steer[0], steer[1], 'rawKeyDown');
      await sleep(180);
      await host.key('KeyW', 'w', 'keyUp'); if (steer) await host.key(steer[0], steer[1], 'keyUp');
    }
    return null;
  };
  const aim = () => S(host, `const g = s.players.find(p => p.id === '${guestId}'); const mz = window.__medescisionLab.renderer.locator('fx_tether_origin'); r.input.yaw = Math.atan2(-(g.position.x - mz.x), -(g.position.z - mz.z)); r.input.pitch = Math.atan2(g.position.y + 1 - mz.y, Math.hypot(g.position.x - mz.x, g.position.z - mz.z)); return true;`);
  const fire = async () => { await focus(host); await aim(); await sleep(700); await aim(); await host.mouse('mousePressed'); await sleep(90); await host.mouse('mouseReleased'); };
  // too close (Shared Practice starts people side by side): back away with S until the guest is some 12 m ahead
  const stage = async () => {
  await until(() => S(host, `return Boolean(s.players.find(p => p.id === '${guestId}' && p.alive !== false));`), 'host sees the guest', 15000);
  const gap = () => S(host, `const g = s.players.find(p => p.id === '${guestId}'); return Math.hypot(g.position.x - m.x, g.position.z - m.z);`);
  for (let i = 0; i < 80 && (await gap()) < 11; i++) { await host.key('KeyS', 's', 'rawKeyDown'); await sleep(180); await host.key('KeyS', 's', 'keyUp'); }
  const near = await drive(14);
  log('drove to', JSON.stringify(near), 'gap', (await gap()).toFixed(1));
  // turn to face them if the reverse left them off to one side (A/D with W, short presses)
  for (let i = 0; i < 30; i++) {
    const err = await S(host, `const g = s.players.find(p => p.id === '${guestId}'); const want = Math.atan2(-(g.position.x - m.x), -(g.position.z - m.z)); return Math.atan2(Math.sin(want - m.heading), Math.cos(want - m.heading));`);
    if (Math.abs(err) < 0.5) break;
    const k = err > 0 ? ['KeyA', 'a'] : ['KeyD', 'd'];
    await host.key('KeyS', 's', 'rawKeyDown'); await host.key(k[0], k[1], 'rawKeyDown'); await sleep(200); await host.key('KeyS', 's', 'keyUp'); await host.key(k[0], k[1], 'keyUp');
  }
  if (await S(host, 'return m.harpoon.state === "embedded";')) { await host.mouse('mousePressed', 'right'); await host.mouse('mouseReleased', 'right'); }
  await until(() => S(host, 'return m.harpoon.state === "ready";'), 'harpoon ready', 6000);
  };
  await focus(host);
  await stage();
  await sleep(900);

  // 1. speared, then declined with Space
  await fire();
  await until(() => S(guest, 'return Boolean(s.players.find(p => p.id === me.id)?.leftUnspeared);'), 'guest speared', 8000);
  await sleep(300);
  const hint1 = await guest.evaluate("document.querySelector('#medescision-hint')?.textContent");
  await moment('1a-guest-speared', host, guest, { guestHint: hint1, guestHealth: await S(guest, 'return Math.round(s.players.find(p => p.id === me.id).health);') });
  await focus(guest); await guest.tap('Space', ' ');
  await until(() => S(host, 'return m.harpoon.state !== "embedded";'), 'line declined', 6000);
  await sleep(250);
  const hostAlert = await host.evaluate("document.querySelector('#medescision-hint')?.textContent");
  await moment('1b-guest-cut-the-line', host, guest, { hostHint: hostAlert, guestHint: await guest.evaluate("document.querySelector('#medescision-hint')?.textContent"),
    guestHealth: await S(guest, 'return Math.round(s.players.find(p => p.id === me.id).health);') });
  // a second harpoon at once passes them by
  await until(() => S(host, 'return m.harpoon.state === "ready";'), 'reloaded', 6000);
  await fire(); await sleep(900);
  const passed = await S(host, `return m.harpoon.attach?.id !== '${guestId}';`);
  results.moments.push({ name: '1c-second-harpoon-while-protected', passedThrough: passed }); log('second harpoon passed through:', passed);
  await S(host, 'return 1;'); await host.mouse('mousePressed', 'right'); await host.mouse('mouseReleased', 'right'); // (let any line go)

  // 2. a real rescue: wait out the protection, spear, hold LMB to wind in (recorded at normal speed), then Space
  await sleep(3200);
  await until(() => S(host, 'return m.harpoon.state === "ready";'), 'ready again', 8000);
  await focus(host); await stage();
  // wounded to 35 just before the shot (natural regeneration would refill a wound taken earlier)
  await guest.evaluate("window.__medescisionLab.send('woundSelf', { health: 35 })");
  await until(() => S(guest, 'return s.players.find(p => p.id === me.id).health <= 35.5;'), 'guest wounded', 4000);
  log('rescue from', (await S(host, `const g = s.players.find(p => p.id === '${guestId}'); return Math.hypot(g.position.x - m.x, g.position.z - m.z);`)).toFixed(1), 'm; guest at', await S(guest, 'return Math.round(s.players.find(p => p.id === me.id).health);'), 'HP');
  const frames = [];
  let recording = true;
  const record = (async () => { let i = 0; while (recording && i < 80) { const t = Date.now(); const [h, g] = await Promise.all([host.send('Page.captureScreenshot', { format: 'jpeg', quality: 60 }), guest.send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })]);
    const n = String(i++).padStart(3, '0'); if (h.result?.data) writeFileSync(join(out, 'frames', `h${n}.jpg`), Buffer.from(h.result.data, 'base64')); if (g.result?.data) writeFileSync(join(out, 'frames', `g${n}.jpg`), Buffer.from(g.result.data, 'base64')); frames.push(t); } })();
  const t0 = Date.now();
  await fire();
  await until(() => S(host, `return m.harpoon.attach?.id === '${guestId}';`), 'speared for the rescue', 8000);
  const spearedAt = Date.now();
  await focus(host); await aim(); await host.mouse('mousePressed'); // held: winds in
  await until(() => S(host, `return m.patient?.id === '${guestId}';`), 'laid in the cradle', 15000);
  await host.mouse('mouseReleased');
  const loadedAt = Date.now();
  await sleep(1500);
  await moment('2a-in-the-cradle', host, guest, { guestHint: await guest.evaluate("document.querySelector('#medescision-hint')?.textContent"), patient: await S(host, 'return m.patient;'),
    secondsToLoad: (loadedAt - spearedAt) / 1000 });
  await focus(guest); await guest.tap('Space', ' ');
  await until(() => S(host, 'return !m.patient;'), 'left the cradle', 6000);
  const leftAt = Date.now();
  await sleep(250);
  await moment('2b-left-the-cradle', host, guest, { hostHint: await host.evaluate("document.querySelector('#medescision-hint')?.textContent"),
    reason: await host.evaluate("window.__medescisionLastEnd ?? null"),
    guestHealth: await S(guest, 'return Math.round(s.players.find(p => p.id === me.id).health);'), secondsInCradle: (leftAt - loadedAt) / 1000 });
  await sleep(600); recording = false; await record;
  results.recording = { frames: frames.length, seconds: (frames.at(-1) - frames[0]) / 1000, startedMsBeforeFire: 0, fireToSpearMs: spearedAt - t0 };
  writeFileSync(join(out, 'frames', 'times.json'), JSON.stringify(frames));

  // 3. the guest leaves the crew and strikes the carriage with the sword
  await guest.evaluate("window.__medescisionLab.send('crew', { on: false })");
  await sleep(1600);
  await S(guest, 'r.input.yaw = Math.atan2(-(m.x - me.position.x), -(m.z - me.position.z)); r.input.pitch = -0.25; return 1;');
  await focus(guest);
  for (let i = 0; i < 30 && !(await S(guest, 'return Math.hypot(me.position.x - m.x, me.position.z - m.z) < 3.1;')); i++) {
    await S(guest, 'r.input.yaw = Math.atan2(-(m.x - me.position.x), -(m.z - me.position.z)); return 1;');
    await guest.key('KeyW', 'w', 'rawKeyDown'); await sleep(160); await guest.key('KeyW', 'w', 'keyUp');
  }
  const hullBefore = await S(host, 'return m.health;');
  for (let i = 0; i < 4; i++) { await guest.mouse('mousePressed'); await sleep(120); await guest.mouse('mouseReleased'); await sleep(650); if ((await S(host, 'return m.health;')) < hullBefore) break; }
  await sleep(200);
  await moment('3-hull-struck', host, guest, { hullBefore, hullAfter: await S(host, 'return m.health;'), hostHint: await host.evaluate("document.querySelector('#medescision-hint')?.textContent") });
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 1));
  log('done');
} catch (error) {
  console.error('[two-client] FAILED', error.message.slice(0, 900));
  if (host) await host.shot('failure').catch(() => {}); if (guest) await guest.shot('failure').catch(() => {});
  writeFileSync(join(out, 'results.json'), JSON.stringify({ ...results, error: error.message }, null, 1));
  process.exitCode = 1;
} finally {
  for (const b of [host, guest]) if (b) { b.close(); await sleep(300); try { rmSync(b.profile, { recursive: true, force: true }); } catch {} }
}
