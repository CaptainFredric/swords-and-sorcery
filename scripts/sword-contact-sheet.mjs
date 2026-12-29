// What a sword contact looks like from inside the helm, frame by frame: a real browser, the real practice yard, the
// blade met by a guard or a body, every frame round the contact laid out on one sheet (output/sword-contacts).
//
//   node scripts/sword-contact-sheet.mjs [--case my-cut-guarded|his-cut-guarded|my-cut-lands|all] [--large] [--until 0.9]
import { openGame, until, wait } from './lib/browserGame.mjs';

const option = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const CASES = {
  'my-cut-guarded': { dummy: 'GUARDING', attacker: 'me' },
  'my-cut-lands': { dummy: 'PASSIVE', attacker: 'me' },
  'his-cut-guarded': { dummy: 'PASSIVE', attacker: 'him' },
};
const wanted = option('--case', 'all'), until_ = Number(option('--until', 0.9));
const game = await openGame({ name: 'sword-contacts', serverPort: 3197, debugPort: 9357 });
try {
  await until(() => game.evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"), 'the menu', { timeout: 120_000 });
  await game.evaluate("document.querySelector('[data-tutorial-onboarding-skip]')?.click()");
  await game.evaluate("window.__ssLink.startInspectionPractice('Sword Audit','castleward'); window.__ssLink.arenaReady(true)");
  await until(() => game.evaluate('Boolean(window.__ssLink?.playingLocally && window.__ssRuntime?.playing && window.__ssRuntime?.localAuth)'), 'the yard', { timeout: 120_000 });
  await wait(3000);
  for (const [name, { dummy, attacker }] of Object.entries(CASES)) {
    if (wanted !== 'all' && wanted !== name) continue;
    const large = process.argv.includes('--large'); // (four frames round the contact, big)
    const result = await game.evaluate(`(async () => {
      const C = await import('/shared/sim/combat.mjs');
      const L = window.__ssLink, R = window.__ssRuntime, room = L.local.room, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      L.practiceRemoveDummy(); await sleep(300); L.practiceSpawnDummy('${dummy}'); await sleep(900);
      document.querySelector('#practice-drawer-close')?.click(); R.setInspectionUiMode?.('clean');
      const me = room.players.get(L.playerId), him = [...room.players.values()].find((p) => p.actorKind === 'dummy');
      const mine = ${attacker === 'me'};
      if (!mine) him.practiceMode = 'STAGED';
      R.input.enabled = true; R.input.pointerLocked = true; R.input.yaw = 0; R.input.pitch = -0.04;
      const place = () => { him.position.x = me.position.x; him.position.z = me.position.z - 2; him.position.y = me.position.y; him.yaw = Math.PI; him.input = { ...him.input, yaw: Math.PI, pitch: 0, forward: 0, right: 0 }; };
      place(); await sleep(700); place();
      const press = (type, code) => document.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      if (!mine) { press('keydown', 'KeyG'); await sleep(600); }
      const events = [], listen = (b) => { for (const e of b.events) if (/^(sword|block|parry|damage|guardBreak)/.test(e.type)) events.push([e.type, Number(e.at.toFixed(3)), e.quality ?? null]); };
      L.on('events', listen);
      const began = L.serverNow(), frames = [], cv = R.renderer.domElement;
      if (mine) { press('keydown', 'KeyF'); setTimeout(() => press('keyup', 'KeyF'), 60); }
      else { C.beginAttack(room, him.id, L.local.now()); if (${until_} < 1) C.endAttack(room, him.id, L.local.now()); else setTimeout(() => C.endAttack(room, him.id, L.local.now()), 1700); }
      await new Promise((done) => { const grab = () => {
        const t = L.serverNow() - began;
        if (t > 0.34 && t < ${until_ - 0.04}) { const c = document.createElement('canvas'); c.width = 800; c.height = 450; c.getContext('2d').drawImage(cv, 0, 0, 800, 450); frames.push([t, c]); }
        if (t < ${until_}) requestAnimationFrame(grab); else done();
      }; requestAnimationFrame(grab); });
      if (!mine) press('keyup', 'KeyG');
      const big = ${large}, across = big ? 2 : 4, w = 1600 / across, h = 900 / across;
      const step = Math.max(1, Math.ceil(frames.length / 16)), shown = big ? frames.filter(([t]) => t > 0.39).filter((_, i) => i % 2 === 0).slice(0, 4) : frames.filter((_, i) => i % step === 0).slice(0, 16);
      const sheet = document.createElement('canvas'); sheet.width = 1600; sheet.height = 900; const g = sheet.getContext('2d');
      shown.forEach(([t, c], k) => { const x = (k % across) * w, y = Math.floor(k / across) * h; g.drawImage(c, x, y, w, h); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(t.toFixed(3) + ' s', x + 8, y + 20); });
      document.querySelector('#sword-sheet')?.remove(); sheet.id = 'sword-sheet'; sheet.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99999;background:#000'; document.body.append(sheet);
      return { frames: frames.length, events: events.map(([type, at, q]) => [type, Number((at - began).toFixed(3)), q]) };
    })()`);
    console.log(name, JSON.stringify(result));
    await game.shot(`${name}${large ? '-large' : ''}.png`);
    await game.evaluate("document.querySelector('#sword-sheet')?.remove()");
  }
  if (game.errors.length) console.log('page errors:', game.errors.slice(0, 5));
} finally { await game.close(); }
