#!/usr/bin/env node
// node scripts/render-menu-cutouts.mjs [name]      (only the cutouts whose file has `name` in it)
// The front door's cutouts: the game's own models, rendered on nothing and cut out with a paper margin like a
// photograph trimmed with scissors. The Herald's two engineering notices (Medescision, DRAG-OON) and the small things
// the Practice & Tutorial button's target has thrown at it (a Spellblade, three machines). The Armory workshop's own
// staging and calibration (SiegeWorkshopScene), its decor and floor removed, under Castleward's light; written as
// webp (cwebp) to client/assets/menu-commands/ and client/assets/herald/.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createGameServer } from '../server/src/server.mjs';
import { launchAcceptanceChrome } from './acceptance-chrome.mjs';
import { CdpClient } from './browser-cdp.mjs';

const CHROME_BIN = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ROOT = new URL('../', import.meta.url);

// subject: a workshop machine id, or 'knight'. width: the cut's longest side in pixels. margin: the paper edge.
// view: [x, y, z] the camera's direction from the subject (the Armory's three-quarter view, a little higher).
const CUTS = [
  { out: 'client/assets/herald/medescision-cutout.webp', subject: 'medescision', width: 560, margin: 7, view: [11.47, 3.4, -3.84] },
  { out: 'client/assets/herald/drag-oon-cutout.webp', subject: 'dragOon', width: 560, margin: 7, view: [11.47, 3.4, -3.84] },
  { out: 'client/assets/menu-commands/thrown-knight.webp', subject: 'knight', width: 96, margin: 0, view: [8, 1.2, 6] },
  { out: 'client/assets/menu-commands/thrown-medescision.webp', subject: 'medescision', width: 110, margin: 0, view: [11.47, 2.2, -3.84] },
  { out: 'client/assets/menu-commands/thrown-drag-oon.webp', subject: 'dragOon', width: 110, margin: 0, view: [11.47, 2.2, -3.84] },
  { out: 'client/assets/menu-commands/thrown-fight-flight.webp', subject: 'fightFlight', width: 110, margin: 0, view: [11.47, 2.2, -3.84] },
];

