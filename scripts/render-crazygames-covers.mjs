// The pictures CrazyGames asks for, taken from the game itself: the Spellblade in Decideyard, with room left for the
// title (tools add it afterwards). Every shot is a line in crazygames/covers.json.
//   node scripts/render-crazygames-covers.mjs   (after scripts/export-crazygames.mjs)
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CdpClient } from './browser-cdp.mjs';
import { launchAcceptanceChrome } from './acceptance-chrome.mjs';

const root = path.resolve('dist/crazygames/site'), out = path.resolve('dist/crazygames/covers');
const plan = JSON.parse(await fs.readFile('crazygames/covers.json', 'utf8'));
await fs.mkdir(out, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer(async (req, res) => {
  const file = path.resolve(root, `.${decodeURIComponent(new URL(req.url, 'http://x').pathname)}`);
  try { res.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream' }).end(await fs.readFile(file)); } catch { res.writeHead(404).end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'covers-'));
const chrome = launchAcceptanceChrome(process.env.CHROME_BIN || 'google-chrome', path.join(temp, 'profile'), path.join(temp, 'chrome.log'), { width: 800, height: 500 });
const cdp = new CdpClient((await chrome.target()).webSocketDebuggerUrl);
await cdp.connect();
await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
const evaluate = async (expression) => {
  const answer = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, 120_000);
  if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text);
  return answer.result?.value;
};
try {
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/index.html?debug` });
  for (let i = 0; i < 400 && !await evaluate('Boolean(globalThis.__ssMenu?.assetInstance)').catch(() => false); i += 1) await sleep(150);
  await evaluate(`(() => {
    const m = __ssMenu; m.setVisible(false); m.setTouring(false); m.resizeObserver.disconnect(); m.showSpell('fireball');
    globalThis.shoot = (s, W, H) => {
      const r = m.renderer, c = m.camera, k = m.characterRoot, a = m.assetInstance.animator;
      r.setPixelRatio(1); r.setSize(W, H, false);
      k.position.set(...(s.at ?? [0, 0, 0])); k.rotation.set(0, Math.PI + (s.turn ?? 0), 0);
      for (let i = 0; i < 40; i += 1) a.apply({ clip: s.clip, loop: false, time: s.time }, 1 / 30);
      if (m.spellOrb) m.spellOrb.scale.setScalar(s.orb ?? 1.6);
      m.magicLight.intensity = s.palm ?? 5; m.magicLight.distance = 4;
      c.fov = s.fov ?? 34; c.aspect = W / H; c.clearViewOffset();
      const v = (p) => m.stage.localToWorld(c.position.clone().set(...p));
      m.stage.updateMatrixWorld(true);
      const from = v(s.from), to = v(s.to); c.position.copy(from); c.up.set(0, 1, 0); c.lookAt(to); if (s.roll) c.rotateZ(s.roll);
      if (s.shift) c.setViewOffset(W, H, s.shift[0] * W, s.shift[1] * H, W, H);
      c.updateProjectionMatrix(); m.scene.updateMatrixWorld(true);
      r.render(m.scene, c); r.render(m.scene, c);
      return r.domElement;
    };
  })()`);
  for (const { name, width, height, cell, shots } of plan) {
    const data = await evaluate(`(() => {
      const shots = ${JSON.stringify(shots)}, W = ${width}, H = ${height}, cell = ${JSON.stringify(cell ?? null)};
      if (!cell) return shoot(shots[0], W, H).toDataURL('image/jpeg', .94);
      const sheet = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = sheet.getContext('2d'), across = Math.floor(W / cell[0]);
      shots.forEach((s, i) => { const x = (i % across) * cell[0], y = Math.floor(i / across) * cell[1]; g.drawImage(shoot(s, cell[0], cell[1]), x, y); g.fillStyle = '#fff'; g.font = 'bold 14px Arial'; g.fillText(i + ' ' + s.clip + ' ' + s.time, x + 6, y + 16); });
      return sheet.toDataURL('image/jpeg', .8);
    })()`);
    await fs.writeFile(path.join(out, `${name}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
    console.log(`cover ${name}`);
  }
} finally { cdp.close(); chrome.child.kill('SIGTERM'); server.close(); }
