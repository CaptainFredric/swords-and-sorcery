#!/usr/bin/env node
// node scripts/medescision-seated-knights.mjs [model] [outdir] [url]
// Seats both knights on a Medescision in headless Chrome (the real Practice Yard: the operator mounted, an ally
// harpooned and wound into the cradle), lets their capes settle, then writes:
//   knights.json   both knights' skinned surfaces in the carriage's model space, on a 2 cm grid, each cell with its part (for
//                  scripts/audit-medescision-model.mjs --knights)
//   parts.json     each knight part's extent there (what reaches where)
//   *.jpg          the carriage from round it, close, with both aboard
//   --leap         also leap-*.jpg: a real hop and a real fling (Dash), from the side, frame by frame
//   --tumble       also tumble-*.jpg: a Leap (Space) with the handbrake and D pressed in the air (a roll), it lying
//                  overturned, then Space righting it, from behind and to the side, frame by frame
//   --tilt         also tilt-*.jpg: the drawn carriage held at a set pitch and roll (a hard lean, nose down, nose up, on
//                  its side, on its roof), close, from the side and the end: the riders go with it, seated as they are
// Start the server first (npm start, or the preview on 3031).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const model = process.argv[2] ?? 'v3.2';
const positional = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'));
const out = positional[1] ?? `output/medescision-seated-${model}`;
const url = positional[2] ?? 'http://localhost:3031/?debug&medescision';
const chromeBin = process.env.CHROME_BIN ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
mkdirSync(out, { recursive: true });
const profile = join(tmpdir(), 'medescision-knights-' + process.pid), port = 9500 + (process.pid % 300);
const chrome = spawn(chromeBin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1280,800', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.consoleAPICalled' && m.params.args?.[0]?.value === '[knights]') console.log('  ·', m.params.args.slice(1).map((a) => a.value).join(' ')); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 600000 });
  if (r.result?.exceptionDetails) throw Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900));
  return r.result?.result?.value;
};

const setup = `const MODEL = ${JSON.stringify(model)};` + String.raw`(async () => {
const W = (ms) => new Promise((r) => setTimeout(r, ms)), log = (...a) => console.log('[knights]', ...a);
for (let i = 0; i < 120 && !document.querySelector('#loading-veil')?.classList.contains('done'); i++) await W(250);
document.querySelector('#solo-button')?.click(); await W(700);
document.querySelector('#practice-mode')?.click(); await W(500);
document.querySelector('#solo-launch')?.click();
for (let i = 0; i < 120 && !window.__medescisionLab?.renderer?.ready; i++) await W(250);
await W(1500);
const rt = window.__ssRuntime, lab = window.__medescisionLab, r = lab.renderer, room = rt.socket.active.room;
const hideUi = () => { for (const el of document.querySelectorAll('#medescision-lab, .practice-toolbox, #practice-toolbox, .practice-menu, #practice-overlay, .practice-tools, #pointer-hint')) el.style.display = 'none'; };
hideUi(); setInterval(hideUi, 500);
lab.send('spawn'); await W(500); lab.send('selectModel', { model: MODEL }); await W(300);
const m = room.medescision, place = () => { m.x = 10; m.z = 2; m.heading = -Math.PI / 2; m.speed = 0; m.external = { x: 0, z: 0 }; };
place();
const me = room.players.get(rt.localAuth.id); me.position = { x: m.x, y: m.y, z: m.z + 2 }; await W(300); lab.send('mount');
for (let i = 0; i < 60 && r.loaded !== MODEL; i++) await W(150); await W(800);
for (let attempt = 0; attempt < 3 && !m.patient; attempt++) {
  if (m.harpoon.state === 'embedded') { lab.send('sever'); await W(1200); }
  place(); lab.send('clearTargets'); await W(300);
  lab.send('spawnTarget', { affiliation: 'ally', health: 30 }); await W(400);
  const t = [...room.players.values()].filter((q) => q.medescisionLab).at(-1); t.position = { x: 17, y: 0, z: 2 }; t.coreRegenPausedUntil = 1e9;
  for (let i = 0; i < 30 && !['ready', 'loaded'].includes(m.harpoon.state); i++) await W(200);
  rt.input.yaw = Math.atan2(-(t.position.x - m.x), -(t.position.z - m.z)); rt.input.pitch = -0.05; await W(800);
  rt.input.setAttack(true, 'touch'); for (let i = 0; i < 80 && !m.patient; i++) await W(100); rt.input.setAttack(false, 'touch');
}
if (!m.patient) return 'no patient';
m.patient.pausedUntil = 1e9; place();
rt.input.yaw = m.heading; rt.input.pitch = 0.05; // the launcher forward, as it rests
await W(5000); // capes settle
log('patient aboard', m.model, r.loaded);
return 'ok';
})()`;

