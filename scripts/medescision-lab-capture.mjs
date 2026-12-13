#!/usr/bin/env node
// node scripts/medescision-lab-capture.mjs [url] [outdir] [all|clips] [v2.1|v2.2]
// Drives the Medescision lab (?debug&medescision) in headless Chrome inside the real Practice Yard and saves what it
// sees: the carriage from around it with a patient in the cradle and its operator seated, a Spellblade beside it for
// scale, the harpoon in flight and embedded, Don't Take It Out!'s drag, Spearer of Bad News meeting a volley,
// a prepared Infucision, and a mid-clip frame of each authored animation. Start the server first (npm start, PORT).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] ?? 'http://localhost:3001/?debug&medescision';
const out = process.argv[3] ?? 'output/medescision-lab';
const only = process.argv[4] ?? 'all'; // 'clips' for the authored clips alone
const model = process.argv[5] ?? 'v2.1'; // which of Gemini's models (selectModel)
const chromeBin = process.env.CHROME_BIN ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
mkdirSync(out, { recursive: true });
const profile = join(tmpdir(), 'medescision-capture-' + process.pid), port = 9500 + (process.pid % 300);
const chrome = spawn(chromeBin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1280,800', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.consoleAPICalled' && m.params.args?.[0]?.value === '[medescision]') console.log('  ·', m.params.args.slice(1).map((a) => a.value).join(' ')); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 600000 });
  if (r.result?.exceptionDetails) throw Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900));
  return r.result?.result?.value;
};

