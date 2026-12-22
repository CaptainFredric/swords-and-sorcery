// Review pictures of the standing Spellblade in the running game: solo Practice in Castleward, the game's own lights,
// renderer and cloth, from the front, back, sides and close on the tabard. Pictures go to output/playwright/spellblade-standing/.
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CdpClient } from './browser-cdp.mjs';
import { launchAcceptanceChrome } from './acceptance-chrome.mjs';
import { createGameServer } from '../server/src/server.mjs';

const bin = process.env.CHROME_BIN || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'chromium');
const out = 'output/playwright/spellblade-standing';
await mkdir(out, { recursive: true });
const rt = 'window.__ssRuntime';
const game = createGameServer({ host: '127.0.0.1', port: 0 });
await game.start();
const url = `http://127.0.0.1:${game.address().port}`;
const profile = await mkdtemp(join(tmpdir(), 'spellblade-standing-'));
const chrome = launchAcceptanceChrome(bin, profile, join(out, 'chrome.log'), { width: 1280, height: 720 });
let cdp, stage = 'Chrome startup';
const errors = [];

async function poll(fn, label, ms = 60000) {
  stage = label;
  for (const until = Date.now() + ms; Date.now() < until;) { const v = await fn(); if (v) return v; await sleep(80); }
  throw Error('Timed out: ' + label);
}
async function evaluate(expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`);

const stageHands = `(() => {
  const r = ${rt}.renderer, draw = r.render;
  window.__cap = { shot: null, drawn: 0 };
  r.render = function (scene, camera) {
    const t = window.__cap;
    if (t.shot) {
      if (!r.autoClear) return;
      camera.position.set(...t.shot.from); camera.lookAt(...t.shot.at); camera.updateMatrixWorld(true);
    }
    draw.call(r, scene, camera); t.drawn += 1;
  };
})()`;
async function picture(name, from, at, frames = 10) {
  stage = 'picture ' + name;
  await evaluate(`(() => { const t = window.__cap; t.shot = ${JSON.stringify({ from, at })}; t.drawn = 0; ${rt}.onFootThirdPerson = true;
    document.querySelector('#hud').style.visibility = 'hidden'; })()`);
  await poll(() => evaluate(`window.__cap.drawn >= ${frames}`), 'frames for ' + name, 120000);
  const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  await writeFile(join(out, name + '.jpg'), Buffer.from(r.data, 'base64'));
  // also into the log, for reviewers who can read a run's log but not download its artifacts
  for (let i = 0; i < r.data.length; i += 60000) console.log(`[SPELLBLADE PICTURE ${name} ${i}]`, r.data.slice(i, i + 60000));
  console.log('[SPELLBLADE PICTURE DONE]', name);
}

try {
  cdp = new CdpClient((await chrome.target()).webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  cdp.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails?.exception?.description?.slice(0, 300) ?? e.exceptionDetails?.text));
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: url + '/?debug' });
  await poll(() => evaluate("document.querySelector('#loading-veil')?.classList.contains('done')").catch(() => false), 'main menu', 90000);
  await click('[data-tutorial-onboarding-skip]');
  await evaluate("(() => { const n = document.querySelector('#player-name'); n.value = 'Review'; n.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await click('#solo-button'); await click('#practice-mode'); await click('#solo-launch');
  await poll(() => evaluate(`${rt}?.localAuth?.alive && ${rt}.latestSnapshot?.worldId === 'castleward' && document.querySelector('#arena-gate').classList.contains('hidden')`), 'solo Practice in Castleward', 90000);
  await click('#practice-drawer-close');
  await evaluate("import('/client/game/SpellbladeAssets.mjs').then((m) => m.preloadSpellbladeAssets())");
  await evaluate(stageHands);

  // stand still where Practice put him, facing along his own yaw
  const p = await evaluate(`(() => { const p = ${rt}.localAuth.position; return [p.x, p.y, p.z, ${rt}.localAuth.yaw ?? ${rt}.input.yaw]; })()`);
  const [x, y, z, yaw] = p;
  const f = [-Math.sin(yaw), -Math.cos(yaw)], r = [Math.cos(yaw), -Math.sin(yaw)];
  const at = (h) => [x, y + h, z];
  const around = (fw, rt2, h, d) => [x + (f[0] * fw + r[0] * rt2) * d, y + h, z + (f[1] * fw + r[1] * rt2) * d];
  await sleep(2500); // let the cloth settle
  await picture('1-front', around(1, 0, 1.4, 3.4), at(1.05));
  await picture('2-back', around(-1, 0, 1.4, 3.4), at(1.05));
  await picture('3-sword-side', around(0, 1, 1.35, 3.4), at(1.05));
  await picture('4-spell-side', around(0, -1, 1.35, 3.4), at(1.05));
  await picture('5-three-quarter', around(0.8, 0.6, 1.5, 3.4), at(1.05));
  await picture('6-tabard-close', around(1, 0, 0.9, 1.6), at(0.75));
  await picture('7-banner-close', around(-1, 0, 0.9, 1.6), at(0.75));
  await picture('8-helmet-close', around(1, 0.25, 1.75, 1.2), at(1.65));
  await writeFile(join(out, 'result.json'), JSON.stringify({ position: [x, y, z], yaw, errors }, null, 2));
  console.log('[SPELLBLADE STANDING CAPTURED]');
} catch (error) {
  console.error('[SPELLBLADE CAPTURE FAILED]', 'last step: ' + stage, error.stack ?? String(error));
  const r = await cdp?.send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (r) await writeFile(join(out, 'failure.png'), Buffer.from(r.data, 'base64'));
  process.exitCode = 1;
} finally {
  cdp?.close();
  chrome.child.kill('SIGTERM');
  await sleep(500);
  if (chrome.child.exitCode === null && !chrome.child.signalCode) chrome.child.kill('SIGKILL');
  await Promise.race([game.stop?.() ?? game.close?.(), sleep(2000)]);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  process.exit();
}
