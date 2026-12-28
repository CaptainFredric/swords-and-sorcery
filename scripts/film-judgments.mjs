// The Renowner's judgments, filmed: a contact sheet of each scene (shared/sim/renownerJudgments.mjs) as the stage plays
// it, drawn on the graphics card in the real Court of Merit.
//   node scripts/film-judgments.mjs [scene,scene | all] [seconds between frames = 0.4]
// Writes output/judgments/<scene>.jpg. LO and HI (seconds) film only part of a scene; WIDE is each
// picture's width (480).
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGameServer } from '../server/src/server.mjs';
import { ProfileStore } from '../server/src/ProfileStore.mjs';
import { RENOWNER_SCENES } from '../shared/sim/renownerJudgments.mjs';
import { CdpClient } from './browser-cdp.mjs';

const [which = 'all', every = '0.4'] = process.argv.slice(2), ids = which === 'all' ? Object.keys(RENOWNER_SCENES) : which.split(',');
const bin = process.env.CHROME_BIN ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'chromium');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), port = 9700 + Math.floor(Math.random() * 200), W = Number(process.env.WIDE ?? 480), H = Math.round(W * 9 / 16), COLS = Math.max(1, Math.floor(2880 / W));
const tmp = await mkdtemp(join(tmpdir(), 'judgments-')), out = 'output/judgments';
await mkdir(out, { recursive: true });
const server = createGameServer({ port: 0, host: '127.0.0.1', profileStore: new ProfileStore(join(tmp, 'wallet')) });
await server.start();
const chrome = spawn(bin, ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--no-sandbox', '--enable-unsafe-swiftshader']),
  '--remote-allow-origins=*', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, 'chrome')}`, 'about:blank'], { stdio: 'ignore' });
let cdp;
try {
  let page;
  for (let i = 0; i < 80 && !page; i += 1) { await sleep(200); page = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((all) => all.find((p) => p.type === 'page')).catch(() => null); }
  cdp = new CdpClient(page.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
  await sleep(2500);
  const run = async (expression) => {
    const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, 120000);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await run(`(async () => {
    const T = await import('three'), { CourtOfMeritRenderer, COURT_OF_MERIT_LIGHTING: light } = await import('/client/worlds/CourtOfMeritRenderer.mjs'), J = await import('/shared/sim/renownerJudgments.mjs');
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(${W}, ${H}); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), sun = new T.DirectionalLight(light.sun.color, light.sun.intensity);
    sun.position.set(...light.sun.position); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 120 }); sun.shadow.mapSize.set(2048, 2048);
    scene.add(sun, new T.HemisphereLight(light.hemisphere.skyColor, light.hemisphere.groundColor, light.hemisphere.intensity));
    const court = new CourtOfMeritRenderer(scene), camera = new T.PerspectiveCamera(45, ${W} / ${H}, 0.1, 400);
    await court.renowner.ready;
    const trial = (id, t) => { const beat = J.sceneBeat(id, t); return { renownTrial: { phase: 'JUDGMENT', waveIndex: 1, potentialReward: 20, waveReward: 30, ceremony: { id, cue: beat.cue, cueAt: 100 + beat.at } } }; };
    court.setTrialState(trial('timely', 0), 100); court.update(100, camera, 0.016);
    for (let i = 0; i < 100 && !court.stage.actor; i += 1) await new Promise((r) => setTimeout(r, 100));
    window.film = (id) => {
      court.setTrialState({ renownTrial: null }, 99); court.update(99, camera, 0.016);
      const frames = [], dt = 1 / 40, seconds = J.renownerScene(id).seconds;
      let next = ${Number(process.env.LO ?? 0)};
      for (let t = 0; t < seconds; t += dt) {
        const state = trial(id, t);
        court.setTrialState(state, 100 + t); court.update(100 + t, camera, dt);
        if (t < next - 1e-6 || t > ${Number(process.env.HI ?? 1e9)}) continue;
        next += ${Number(every)};
        court.frameJudgment(camera); renderer.render(scene, camera);
        const c = Object.assign(document.createElement('canvas'), { width: ${W}, height: ${H} }), g = c.getContext('2d'), label = t.toFixed(2) + ' ' + state.renownTrial.ceremony.cue;
        g.drawImage(renderer.domElement, 0, 0); g.font = 'bold 13px sans-serif'; g.lineWidth = 3; g.strokeText(label, 6, 16); g.fillStyle = '#fff'; g.fillText(label, 6, 16);
        frames.push(c);
      }
      const sheet = Object.assign(document.createElement('canvas'), { width: ${COLS * W}, height: Math.ceil(frames.length / ${COLS}) * ${H} }), g = sheet.getContext('2d');
      frames.forEach((c, i) => g.drawImage(c, (i % ${COLS}) * ${W}, Math.floor(i / ${COLS}) * ${H}));
      return sheet.toDataURL('image/jpeg', 0.88).split(',')[1];
    };
  })()`);
  for (const id of ids) { await writeFile(join(out, `${id}.jpg`), Buffer.from(await run(`film(${JSON.stringify(id)})`), 'base64')); console.log(`${out}/${id}.jpg`); }
} finally {
  cdp?.close();
  chrome.kill();
  await server.stop().catch(() => {});
  await sleep(300);
  await rm(tmp, { recursive: true, force: true }).catch(() => {});
}
process.exit();