const dump = String.raw`(async () => {
const THREE = await import('three'), { knightSurface } = await import('/client/game/medescision/MedescisionView.mjs');
const rt = window.__ssRuntime, r = window.__medescisionLab.renderer;
r.model.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(r.model.matrixWorld).invert();
const self = rt.remotePlayers.self.root; let pat; rt.scene.traverse((o) => { if (/^RemoteSpellblade-/.test(o.name) && o !== self) pat = o; });
const grab = (root) => { const cells = new Set(), parts = {};
  // (the game's own sampler: drawn triangles only, faces filled in, so what is measured is what is drawn)
  knightSurface(root, { spacing: 0.02, inverse: inv, each: (v, mm) => {
    const a = v.toArray(), r = parts[mm.name] ??= [[9, 9, 9], [-9, -9, -9]];
    for (let k = 0; k < 3; k++) { r[0][k] = Math.min(r[0][k], +a[k].toFixed(3)); r[1][k] = Math.max(r[1][k], +a[k].toFixed(3)); }
    cells.add(Math.round(a[0] * 50) + ',' + Math.round(a[1] * 50) + ',' + Math.round(a[2] * 50) + ',' + mm.name); } });
  return { points: [...cells].map((c) => { const [x, y, z, part] = c.split(','); return [+x / 50, +y / 50, +z / 50, part]; }), parts }; };
const op = grab(self), pt = grab(pat);
// the carriage parts the game changes at runtime (the straps laid over the patient), as triangles in model space
const runtimeParts = {};
for (const name of ['Restraint_Strap_Chest', 'Restraint_Strap_Waist', 'Restraint_Strap_Legs']) {
  const o = r.nodes[name]; if (!o?.isMesh) continue; o.updateMatrixWorld(true);
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), v = new THREE.Vector3(), tris = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); tris.push(+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)); }
  runtimeParts[name] = tris;
}
return JSON.stringify({ operator: op.points, patient: pt.points, parts: { operator: op.parts, patient: pt.parts }, runtimeParts });
})()`;

