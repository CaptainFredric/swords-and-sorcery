#!/usr/bin/env node
// node scripts/medescision-pass-capture.mjs [url] [outdir]
// SCRIPTED CAPTURE, not human play: headless Chrome in the real Practice Yard (Castleward) with ?debug&medescision,
// driving the lab through the game's own input (aim on the input's yaw and pitch, LMB and Guard through the input
// controller, driving through the lab's autopilot) and saving frames of this pass's mechanics: grappling the ground,
// a slingshot round a tourney gatepost, the castle ramp, grappling from the air, a drift, running into a Spellblade,
// boarding the bed, a slack rope cut, the Spearer barrage and the interception posture, and a loose Infucision.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] ?? 'http://localhost:3051/?debug&medescision';
const out = process.argv[3] ?? 'output/medescision-pass';
const chromeBin = process.env.CHROME_BIN ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
mkdirSync(out, { recursive: true });
const profile = join(tmpdir(), 'medescision-pass-' + process.pid), port = 9400 + (process.pid % 300);
const chrome = spawn(chromeBin, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1280,800', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target; for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.consoleAPICalled' && m.params.args?.[0]?.value === '[pass]') console.log('  ·', m.params.args.slice(1).map((a) => a.value).join(' ')); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 600000 });
  if (r.result?.exceptionDetails) throw Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900));
  return r.result?.result?.value;
};

