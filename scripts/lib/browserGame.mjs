// The game in a real Chrome, for checks that must go through the page itself: a server of its own, a headless browser
// over the DevTools protocol, real clicks and keys. Used by the tutorial's playthroughs.
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(check, what, { timeout = 30_000, every = 150 } = {}) {
  const from = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - from > timeout) throw new Error(`Timed out waiting for ${what}`);
    await wait(every);
  }
}

const CHROME = process.env.CHROME_BIN || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : process.env.CHROME || 'chromium');

/** A page of the game: { evaluate, click, key, shot, errors, close }. `name`: where its pictures go (output/<name>). */
export async function openGame({ name, serverPort, debugPort, query = '?debug', size = [1280, 720] }) {
  const pictures = path.resolve('output', name);
  const profile = path.join(tmpdir(), `ss-${name}-${process.pid}`);
  await mkdir(pictures, { recursive: true });
  const server = spawn(process.execPath, ['server/src/server.mjs'], { env: { ...process.env, PORT: String(serverPort), HOST: '127.0.0.1' }, stdio: 'ignore' });
  const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    `--window-size=${size.join(',')}`, `--remote-debugging-port=${debugPort}`, '--remote-allow-origins=*', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let socket = null, seq = 0;
  const pending = new Map(), errors = [];
  const close = async () => {
    try { socket?.close(); } catch {}
    chrome.kill('SIGKILL'); server.kill('SIGKILL');
    await wait(200);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  };
  try {
    await until(() => fetch(`http://127.0.0.1:${serverPort}/health`).then((r) => r.ok, () => false), 'the server');
    const page = await until(() => fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json()).then((tabs) => tabs.find((t) => t.type === 'page'), () => null), 'Chrome');
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  } catch (error) { await close(); throw error; }
  socket.onmessage = (message) => {
    const payload = JSON.parse(String(message.data));
    if (payload.method === 'Runtime.exceptionThrown') errors.push(payload.params.exceptionDetails.exception?.description ?? payload.params.exceptionDetails.text);
    const waiting = pending.get(payload.id);
    if (!waiting) return;
    pending.delete(payload.id);
    payload.error ? waiting.reject(new Error(payload.error.message)) : waiting.resolve(payload.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`No answer to ${method}`)); }, 30_000);
    pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result?.value;
  };
  // a real click, in the middle of what is there: it must be on the screen, with nothing over it
  const click = async (selector) => {
    const at = await until(() => evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el?.scrollIntoView({ block: 'nearest' });
      const r = el?.getBoundingClientRect();
      if (!r?.width) return null;
      const x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y);
      return top && (el.contains(top) || top.contains(el)) ? { x, y } : null;
    })()`), `${selector} to be there to click`, { timeout: 15_000 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'left', clickCount: 1 });
  };
  const key = async (code, keyName = code) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName });
  };
  const shot = async (file) => {
    const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    await writeFile(path.join(pictures, file), Buffer.from(data, 'base64'));
    return path.join(pictures, file);
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.bringToFront');
  await send('Page.navigate', { url: `http://127.0.0.1:${serverPort}/${query}` });
  await until(() => evaluate("Boolean(document.querySelector('#loading-veil.done'))"), 'the menu', { timeout: 60_000 });
  return { evaluate, click, key, shot, send, errors, close, pictures };
}

/** From the menu into the tutorial as anyone else goes: PRACTICE & TUTORIAL, the tutorial's card, BEGIN TUTORIAL. */
export async function beginTutorialFromMenu(game) {
  if (await game.evaluate("!document.querySelector('#tutorial-onboarding').hidden")) await game.evaluate("document.querySelector('[data-tutorial-onboarding-skip]').click()");
  await game.click('#solo-button');
  await wait(600);
  await game.click('#tutorial-mode');
  await wait(300);
  await game.click('#solo-launch');
  await tutorialRunning(game);
}

async function tutorialRunning(game) {
  await until(() => game.evaluate("window.__ssTutorial?.director?.state === 'running' && Boolean(window.__ssLink?.local) && Boolean(window.__ssRuntime)"), 'the tutorial', { timeout: 60_000 });
  await until(() => game.evaluate("document.querySelector('#arena-gate').classList.contains('hidden')"), 'the arena gate to lift', { timeout: 60_000 });
}
