// Walk a real Spellblade through the Standby Tent in Chrome: in at ENTER, out at EXIT, and into every canvas wall, with
// the ordinary W key; once in solo Practice (the browser's own authority) and once in shared Practice (the server's).
// Pictures of both tents, in the game as it is drawn, go to output/playwright/standby-tent/.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CdpClient } from './browser-cdp.mjs';
import { launchAcceptanceChrome } from './acceptance-chrome.mjs';
import { createGameServer } from '../server/src/server.mjs';
import { CASTLEWARD } from '../shared/worlds/castleward.mjs';
import { STANDBY_TENT_DIMENSIONS as TENT, tentLocalToWorld, worldToTentLocal } from '../shared/sim/standbyTents.mjs';

const bin = process.env.CHROME_BIN || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'chromium');
const out = 'output/playwright/standby-tent';
await mkdir(out, { recursive: true });
const entry = CASTLEWARD.standbyTents.find((tent) => tent.role === 'entry');
const exit = CASTLEWARD.standbyTents.find((tent) => tent.role === 'exit');
const rt = 'window.__ssRuntime';

const game = createGameServer({ host: '127.0.0.1', port: 0 });
await game.start();
const url = `http://127.0.0.1:${game.address().port}`;
const profile = await mkdtemp(join(tmpdir(), 'castleward-tent-'));
const chrome = launchAcceptanceChrome(bin, profile, join(out, 'chrome.log'), { width: 1280, height: 720 });
const evidence = { errors: [], collisions: [], walks: [] };
let cdp, stage = 'Chrome startup';

