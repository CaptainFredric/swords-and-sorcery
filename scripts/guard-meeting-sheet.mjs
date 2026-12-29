// A cut met by a guard in a match, seen from outside: the real simulation, the real third-person bodies, a stepped
// clock. Says how far apart the two swords are drawn at the moment of each block, and lays the moments out on a sheet
// (output/guard-meeting). --plain: as they would be drawn with nothing brought together.
//
//   node scripts/guard-meeting-sheet.mjs [--gaps 1.8,2.1,2.4] [--turn 0,35] [--pitch 0] [--walk] [--plain] [--view side|eyes|front] [--sheet] [--film dir]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { openGame } from './lib/browserGame.mjs';

const option = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const flag = (name) => process.argv.includes(name), list = (name, fallback) => option(name, fallback).split(',').map(Number);
const film = option('--film', null);
const game = await openGame({ name: 'guard-meeting', serverPort: 3213, debugPort: 9373, size: [1600, 1000] });
try {
  await game.evaluate(`(async () => {
    const THREE = await import('three');
    const { RemotePlayers } = await import('/client/game/RemotePlayers.mjs');
    const { Room } = await import('/shared/sim/Room.mjs');
    const C = await import('/shared/sim/combat.mjs'), W = await import('/shared/sim/wire.mjs'), K = await import('/shared/src/combat.mjs');
    const { THIRD_PERSON_SWORD_ARM } = await import('/client/game/swordArmIK.mjs');
    window.__ssRuntime?.stop?.();
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(960, 540); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true;
    const flat = { floors: [{ center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], ramps: [], solids: [], abyssY: -9, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 40, y: 0, z: 40, yaw: 0 }] };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.meeting = async ({ gap, turn, pitch, walk, variant, view, parry, every, eyes, plain }) => {
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6a7480);
      scene.add(new THREE.HemisphereLight(0xe8eefc, 0x5a5048, 1.7));
      const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.position.set(3, 6, 1); sun.castShadow = true; scene.add(sun, sun.target);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshStandardMaterial({ color: 0x7d7568, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      const room = new Room('SHEET'); room.world = flat;
      const local = eyes ? 'a' : 'me';
      for (const id of ['a', 'b', 'me']) room.addPlayer({ id, name: id, token: id }, 0);
      room.startMatch(3);
      const a = room.players.get('a'), b = room.players.get('b'), me = room.players.get('me');
      for (const p of room.players.values()) { p.spawnProtectionUntil = 0; p.input = { ...p.input, pitch: 0 }; }
      me.position = { x: 30, y: 0, z: 30 }; a.attackVariant = variant;
      const place = () => { a.position = { x: 0, y: 0, z: 0 }; b.position = { x: 0, y: 0, z: -gap }; };
      place();
      const body = new RemotePlayers(scene, local); let now = 10, ms = 1000, tick = 0; const events = [];
      const input = () => { a.yaw = 0; a.pitch = pitch; a.input = { ...a.input, yaw: 0, pitch, forward: walk ? 1 : 0 }; b.yaw = Math.PI + turn; b.input = { ...b.input, yaw: Math.PI + turn, pitch: 0, forward: walk ? -1 : 0 }; b.guardStamina = 100; b.health = 100; a.staggerUntil = -Infinity; };
      const step = () => {
        now += 1 / 60; ms += 1000 / 60; tick += 1; input(); if (!walk) place();
        if (tick % 2 === 0) {
          C.stepRoom(room, 1 / 30, now, flat); if (!walk) place();
          const snap = W.serializeSnapshot(room, now, local); if (plain) for (const p of snap.players) p.team = 'same'; body.pushSnapshot(snap, ms);
          for (const e of room.events) { body.onEvent(e, snap); if (['block', 'parry', 'guardBreak', 'damage'].includes(e.type)) events.push({ type: e.type, at: e.at, strike: e.strikeIndex, kind: e.kind, shown: false }); }
          room.events.length = 0;
        }
        if (eyes) body.mine = { player: a, now, place: { ...a.position, yaw: 0 }, eye: { height: 1.6, pitch } }; body.update(ms, 1 / 60);
      };
      step(); step(); const need = eyes ? 1 : 2;
      for (let i = 0; i < 200 && [...body.rigs.values()].filter((s) => s.visualInstance).length < need; i += 1) { await wait(50); body.update(ms, 0); }
      while (now < 10.6) step();
      if (!parry) C.setGuard(room, 'b', true, now);
      while (now < 11.2) step();
      C.beginAttack(room, 'a', now); const began = now; a.attackVariant = variant;
      const blade = (id) => { const shell = body.rigs.get(id), s = shell?.visualInstance?.sockets.sword; if (!s) return null; shell.root.updateMatrixWorld(true); const m = shell.visualInstance.animator.bone('socket_sword'); const from = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld); return { from, along: new THREE.Vector3(...THIRD_PERSON_SWORD_ARM.aim).transformDirection(m.matrixWorld), root: shell.root }; };
      const eye = () => new THREE.Vector3(a.position.x, a.position.y + 1.6, a.position.z);
      const apart = (p, q) => { let best = [9]; const line = new THREE.Line3(q.from, q.from.clone().addScaledVector(q.along, 0.94)), on = new THREE.Vector3(); const reach = p.reach ?? 0.94; for (let i = 0; i <= 60; i += 1) { const h = p.from.clone().addScaledVector(p.along, reach * i / 60); const d = line.closestPointToPoint(h, true, on).distanceTo(h); if (d < best[0]) best = [d, reach * i / 60, on.distanceTo(q.from), h.y]; } return best.map((v) => +v.toFixed(2)); };
      const cam = new THREE.PerspectiveCamera(view === 'eyes' ? 70 : 40, 16 / 9, 0.05, 60);
      const out = [], shots = [], was = {}, most = { a: [0], b: [0] }; let n = 0;
      while (now < began + 2.5) {
        if (a.attackHeld && now > began + 1.7) C.endAttack(room, 'a', now);
        if (parry) { const t = now - began, s = K.SWORD_STRIKE_TIMES.find((x) => t > x - 0.12 && t < x + 0.1); if (Boolean(s) !== b.guarding) C.setGuard(room, 'b', Boolean(s), now); }
        step(); const t = (eyes ? now : body.playbackClock) - began;
        // (how far each sword's point goes in a frame, against his own body: a jump is a glitch)
        for (const id of ['a', 'b']) { const k = blade(id); if (!k) continue; const tip = k.root.worldToLocal(k.from.clone().addScaledVector(k.along, 0.94)); if (was[id] && tip.distanceTo(was[id]) > most[id][0]) most[id] = [+tip.distanceTo(was[id]).toFixed(2), +t.toFixed(3)]; was[id] = tip; }
        for (let s = 0; s < 3; s += 1) {
          const off = t - K.SWORD_STRIKE_TIMES[s];
          if (Math.abs(off - 0.02) <= 1 / 120 + 1e-6) {
            const his = blade('b'), mine = eyes ? { from: eye(), along: new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch)), reach: 2 } : blade('a');
            const local_ = eyes ? null : [mine.root.worldToLocal(mine.from.clone()).toArray(), mine.along.toArray()].map((v) => v.map((x) => +x.toFixed(3)));
            out.push({ s, kind: K.strikeKind(variant, s), gap: +Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z).toFixed(2), apart: apart(mine, his), local: local_ });
          }
        }
        if (view && every && t > 0 && n % every === 0) {
          const mid = new THREE.Vector3().addVectors(a.position, b.position).multiplyScalar(0.5);
          if (view === 'side') { cam.position.set(mid.x + 3.3, 1.75, mid.z + 0.5); cam.lookAt(mid.x, 1.15, mid.z); }
          else if (view === 'left') { cam.position.set(mid.x - 3.3, 1.75, mid.z + 0.5); cam.lookAt(mid.x, 1.15, mid.z); }
          else if (view === 'back') { cam.position.set(a.position.x + 1.1, 2, a.position.z + 1.7); cam.lookAt(b.position.x, 1.2, b.position.z); }
          else { cam.position.copy(eye()); cam.rotation.set(pitch, 0, 0); }
          renderer.render(scene, cam); const c = document.createElement('canvas'); c.width = 960; c.height = 540; c.getContext('2d').drawImage(renderer.domElement, 0, 0); shots.push([t, c]);
        }
        n += 1;
      }
      window.meetingShots = shots;
      return { most, out: out, events: events.map((e) => [e.type, e.strike, e.kind, +(e.at - began).toFixed(3)]) };
    };
  })()`);
  const view = option('--view', null), sheets = flag('--sheet');
  for (const gap of list('--gaps', '1.8,2.1,2.4')) for (const turn of list('--turn', '0')) for (const variant of list('--variant', '0,1')) {
    const eyes = view === 'eyes' || flag('--eyes');
    const args = { gap, turn: turn * Math.PI / 180, pitch: Number(option('--pitch', 0)) * Math.PI / 180, walk: flag('--walk'), parry: flag('--parry'), variant, view, plain: flag('--plain'), every: view ? Number(option('--every', 1)) : 0, eyes };
    const result = await game.evaluate(`window.meeting(${JSON.stringify(args)})`);
    console.log(`gap ${gap} turn ${turn} variant ${variant}`, JSON.stringify(result.events));
    console.log('   farthest a point goes in a frame (m, at):', JSON.stringify(result.most));
    for (const { kind, gap: off, apart, local } of result.out) console.log(`   kind ${kind}, ${off} m off: ${apart[0]} m apart (along his ${apart[1]}, the guard ${apart[2]}, height ${apart[3]})`, flag('--local') ? JSON.stringify(local) : '');
    if (sheets) {
      const at = list('--at', '0.3,0.36,0.4,0.43,0.48,0.56,1.0,1.06,1.1,1.13,1.18,1.26,1.7,1.76,1.8,1.83,1.88,1.96');
      const data = await game.evaluate(`(() => { const at = ${JSON.stringify(at)}, S = window.meetingShots, w = 480, h = 270, c = document.createElement('canvas'); c.width = w * 6; c.height = h * Math.ceil(at.length / 6); const g = c.getContext('2d'); g.font = '18px sans-serif'; at.forEach((t, k) => { const s = S.reduce((m, x) => Math.abs(x[0] - t) < Math.abs(m[0] - t) ? x : m); const x = (k % 6) * w, y = Math.floor(k / 6) * h; g.drawImage(s[1], x, y, w, h); g.fillStyle = '#fff'; g.fillText(s[0].toFixed(3), x + 8, y + 22); }); return c.toDataURL('image/jpeg', 0.9); })()`);
      const file = path.resolve('output/guard-meeting', `${option('--name', 'sheet')}-${view}-${gap}-${turn}-${variant}.jpg`);
      await writeFile(file, Buffer.from(data.split(',')[1], 'base64')); console.log('   ', file);
    }
    if (film) {
      await mkdir(film, { recursive: true });
      const count = await game.evaluate('window.meetingShots.length');
      for (let i = 0; i < count; i += 1) { const data = await game.evaluate(`window.meetingShots[${i}][1].toDataURL('image/jpeg', 0.92)`); await writeFile(path.join(film, `f${gap}-${variant}-${String(i).padStart(4, '0')}.jpg`), Buffer.from(data.split(',')[1], 'base64')); }
    }
  }
  if (game.errors.length) console.log('page errors:', game.errors.slice(0, 5));
} finally { await game.close(); }