const game = createGameServer({ port: 0, host: '127.0.0.1' });
await game.start();
const { port } = game.address();
const profile = join(tmpdir(), `ss-cutouts-${Date.now()}`);
await mkdir(profile, { recursive: true });
const chrome = launchAcceptanceChrome(CHROME_BIN, profile, join(profile, 'chrome.log'), { width: 1280, height: 760 });
let cdp = null;
const evaluate = async (expression, timeout = 120000) => {
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeout);
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate failed');
  return res.result?.value;
};
try {
  cdp = new CdpClient((await chrome.target()).webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  // the game page for its import map and modules; its own menu is left alone (the cutouts have their own renderer)
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?debug=1` });
  for (let end = Date.now() + 30000; Date.now() < end; await sleep(200))
    if (await evaluate(`Boolean(window.__ssMenu)`).catch(() => false)) break;
  for (const cut of CUTS.filter((c) => c.out.includes(process.argv[2] ?? ''))) {
    const png = await evaluate(String.raw`(async () => {
      const cut = ${JSON.stringify(cut)};
      const THREE = await import('three');
      const { SiegeWorkshopScene } = await import('/client/menu/SiegeWorkshopScene.mjs');
      const { CASTLEWARD_LIGHTING: L } = await import('/client/worlds/CastlewardRenderer.mjs');
      const W = 1200, H = 900;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(W, H, false); renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      const ws = new SiegeWorkshopScene(scene);
      scene.add(new THREE.HemisphereLight(L.hemisphere.skyColor, L.hemisphere.groundColor, L.hemisphere.intensity));
      const sun = new THREE.DirectionalLight(L.sun.color, L.sun.intensity);
      sun.position.set(ws.root.position.x + L.sun.position[0], L.sun.position[1], ws.root.position.z + L.sun.position[2]);
      sun.target.position.copy(ws.root.position);
      scene.add(sun, sun.target);
      const machine = cut.subject === 'knight' ? 'medescision' : cut.subject;
      ws.setVisible(true); ws.selectMachine(machine);
      await ws.whenLoaded(machine);
      for (let end = Date.now() + 20000; Date.now() < end && !ws.knight; ) await new Promise((r) => setTimeout(r, 100));
      ws.resetRotation();
      for (let i = 0; i < 90; i++) ws.update(1 / 30, true);
      scene.getObjectByName('WorkshopDecor')?.removeFromParent();
      let subject;
      if (cut.subject === 'knight') { ws.machinePivot.visible = false; subject = ws.knight.root; }
      else { if (ws.knight) ws.knight.root.visible = false; subject = ws.machinePivot; }
      // (and whatever else the Workshop has since put about the floor)
      const own = new Set(); subject.traverse((o) => own.add(o));
      scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && !own.has(o)) o.layers.disableAll(); });
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(subject, true);
      const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 400);
      const dir = new THREE.Vector3(...cut.view).normalize();
      const need = (size.length() * 0.5) / Math.tan(THREE.MathUtils.degToRad(30) / 2) * 1.05;
      camera.position.copy(centre).addScaledVector(dir, need);
      camera.lookAt(centre);
      renderer.render(scene, camera);
      // cut out: the subject's own pixels, trimmed to it, a paper margin around (the alpha dilated, in cream)
      const src = renderer.domElement;
      const probe = document.createElement('canvas'); probe.width = W; probe.height = H;
      const pg = probe.getContext('2d'); pg.drawImage(src, 0, 0);
      const data = pg.getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 10) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 < 0) throw new Error('nothing rendered for ' + cut.subject);
      const scale = cut.width / Math.max(x1 - x0 + 1, y1 - y0 + 1);
      const m = cut.margin, cw = Math.round((x1 - x0 + 1) * scale) + 2 * m + 2, ch = Math.round((y1 - y0 + 1) * scale) + 2 * m + 2;
      const subjectCanvas = document.createElement('canvas'); subjectCanvas.width = cw; subjectCanvas.height = ch;
      const sg = subjectCanvas.getContext('2d'); sg.imageSmoothingQuality = 'high';
      sg.drawImage(src, x0, y0, x1 - x0 + 1, y1 - y0 + 1, m + 1, m + 1, cw - 2 * m - 2, ch - 2 * m - 2);
      const outCanvas = document.createElement('canvas'); outCanvas.width = cw; outCanvas.height = ch;
      const og = outCanvas.getContext('2d');
      if (m > 0) {
        for (let a = 0; a < 360; a += 10) {
          const r = a * Math.PI / 180;
          og.drawImage(subjectCanvas, Math.cos(r) * m, Math.sin(r) * m);
        }
        og.globalCompositeOperation = 'source-in';
        og.fillStyle = '#f3ead3'; og.fillRect(0, 0, cw, ch);
        og.globalCompositeOperation = 'source-over';
      }
      og.drawImage(subjectCanvas, 0, 0);
      renderer.dispose();
      return outCanvas.toDataURL('image/png').split(',')[1];
    })()`);
    const tmp = join(profile, 'cut.png');
    await writeFile(tmp, Buffer.from(png, 'base64'));
    const out = new URL(cut.out, ROOT).pathname;
    await mkdir(new URL('.', new URL(cut.out, ROOT)).pathname, { recursive: true });
    execFileSync('cwebp', ['-quiet', '-q', '84', '-alpha_q', '90', '-m', '6', tmp, '-o', out]);
    await writeFile(join(tmpdir(), cut.out.split('/').pop().replace('.webp', '.png')), Buffer.from(png, 'base64'));
    console.log('wrote', cut.out);
  }
} finally {
  cdp?.close();
  chrome.child.kill('SIGKILL');
  await game.stop().catch(() => {});
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
