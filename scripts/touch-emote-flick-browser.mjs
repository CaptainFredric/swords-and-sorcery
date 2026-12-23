// The phone's emote bubble in an emulated phone (Chrome, touch events): press and drag onto a choice to say it, let
// go on nothing or back on the bubble to say nothing, a plain tap opens it and a tapped choice lights as pressed; the
// view never turns. Frames in output/playwright/emote-flick/. PUBLIC_URL, CHROME_BIN as check-mobile-joystick.mjs.
// (an emulated phone only: a real one is still the test)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = (process.env.PUBLIC_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const chromeBin = process.env.CHROME_BIN || 'chromium';
const port = 9241;
const userData = await mkdtemp(join(tmpdir(), 'ss-joystick-chrome-'));
const chrome = spawn(chromeBin, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
  '--remote-allow-origins=*', '--window-size=844,390',
  '--remote-debugging-port=' + port, '--user-data-dir=' + userData, 'about:blank',
], { stdio: 'ignore' });
let socket;
let seq = 0;
const pending = new Map();
function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
async function until(fn, description, attempts = 100) {
  for (let n = 0; n < attempts; n++) {
    try { const value = await fn(); if (value) return value; } catch { /* page still loading */ }
    await wait(150);
  }
  throw new Error('Timed out: ' + description);
}
function send(method, params = {}) {
  const id = ++seq;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 15000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); },
      reject: error => { clearTimeout(timer); reject(error); } });
  });
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text);
  return response.result?.value;
}
function touch(type, x, y) {
  return send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
}
function rectEqual(a, b) {
  return ['left', 'top', 'width', 'height'].every(k => Math.abs(a[k] - b[k]) < 0.5);
}
try {
  const target = await until(async () => {
    const result = await fetch('http://127.0.0.1:' + port + '/json/list');
    return (await result.json()).find(tab => tab.type === 'page');
  }, 'Chrome debugging page', 400);
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  socket.onmessage = message => {
    const payload = JSON.parse(String(message.data));
    if (!payload.id) return;
    const cb = pending.get(payload.id);
    // (a reply that comes after its call timed out has already been rejected and retried: nothing waits for it)
    if (!cb) return;
    pending.delete(payload.id);
    if (payload.error) cb.reject(new Error(payload.error.message));
    else cb.resolve(payload.result);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await send('Page.navigate', { url: base + '/?debug' });
  const OUT = 'output/playwright/emote-flick/'; await mkdir(OUT, { recursive: true });
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(OUT + name + '.png', Buffer.from(r.data, 'base64')); };
  await until(() => evaluate("Boolean(document.querySelector('#loading-veil')?.classList.contains('done'))"), 'menu ready', 400);
  await until(async () => evaluate("(() => { const offer = document.querySelector('#tutorial-onboarding'); if (offer && !offer.hidden) document.querySelector('[data-tutorial-onboarding-skip]')?.click(); return true; })()"), 'onboarding');
  await evaluate("document.querySelector('#solo-button').click()"); await wait(700);
  await until(() => evaluate("Boolean(document.querySelector('#practice-mode')&&!document.querySelector('#practice-mode').disabled)"), 'Practice entry');
  await evaluate("document.querySelector('#practice-mode').click()"); await wait(300);
  await evaluate("document.querySelector('#solo-launch').click()");
  await until(() => evaluate("(() => { const r = window.__ssRuntime; return r?.latestSnapshot?.mode === 'PRACTICE' && Boolean(r.touch && r.emoteMenu && !document.querySelector('#hud').classList.contains('hidden')); })()"), 'Practice runtime', 400);
  await evaluate("window.__ssRuntime.input.requestPointerLock()");
  await until(() => evaluate("Boolean(window.__ssRuntime.input.enabled && window.__ssRuntime.touch.active)"), 'touch focus');
  await wait(800);
  await evaluate("(() => { const r = window.__ssRuntime, m = r.emoteMenu; window.__said = []; const was = m.onEmote; m.onEmote = (id) => { window.__said.push(id); was?.(id); }; return true; })()");
  const look = () => evaluate("(() => { const r = window.__ssRuntime; return { yaw: +r.input.yaw.toFixed(5), pitch: +(r.input.pitch ?? 0).toFixed(5), attack: Boolean(r.localState?.attackActive || r.input.attackHeld), said: [...window.__said], open: r.emoteMenu.open, selected: r.emoteMenu.selected ?? null }; })()");
  const rectOf = (sel) => evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
  const bubble = await rectOf('.touch-emote-bubble');
  const before = await look();
  const log = [];
  // 1. press, drag onto Boast, release: said
  await touch('touchStart', bubble.x, bubble.y); await wait(120);
  log.push(['pressed', await look()]); await shot('1-pressed-open');
  // every choice is wholly on the screen (a row too many once put the first two above its top)
  const placed = await evaluate("[...document.querySelectorAll('.touch-emote-choices button')].map((b) => { const r = b.getBoundingClientRect(); return { id: b.dataset.emote, on: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; })");
  assert.ok(placed.length >= 7 && placed.every((b) => b.on), `choices off the screen: ${placed.filter((b) => !b.on).map((b) => b.id)}`);
  const boast = await rectOf('[data-emote=boast]');
  for (let i = 1; i <= 6; i++) { await touch('touchMove', bubble.x + (boast.x - bubble.x) * i / 6, bubble.y + (boast.y - bubble.y) * i / 6); await wait(30); }
  await wait(120); log.push(['on Boast', await look()]); await shot('2-dragged-onto-boast');
  await touch('touchEnd', boast.x, boast.y); await wait(150);
  log.push(['released on Boast', await look()]); await shot('3-released-said');
  // 2. press, drag onto Rally, then off to empty sky, release: nothing said
  await wait(400);
  await touch('touchStart', bubble.x, bubble.y); await wait(100);
  const rally = await rectOf('[data-emote=rally]');
  for (let i = 1; i <= 5; i++) { await touch('touchMove', bubble.x + (rally.x - bubble.x) * i / 5, bubble.y + (rally.y - bubble.y) * i / 5); await wait(30); }
  log.push(['on Rally', await look()]);
  for (let i = 1; i <= 5; i++) { await touch('touchMove', rally.x + 60 * i, rally.y + 40 * i); await wait(30); }
  log.push(['off into the sky', await look()]); await shot('4-dragged-off-nothing');
  await touch('touchEnd', rally.x + 300, rally.y + 200); await wait(150);
  log.push(['released on nothing', await look()]);
  // 3. press, drag out and back to the bubble, release: cancelled
  await touch('touchStart', bubble.x, bubble.y); await wait(80);
  const laugh = await rectOf('[data-emote=laugh]');
  await touch('touchMove', laugh.x, laugh.y); await wait(60);
  await touch('touchMove', bubble.x, bubble.y); await wait(60);
  await touch('touchEnd', bubble.x, bubble.y); await wait(150);
  log.push(['back on the bubble', await look()]);
  // 4. a plain tap opens; a choice tapped lights as pressed, then is said
  await touch('touchStart', bubble.x, bubble.y); await wait(60); await touch('touchEnd', bubble.x, bubble.y); await wait(200);
  log.push(['plain tap', await look()]); await shot('5-tap-open');
  const thanks = await rectOf('[data-emote=thanks]');
  await touch('touchStart', thanks.x, thanks.y); await wait(120);
  log.push(['pressing Thanks', await look()]); await shot('6-pressing-thanks');
  await touch('touchEnd', thanks.x, thanks.y); await wait(200);
  log.push(['tapped Thanks', await look()]);
  const after = await look();
  console.log(JSON.stringify({ before, log, after }, null, 1));
  assert.deepEqual(after.said, ['boast', 'thanks']);
  assert.equal(after.yaw, before.yaw, 'the view never turned'); assert.equal(after.pitch, before.pitch, 'nor tilted');
  console.log('EMOTE FLICK PASS');
} catch (error) { console.error('EMOTE FLICK FAIL', error); process.exitCode = 1; }
finally { socket?.close(); chrome.kill('SIGKILL'); }