// views round the carriage (lab.inspect: angle about it from its front, distance, height); close ones last
const VIEWS = [['side-left', Math.PI / 2, 6.5, 2.2, 1.2], ['side-right', -Math.PI / 2, 6.5, 2.2, 1.2], ['rear-three-quarter', Math.PI * 0.78, 5.5, 3, 1.2],
  ['front-three-quarter', Math.PI * 0.22, 6, 3, 1.2], ['low-side-left', Math.PI / 2, 4.2, 0.6, 0.8],
  ['chase', Math.PI, 3.6, 2.5, 1.5], ['operator-back', Math.PI, 1.9, 1.75, 1.3], ['operator-back-left', Math.PI * 0.8, 1.9, 1.8, 1.3],
  ['bed-above', Math.PI * 0.72, 2.2, 3.0, 1.4], ['bed-side', -Math.PI / 2, 2.4, 1.9, 1.5], ['bed-head', -Math.PI * 0.2, 2.6, 2.3, 1.5]];

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(2000);
  const status = await evaluate(setup); console.log('setup:', status);
  if (status !== 'ok') throw Error(status);
  // (--probe <file>: an expression evaluated in the page once both are seated, printed; for diagnosis)
  const probe = process.argv.indexOf('--probe');
  if (probe > 0) { const { readFileSync } = await import('node:fs'); console.log(JSON.stringify(await evaluate(readFileSync(process.argv[probe + 1], 'utf8')), null, 1)); }
  // (--leap: frames of a real Leap from the side, a hop and then a fling off the ground ahead: leap-*.jpg)
  if (process.argv.includes('--leap')) {
    const shoot = async (name) => { const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); writeFileSync(join(out, name + '.jpg'), Buffer.from(shot.result.data, 'base64')); };
    await evaluate(`(async () => { window.__medescisionLab.inspect({ angle: -Math.PI / 2, distance: 9, height: 1.6, look: 1.2 }); await new Promise((r) => setTimeout(r, 900)); return 1; })()`);
    await shoot('leap-0-rest');
    await evaluate(`(window.__ssRuntime.socket.dash({ x: 0, z: -1 }), 1)`);
    for (const ms of [150, 180, 220]) { await sleep(ms); await shoot('leap-hop-' + ms); }
    await sleep(2200);
    await evaluate(`(async () => { const rt = window.__ssRuntime; rt.input.pitch = -0.25; await new Promise((r) => setTimeout(r, 300)); rt.socket.send({ type: 'attack', down: true }); await new Promise((r) => setTimeout(r, 60)); rt.socket.send({ type: 'attack', down: false }); await new Promise((r) => setTimeout(r, 300)); rt.socket.dash({ x: 0, z: -1 }); return 1; })()`);
    for (const ms of [100, 150, 200]) { await sleep(ms); await shoot('leap-fling-' + ms); }
    await sleep(2500);
  }
  // (--tumble: real keys through the game's own input: Space Leaps, Shift and D pressed in the air roll it)
  if (process.argv.includes('--tumble')) {
    const shoot = async (name) => { const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); writeFileSync(join(out, name + '.jpg'), Buffer.from(shot.result.data, 'base64')); };
    const key = (code, down) => evaluate(`(window.__ssRuntime.input.enabled = true, document.dispatchEvent(new KeyboardEvent('${down ? 'keydown' : 'keyup'}', { code: '${code}', key: '${code}', bubbles: true })), 1)`);
    const state = () => evaluate(`(() => { const s = window.__medescisionLab?.state; return s ? JSON.stringify({ y: +s.y.toFixed(2), pitch: +(s.pitch * 57.3).toFixed(0), roll: +(s.roll * 57.3).toFixed(0), over: s.overturned, grounded: s.grounded }) : 'no state'; })()`);
    await evaluate(`(async () => { window.__medescisionLab.inspect({ angle: Math.PI * 0.75, distance: 10, height: 2.4, look: 1.0 }); await new Promise((r) => setTimeout(r, 900)); return 1; })()`);
    await shoot('tumble-0-rest');
    await key('Space', true); await sleep(90); await key('Space', false);
    await key('ShiftLeft', true); await key('KeyD', true);
    for (const ms of [160, 160, 160]) { await sleep(ms); await shoot('tumble-roll-' + Date.now() % 100000); console.log('  roll:', await state()); }
    await key('KeyD', false); await key('ShiftLeft', false);
    await sleep(1600); await shoot('tumble-over'); console.log('  over:', await state());
    for (const [name, angle] of [['tumble-over-close-side', Math.PI / 2], ['tumble-over-close-end', Math.PI]]) {
      await evaluate(`(async () => { window.__medescisionLab.inspect({ angle: ${angle}, distance: 5.5, height: 0.9, look: 0.6 }); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
      await shoot(name);
    }
    await evaluate(`(async () => { window.__medescisionLab.inspect({ angle: Math.PI * 0.75, distance: 10, height: 2.4, look: 1.0 }); await new Promise((r) => setTimeout(r, 300)); return 1; })()`);
    await key('Space', true); await sleep(90); await key('Space', false);
    for (const ms of [140, 160]) { await sleep(ms); await shoot('tumble-right-' + Date.now() % 100000); console.log('  righting:', await state()); }
    await sleep(1500); await shoot('tumble-righted'); console.log('  righted:', await state());
  }
  // (--tilt: the renderer's own update, handed the carriage's state with its pitch and roll replaced; the riders are
  // seated by the view in the frame that update leaves, as in play)
  if (process.argv.includes('--tilt')) {
    const shoot = async (name) => { const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(join(out, name + '.jpg'), Buffer.from(shot.result.data, 'base64')); };
    await evaluate(`(() => { const rt = window.__ssRuntime, view = rt.medescisionLab?.view ?? rt.medescisionView, r = [...view.renderers.values()][0];
      window.__tilt = { pitch: 0, roll: 0 }; const orig = r.update.bind(r);
      r.update = (state, ...rest) => orig({ ...state, pitch: window.__tilt.pitch, roll: window.__tilt.roll, pitchRate: 0, rollRate: 0 }, ...rest); return 1; })()`);
    for (const [name, pitch, roll] of [['lean-right', 0, 0.12], ['nose-down', -0.1, 0], ['nose-up', 0.25, 0], ['on-side', 0, Math.PI / 2], ['on-roof', 0, Math.PI]]) {
      await evaluate(`(window.__tilt = { pitch: ${pitch}, roll: ${roll} }, 1)`);
      for (const [view, angle] of [['side', Math.PI / 2], ['end', Math.PI], ['quarter', Math.PI * 0.75]]) {
        await evaluate(`(async () => { window.__medescisionLab.inspect({ angle: ${angle}, distance: 6.5, height: 1.4, look: 1.0 }); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
        await shoot('tilt-' + name + '-' + view);
      }
    }
    await evaluate(`(window.__tilt = { pitch: 0, roll: 0 }, 1)`);
  }
  const data = JSON.parse(await evaluate(dump));
  writeFileSync(join(out, 'knights.json'), JSON.stringify({ operator: data.operator, patient: data.patient, runtimeParts: data.runtimeParts }));
  writeFileSync(join(out, 'parts.json'), JSON.stringify(data.parts, null, 1));
  console.log('knights:', data.operator.length, 'and', data.patient.length, 'surface cells');
  for (const [name, angle, distance, height, look] of VIEWS) {
    await evaluate(`(async () => { window.__medescisionLab.inspect({ angle: ${angle}, distance: ${distance}, height: ${height}, look: ${look} }); await new Promise((r) => setTimeout(r, 900)); return 1; })()`);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    writeFileSync(join(out, name + '.jpg'), Buffer.from(shot.result.data, 'base64'));
  }
  console.log('wrote', VIEWS.length, 'views to', out);
} finally { ws.close(); chrome.kill('SIGTERM'); await sleep(400); try { rmSync(profile, { recursive: true, force: true }); } catch {} }
