// The pictures CrazyGames asks for, taken from the game itself: the Spellblade in Decideyard, with room left for the
// title (tools add it afterwards). Every shot is a line in crazygames/covers.json: a clip and a moment for the body, and,
// where the game has no such pose, another clip for the spell arm (arm), the way its palm and fingers face (palmTo, fingers), a point for the
// blade to aim at (aim), how far it is rolled (edge) and small turns of single bones (bend).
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
    // (made before the hand it belongs in, the menu's own flame can be left out of it)
    if (m.armoryElemental && m.spellOrb) {
      m.spellOrb.add(m.armoryElemental); m.armoryElemental.userData.update(1.3);
      m.armoryElemental.children[0].material.color.setHex(0xffb060); m.armoryElemental.children[1].material.color.setHex(0xff6a14);
    }
    const clouds = m.scene.getObjectByName('horizon-clouds'); // (they would lie behind the flame)
    if (clouds) clouds.visible = false;
    const root = m.assetInstance.root, bones = {}; let blade = null;
    root.traverse((o) => { if (o.isBone) bones[o.name] ??= o; if (o.isSkinnedMesh && /^HeroSword/.test(o.name)) blade ??= o; });
    const bone = (name) => bones[name] ?? bones[name.replace(/\\./g, '')];
    const V = () => m.camera.position.clone(), Q = () => bones.head.quaternion.clone(), update = () => m.scene.updateMatrixWorld(true);
    const spellArm = Object.values(bones).filter((b) => /(clavicle|pauldron|upper_arm|elbow|forearm|hand|finger.*|thumb.*)[._]?L$/.test(b.name));
    // turns a bone so that what points along from points along to (both in the world)
    const swing = (b, from, to, by = 1) => {
      const turn = Q().identity().slerp(Q().setFromUnitVectors(from, to), by);
      b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(turn).multiply(b.getWorldQuaternion(Q())));
    };
    let point = null; // the sword's point, in its socket
    const pose = (s) => {
      const a = m.assetInstance.animator, hold = (clip, time) => { for (let i = 0; i < 40; i += 1) a.apply({ clip, loop: false, time }, 1 / 30); };
      let kept = [];
      if (s.arm) { hold(s.arm.clip, s.arm.time); kept = spellArm.map((b) => [b, b.quaternion.clone()]); }
      hold(s.clip, s.time);
      for (const [b, q] of kept) b.quaternion.copy(q);
      for (const [name, [x, y, z]] of Object.entries(s.bend ?? {})) { const b = bone(name), e = b.rotation.clone(); e.set(x, y, z); b.quaternion.multiply(Q().setFromEuler(e)); }
      update();
      if (s.aim) {
        const socket = bone('socket_sword');
        if (!point) {
          blade.skeleton.update(); point = V().set(0, 0, 0);
          const at = blade.geometry.attributes.position;
          for (let i = 0; i < at.count; i += 1) { const v = V().fromBufferAttribute(at, i); blade.applyBoneTransform(i, v); blade.localToWorld(v); socket.worldToLocal(v); if (v.length() > point.length()) point.copy(v); }
        }
        const grip = socket.getWorldPosition(V()), hand = bone('hand.R'), along = m.stage.localToWorld(V().set(...s.aim)).sub(grip).normalize();
        swing(hand, socket.localToWorld(point.clone()).sub(grip).normalize(), along);
        if (s.edge) { // and rolls the blade about its own length, to show its flat
          update();
          const half = Math.sin(s.edge / 2), roll = Q().set(along.x * half, along.y * half, along.z * half, Math.cos(s.edge / 2));
          hand.quaternion.copy(hand.parent.getWorldQuaternion(Q()).invert().multiply(roll).multiply(hand.getWorldQuaternion(Q())));
        }
      }
      if (s.palmTo) {
        const socket = bone('socket_sorcery'), arm = bone('forearm.L'), rest = arm.quaternion.clone();
        const heading = (p) => m.stage.localToWorld(V().set(...p)).sub(m.stage.localToWorld(V().set(0, 0, 0))).normalize();
        const goal = heading(s.palmTo);
        const facing = () => { update(); return socket.localToWorld(V().set(0, 1, 0)).sub(socket.getWorldPosition(V())).normalize(); };
        const twist = (angle) => arm.quaternion.copy(rest).multiply(Q().set(0, Math.sin(angle / 2), 0, Math.cos(angle / 2)));
        let best = -2, angle = 0;
        for (let i = -16; i <= 16; i += 1) { twist(i / 10); const d = facing().dot(goal); if (d > best) { best = d; angle = i / 10; } }
        twist(angle);
        const hand = bone('hand.L');
        swing(hand, facing(), goal);
        if (s.fingers) {
          const palm = facing(), flat = (v) => v.addScaledVector(palm, -v.dot(palm)).normalize();
          swing(hand, flat(bone('finger_middle_1.L').getWorldPosition(V()).sub(hand.getWorldPosition(V()))), flat(heading(s.fingers)));
        }
        m.spellOrb?.position.set(0, s.lift ?? .06, 0);
      }
    };
    globalThis.shoot = (s, W, H) => {
      const r = m.renderer, c = m.camera, k = m.characterRoot;
      r.setPixelRatio(1); r.setSize(W, H, false);
      k.position.set(...(s.at ?? [0, 0, 0])); k.rotation.set(0, Math.PI + (s.turn ?? 0), 0);
      m.stage.updateMatrixWorld(true); pose(s);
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
