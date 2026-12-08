#!/usr/bin/env node
// node scripts/render-siege-portrait.mjs <workshopId> <pickerId> [skyTop] [skyHorizon]
//   e.g. node scripts/render-siege-portrait.mjs dragOon drag-oon '#3a1208' '#d0561c'
// The Siege Blades picker's portraits: the Armory workshop's own staging (its machine calibration and the knight
// beside it) on the portraits' studio set (a slate arena floor under a coloured sky), rendered at 680×400 and written
// as client/assets/props/siege-portraits/<pickerId>.svg like the others.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createGameServer } from '../server/src/server.mjs';
import { launchAcceptanceChrome } from './acceptance-chrome.mjs';
import { CdpClient } from './browser-cdp.mjs';

const [workshopId, pickerId, skyTop = '#2b3f63', skyHorizon = '#7fa6d8'] = process.argv.slice(2);
if (!workshopId || !pickerId) { console.error('usage: render-siege-portrait.mjs <workshopId> <pickerId> [skyTop] [skyHorizon]'); process.exit(2); }
const CHROME_BIN = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = new URL(`../client/assets/props/siege-portraits/${pickerId}.svg`, import.meta.url);

const game = createGameServer({ port: 0, host: '127.0.0.1' });
await game.start();
const { port } = game.address();
const profile = join(tmpdir(), `ss-portrait-${Date.now()}`);
await mkdir(profile, { recursive: true });
const chrome = launchAcceptanceChrome(CHROME_BIN, profile, join(profile, 'chrome.log'), { width: 1280, height: 760 });
let cdp = null;
const evaluate = async (expression, timeout = 90000) => {
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeout);
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate failed');
  return res.result?.value;
};
try {
  cdp = new CdpClient((await chrome.target()).webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  // the game page for its import map and modules; its own menu is left alone (the portrait has its own renderer)
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?debug=1` });
  for (let end = Date.now() + 30000; Date.now() < end; await sleep(200))
    if (await evaluate(`Boolean(window.__ssMenu)`).catch(() => false)) break;
  const png = await evaluate(String.raw`(async () => {
    const THREE = await import('three');
    const { SiegeWorkshopScene } = await import('/client/menu/SiegeWorkshopScene.mjs');
    const { CASTLEWARD_LIGHTING: L } = await import('/client/worlds/CastlewardRenderer.mjs');
    const W = 680, H = 400;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(W, H, false); renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    // the studio: a sky running from its top colour down to a bright horizon, and a slate arena floor
    const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256;
    const g = sky.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, ${JSON.stringify(skyTop)}); grad.addColorStop(0.62, ${JSON.stringify(skyHorizon)}); grad.addColorStop(1, ${JSON.stringify(skyHorizon)});
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(sky); skyTex.colorSpace = THREE.SRGBColorSpace; scene.background = skyTex;
    const ws = new SiegeWorkshopScene(scene);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 96), new THREE.MeshStandardMaterial({ color: 0x4a4d55, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(ws.root.position.x, 0.02, ws.root.position.z); floor.receiveShadow = true; scene.add(floor);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 3.2, 96, 1, true), new THREE.MeshBasicMaterial({ color: 0x2c2d33, side: THREE.BackSide }));
    wall.position.set(ws.root.position.x, 1.6, ws.root.position.z); scene.add(wall);
    scene.add(new THREE.HemisphereLight(L.hemisphere.skyColor, L.hemisphere.groundColor, L.hemisphere.intensity));
    const sun = new THREE.DirectionalLight(L.sun.color, L.sun.intensity);
    sun.position.set(ws.root.position.x + L.sun.position[0], L.sun.position[1], ws.root.position.z + L.sun.position[2]);
    sun.target.position.copy(ws.root.position); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 80 });
    scene.add(sun, sun.target);
    ws.setVisible(true); ws.selectMachine(${JSON.stringify(workshopId)});
    await ws.whenLoaded(${JSON.stringify(workshopId)});
    for (let end = Date.now() + 20000; Date.now() < end && !ws.knight; ) await new Promise((r) => setTimeout(r, 100));
    ws.resetRotation();
    for (let i = 0; i < 90; i++) ws.update(1 / 30, true);
    scene.getObjectByName('WorkshopDecor')?.removeFromParent();
    scene.traverse((o) => { if (o.isMesh && o !== floor && o !== wall) { o.castShadow = true; } });
    // the Armory's three-quarter view, fitted to the machine and its knight
    const b = ws.presentationBounds(), min = new THREE.Vector3(...b.min), max = new THREE.Vector3(...b.max);
    const centre = min.clone().add(max).multiplyScalar(0.5), size = max.clone().sub(min);
    const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 400);
    // (low, like the other portraits: the horizon about a quarter of the way down, the sky above it)
    const dir = new THREE.Vector3(11.47, 1.9, -3.84).normalize();
    const radius = Math.max(size.x, size.z) * 0.5, need = radius / Math.tan(THREE.MathUtils.degToRad(34) / 2) * 1.0;
    camera.position.copy(centre).addScaledVector(dir, need);
    camera.lookAt(centre.x, size.y * 0.42, centre.z);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png').split(',')[1];
  })()`, 120000);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="200" viewBox="0 0 340 200"><title>${pickerId} — Castleward 3D action portrait</title><desc>Rendered from the Armory workshop's staging of the game's GLB and the Spellblade (scripts/render-siege-portrait.mjs).</desc><image width="340" height="200" preserveAspectRatio="xMidYMid slice" href="data:image/png;base64,${png}"/></svg>`;
  await writeFile(OUT, svg);
  await writeFile(join(tmpdir(), `${pickerId}-portrait.png`), Buffer.from(png, 'base64'));
  console.log('wrote', OUT.pathname, (svg.length / 1024).toFixed(0), 'KB; preview', join(tmpdir(), `${pickerId}-portrait.png`));
} finally {
  cdp?.close();
  chrome.child.kill('SIGKILL');
  await game.stop().catch(() => {});
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
