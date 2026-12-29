// Spells & Chivalry as it is played: a real browser, the real practice yard, the server's own rules, from inside the
// helm (--view mine) or watching another knight do it to a third (--view his), a take for each spell. Frames to a folder, and one sheet of them.
//
// --with puts more knights about him: right,ahead of the striker in metres, a pair for each ("0,3.6;-1.8,1.6").
//
//   node scripts/chivalry-match-film.mjs [--away 3.6 (how far from me he fights another)] [--with "0,3.6;-1.8,1.6"] [--view mine|his] [--spell fireball,gale] [--near 2|far] [--film dir] [--secs 2.4] [--from 0.3] [--to 2.1] [--frames 20] [--across 4]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { openGame, until, wait } from './lib/browserGame.mjs';

const option = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const view = option('--view', 'mine'), spells = option('--spell', 'fireball').split(','), near = option('--near', '2'), secs = Number(option('--secs', 2.4)), film = option('--film', null), others = option('--with', '').split(';').filter(Boolean).map((pair) => pair.split(',').map(Number));
const [from, to, frames, across] = [['--from', 0.3], ['--to', 2.1], ['--frames', 20], ['--across', 4]].map(([name, usual]) => Number(option(name, usual)));
const game = await openGame({ name: 'chivalry-match', serverPort: 3198, debugPort: 9358 });
try {
  await until(() => game.evaluate("document.querySelector('#loading-veil')?.classList.contains('done')"), 'the menu', { timeout: 120_000 });
  await game.evaluate("document.querySelector('[data-tutorial-onboarding-skip]')?.click()");
  await game.evaluate("window.__ssLink.startInspectionPractice('Chivalry','castleward'); window.__ssLink.arenaReady(true)");
  await until(() => game.evaluate('Boolean(window.__ssLink?.playingLocally && window.__ssRuntime?.playing && window.__ssRuntime?.localAuth)'), 'the yard', { timeout: 120_000 });
  await wait(2500);
  for (const spell of spells) {
  const result = await game.evaluate(`(async () => {
    const C = await import('/shared/sim/combat.mjs');
    const L = window.__ssLink, R = window.__ssRuntime, room = L.local.room, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const again = Boolean(window.shots);
    if (!again) { L.practiceRemoveDummy(); await sleep(300); L.practiceSpawnDummy('PASSIVE'); await sleep(900); }
    document.querySelector('#practice-drawer-close')?.click(); R.setInspectionUiMode?.('clean');
    const me = room.players.get(L.playerId), him = [...room.players.values()].find((p) => p.actorKind === 'dummy' && p.id !== 'third'), mine = ${view === 'mine'};
    him.practiceMode = 'STAGED'; him.health = me.health = 100;
    // (the one before let out, and its burn and chill with it)
    for (const p of [me, him]) { p.ultimateState = null; p.recoverUntil = -Infinity; p.staggerUntil = -Infinity; p.health = 100; }
    const third = mine ? null : room.players.get('third') ?? room.addServerActor({ id: 'third', name: 'The Struck', actorKind: 'dummy', spell: 'fireball' }, L.local.now());
    if (third) { third.practiceMode = 'STAGED'; third.health = 100; third.guarding = false; }
    const who = mine ? me : him;
    const others = ${JSON.stringify(others)}.map(([right, ahead], i) => ({ right, ahead, body: room.players.get('other' + i) ?? room.addServerActor({ id: 'other' + i, name: 'Another ' + (i + 1), actorKind: 'dummy', spell: 'fireball' }, L.local.now()) }));
    for (const { body } of others) { body.practiceMode = 'STAGED'; body.guarding = false; body.burn = null; body.chill = null; }
    // (out on the open green, clear of the wall one comes in behind)
    if (!again) me.position = { ...me.position, x: me.position.x + 5 }; await sleep(300);
    const x = me.position.x, z = me.position.z, y = me.position.y;
    const away = ${Number(option('--away', 3.6))}, gap = ${near === 'far' ? 9 : Number(near)};
    R.input.enabled = true; R.input.pointerLocked = true; R.input.yaw = 0; R.input.pitch = mine ? -0.04 : -0.09;
    // (watching him, he stands across my view and strikes from my left to my right)
    const hold = () => { if (mine) { him.position = { x, y, z: z - gap }; him.yaw = Math.PI; } else { him.position = { x: x - 1.5, y, z: z - away }; him.yaw = -Math.PI / 2; third.position = { x: x - 1.5 + gap, y, z: z - away }; third.yaw = Math.PI / 2; third.velocity = { x: 0, y: 0, z: 0 }; } him.velocity = { x: 0, y: 0, z: 0 }; him.input = { ...him.input, yaw: him.yaw, pitch: 0, forward: 0, right: 0 }; him.health = Math.max(him.health, 100);
      for (const { right, ahead, body } of others) { body.position = mine ? { x: x + right, y, z: z - ahead } : { x: x - 1.5 + ahead, y, z: z - away + right }; body.yaw = mine ? Math.PI : Math.PI / 2; body.velocity = { x: 0, y: 0, z: 0 }; body.input = { ...body.input, yaw: body.yaw, pitch: 0, forward: 0, right: 0 }; body.health = Math.max(body.health, 100); } };
    if (!mine) R.weapon.group.scale.setScalar(1e-4);
    hold(); const pin = setInterval(hold, 15); await sleep(900);
    who.ultimate = 'chivalry'; who.prowess = 100; who.spell = '${spell}'; who.preparedSpells = [...new Set(['${spell}', 'fireball', 'frostfire', 'gale'])].slice(0, 3);
    const took = C.tryUltimate(room, who.id, L.local.now()); await sleep(1100);
    const events = [], listen = (b) => { for (const e of b.events) if (/^(sword|bladeCast|projectile|gale|lineConduct|steelOn|damage|elemental)/.test(e.type)) events.push([e.type, Number((e.at - began).toFixed(3)), e.spell ?? e.kind ?? null, e.targetId ?? e.victimId ?? null]); };
    const began = L.serverNow(), shots = [], cv = R.renderer.domElement; L.on('events', listen);
    const press = (type, code) => document.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    if (mine) press('keydown', 'KeyF'); else C.beginAttack(room, him.id, L.local.now());
    await new Promise((done) => { const grab = () => {
      const t = L.serverNow() - began, c = document.createElement('canvas'); c.width = 960; c.height = 540; c.getContext('2d').drawImage(cv, 0, 0, 960, 540); shots.push([t, c]);
      if (t < ${secs}) requestAnimationFrame(grab); else done();
    }; requestAnimationFrame(grab); });
    if (mine) press('keyup', 'KeyF'); else C.endAttack(room, him.id, L.local.now()); clearInterval(pin); L.off?.('events', listen); await sleep(1500);
    window.shots = shots;
    window.sheetOf = (from, to, n, across) => { const picks = Array.from({ length: n }, (_, i) => { const at = from + (to - from) * i / (n - 1); return shots.reduce((a, b) => Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a); }); const w = 1600 / across, h = w * 9 / 16, s = document.createElement('canvas'); s.width = 1600; s.height = Math.ceil(n / across) * h; const g = s.getContext('2d'); picks.forEach(([t, c], k) => { const px = (k % across) * w, py = Math.floor(k / across) * h; g.drawImage(c, px, py, w, h); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(t.toFixed(3), px + 8, py + 20); }); return s.toDataURL('image/jpeg', 0.9).split(',')[1]; };
    return { took, frames: shots.length, events };
  })()`);
  console.log(view, spell, JSON.stringify(result));
  await writeFile(path.join(game.pictures, `${view}-${spell}-${near}.jpg`), Buffer.from(await game.evaluate(`sheetOf(${from}, ${to}, ${frames}, ${across})`), 'base64'));
  if (film) {
    const into = spells.length > 1 ? path.join(film, spell) : film; await mkdir(into, { recursive: true }); await writeFile(path.join(into, 'events.json'), JSON.stringify(result.events));
    const count = Math.round(secs * 30);
    for (let i = 0; i < count; i += 1) await writeFile(path.join(into, `g${String(i).padStart(5, '0')}.jpg`), Buffer.from(await game.evaluate(`(() => { const at = ${i / 30}; const c = shots.reduce((a, b) => Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a)[1]; return c.toDataURL('image/jpeg', 0.92).split(',')[1]; })()`), 'base64'));
  }
  }
  if (game.errors.length) console.log('page errors:', game.errors.slice(0, 5));
} finally { await game.close(); }