const scenario = String.raw`(async () => {
const W = (ms) => new Promise((r) => setTimeout(r, ms));
await W(2500);
document.querySelector('#solo-button')?.click(); await W(700);
document.querySelector('#practice-mode')?.click(); await W(500);
document.querySelector('#solo-launch')?.click();
for (let i = 0; i < 80 && !window.__medescisionLab; i++) await W(250); // (its renderers come with a carriage, from MedescisionView)
await W(2500);
const rt = window.__ssRuntime, lab = window.__medescisionLab, room = rt.socket.active.room;
const shots = [], facts = {};
const log = (...a) => console.log('[pass]', ...a);
const hide = () => { for (const el of document.querySelectorAll('#medescision-lab')) el.style.display = 'none'; };
const shoot = async (label, settle = 0) => { log('shot', label); hide(); await W(settle); lab.frame(); rt.renderer.render(rt.scene, rt.camera); shots.push({ label, url: rt.renderer.domElement.toDataURL('image/jpeg', 0.88) }); };
const me = () => room.players.get(rt.localAuth.id);
const M = () => room.medescision;
const place = (x, z, heading) => { const m = M(); Object.assign(m, { x, z, heading, velocity: { x: 0, y: 0, z: 0 }, yawRate: 0, y: 0 }); m.harpoon.state = 'ready'; m.harpoon.reloadUntil = 0; };
const aim = (yaw, pitch) => { rt.input.yaw = yaw; rt.input.pitch = pitch; };
const toward = (p) => { const m = M(), mz = { x: m.x - Math.sin(m.heading) * 2.6, z: m.z - Math.cos(m.heading) * 2.6 }; return Math.atan2(-(p.x - mz.x), -(p.z - mz.z)); };
const fire = async () => { rt.input.setAttack(true, 'touch'); await W(60); rt.input.setAttack(false, 'touch'); };
const drive = (forward, right, seconds) => lab.send('autopilot', { forward, right, seconds });
const view = (v) => lab.inspect(v);

lab.send('spawn'); await W(500);
me().position = { x: M().x, y: 0, z: M().z + 2 }; await W(200);
lab.send('mount'); await W(500);

log('1. the ground ahead');
place(-8, -5, -Math.PI / 2); await W(300);
aim(M().heading, -0.16); await W(500);
view({ angle: Math.PI * 0.3, distance: 11, height: 6, look: 0.5 });
await fire(); await W(260);
rt.input.setAttack(true, 'touch'); await W(320);
await shoot('01-ground-grapple-pulling');
facts.groundGrapple = { speed: +Math.hypot(M().velocity.x, M().velocity.z).toFixed(1), tension: Math.round(M().harpoon.rope.tension) };
await W(300); rt.input.setAttack(false, 'touch'); rt.socket.active.send({ type: 'guard', down: true }); rt.socket.active.send({ type: 'guard', down: false }); await W(700);

log('2. a slingshot round the tourney gatepost');
// (east along the lane at full speed; the west gatepost ahead and to the left; the rope swings it north through the gate)
place(-12, -3.5, -Math.PI / 2); await W(200);
drive(1, 0, 6);
for (let i = 0; i < 120 && M().x < 4.2; i++) await W(16);
const post = { x: 10.3, z: -7.8 };
const d0 = Math.atan2(-M().velocity.x, -M().velocity.z), v0 = Math.hypot(M().velocity.x, M().velocity.z);
const simMod = await import('/shared/sim/medescision.mjs');
const leadYaw = () => { const m = M(), mz = simMod.medescisionMuzzle(m), P = { x: post.x - mz.x, z: post.z - mz.z }, T = Math.hypot(P.x, P.z) / 46; return Math.atan2(-(P.x / T - m.velocity.x), -(P.z / T - m.velocity.z)); };
let tracking = true; (async () => { while (tracking) { aim(leadYaw(), 0.05); await W(16); } })();
// (fire once the launcher has caught up with the lead, as a player waits for the crosshair to settle)
const aimErr = () => Math.abs(Math.atan2(Math.sin(M().heading + M().aim.yaw - leadYaw()), Math.cos(M().heading + M().aim.yaw - leadYaw())));
for (let i = 0; i < 80 && aimErr() > 0.04; i++) await W(16);
facts.slingshotAimAtFire = +aimErr().toFixed(3);
await fire(); await W(300);
view({ angle: Math.PI, distance: 12, height: 9, look: 0 });
await W(350);
await shoot('02-slingshot-round-gatepost');
await W(400);
tracking = false;
facts.slingshot = { caught: M().harpoon.attach?.kind ?? M().harpoon.state, aimErr: +Math.abs(Math.atan2(Math.sin(M().heading + M().aim.yaw - leadYaw()), Math.cos(M().heading + M().aim.yaw - leadYaw()))).toFixed(3), turnedDeg: Math.round(Math.abs(Math.atan2(Math.sin(Math.atan2(-M().velocity.x, -M().velocity.z) - d0), Math.cos(Math.atan2(-M().velocity.x, -M().velocity.z) - d0))) * 57.3), speedBefore: +v0.toFixed(1), speedAfter: +Math.hypot(M().velocity.x, M().velocity.z).toFixed(1) };
await shoot('03-slingshot-after');
rt.socket.active.send({ type: 'guard', down: true }); rt.socket.active.send({ type: 'guard', down: false });
drive(0, 0, 0.1); await W(800);

log('3. the castle ramp');
place(0, 3, Math.PI); await W(200);
view({ angle: -Math.PI / 2, distance: 9, height: 3.5, look: 1.5 });
drive(1, 0, 3); await W(1150);
await shoot('04-castle-ramp-climbing');
await W(900);
facts.ramp = { y: +M().y.toFixed(2), z: +M().z.toFixed(1), pitch: +(M().pitch * 57.3).toFixed(0) };
view({ angle: Math.PI, distance: 7, height: 5, look: 1 });
await shoot('05-castle-ramp-in-bailey');
drive(0, 0, 0.1); await W(500);

log('4. from the air');
place(-6, -5, -Math.PI / 2); await W(300);
view({ angle: Math.PI * 0.5, distance: 12, height: 3, look: 2 });
lab.send('toss', { up: 10, on: 7 }); await W(260);
aim(M().heading, -0.35); await W(150);
await fire(); await W(250);
rt.input.setAttack(true, 'touch'); await W(150);
await shoot('06-airborne-grapple');
facts.airborne = { grounded: M().grounded, y: +M().y.toFixed(2), vy: +M().velocity.y.toFixed(1), harpoon: M().harpoon.attach?.kind ?? M().harpoon.state };
await W(500); rt.input.setAttack(false, 'touch'); rt.socket.active.send({ type: 'guard', down: true }); rt.socket.active.send({ type: 'guard', down: false }); await W(800);

log('5. a drift');
place(-8, -5, -Math.PI / 2); await W(200);
drive(1, 0, 1.6); await W(1700);
view({ angle: Math.PI * 0.3, distance: 11, height: 7, look: 0.5 });
drive(-1, 1, 0.9); await W(380);
facts.drift = { sliding: M().sliding, driftDeg: Math.round(Math.abs(Math.atan2(Math.sin(Math.atan2(-M().velocity.x, -M().velocity.z) - M().heading), Math.cos(Math.atan2(-M().velocity.x, -M().velocity.z) - M().heading))) * 57.3) };
await shoot('07-drift');
await W(800);

log('6. running into a Spellblade');
lab.send('clearTargets'); await W(200);
place(-8, -5, -Math.PI / 2); await W(200);
lab.send('spawnTarget', { affiliation: 'enemy', health: 100, motion: 'manual' }); await W(300);
const foe = [...room.players.values()].filter((p) => p.medescisionLab).at(-1); foe.position = { x: 8, y: 0, z: -5 };
view({ angle: Math.PI * 0.62, distance: 9, height: 3, look: 1 });
drive(1, 0, 3);
const hp0 = foe.health;
for (let i = 0; i < 90 && foe.health === hp0; i++) await W(25);
await shoot('08-collision');
await W(250);
await shoot('08b-collision-after');
facts.collision = { health: Math.round(hp0) + ' → ' + Math.round(foe.health), thrown: +Math.hypot(foe.impulse?.x ?? 0, foe.impulse?.z ?? 0).toFixed(1), carriageSpeed: +Math.hypot(M().velocity.x, M().velocity.z).toFixed(1) };
drive(0, 0, 0.1); await W(800);

log('7. boarding the bed');
lab.send('clearTargets'); await W(200);
place(0, -5, -Math.PI / 2); await W(200);
lab.send('spawnTarget', { affiliation: 'ally', health: 30, motion: 'manual' }); await W(300);
const ally = [...room.players.values()].filter((p) => p.medescisionLab).at(-1);
const bed = { x: M().x + Math.cos(M().heading) * -1.6, z: M().z - Math.sin(M().heading) * -1.6 };
ally.position = { x: bed.x, y: 0, z: bed.z };
rt.socket.active.room && (await import('/shared/sim/wire.mjs')).applyRoomCommand(room, ally, { type: 'medescision', action: 'board' }, rt.socket.serverNow());
await W(700);
view({ angle: Math.PI * 0.5, distance: 6.5, height: 3, look: 1.2 });
await shoot('09-boarded-the-bed');
facts.board = { patient: M().patient?.how ?? null, healthAfter07: Math.round(ally.health) };
await W(2500);
facts.board.healthAfter3s = Math.round(ally.health);

log('8. slack rope, and cutting it');
lab.send('clearTargets'); await W(400);
place(0, -5, -Math.PI / 2); await W(200);
lab.send('selectSkill', { skill: 'dontTakeItOut' });
lab.send('spawnTarget', { affiliation: 'enemy', health: 100, motion: 'manual' }); await W(300);
const held = [...room.players.values()].filter((p) => p.medescisionLab).at(-1); held.position = { x: 12, y: 0, z: -5 };
aim(toward(held.position), -0.06); await W(500);
await fire(); await W(450);
lab.send('skill'); await W(200);
held.position = { x: 9, y: 0, z: -7 };
await W(300);
view({ angle: Math.PI * 0.6, distance: 10, height: 4, look: 1 });
await shoot('10-entrenched-slack-rope');
facts.rope = { state: M().harpoon.state, entrenched: M().harpoon.entrenched, shapePoints: M().harpoon.state === 'embedded' ? 'yes' : 'no' };
const cutter = (await import('/shared/sim/fleetGeometry.mjs'));
cutter.damageFleetMachine(room, M(), 70, held.id, 'sword', rt.socket.serverNow(), { componentId: 'rope' });
await W(150);
facts.rope.afterCut = { state: M().harpoon.state, kind: M().harpoon.reloadKind };
await shoot('11-rope-cut');
await W(4400);

log('9. Spearer of Bad News');
lab.send('clearTargets'); await W(200);
place(0, -5, -Math.PI / 2); await W(200);
lab.send('selectSkill', { skill: 'spearerOfBadNews' }); lab.send('resupply'); await W(300);
lab.send('spawnTarget', { affiliation: 'enemy', health: 100, motion: 'manual' }); await W(300);
const stuck = [...room.players.values()].filter((p) => p.medescisionLab).at(-1); stuck.position = { x: 6.2, y: 0, z: -5 };
aim(M().heading, -0.1); await W(400);
lab.send('skill'); await W(200);
view({ angle: Math.PI * 0.32, distance: 8, height: 3.2, look: 1.4 });
rt.input.setAttack(true, 'touch');
await W(500);
await shoot('12-spearer-barrage');
await W(300);
await shoot('13-spearer-barrage-b');
rt.input.setAttack(false, 'touch');
facts.spearer = { thrusts: M().spearer.thrusts, hits: M().spearer.hits, foe: Math.round(stuck.health) };
rt.input.setGuard(true, 'touch'); await W(450);
lab.send('volley', { count: 6, spacing: 0.15 });
await W(500);
await shoot('14-spearer-posture-intercepting');
await W(900);
facts.posture = { posture: M().spearer.posture, interceptions: M().spearer.interceptions };
rt.input.setGuard(false, 'touch');
lab.send('skill'); await W(300);

log('10. a loose Infucision');
lab.send('clearTargets'); await W(200);
place(0, -5, -Math.PI / 2); await W(200);
lab.send('selectSkill', { skill: 'infucision' }); lab.send('resupply'); await W(300);
lab.send('skill'); await W(150); lab.send('skill'); await W(200); // (prepared, then the rope taken off)
lab.send('spawnTarget', { affiliation: 'ally', health: 25, motion: 'manual' }); await W(300);
const friend = [...room.players.values()].filter((p) => p.medescisionLab).at(-1); friend.position = { x: 18, y: 0, z: -5 };
facts.looseConfig = M().prepared ? { tethered: M().prepared.tethered } : null;
aim(toward(friend.position), 0.0); await W(500);
view({ angle: Math.PI * 0.6, distance: 9, height: 3.5, look: 1.3 });
await shoot('15-infucision-loose-prepared');
await fire(); await W(160);
facts.looseFlight = { state: M().harpoon.state, loose: M().harpoon.loose };
await shoot('16-infucision-loose-in-flight');
await W(3400);
facts.loose = { harpoon: M().harpoon.state, friend: Math.round(friend.health), friendMoved: +Math.hypot(friend.position.x - 18, friend.position.z + 5).toFixed(2), patient: M().patient?.id === friend.id };
view(null);
window.__passShots = shots; window.__passFacts = facts;
return shots.length;
})()`;

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url }); await sleep(2000);
  const count = await evaluate(scenario);
  for (let i = 0; i < count; i++) { const s = await evaluate(`window.__passShots[${i}]`); writeFileSync(join(out, s.label + '.jpg'), Buffer.from(s.url.split(',')[1], 'base64')); }
  const facts = await evaluate('window.__passFacts');
  writeFileSync(join(out, 'facts.json'), JSON.stringify(facts, null, 1));
  console.log(JSON.stringify(facts, null, 1));
  console.log('wrote', count, 'frames to', out);
} finally { ws.close(); chrome.kill('SIGTERM'); await sleep(400); try { rmSync(profile, { recursive: true, force: true }); } catch {} }
