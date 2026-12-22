// Spells & Chivalry's chain seen from outside, frame by frame: the real simulation, the real third-person body, a
// stepped clock, and over it the blade the server cuts with (the thin line), laid out on one sheet
// (output/chivalry-chain). --view first: my own arms instead, the yellow dot where the server's blade is (the blade
// drawn should lie over it). Also says how far the sword shown is from that blade, in degrees, through each strike.
//
//   node scripts/chivalry-chain-sheet.mjs [--case standing|running|guarded|letgo|lettwo|twice|twicerun|twiceguard|all] [--camera side,front,top] [--spell fireball]
//                                         [--view first] [--from 0] [--to 2.4] [--frames 24] [--film dir] [--fps 30] [--slow 1]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { openGame } from './lib/browserGame.mjs';

const option = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const wanted = option('--case', 'all'), cameras = option('--camera', 'side,front,top').split(',');
const game = await openGame({ name: 'chivalry-chain', serverPort: Number(option('--port', 3211)), debugPort: Number(option('--debug', 9371)), size: [1600, 1000] });
try {
  await game.evaluate(`(async () => {
    const THREE = await import('three');
    const { RemotePlayers } = await import('/client/game/RemotePlayers.mjs');
    const { Room } = await import('/shared/sim/Room.mjs');
    const C = await import('/shared/sim/combat.mjs'), W = await import('/shared/sim/wire.mjs'), B = await import('/shared/src/blade.mjs');
    const K = await import('/shared/src/combat.mjs');
    const { VORTEX_BLADES } = await import('/client/game/vortexBlade.mjs');
    window.__ssRuntime?.stop?.();
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(640, 480); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true;
    const START = 10.7, flat = { floors: [{ center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], ramps: [], solids: [], abyssY: -9, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 40, y: 0, z: 40, yaw: 0 }] };
    const CAMERAS = { side: [[3.6, 1.7, -0.9], [0, 1, -0.6]], left: [[-3.6, 1.7, -0.9], [0, 1, -0.6]], front: [[1.5, 1.6, -4], [0, 1, 0]], back: [[-1.2, 1.9, 3.6], [0, 1.05, -0.6]], top: [[0.01, 5.6, 0.2], [0, 0.8, -0.3]] };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.chainStage = async ({ mode, spell, cameras, frames, from, to }) => {
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x59626e);
      scene.add(new THREE.HemisphereLight(0xe8eefc, 0x5a5048, 1.7));
      const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.position.set(3, 6, -4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); scene.add(sun, sun.target);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x7d7568, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      const grid = new THREE.GridHelper(18, 18, 0x9a9184, 0x8a8174); grid.position.y = 0.004; scene.add(grid);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffe14a, depthTest: false })); scene.add(line);
      const room = new Room('SHEET'); room.world = flat;
      const k = room.addPlayer({ id: 'k', name: 'K', token: 'k', ultimate: 'chivalry' }, 0); room.addPlayer({ id: 'me', name: 'M', token: 'm' }, 0); room.startMatch(3);
      for (const p of room.players.values()) { p.spawnProtectionUntil = 0; p.yaw = 0; p.input = { ...p.input, yaw: 0, pitch: 0 }; }
      k.position = { x: 0, y: 0, z: 0 }; k.prowess = 100; k.spell = spell; if (!/plain/.test(mode)) C.tryUltimate(room, 'k', 10);
      const body = new RemotePlayers(scene, 'me'); let now = 10.0, ms = 1000;
      const step = () => {
        now += 1 / 60; ms += 1000 / 60;
        k.input = { ...k.input, yaw: 0, pitch: 0, forward: /run/.test(mode) ? 1 : 0 };
        C.stepRoom(room, 1 / 60, now, flat); room.events.length = 0;
        body.pushSnapshot(W.serializeSnapshot(room, now, 'me'), ms); body.update(ms, 1 / 60);
      };
      step(); for (let i = 0; i < 200 && [...body.rigs.values()].some((s) => s.visualKind !== 'production' && !s.visualInstance); i += 1) { await wait(100); body.update(ms, 0); }
      while (now < START - 0.4) step();
      if (/guard/.test(mode)) C.setGuard(room, 'k', true, now);
      while (now < START) step();
      C.beginAttack(room, 'k', now); const began = now, shell = body.rigs.get('k'), shots = [], off = [], motion = [], bones = {}, m = new THREE.Vector3(); let was = null;
      const hold = /letgo/.test(mode) ? 0.1 : /lettwo/.test(mode) ? 0.9 : /twice/.test(mode) ? 3.8 : 1.7, cam = new THREE.PerspectiveCamera(38, 4 / 3, 0.05, 60), tip = new THREE.Vector3(), grip = new THREE.Vector3();
      const at = (i) => from + (to - from) * i / Math.max(1, frames - 1); let next = 0;
      while (next < frames && now < began + 6) {
        if (k.attackHeld && now > began + hold) C.endAttack(room, 'k', now);
        step();
        const t = body.playbackClock - began;
        // the server's blade at this moment (the thin line)
        let on = null;
        for (let s = 0; s < 3; s += 1) { const dt = (t >= 2.08 && k.attackStartedAt > began + 1 ? t - 2.08 : t) - K.SWORD_STRIKE_TIMES[s], span = K.strikeSpan(s + 3, false); if (dt >= -span.early - 0.001 && dt <= span.late + 0.001) on = { s, dt }; }
        shell.root.updateMatrixWorld(true);
        const socket = shell.visualInstance.sockets.sword; socket.localToWorld(grip.set(0, 0, 0)); socket.localToWorld(tip.set(...VORTEX_BLADES.thirdPerson.aim));
        // (how far each part of him goes in a frame, less the ground he covers: a jump is several times its neighbours)
        const now_ = { hand: grip.clone(), tip: socket.localToWorld(m.set(...VORTEX_BLADES.thirdPerson.aim).multiplyScalar(1.1)).clone() };
        for (const name of ['pelvis', 'head', 'hand.L', 'foot.L', 'foot.R']) now_[name] = (bones[name] ??= shell.visualInstance.animator.bones.get(name.replace('.', '')) ?? shell.visualInstance.animator.bones.get(name))?.getWorldPosition(new THREE.Vector3());
        for (const v of Object.values(now_)) v?.sub(shell.root.position);
        if (was) motion.push([+t.toFixed(3), ...Object.keys(now_).map((n) => (now_[n] ? +(now_[n].distanceTo(was[n]) * 100).toFixed(1) : -1))]); was = now_;
        line.visible = Boolean(on);
        if (on) {
          const p = shell.root.position, d = B.bladeDirection(on.s + 3, on.dt, B.aimFrame(0, 0)), eye = 1.3;
          line.geometry.setFromPoints([new THREE.Vector3(p.x, p.y + eye, p.z), new THREE.Vector3(p.x + d.x * 2.6, p.y + eye + d.y * 2.6, p.z + d.z * 2.6)]);
          const seen = Math.atan2(tip.x - grip.x, -(tip.z - grip.z)), cut = Math.atan2(d.x, -d.z);
          off.push([on.s, +on.dt.toFixed(3), Math.round(Math.atan2(Math.sin(seen - cut), Math.cos(seen - cut)) * 180 / Math.PI), Math.round((Math.atan2(tip.y - grip.y, Math.hypot(tip.x - grip.x, tip.z - grip.z)) - Math.asin(d.y)) * 180 / Math.PI)]);
        }
        while (next < frames && t >= at(next) - 1e-6) {
          const p = shell.root.position, row = [];
          floor.position.set(p.x, 0, p.z); grid.position.set(Math.round(p.x), 0.004, Math.round(p.z)); sun.position.set(p.x + 3, 6, p.z - 4); sun.target.position.copy(p);
          for (const name of cameras) {
            const [eye, look] = CAMERAS[name]; cam.position.set(p.x + eye[0], eye[1], p.z + eye[2]); cam.lookAt(p.x + look[0], look[1], p.z + look[2]);
            renderer.render(scene, cam); const c = document.createElement('canvas'); c.width = 640; c.height = 480; c.getContext('2d').drawImage(renderer.domElement, 0, 0); row.push(c);
          }
          shots.push([t, row]); next += 1;
        }
      }
      window.chainShots = shots; return { off, motion, clip: [...shell.visualInstance.animator.actions.keys()].includes('Chivalry_Chain') };
    };
    window.armsStage = async ({ mode, spell, frames, from, to }) => {
      const { WeaponView } = await import('/client/game/WeaponView.mjs'), { VIEW_LAYER, everywhere } = await import('/client/game/viewLayers.mjs');
      const { combatActionPolicy } = await import('/shared/src/combatActionPolicy.mjs');
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x59626e);
      scene.add(everywhere(new THREE.HemisphereLight(0xe8eefc, 0x5a5048, 1.7))); const sun = everywhere(new THREE.DirectionalLight(0xfff0dc, 2.4)); sun.position.set(3, 6, 4); scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x7d7568, roughness: 1 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
      const grid = new THREE.GridHelper(60, 60, 0x9a9184, 0x8a8174); grid.position.y = 0.004; scene.add(grid);
      const foe = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 4, 12), new THREE.MeshStandardMaterial({ color: 0x4a5560 })); foe.position.set(0, 0.9, -4.4); scene.add(foe);
      const camera = new THREE.PerspectiveCamera(78, 4 / 3, 0.05, 180); camera.rotation.order = 'YXZ'; scene.add(camera);
      let now = 20; const weapon = new WeaponView(camera, { now: () => now });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe14a, depthTest: false })); dot.layers.set(VIEW_LAYER); dot.renderOrder = 99; scene.add(dot);
      const player = { id: 'me', alive: true, spell, preparedSpells: ['fireball', 'frostfire', 'gale'], ultimateState: { id: 'chivalry', phase: 'active', commitAt: 19, until: 90 }, staggerUntil: 0 };
      const step = () => {
        now += 1 / 60; weapon.setCombatPolicy(combatActionPolicy(player, now), player, now);
        const m = weapon.update(now, 1 / 60, { speed: /run/.test(mode) ? 7 : 0, grounded: true, yaw: 0, pitch: 0, serverNow: now });
        camera.position.set(0, 1.62 + m.camera.y, 0); camera.rotation.set(m.camera.pitch, m.camera.yaw ?? 0, m.camera.roll);
      };
      for (let i = 0; i < 300 && !weapon.productionInstance; i += 1) { await wait(100); step(); }
      if (/guard/.test(mode)) weapon.setGuard(true);
      for (let i = 0; i < 90; i += 1) step();
      weapon.setAttack(true); const began = now, off = [], shots = [], jumps = []; let next = 0, last = null;
      const hold = /letgo/.test(mode) ? 0.1 : /lettwo/.test(mode) ? 0.9 : /twice/.test(mode) ? 3.8 : 1.7, at = (i) => from + (to - from) * i / Math.max(1, frames - 1), grip = new THREE.Vector3(), tip = new THREE.Vector3();
      while (next < frames && now < began + 6) {
        if (weapon.attackButton && now > began + hold) weapon.setAttack(false);
        step(); scene.updateMatrixWorld(true);
        const t = now - began, socket = weapon.productionInstance.sockets.sword;
        socket.localToWorld(grip.set(0, 0, 0)); socket.localToWorld(tip.set(...VORTEX_BLADES.firstPerson.aim).multiplyScalar(1.05)); const inView = tip.clone().sub(grip).normalize();
        // (how far hand and blade go in a frame, in the arms' own frame: a jump is several times its neighbours)
        const own = weapon.group.worldToLocal(grip.clone()), way = weapon.group.worldToLocal(tip.clone()).sub(own).normalize();
        if (last) jumps.push([+t.toFixed(3), +(own.distanceTo(last[0]) * 100).toFixed(1), Math.round(way.angleTo(last[1]) * 180 / Math.PI)]); last = [own, way];
        dot.visible = false; const lap = t >= 2.08 && /twice/.test(mode) ? t - 2.08 : t;
        for (let s = 0; s < 3; s += 1) {
          const dt = lap - K.SWORD_STRIKE_TIMES[s], span = K.strikeSpan(s + 3, false); if (dt < -span.early - 1e-3 || dt > span.late + 1e-3) continue;
          const d = B.bladeDirection(s + 3, dt, B.aimFrame(0, 0)), v = new THREE.Vector3(d.x, d.y, d.z), eye = new THREE.Vector3(0, 1.62, 0); dot.visible = d.z < -0.2; dot.position.copy(eye).addScaledVector(v, 1.4);
          let best = 180; for (let j = 0; j <= 40; j += 1) best = Math.min(best, grip.clone().lerp(tip, j / 40).sub(eye).angleTo(v) * 180 / Math.PI); off.push([s, dt, Math.round(best), Math.round(Math.asin(inView.y) * 180 / Math.PI)]);
        }
        while (next < frames && t >= at(next) - 1e-6) {
          renderer.autoClear = false; renderer.clear(); camera.layers.set(0); renderer.render(scene, camera); renderer.clearDepth(); const bg = scene.background; scene.background = null; camera.layers.set(VIEW_LAYER); renderer.render(scene, camera); scene.background = bg; renderer.autoClear = true;
          const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); g.drawImage(renderer.domElement, 0, 0); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(319, 235, 2, 10); g.fillRect(315, 239, 10, 2); shots.push([t, [c]]); next += 1;
        }
      }
      window.chainShots = shots; return { off, clip: true, jumps };
    };
    window.chainSheet = (first, count, across) => {
      const w = Math.floor(1600 / across), h = w * 3 / 4, shown = window.chainShots.slice(first, first + count).flatMap(([t, row]) => row.map((c) => [t, c]));
      const sheet = document.createElement('canvas'); sheet.width = 1600; sheet.height = Math.ceil(shown.length / across) * h; const g = sheet.getContext('2d');
      shown.forEach(([t, c], i) => { const x = (i % across) * w, y = Math.floor(i / across) * h; g.drawImage(c, x, y, w, h); g.fillStyle = '#fff'; g.font = '18px sans-serif'; g.fillText(t.toFixed(3), x + 8, y + 22); });
      return sheet.toDataURL('image/jpeg', 0.9).split(',')[1];
    };
    window.chainFrame = (i) => window.chainShots[i][1][0].toDataURL('image/jpeg', 0.92).split(',')[1];
  })()`);
  const film = option('--film', null), from = Number(option('--from', 0)), to = Number(option('--to', 2.4));
  for (const mode of ['standing', 'running', 'guarded', 'letgo', 'lettwo', 'twice', 'twicerun', 'twiceguard', 'plain-twice', 'plain-twice-run', 'plain-letgo', 'plain-lettwo', 'plain-twice-guard']) {
    if (wanted !== 'all' && !wanted.split(',').includes(mode)) continue;
    const frames = film ? Math.round((to - from) * Number(option('--fps', 30)) * Number(option('--slow', 1))) : Number(option('--frames', 24));
    const first = option('--view', 'third') === 'first'; if (first) cameras.length = 1;
    const { off, clip, jumps, motion } = await game.evaluate(`${first ? 'armsStage' : 'chainStage'}(${JSON.stringify({ mode, spell: option('--spell', 'fireball'), cameras: film ? cameras.slice(0, 1) : cameras, frames, from, to })})`);
    console.log(mode, clip ? '' : 'NO CLIP', [0, 1, 2].map((s) => `strike ${s + 1}: ${off.filter((o) => o[0] === s).map((o) => `${o[2]}/${o[3]}`).join(' ')}`).join('  |  '));
    if (motion) await writeFile(path.join(game.pictures, `motion-${mode}.json`), JSON.stringify(motion));
    if (jumps) await writeFile(path.join(game.pictures, `motion-first-${mode}.json`), JSON.stringify(jumps));
    if (motion) console.log('  a frame, cm (hand tip pelvis head hand.L foot.L foot.R), the roughest:', motion.map((r, i) => [r, i > 1 && i < motion.length - 2 ? Math.max(...[1, 2, 3, 4, 5, 6, 7].map((c) => (r[c] - Math.max(motion[i - 1][c], motion[i + 1][c])) / (c === 2 ? 2.5 : 1))) : 0]).filter(([, j]) => j > 4).map(([r]) => r.join('/')).join('  '));
    if (jumps && process.argv.includes('--jumps')) console.log('  hand cm / blade deg a frame:', jumps.map((j) => `${j[0]}:${j[1]}/${j[2]}`).join(' '));
    if (film) {
      await mkdir(film, { recursive: true });
      for (let i = 0; i < frames; i += 1) await writeFile(path.join(film, `r-${String(i).padStart(4, '0')}.jpg`), Buffer.from(await game.evaluate(`chainFrame(${i})`), 'base64'));
      continue;
    }
    const across = cameras.length === 1 ? 4 : cameras.length * 2, each = cameras.length === 1 ? 12 : 8;
    for (let i = 0, n = 0; i < frames; i += each, n += 1) await writeFile(path.join(game.pictures, `${first ? 'first-' : ''}${mode}-${n}.jpg`), Buffer.from(await game.evaluate(`chainSheet(${i}, ${each}, ${across})`), 'base64'));
  }
  if (game.errors.length) console.log('page errors:', game.errors.slice(0, 5));
} finally { await game.close(); }