async function poll(fn, label, ms = 60000) {
  stage = label;
  for (const until = Date.now() + ms; Date.now() < until;) {
    const value = await fn();
    if (value) return value;
    await sleep(60);
  }
  throw Error('Timed out: ' + label);
}
async function evaluate(expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`);
const key = (type) => cdp.send('Input.dispatchKeyEvent', { type, key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
const size = (width, height, deviceScaleFactor = 1) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });

async function menu() {
  await cdp.send('Page.navigate', { url: url + '/?debug' });
  await poll(() => evaluate("document.querySelector('#loading-veil')?.classList.contains('done')").catch(() => false), 'main menu', 90000);
  await click('[data-tutorial-onboarding-skip]');
  await evaluate("(() => { const n = document.querySelector('#player-name'); n.value = 'Tent Tester'; n.dispatchEvent(new Event('input', { bubbles: true })); })()");
}

// The arena is drawn in software here, a frame or two a second, and the game lets go of W whenever the picture stands
// still: a walk runs its frames undrawn, and a picture draws them again (from anywhere, when `shot` says where).
const stageHands = `(() => {
  const r = ${rt}.renderer, draw = r.render;
  window.__tent = { drawing: true, shot: null, drawn: 0, swaps: [] };
  r.render = function (scene, camera) {
    const t = window.__tent;
    if (!t.drawing) return;
    if (t.shot) {
      if (!r.autoClear) return; // (the first-person arms' own pass)
      camera.position.set(...t.shot.from); camera.lookAt(...t.shot.at); camera.updateMatrixWorld(true);
    }
    draw.call(r, scene, camera); t.drawn += 1;
  };
  ${rt}.socket.on('events', (packet) => { for (const e of packet?.events ?? packet ?? []) if (e.type === 'standbyTentSwap') window.__tent.swaps.push(e); });
})()`;
const drawing = (on) => evaluate(`window.__tent.drawing = ${on}`);
async function picture(name, { shot = null, third = false, hud = false, frames = 3 } = {}) {
  stage = 'picture ' + name;
  await evaluate(`(() => { const t = window.__tent; t.drawing = true; t.shot = ${JSON.stringify(shot)}; t.drawn = 0; ${rt}.onFootThirdPerson = ${third};
    document.querySelector('#hud').style.visibility = ${hud ? "''" : "'hidden'"}; })()`);
  await poll(() => evaluate(`window.__tent.drawn >= ${frames}`), 'frames for ' + name, 90000);
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(join(out, name + '.png'), Buffer.from(r.data, 'base64'));
  if (process.env.STANDBY_TENT_PRINT) { // TEMPORARY: the pictures in the log, for a reviewer who can't fetch the artifact
    const j = (await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 })).data;
    for (let i = 0; i < j.length; i += 4000) console.log(`[PIC ${name}] ${j.slice(i, i + 4000)}`);
  }
  await evaluate("window.__tent.shot = null");
}
async function focus() {
  await cdp.send('Page.bringToFront');
  if (await evaluate(`${rt}.input.enabled`)) return;
  const at = await evaluate(`(() => { const p = document.querySelector('#pause-menu');
    const b = (p && !p.classList.contains('hidden') ? document.querySelector('#resume-game') : ${rt}.renderer.domElement).getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
  await poll(() => evaluate(`${rt}.input.enabled`), 'arena focus');
}
const where = () => evaluate(`(() => { const p = ${rt}.localAuth.position; return [p.x, p.y, p.z]; })()`);
const local = (tent, p) => worldToTentLocal(tent, ...p);

/** Stand somewhere (placed by the match's own authority), looking somewhere. */
async function stand(place, from, toward) {
  await place(from);
  await evaluate(`(() => { const i = ${rt}.input; i.yaw = ${Math.atan2(from[0] - toward[0], from[2] - toward[2])}; i.pitch = 0; })()`);
  // (a wall or a woodpile close by may ease them aside: where they came to rest is where the walk starts)
  return poll(async () => { const p = await where(); return Math.hypot(p[0] - from[0], p[2] - from[2]) < 0.6 ? p : null; }, `standing at ${from.map((v) => v.toFixed(1))}`);
}

async function throughTheTent(mode, place) {
  await focus();
  await stand(place, tentLocalToWorld(entry, 0, 0, 4.2), [entry.x, 0, entry.z]);
  await drawing(false);
  const before = await evaluate(`window.__tent.swaps.length`);
  await key('rawKeyDown');
  let swap;
  try { swap = await poll(() => evaluate(`window.__tent.swaps[${before}] ?? null`), `${mode}: W walks in through ENTER and the swap happens`, 40000); }
  finally { await key('keyUp'); }
  const seen = local(entry, [swap.entryPos.x, swap.entryPos.y, swap.entryPos.z]);
  assert.ok(seen.out < TENT.darkness && Math.abs(seen.right) < TENT.doorWidth / 2, `${mode}: gone behind the dark, not at the door (${JSON.stringify(seen)})`);
  assert.equal(swap.toTentId, exit.id);
  assert.ok(await evaluate(`Boolean(${rt}.standbyFlyover)`), `${mode}: the camera flies over`);
  await poll(() => evaluate(`!${rt}.standbyFlyover`), `${mode}: control comes back`, 30000);
  if (mode === 'solo') {
    // the game's own third-person camera: where they appear, and three strides on
    await picture('5-coming-out', { third: true, frames: 8 });
    await stand(place, tentLocalToWorld(exit, 0, 0, 5), tentLocalToWorld(exit, 0, 0, 12));
    await picture('5-out-in-third-person', { third: true, frames: 14 });
    await stand(place, tentLocalToWorld(exit, 0, 0, TENT.depth / 2 + 0.25), tentLocalToWorld(exit, 0, 0, 12));
    await evaluate(`${rt}.onFootThirdPerson = false`);
    await drawing(false);
  }
  await focus();
  await key('rawKeyDown');
  let at;
  try { at = await poll(async () => { const l = local(exit, await where()); return l.out > TENT.depth / 2 + 0.8 ? l : null; }, `${mode}: W walks out through EXIT`, 40000); }
  finally { await key('keyUp'); }
  assert.ok(Math.abs(at.right) < 1.2, `${mode}: out of the doorway, not a wall`);
  evidence.walks.push({ mode, entered: seen, left: at });
  console.log('[TENT WALK]', JSON.stringify(evidence.walks.at(-1)));
}

async function againstTheCanvas(place) {
  const w = TENT.width / 2, d = TENT.depth / 2;
  for (const tent of [entry, exit]) for (const [name, from, to] of [
    ['side', [w + 0.6, 0, 0.2], [0, 0, 0.2]], ['other side', [-w - 0.6, 0, 0.2], [0, 0, 0.2]], // (walls and bales stand close by)
    ['rear', [0, 0, -d - 0.6], [0, 0, 0]], ['beside the door', [w - 0.3, 0, d + 1.2], [w - 0.3, 0, 0]],
  ]) {
    await focus();
    await stand(place, tentLocalToWorld(tent, ...from), tentLocalToWorld(tent, ...to));
    await drawing(false);
    await sleep(300);
    const start = local(tent, await where());
    await key('rawKeyDown'); await sleep(1100); await key('keyUp');
    const at = local(tent, await where());
    const moved = Math.hypot(at.right - start.right, at.out - start.out);
    evidence.collisions.push({ tent: tent.id, name, at, moved });
    // up against it: pressed to within a body's radius of the canvas, and no further
    assert.ok(Math.max(Math.abs(at.right) - w, Math.abs(at.out) - d) < 0.5, `${tent.id} ${name}: reached it (${JSON.stringify({ start, at })})`);
    assert.ok(Math.abs(at.right) > w + 0.4 || Math.abs(at.out) > d + 0.4, `${tent.id} ${name}: the canvas held (${JSON.stringify(at)})`);
  }
  console.log('[TENT CANVAS]', JSON.stringify(evidence.collisions));
}

try {
  cdp = new CdpClient((await chrome.target()).webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  cdp.on('Runtime.exceptionThrown', (e) => evidence.errors.push(e.exceptionDetails?.exception?.description?.slice(0, 300) ?? e.exceptionDetails?.text));
  await size(1280, 720);

  // --- solo Practice: this browser is the authority ---
  await menu();
  await click('#solo-button'); await click('#practice-mode'); await click('#solo-launch');
  await poll(() => evaluate(`${rt}?.localAuth?.alive && ${rt}.latestSnapshot?.worldId === 'castleward' && document.querySelector('#arena-gate').classList.contains('hidden')`), 'solo Practice in Castleward', 90000);
  await click('#practice-drawer-close');
  await evaluate("import('/client/game/SpellbladeAssets.mjs').then((m) => m.preloadSpellbladeAssets())");
  await evaluate(stageHands);
  const placeSolo = ([x, y, z]) => evaluate(`(() => { const p = ${rt}.socket.local.player; Object.assign(p.position, { x: ${x}, y: ${y}, z: ${z} }); Object.assign(p.velocity, { x: 0, y: 0, z: 0 }); })()`);

  await stand(placeSolo, tentLocalToWorld(entry, 0, 0, 6), [entry.x, 0, entry.z]);
  await picture('1-entry-first-person');
  await stand(placeSolo, tentLocalToWorld(entry, 0.15, 0, 3), [entry.x, 0, entry.z]);
  await picture('2-entry-with-spellblade', { third: true, shot: { from: tentLocalToWorld(entry, 3.6, 1.9, 6.6), at: tentLocalToWorld(entry, 0.2, 1.55, 0.8) } });
  await stand(placeSolo, tentLocalToWorld(entry, 0, 0, 2), [entry.x, 0, entry.z]);
  await picture('3-doorway', { third: true, shot: { from: tentLocalToWorld(entry, 0.5, 1.75, 4.6), at: tentLocalToWorld(entry, 0, 1.4, 1.6) } });
  await picture('4-entry-rear', { third: true, shot: { from: tentLocalToWorld(entry, 5.2, 2.6, -4.2), at: tentLocalToWorld(entry, 0, 1.2, 0) } });
  await throughTheTent('solo', placeSolo);
  await stand(placeSolo, tentLocalToWorld(exit, 0.1, 0, 2), tentLocalToWorld(exit, 0, 0, 9));
  await picture('6-exit-with-spellblade', { third: true, shot: { from: tentLocalToWorld(exit, 2.9, 1.8, 6.4), at: tentLocalToWorld(exit, 0.1, 1.45, 0.8) } });
  await stand(placeSolo, tentLocalToWorld(exit, 0.4, 0, 6), [exit.x, 0, exit.z]);
  await picture('7-exit-first-person', { hud: true });
  await size(844, 390, 2);
  await stand(placeSolo, tentLocalToWorld(entry, 1.2, 0, 7), [entry.x, 0, entry.z]);
  await picture('8-entry-phone-size', { frames: 4 });
  await size(1280, 720);
  await againstTheCanvas(placeSolo);

  // --- shared Practice: the server is the authority ---
  await menu();
  await evaluate("document.querySelector('#link-retry')?.click()");
  await poll(() => evaluate("document.querySelector('[data-link-mark]')?.dataset?.tone === 'online'"), 'server online');
  await click('#solo-button');
  await poll(() => evaluate("!document.querySelector('#shared-practice-mode').disabled"), 'shared Practice offered');
  await click('#shared-practice-mode'); await click('#solo-launch');
  const joined = await poll(() => evaluate(`(() => { const s = ${rt}?.latestSnapshot; return s?.sharedPractice && s.worldId === 'castleward' && ${rt}.localAuth?.alive ? { code: s.roomCode, id: ${rt}.localAuth.id } : null; })()`), 'shared Practice room', 90000);
  await click('#practice-drawer-close');
  await evaluate(stageHands);
  const player = game.roomManager.findByCode(joined.code).players.get(joined.id);
  await throughTheTent('shared', async ([x, y, z]) => { Object.assign(player.position, { x, y, z }); Object.assign(player.velocity, { x: 0, y: 0, z: 0 }); });

  assert.deepEqual(evidence.errors, []);
  console.log('[STANDBY TENT ACCEPTED]');
} catch (error) {
  console.error('[STANDBY TENT FAILED]', 'last step: ' + stage, error.stack ?? String(error));
  evidence.failed = { stage, error: String(error), diag: await evaluate(`({ at: ${rt}?.localAuth?.position, input: ${rt}?.input?.enabled, keys: [...(${rt}?.input?.keys ?? [])], world: ${rt}?.latestSnapshot?.worldId, tent: window.__tent })`).catch(() => null) };
  console.error(JSON.stringify(evidence.failed));
  const r = await cdp?.send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (r) await writeFile(join(out, 'failure.png'), Buffer.from(r.data, 'base64'));
  process.exitCode = 1;
} finally {
  await writeFile(join(out, 'result.json'), JSON.stringify(evidence, null, 2));
  cdp?.close();
  chrome.child.kill('SIGTERM');
  await sleep(500);
  if (chrome.child.exitCode === null && !chrome.child.signalCode) chrome.child.kill('SIGKILL');
  await Promise.race([game.stop?.() ?? game.close?.(), sleep(2000)]);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  process.exit();
}
