import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { bannerSlope, breakUp, composeName, createUltimateName, hasNameArt, layBlocks, whirled } from './ultimateNames.mjs';

const ctx = () => new Proxy({ drawn: 0 }, { get: (t, k) => k in t ? t[k] : (...a) => { if (k === 'drawImage') t.drawn += 1; for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${String(k)} ${a}`); return k === 'measureText' ? { width: a[0].length * 50 } : { addColorStop() {} }; }, set: (t, k, v) => { t[k] = v; return true; } });
const make = (width, height) => ({ width, height, getContext: ctx });

test('every ultimate is named in its own way: letters of its own, or a banner', () => {
  for (const id of Object.keys(ULTIMATES)) assert.ok(hasNameArt(id), id);
});

test('each name is whole while it is read, and over soon after', () => {
  for (const [id, element, letters] of [['sunder', '', 18], ['vortex', 'fire', 13], ['vortex', 'frost', 13], ['vortex', 'gale', 13], ['one_hit_of_wonders', '', 19]]) {
    const reel = composeName(id, { width: 200, element, make });
    assert.ok(reel.seconds <= 1.8, id);
    const read = ctx(); reel.at(read, 0.7); assert.equal(read.drawn, letters, `${id}: every letter, once`);
    for (let t = 0; t <= reel.seconds; t += 1 / 60) reel.at(ctx(), t);
  }
});

test('the banner: open, slack in the wind, then a whip down it from the pole that leaves it nearly straight, and it waves still', () => {
  const reel = composeName('chivalry', { width: 200, make }); assert.ok(reel.seconds <= 2.3);
  for (let t = 0; t <= reel.seconds; t += 1 / 60) reel.at(ctx(), t);
  const steepest = (t, from = 0, to = 1) => { let most = 0, at = 0; for (let u = from; u <= to; u += 0.01) { const s = Math.abs(bannerSlope(u, t)); if (s > most) { most = s; at = u; } } return { most, at }; };
  const wave = Math.max(...[0.7, 0.76, 0.82, 0.88].map((t) => steepest(t).most)), early = steepest(1.02), late = steepest(1.14);
  assert.ok(early.most > wave * 1.4 && late.most > wave * 1.4 && late.at > early.at + 0.2, 'one great wave, running outward');
  assert.ok(steepest(1.2, 0.2, 0.55).most < wave * 0.5, 'drawn straight behind it');
  assert.ok(steepest(1.75).most > wave * 0.45, 'and waving again');
});

test('the block letters fill the width they are given, and break into whole pieces', () => {
  const { letters } = layBlocks([{ text: 'SUNDER' }, { text: 'ALL THAT RUSTS' }], 200);
  for (const line of [0, 1]) { const row = letters.filter((l) => l.line === line), last = row.at(-1); assert.ok(Math.abs(row[0].x) < 1e-6 && Math.abs(last.x + last.w - 200) < 1e-6); }
  for (const l of letters) assert.equal(breakUp(l, 4).length, 4);
});

test('a Ballet\'s letters end their turn where they belong, and are gone when they have flown', () => {
  for (const [i, dx] of [[0, -80], [5, 10], [12, 80]]) {
    const home = whirled(dx, -20, i, 13, 0.7, 100); assert.ok(Math.abs(home.x - dx) < 1e-6 && Math.abs(home.y + 20) < 1e-6 && home.alpha === 1 && Math.abs(home.lean) < 1e-9);
    assert.ok(whirled(dx, -20, i, 13, 1.75, 100).alpha < 0.02);
  }
});

test('nothing of Spells & Chivalry is left behind: its banner fades in its own dress, and its hidden panel is hidden', async () => {
  const [hud, css] = await Promise.all(['./HUD.mjs', './preparedSpells.css'].map((p) => readFile(new URL(p, import.meta.url), 'utf8')));
  assert.doesNotMatch(hud, /className = 'status-flash'/);
  assert.match(css, /\.prepared-spells\[hidden\][^{]*\{ display:none !important; \}/);
});

test('a Disasterpiece\'s name keeps his clock: bare stone, lit as he is, whole until he comes through it, and then in pieces', async () => {
  const [{ pieceBeats }, { lights }, { shatterAt }] = await Promise.all(['../../shared/src/disasterpiece.mjs', '../game/disasterpieceView.mjs', '../game/disasterpieceFilm.mjs'].map((p) => import(p)));
  const reel = composeName('disasterpiece', { width: 600, make });
  for (const tiers of [{}, { frost: 1 }, { fire: 2, frost: 1, gale: 2 }, { fire: 2, frost: 2, lightning: 2, gale: 2, steel: 2 }]) {
    const beats = pieceBeats(tiers), breaks = shatterAt(beats), drawn = (since, still) => { const c = ctx(); reel.scene(c, { since, beats, lights: lights(beats, since), breaks }, still); return c.drawn; };
    assert.ok(breaks > beats.leap && breaks < beats.cut, 'as he comes through');
    assert.ok(drawn(0.6) === 13, 'thirteen letters of stone'); assert.ok(drawn(breaks - 0.01) >= 13 && drawn(breaks - 0.01) <= 26);
    assert.ok(drawn(breaks + 0.05) >= 65, 'five pieces of each');
    for (let t = 0; t < beats.free; t += 1 / 60) { drawn(t); drawn(t, true); }
  }
});

test('the champion\'s is his own: a book that opens, is written in, read, and shut', () => {
  const reel = composeName('champion', { width: 300, make }); assert.ok(reel.seconds <= 3 && reel.height < 300);
  const drawn = (t) => { const c = ctx(); reel.at(c, t); return c.drawn; };
  assert.equal(drawn(0.2), 2, 'two blank pages'); assert.ok(drawn(1.6) > 5, 'and a blade, and the two words'); assert.equal(drawn(2.75), 3, 'the words gone from it before it goes');
  for (let t = 0; t <= reel.seconds; t += 1 / 60) drawn(t);
});

test('it is not seen over a scene of his, and one that breaks in before it is read has it begun again', (t) => {
  const el = () => { const names = new Set(); return { style: {}, dataset: {}, hidden: false, textContent: '', width: 0, height: 0, getContext: ctx, children: [], append() {}, classList: { add: (...n) => n.forEach((x) => names.add(x)), remove: (...n) => n.forEach((x) => names.delete(x)), toggle: (n, on) => (on ? names.add(n) : names.delete(n)) } }; };
  let now = 0, next = null; const was = { document: globalThis.document, getComputedStyle: globalThis.getComputedStyle, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  t.mock.method(performance, 'now', () => now);
  Object.assign(globalThis, { document: { createElement: () => Object.assign(el(), { children: [el(), el(), el()] }) }, getComputedStyle: () => ({ getPropertyValue: () => '300px' }), requestAnimationFrame: (f) => { next = f; return 1; }, cancelAnimationFrame: () => { next = null; } });
  t.after(() => Object.assign(globalThis, was));
  const run = (seconds) => { for (const until = now + seconds * 1000; now < until;) { now += 1000 / 60; const f = next; next = null; f?.(); } };
  let can = false; const shown = createUltimateName({ prepend() {} }); shown.show('champion', { may: () => can });
  run(3); assert.equal(shown.host.hidden, true, 'his scene is his'); can = true; run(0.5); assert.equal(shown.host.hidden, false);
  can = false; run(0.8); assert.equal(shown.host.hidden, true, 'nor over the next'); can = true; run(1.8); assert.equal(shown.host.hidden, false, 'begun again');
  can = false; run(0.5); can = true; run(0.5); assert.equal(shown.host.hidden, true, 'but not once it has been read');
  can = false; shown.show('champion', { may: () => can }); run(0.5); can = null; run(0.1); assert.equal(next, null, 'and nothing is left waiting if he is no more');
});