// everything below runs in the page
const scenario = `const ONLY = ${JSON.stringify(only)}; const MODEL = ${JSON.stringify(model)};` + String.raw`(async () => {
const W = (ms) => new Promise((r) => setTimeout(r, ms));
await W(2500);
document.querySelector('#solo-button')?.click(); await W(700);
document.querySelector('#practice-mode')?.click(); await W(500);
document.querySelector('#solo-launch')?.click();
for (let i = 0; i < 80 && !window.__medescisionLab; i++) await W(250);
await W(3000);
const rt = window.__ssRuntime, lab = window.__medescisionLab, room = rt.socket.active.room;
if (!room) throw Error('No local Practice room');
const shots = [];
const hide = () => { for (const el of document.querySelectorAll('#medescision-lab')) el.style.display = 'none'; };
const log = (...a) => console.log('[medescision]', ...a);
let lens = null; // a fixed field of view for a shot (the game sets its own every frame)
const shoot = async (label, settle = 350) => { log('shot', label); hide(); await W(settle); lab.frame(); const fov = rt.camera.fov; if (lens) { rt.camera.fov = lens; rt.camera.updateProjectionMatrix(); } rt.renderer.render(rt.scene, rt.camera); if (lens) { rt.camera.fov = fov; rt.camera.updateProjectionMatrix(); } shots.push({ label, url: rt.renderer.domElement.toDataURL('image/jpeg', 0.9) }); };
const aimAt = (p, pitch = -0.07) => { const s = room.medescision; rt.input.yaw = Math.atan2(-(p.position.x - s.x), -(p.position.z - s.z)); rt.input.pitch = pitch; };
const labTargets = () => [...room.players.values()].filter((q) => q.medescisionLab);
const place = () => { const m = room.medescision; m.x = 10; m.z = 2; m.heading = -Math.PI / 2; m.speed = 0; m.external = { x: 0, z: 0 }; };
log('built'); lab.send('spawn'); await W(500); lab.send('selectModel', { model: MODEL }); for (let i = 0; i < 40 && lab.renderer.loaded !== MODEL; i++) await W(150); place();
const me = room.players.get(rt.localAuth.id); me.position = { x: 10, y: 0, z: 4 }; await W(200);
lab.send('mount'); await W(500);
if (ONLY !== 'clips') {

log('1. a wounded ally');
// 1. a wounded ally, speared, wound in, laid in the cradle (the session held for the pictures)
lab.send('spawnTarget', { affiliation: 'ally', health: 30 }); await W(300);
let ally = labTargets().at(-1); ally.position = { x: 22, y: 0, z: 2 }; ally.coreRegenPausedUntil = 1e9;
aimAt(ally); await W(900);
await shoot('01-operator-view-aiming');
lab.inspect({ angle: Math.PI * 0.42, distance: 11, height: 3.2, look: 1.2 });
await W(300);
rt.input.setAttack(true, 'touch'); await W(160);
await shoot('02-harpoon-in-flight', 0);
await W(420);
await shoot('03-embedded-winding-in', 0);
lab.inspect(null);
for (let i = 0; i < 50 && !room.medescision.patient; i++) await W(100);
rt.input.setAttack(false, 'touch');
if (room.medescision.patient) room.medescision.patient.pausedUntil = 1e9;
// a Spellblade standing beside it, for scale
lab.send('spawnTarget', { affiliation: 'enemy', health: 100 }); await W(300);
const stander = labTargets().at(-1); stander.position = { x: 10.2, y: 0, z: 4.2 }; stander.yaw = Math.PI;
for (const [name, view] of [['04-side-patient-and-operator', { angle: Math.PI / 2, distance: 6.8, height: 2.4, look: 1.2 }],
  ['05-front-three-quarter', { angle: Math.PI * 0.2, distance: 7.5, height: 3, look: 1.2 }],
  ['06-rear-three-quarter', { angle: Math.PI * 0.8, distance: 7.5, height: 3.2, look: 1.2 }],
  ['07-above-cradle-fit', { angle: Math.PI * 0.5, distance: 1.2, height: 6.5, look: 0.8 }],
  ['08-gameplay-distance', { angle: Math.PI * 0.35, distance: 20, height: 6, look: 1 }]]) { lab.inspect(view); await shoot(name); }
lab.inspect(null);
log("2. Don't Take It Out!");
// 2. Don't Take It Out!: discharge the patient, spear an enemy, entrench, reverse away dragging them
if (room.medescision.patient) room.medescision.patient.pausedUntil = 0; me.input = null;
rt.socket.active.send({ type: 'guard', down: true }); rt.socket.active.send({ type: 'guard', down: false }); await W(1500);
lab.send('clearTargets'); await W(300);
lab.send('spawnTarget', { affiliation: 'enemy', health: 100 }); await W(300);
const foe = labTargets().at(-1); foe.position = { x: 18, y: 0, z: 2 }; foe.coreRegenPausedUntil = 1e9;
aimAt(foe); await W(700);
rt.input.setAttack(true, 'touch'); await W(150); rt.input.setAttack(false, 'touch'); await W(600);
lab.send('skill'); await W(200);
lab.inspect({ angle: Math.PI * 0.6, distance: 11, height: 4.5, look: 1 });
rt.input.yaw = room.medescision.heading + 0.4; // the turret swings off to one side, the line with it
lab.send('autopilot', { forward: -1, right: 0.6, seconds: 2 }); await W(1300);
await shoot('09-dont-take-it-out-drag', 0);
shots.push({ label: 'drag', url: 'data:,' + encodeURIComponent(JSON.stringify({ state: room.medescision.harpoon.state, entrenched: room.medescision.harpoon.entrenched, foeHealth: Math.round(foe.health), speed: room.medescision.speed.toFixed(1) })) });
lab.send('sever'); await W(300);
log('3. Spearer of Bad News');
// 3. Spearer of Bad News against a volley
lab.send('resupply'); lab.send('selectSkill', { skill: 'spearerOfBadNews' }); await W(4500);
place(); rt.input.yaw = room.medescision.heading; rt.input.pitch = 0; await W(300);
lab.send('skill'); await W(200);
lab.inspect({ angle: Math.PI * 0.3, distance: 9, height: 3.5, look: 1.4 });
lab.send('volley', { count: 8, spacing: 0.15 });
let caught = 0; for (let i = 0; i < 40; i++) { await W(60); if (room.medescision.spearer.interceptions > caught) { caught = room.medescision.spearer.interceptions; if (caught === 2) await shoot('10-spearer-intercepting', 0); } }
shots.push({ label: 'spearer', url: 'data:,' + encodeURIComponent(JSON.stringify({ interceptions: room.medescision.spearer.interceptions, charge: Math.round(room.medescision.charge) })) });
lab.send('skill'); await W(300);
log('4. Infucision');
// 4. Infucision: a burnt ally treated (the burn goes into the reservoir), then a prepared harpoon
lab.send('clearTargets'); lab.send('selectSkill', { skill: 'infucision' }); lab.send('resupply'); await W(300); place(); await W(200);
lab.send('spawnTarget', { affiliation: 'ally', health: 50 }); await W(300);
const burnt = labTargets().at(-1); burnt.position = { x: 18, y: 0, z: 2 }; burnt.burn = { attackerId: null, perLick: 2, licksLeft: 6, interval: 0.5, nextAt: 1e9, until: 1e9 };
aimAt(burnt); await W(700); rt.input.setAttack(true, 'touch');
for (let i = 0; i < 50 && !room.medescision.patient; i++) await W(100);
rt.input.setAttack(false, 'touch');
rt.socket.active.send({ type: 'guard', down: true }); rt.socket.active.send({ type: 'guard', down: false }); await W(1200);
lab.send('skill'); await W(400);
lab.inspect({ angle: Math.PI * 0.7, distance: 4.5, height: 2.8, look: 1.5 });
await shoot('11-infucision-prepared', 500);
shots.push({ label: 'infucision', url: 'data:,' + encodeURIComponent(JSON.stringify({ prepared: room.medescision.prepared?.properties?.map((p) => p.kind) ?? null, reservoir: room.medescision.reservoir.map((p) => p.kind) })) });
}
log('5. a mid-clip frame');
// 5. a mid-clip frame of each authored animation, from the side
// (the operator stays seated: the orbit camera follows the carriage only while someone drives it)
// (a longer lens than the game's 78°, so the parts that move are big enough to judge)
lens = 34;
lab.inspect({ angle: Math.PI * 0.62, distance: 11, height: 3.4, look: 1.3 });
for (const name of lab.renderer.clipNames) {
  const clip = lab.renderer.clips.find((c) => c.name === name);
  lab.renderer.playClip(name); await W(Math.round(clip.duration * 330));
  await shoot('clip-' + name + '-a', 0);
  await W(Math.round(clip.duration * 330));
  await shoot('clip-' + name + '-b', 0);
}
lab.renderer.stopClip(); lens = null; lab.inspect(null);
window.__medescisionShots = shots;
return shots.length;
})()`;

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(2000);
  const count = await evaluate(scenario);
  const shots = [];
  for (let i = 0; i < count; i++) shots.push(await evaluate(`window.__medescisionShots[${i}]`));
  for (const s of shots) {
    if (s.url.startsWith('data:,')) { console.log(s.label, decodeURIComponent(s.url.slice(6))); continue; }
    writeFileSync(join(out, s.label + '.jpg'), Buffer.from(s.url.split(',')[1], 'base64'));
  }
  console.log('wrote', shots.filter((s) => !s.url.startsWith('data:,')).length, 'frames to', out);
} finally { ws.close(); chrome.kill('SIGTERM'); await sleep(400); try { rmSync(profile, { recursive: true, force: true }); } catch {} }
