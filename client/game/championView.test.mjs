import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { CHAMPION } from '../../shared/src/champion.mjs';
import { BEHIND, PASS, cameraAt, inWorld, performanceAt, wipePlane } from './championFilm.mjs';
import { championShare, roundOut } from './championView.mjs';
import { preparedSpellView } from './preparedSpellSelector.mjs';
import { ultimateView } from '../ui/ultimateView.mjs';
import { ChampionHymn } from './sound/championSound.mjs';

const at = (nowSec, more = {}) => ({ alive: true, ultimate: 'chivalry', preparedSpells: ['fireball', 'frostfire', 'gale'], spell: 'endhance', ultimateState: { id: 'chivalry', phase: 'active', startedAt: 0, commitAt: CHAMPION.passSec, until: CHAMPION.passSec + CHAMPION.activeSec, champion: { yaw: 0 } }, ...more });

test('the sword goes from behind him to before him, between him and the camera, and the blade is upright as it does', () => {
  const back = performanceAt(0.5).sword, over = performanceAt(CHAMPION.passSec).sword, front = performanceAt(CHAMPION.freeSec).sword;
  assert.ok(back.aim[2] > 0.8 && over.aim[1] > 0.85 && front.aim[1] > 0.95); assert.ok(over.wrist[0] > 0.6 && front.wrist[2] < -0.3);
  let last = performanceAt(0).sword.wrist; // (and never jumps)
  for (let t = 1 / 60; t < CHAMPION.freeSec; t += 1 / 60) { const w = performanceAt(t).sword.wrist; assert.ok(Math.hypot(...w.map((v, i) => v - last[i])) < 0.09, `at ${t.toFixed(2)}`); last = w; }
});

test('the camera goes round him to where the player has him, in one line', () => {
  let last = cameraAt(0).at; for (let t = 1 / 60; t <= CHAMPION.freeSec + 0.01; t += 1 / 60) { const now = cameraAt(t).at; assert.ok(Math.hypot(...now.map((v, i) => v - last[i])) < 0.32, `at ${t.toFixed(2)}`); assert.ok(Math.hypot(now[0], now[2]) > 1.9); last = now; }
  assert.ok(Math.hypot(...last.map((v, i) => v - BEHIND.at[i])) < 0.05);
});

test('what is behind the blade has changed, and what is before it has not', () => {
  for (const yaw of [0, 1.2, -2.5]) {
    const feet = { x: 3, y: 1, z: -2 }, eye = inWorld(cameraAt(1).at, feet, yaw), w = performanceAt(1).sword, foot = inWorld(w.wrist, feet, yaw), tip = inWorld(w.wrist.map((v, i) => v + w.aim[i]), feet, yaw), p = wipePlane(eye, foot, tip, yaw);
    const side = (local) => { const [x, y, z] = inWorld(local, feet, yaw); return p[0] * x + p[1] * y + p[2] * z + p[3]; };
    assert.ok(side([0, 1, 0.6]) > 0, 'his cape'); assert.ok(side([0, 1, -0.7]) < 0, 'before him');
  }
  assert.ok(PASS.from < CHAMPION.passSec && PASS.to > CHAMPION.passSec);
});

test('he is all of the champion until it ends, and nobody else is any of him', () => {
  assert.equal(championShare(at(3), 3), 1); assert.ok(championShare(at(0), CHAMPION.passSec + CHAMPION.activeSec - 0.2) < 1);
  assert.equal(championShare({ ...at(3), alive: false }, 3), 0); assert.equal(championShare({ alive: true, ultimateState: { id: 'chivalry', phase: 'active' } }, 3), 0);
});

test('a corner that several faces share leans the way all of them do together', () => {
  const box = roundOut(new THREE.BoxGeometry(1, 1, 1)), p = box.getAttribute('position'), r = box.getAttribute('round');
  for (let i = 0; i < p.count; i += 1) for (const k of ['getX', 'getY', 'getZ']) assert.ok(Math.abs(r[k](i) - Math.sign(p[k](i)) / Math.sqrt(3)) < 1e-6);
});

test('the panel and the tile count his own time down, and say whose it is', () => {
  const view = preparedSpellView(at(3), 3); assert.equal(view.champion, true); assert.ok(view.left > 11);
  const tile = ultimateView(at(3), CHAMPION.passSec); assert.ok(tile.great && Math.abs(tile.charge - 1) < 1e-9);
  assert.equal(preparedSpellView({ ...at(3), ultimateState: { id: 'chivalry', phase: 'active', until: 10 } }, 3).champion, false);
});

test('the hymn begins on time or part of the way in, goes with him, hushes the music and gives it back', () => {
  assert.ok(existsSync(new URL('../assets/music/champion-hymn.m4a', import.meta.url)));
  const played = [], hushed = [], engine = { ctx: {}, running: true, now: 5, playBuffer: (_, o) => { played.push(o); return { place: (p) => played.push(p), stop: (s) => played.push({ stop: s }) }; }, hushMusic: (v) => hushed.push(v) };
  const hymn = new ChampionHymn(engine); hymn.buffer = { duration: 13.3 };
  hymn.begin('a', 0.5, { mine: true }); hymn.update({ gain: 1, pan: 0 }); assert.equal(played.length, 0);
  engine.now = 5.45; hymn.update({ gain: 1, pan: 0 }); assert.ok(Math.abs(played[0].delay - 0.05) < 1e-9 && played[0].offset === 0); assert.ok(hushed.at(-1) < 0.2);
  hymn.begin('b', 0); assert.equal(hymn.now.id, 'a', 'mine before anyone else\'s'); hymn.end('b'); assert.ok(hymn.now); hymn.end('a'); assert.equal(hymn.now, null); assert.equal(hushed.at(-1), 1); assert.ok(played.at(-1).stop > 0);
  // (the choir's rise: over by the time the blade has passed, and a rise broken off gives the music back)
  assert.equal(hymn.rise(), null, 'not read yet'); hymn.risen = { duration: 4.5 }; assert.equal(hymn.rise(null, CHAMPION.passSec + 0.1), null);
  assert.ok(existsSync(new URL('../assets/music/champion-rise.m4a', import.meta.url))); const up = hymn.rise(null, 0.3); assert.ok(played.at(-1).offset === 0.3 && hushed.at(-1) < 0.2); up.stop(0.1); assert.equal(hushed.at(-1), 1);
  const his = hymn.rise({ gain: 0.5, pan: 0.4 }); assert.ok(his && played.at(-1).gain < 0.5 && played.at(-1).pan === 0.4 && hushed.at(-1) === 1);
  hymn.begin('b', -4); hymn.update({ gain: 0.5, pan: 0.2 }); const late = played.at(-2); assert.ok(Math.abs(late.offset - 4) < 1e-9 && late.gain < 0.6);
});
