#!/usr/bin/env node
// node scripts/medescision-gameplay-footage.mjs [base url] [outdir]
// Quick gameplay footage of Medescision in the game, recorded in headless Chrome against a running server (npm start).
//   1. Siege Blades against a bot with the prototype machines on: the machine picker, Medescision picked with a real
//      click, then driven with real keys (W/A/S/D, F to fire and wind in, U for the equipped Skill, G to guard).
//   2. The Practice Yard: Medescision built from the Practice machine list; a wounded ally harpooned, wound into the
//      cradle and treated, then discharged with Guard; an enemy harpooned and hauled.
// Every action is a key or mouse event through the page's own input; the aim (the mouse's job) is set toward the
// target each tick, since headless Chrome cannot take pointer lock. Frames come from the page's screencast (HUD
// included) and are re-timed into a canvas and recorded with MediaRecorder, so no ffmpeg is needed: out/footage.webm,
// plus stills (out/frames/*.jpg) to look at.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = (process.argv[2] ?? 'http://localhost:3031').replace(/\/$/, '');
const out = process.argv[3] ?? 'output/medescision-footage';
const W = 1280, H = 720;
const chromeBin = process.env.CHROME_BIN ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
mkdirSync(join(out, 'frames'), { recursive: true });
const profile = join(tmpdir(), 'medescision-footage-' + process.pid), port = 9300 + (process.pid % 300);
const chrome = spawn(chromeBin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`,
  '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pending = new Map();
const frames = []; let recording = false, caption = '';
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Page.screencastFrame') {
    send('Page.screencastFrameAck', { sessionId: m.params.sessionId });
    if (recording) frames.push({ data: m.params.data, t: m.params.metadata.timestamp, caption });
  }
  if (m.method === 'Runtime.exceptionThrown') console.log('  ! page exception', m.params.exceptionDetails?.exception?.description?.slice(0, 300));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 600000 });
  if (r.result?.exceptionDetails) throw Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900));
  return r.result?.result?.value;
};
const waitFor = async (expr, ms = 20000, what = expr) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await evaluate(expr)) return true; await sleep(100); } throw Error('timed out waiting for ' + what); };
const KEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyF: 'f', KeyG: 'g', KeyU: 'u', KeyT: 't', Space: ' ' };
const keyDown = (code) => send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: KEYS[code], text: KEYS[code], windowsVirtualKeyCode: KEYS[code].toUpperCase().charCodeAt(0) });
const keyUp = (code) => send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: KEYS[code], windowsVirtualKeyCode: KEYS[code].toUpperCase().charCodeAt(0) });
const tap = async (code, ms = 90) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const hold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const click = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
const say = (text) => { caption = text; console.log('  ▸', text); };

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send('Page.bringToFront');

// The aim, every 50 ms: the launcher toward a target the page names (window.__aimAt() → {x,y,z} or null)
const AIM = String.raw`
window.__aimTimer && clearInterval(window.__aimTimer);
window.__aimTimer = setInterval(() => {
  const rt = window.__ssRuntime, p = window.__aimAt?.(); if (!rt || !p) return;
  const me = rt.localAuth, m = [...(rt.latestSnapshot?.medescisions ?? []), rt.latestSnapshot?.medescision].find((c) => c && c.operatorId === me?.id);
  if (!m) return;
  // from the launcher's pivot (1.66 m ahead of the carriage's centre, 1.49 m up), not the centre: off to the side,
  // the centre's line misses a Spellblade by a metre at ten
  const ox = m.x - Math.sin(m.heading) * 1.66, oz = m.z - Math.cos(m.heading) * 1.66;
  const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz);
  rt.input.yaw = Math.atan2(-dx, -dz);
  rt.input.pitch = Math.atan2((p.y ?? 0) + (window.__aimLift ?? p.lift ?? 0.9) - (m.y + 1.49), d) + (window.__aimLob ?? 0);
}, 50);`;
const engage = `(() => { const i = window.__ssRuntime.input; i.enabled = true; i.onPointer(true); return true; })()`;

try {
  // ---- 1. Siege Blades against a bot ----------------------------------------------------------------------------------
  await send('Page.navigate', { url: base + '/?debug' });
  await waitFor(`Boolean(window.__ssLink)`, 30000, 'the page');
  await evaluate(`localStorage.removeItem('ss-session-token'); localStorage.removeItem('ss-room-code'); localStorage.setItem('ss-tutorial-1','skipped'); [...document.querySelectorAll('button')].find(b=>/SKIP TUTORIAL/.test(b.textContent))?.click(); true`);
  await sleep(2500);
  await send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  // the Armory loadout (as a player would equip it): Spearer of Bad News on U
  await evaluate(`__ssSettings.settings.set('loadout.medescisionSkill', 'spearerOfBadNews'); true`);
  recording = true; say('Siege Blades vs a bot · prototype machines on (bots & private rooms)');
  await evaluate(`__ssLink.startSolo('SIEGE_BLADES','Rowan','high-grounds','knight','ATTACKERS',1,{format:'MATCH',teamSize:1,botDifficulty:'knight',machineSelection:'random',matchRounds:3,experimentalDragOon:true}); true`);
  await waitFor(`Boolean(document.querySelector('[data-siege-pick="medescision"]') && !document.querySelector('.sb-machine-picker').hidden)`, 30000, 'the machine picker');
  await sleep(900);
  const card = await evaluate(`(() => { const r = document.querySelector('[data-siege-pick="medescision"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await click(card.x, card.y);
  say('Picked MEDESCISION [EXP] in the machine picker');
  await waitFor(`Boolean(window.__ssRuntime?.localAuth?.operatingMedescisionId && window.__ssRuntime.medescisionView)`, 30000, 'Medescision in the match');
  await sleep(1200);
  await evaluate(engage); await evaluate(AIM);
  // aim at the enemy's machine (its operator's machine, by the snapshot)
  await evaluate(String.raw`window.__aimAt = () => { const s = __ssRuntime.latestSnapshot, me = __ssRuntime.localAuth;
    const foe = s.players.find((p) => p.team && p.team !== me.team && p.alive); if (!foe) return null;
    const mid = foe.operatingRamId || foe.operatingBallistaId || foe.operatingFightFlightId || foe.operatingDragOonId;
    const m = (s.machines ?? []).find((x) => x.id === mid) ?? foe.position; return m && { x: m.x ?? m.position?.x, y: m.y ?? m.position?.y ?? 0, z: m.z ?? m.position?.z, lift: 1.1 }; }; true`);
  const range = () => evaluate(`(() => { const p = window.__aimAt?.(), me = __ssRuntime.localAuth, s = __ssRuntime.latestSnapshot; const m = (s.medescisions ?? []).find((c) => c.operatorId === me.id); return p && m ? Math.hypot(p.x - m.x, p.z - m.z) : 999; })()`);
  const steer = async (ms) => { // drive toward the foe, steering with A/D by the bearing
    const t0 = Date.now(); await keyDown('KeyW'); let held = null;
    while (Date.now() - t0 < ms) {
      const turn = await evaluate(`(() => { const p = window.__aimAt?.(), me = __ssRuntime.localAuth, s = __ssRuntime.latestSnapshot; const m = (s.medescisions ?? []).find((c) => c.operatorId === me.id); if (!p || !m) return 0; const want = Math.atan2(-(p.x - m.x), -(p.z - m.z)); let d = want - m.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) < 0.12 ? 0 : Math.sign(d); })()`);
      const key = turn > 0 ? 'KeyA' : turn < 0 ? 'KeyD' : null;
      if (key !== held) { if (held) await keyUp(held); if (key) await keyDown(key); held = key; }
      if ((await range()) < 17) break;
      await sleep(80);
    }
    if (held) await keyUp(held); await keyUp('KeyW');
  };
  say('Driving out: W/A/S/D');
  await steer(9000);
  console.log('  range', (await range()).toFixed(1));
  say('F: harpoon the enemy machine · hold F: wind in');
  await tap('KeyF'); await sleep(700); await hold('KeyF', 2000);
  say('G: let go (the harpoon winds home)');
  await tap('KeyG'); await waitFor(`(() => { const s = __ssRuntime.latestSnapshot, me = __ssRuntime.localAuth; return (s.medescisions ?? []).find((c) => c.operatorId === me.id)?.harpoon?.state === 'ready'; })()`, 5000, 'the harpoon home').catch(() => {});
  say('U: Spearer of Bad News · hold F: barrage');
  await tap('KeyU'); await sleep(400); await hold('KeyF', 3200);
  say('Hold G: intercepting posture');
  await hold('KeyG', 1600);
  say('Spearer of Bad News · hold F: barrage');
  await hold('KeyF', 2600);
  await sleep(800);
  recording = false;
  const siegeFacts = await evaluate(`(() => { const s = __ssRuntime.latestSnapshot, me = __ssRuntime.localAuth; const m = (s.medescisions ?? []).find((c) => c.operatorId === me.id); const foe = s.players.find((p) => p.team && p.team !== me.team); const fm = (s.machines ?? []).find((x) => x.operatorId === foe?.id); return { hull: m?.health, foeMachine: fm?.type ?? fm?.kind, foeHull: fm && [fm.health, fm.maxHealth], spearerHits: m?.spearer?.hits, harpoon: m?.harpoon?.state }; })()`);
  console.log('  siege', JSON.stringify(siegeFacts));
  await evaluate(`clearInterval(window.__aimTimer); true`);

  // ---- 2. The Practice Yard: a rescue ---------------------------------------------------------------------------------
  await send('Page.navigate', { url: base + '/?debug&medescision' });
  await waitFor(`Boolean(window.__ssLink)`, 30000, 'the page');
  await evaluate(`localStorage.removeItem('ss-session-token'); localStorage.removeItem('ss-room-code'); [...document.querySelectorAll('button')].find(b=>/SKIP TUTORIAL/.test(b.textContent))?.click(); true`);
  await sleep(2500);
  await evaluate(`(async () => { const W = (ms) => new Promise((r) => setTimeout(r, ms)); document.querySelector('#solo-button')?.click(); await W(700); document.querySelector('#practice-mode')?.click(); await W(500); document.querySelector('#solo-launch')?.click(); return true; })()`);
  await waitFor(`Boolean(window.__medescisionLab && window.__ssRuntime?.latestSnapshot?.mode === 'PRACTICE')`, 40000, 'Practice');
  await sleep(2500);
  // the lab's panel is a developer tool: keep it out of the footage
  await evaluate(`(() => { const b = window.__medescisionLab?.box; if (b) b.style.display = 'none'; return true; })()`);
  recording = true; say('Practice Yard · MACHINE: MEDESCISION [EXPERIMENTAL] · Build');
  // Build places the carriage ahead of the player, facing where they look: look down the longest clear run of open
  // ground first (from the spawn the yard's gatehouse is 15 m off, and every beat would end against it)
  await evaluate(engage);
  const facing = await evaluate(`(async () => { const { segmentAabbHit } = await import('/shared/src/collision.mjs');
    const rt = __ssRuntime, me = rt.localAuth, p = rt.latestSnapshot.players.find((q) => q.id === me.id), solids = rt.activeWorld?.solids ?? [];
    let best = { yaw: rt.input.yaw, run: -1 };
    for (let k = 0; k < 48; k++) { const yaw = k / 48 * Math.PI * 2, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, r = { x: -f.z, z: f.x };
      let run = 45;
      for (const side of [-2, 0, 2]) for (const h of [0.5, 1.5]) { const a = [p.position.x + r.x * side, p.position.y + h, p.position.z + r.z * side], b = [a[0] + f.x * 45, a[1], a[2] + f.z * 45];
        for (const box of solids) { const hit = segmentAabbHit(a, b, box); if (hit) run = Math.min(run, hit.t * 45); } }
      if (run > best.run) best = { yaw, run }; }
    rt.input.yaw = best.yaw; rt.input.pitch = 0; return best; })()`);
  console.log('  facing open ground', JSON.stringify(facing));
  await sleep(800);
  await evaluate(`(() => { const s = document.querySelector('#practice-siege-type'); s.value = 'medescision'; s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#practice-build-bibye').click(); return true; })()`);
  await waitFor(`Boolean(window.__ssRuntime.localAuth?.operatingMedescisionId)`, 20000, 'the built carriage');
  await sleep(1200);
  await evaluate(engage); await evaluate(AIM);
  await evaluate(`__medescisionLab.send('selectSkill', { skill: 'dontTakeItOut' }); __medescisionLab.send('spawnTarget', { affiliation: 'ally', health: 10 }); true`);
  await sleep(900);
  await evaluate(String.raw`window.__aimAt = () => { const s = __ssRuntime.latestSnapshot, me = __ssRuntime.localAuth;
    const t = s.players.find((p) => p.alive && p.name === 'Wounded Ally' && p.id !== s.medescision?.patient?.id);
    return t && { x: t.position.x, y: t.position.y, z: t.position.z, lift: 0.9 }; }; true`);
  await sleep(700);
  say('A wounded ally · F: harpoon them');
  await tap('KeyF'); await sleep(600);
  say('Hold F: wind them in, into the cradle');
  await hold('KeyF', 2600);
  say('The cradle heals them');
  await evaluate(`window.__aimAt = () => null; true`);
  await waitFor(`Boolean(__ssRuntime.latestSnapshot.medescision?.patient)`, 4000, 'the patient in the cradle').catch(() => console.log('  (no patient in the cradle)'));
  await sleep(600);
  say('G: discharge them, thrown out along the aim');
  await evaluate(`(() => { const rt = __ssRuntime; rt.input.pitch = 0.35; return true; })()`);
  await tap('KeyG'); await sleep(1800);
  // where the ally landed: ground the throw proved clear, ahead of the carriage (winding in hauls the carriage up to
  // its catch, so the ally's first spot is behind it now; the lab's default spots fall behind a stall from here)
  await evaluate(`(() => { const m = __ssRuntime.latestSnapshot.medescision, a = __ssRuntime.latestSnapshot.players.find((p) => p.name === 'Wounded Ally');
    const at = a ? { x: a.position.x, z: a.position.z } : { x: m.x - Math.sin(m.heading) * 10, z: m.z - Math.cos(m.heading) * 10 };
    __medescisionLab.send('clearTargets'); setTimeout(() => __medescisionLab.send('spawnTarget', { affiliation: 'enemy', health: 100, at }), 250); return true; })()`);
  await sleep(500);
  await evaluate(String.raw`window.__aimAt = () => { const s = __ssRuntime.latestSnapshot, me = __ssRuntime.localAuth;
    const t = s.players.find((p) => p.alive && p.name === 'Enemy Spellblade'); return t && { x: t.position.x, y: t.position.y, z: t.position.z, lift: 0.9 }; }; true`);
  await sleep(900);
  say("An enemy · F: harpoon · U: Don't Take It Out!");
  await evaluate(`window.__aimLift = 1.25; true`);
  const holding = `(() => { const h = __ssRuntime.latestSnapshot.medescision?.harpoon; return h?.state === 'embedded' && h.attach?.kind === 'player'; })()`;
  for (let attempt = 0; attempt < 3; attempt++) {
    await tap('KeyF'); await sleep(800);
    if (await evaluate(holding)) break;
    await tap('KeyG'); await waitFor(`__ssRuntime.latestSnapshot.medescision?.harpoon?.state === 'ready'`, 5000, 'the harpoon home').catch(() => {});
  }
  console.log('  enemy harpoon', JSON.stringify(await evaluate(`(() => { const h = __ssRuntime.latestSnapshot.medescision?.harpoon; return { state: h?.state, attach: h?.attach }; })()`)));
  await tap('KeyU'); await sleep(300);
  say("Don't Take It Out! · drag them round (W + D)");
  await evaluate(`window.__aimAt = () => null; true`);
  await keyDown('KeyW'); await hold('KeyD', 2600); await keyUp('KeyW'); await hold('KeyS', 900);
  say('G: let go');
  await tap('KeyG'); await sleep(1500);
  recording = false;
  const facts = await evaluate(`(() => { const s = __ssRuntime.latestSnapshot; return { players: s.players.map((p) => [p.name, Math.round(p.health), p.actorKind]), harpoon: s.medescision?.harpoon?.state }; })()`);
  console.log('  practice', JSON.stringify(facts));
  await send('Page.stopScreencast');

  // ---- the frames, stills to look at, and the video (scripts/frames-to-webm.mjs) --------------------------------------
  const all = join(out, 'all');
  rmSync(all, { recursive: true, force: true }); mkdirSync(all, { recursive: true });
  rmSync(join(out, 'frames'), { recursive: true, force: true }); mkdirSync(join(out, 'frames'), { recursive: true });
  const step = Math.max(1, Math.floor(frames.length / 24));
  frames.forEach((f, i) => {
    const name = String(i).padStart(5, '0') + '.jpg', bytes = Buffer.from(f.data, 'base64');
    writeFileSync(join(all, name), bytes);
    if (i % step === 0) writeFileSync(join(out, 'frames', name), bytes);
  });
  writeFileSync(join(all, 'frames.json'), JSON.stringify(frames.map((f, i) => ({ file: String(i).padStart(5, '0') + '.jpg', t: f.t, caption: f.caption }))));
  const span = frames.length ? frames.at(-1).t - frames[0].t : 0;
  console.log(`  ${frames.length} frames over ${span.toFixed(1)} s (${(frames.length / Math.max(1, span)).toFixed(1)} fps) in ${all}`);
} finally {
  ws.close(); chrome.kill('SIGKILL'); await sleep(300); rmSync(profile, { recursive: true, force: true });
}
// encode in its own Chrome, once this one is gone
const { spawnSync } = await import('node:child_process');
const enc = spawnSync(process.execPath, [new URL('./frames-to-webm.mjs', import.meta.url).pathname, join(out, 'all'), join(out, 'footage.webm')], { stdio: 'inherit' });
process.exit(enc.status ?? 1);
