// Starts the built app with every outside address cut off, and plays: node --experimental-websocket smoke.mjs <app> [shots]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CdpClient } from '../scripts/browser-cdp.mjs';

const [binary, shots, ...extra] = process.argv.slice(2);
assert(binary, 'Name the app to start');
if (shots) await mkdir(shots, { recursive: true });
const profile = await mkdtemp(path.join(os.tmpdir(), 'stabborn-smoke-'));
const started = spawn(path.resolve(binary), [
  ...extra,
  '--host-resolver-rules=MAP * ~NOTFOUND',
  '--enable-unsafe-swiftshader',
  '--remote-allow-origins=*',
  '--remote-debugging-port=0',
  `--user-data-dir=${profile}`,
], { stdio: ['ignore', 'inherit', 'inherit'] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(what, probe, timeout = 90_000) {
  for (const end = Date.now() + timeout; Date.now() < end; await sleep(200)) {
    try { const value = await probe(); if (value) return value; } catch { /* not there yet */ }
  }
  throw new Error(`Timed out: ${what}`);
}

let cdp;
const outside = new Set(), missing = new Set(), errors = [], played = [];
try {
  const port = await until('the app opens', async () => Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]));
  const page = await until('its window', async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((target) => target.type === 'page' && target.url.startsWith('stabborn:')));
  cdp = new CdpClient(page.webSocketDebuggerUrl);
  await cdp.connect();
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result?.value;
  };
  // (three.js polls the shaders of an effect it was asked to prepare, and trips over one already thrown away: it did so
  // before this app, see menu/tour/tourWorlds.mjs, and nothing on screen changes)
  const threeStumble = /reading 'isReady'/;
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
    const said = exceptionDetails?.exception?.description ?? exceptionDetails?.text;
    if (!threeStumble.test(said)) errors.push(said);
  });
  cdp.on('Network.requestWillBeSent', ({ request }) => { if (!/^(stabborn|data|blob):/.test(request.url)) outside.add(request.url); });
  cdp.on('Network.responseReceived', ({ response }) => { if (response.status >= 400) missing.add(response.url); });
  await cdp.send('Runtime.enable'); await cdp.send('Network.enable'); await cdp.send('Page.enable');
  const shot = async (name) => shots && writeFile(path.join(shots, `${name}.png`), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' }, 90_000)).data, 'base64'));
  const seen = (selector) => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); return !!e && !e.classList.contains('hidden') && e.getBoundingClientRect().height > 0; })()`);
  const press = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);

  const menu = async () => {
    await cdp.send('Page.navigate', { url: 'stabborn://game/?debug' });
    await until('the menu', () => evaluate("document.querySelector('#loading-veil')?.classList.contains('done') && !!document.querySelector('#menu-spellblade canvas')"));
    if (await seen('#tutorial-onboarding')) await press('[data-tutorial-onboarding-skip]');
    if (await seen('#show-menu')) await press('#show-menu');
  };
  const fight = async (mode, name) => {
    await until(`${name}, hosted on this computer`, () => evaluate(`(() => { const r = window.__ssRuntime; return !!r?.socket.playingLocally && !!r.localAuth?.position && r.latestSnapshot?.mode === '${mode}'; })()`));
    await until('the first person knight', () => evaluate("globalThis.__SPELLBLADE_ASSET_STATUS__?.firstPerson?.kind === 'glb'"));
    await sleep(1500);
    await shot(name);
    played.push(mode);
  };

  await menu();
  await until('the shipped fonts', () => evaluate("Promise.all(['16px \"Alegreya Sans\"', '16px \"IM Fell English SC\"'].map((font) => document.fonts.load(font))).then((sets) => sets.every((set) => set.length > 0))"));
  await shot('menu');

  await press('#solo-button');
  await until('the solo menu', () => seen('#solo-menu'));
  await press('#practice-mode');
  if (!(await seen('#solo-launch')) && await seen('#solo-details')) await press('#solo-details');
  await until('the start button', () => seen('#solo-launch'));
  await press('#solo-launch');
  await fight('PRACTICE', 'practice');

  await menu();
  await press('#play-button');
  await fight('BOT_DUEL', 'play');

  await menu();
  await press('#siege-blades-button');
  await until('the siege menu', () => seen('#siege-play-bots'));
  await press('#siege-play-bots');
  await fight('SIEGE_BLADES', 'siege');

  assert.deepEqual([...missing], [], 'Files missing from the app');
  assert.deepEqual(errors, [], 'Errors on the page');
  assert.deepEqual([...outside], [], 'The page asked another website for something');
  console.log(JSON.stringify({ passed: true, played }));
} finally {
  cdp?.close();
  started.kill();
  await sleep(500);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
