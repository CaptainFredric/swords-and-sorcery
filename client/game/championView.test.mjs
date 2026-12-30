import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { CHAMPION_FIRSTS, CHAMPION } from '../../shared/src/champion.mjs';
import { BEHIND, PASS, cameraAt, inWorld, crossing, performanceAt, spinAt } from './championFilm.mjs';
import { championShare, roundOut } from './championView.mjs';
import { ultimateView } from '../ui/ultimateView.mjs';
import { actAt, actCamera } from './championActs.mjs';
import { preparedSpellView } from './preparedSpellSelector.mjs';
import { ChampionHymn } from './sound/championSound.mjs';

const at = (nowSec, more = {}) => ({ alive: true, ultimate: 'chivalry', preparedSpells: ['fireball', 'frostfire', 'gale'], spell: 'endhance', ultimateState: { id: 'chivalry', phase: 'active', startedAt: 0, commitAt: CHAMPION.passSec, until: CHAMPION.passSec + CHAMPION.activeSec, champion: { yaw: 0 } }, ...more });

test('he winds back, goes once round with the blade upright, and brings it up before his face', () => {
  const back = performanceAt(0.5).sword, over = performanceAt(CHAMPION.passSec).sword, front = performanceAt(CHAMPION.freeSec).sword;
  assert.ok(back.aim[2] > 0.8 && over.aim[1] > 0.85 && front.aim[1] > 0.95); assert.ok(back.wrist[2] > 0.2 && front.wrist[2] < -0.3);
  let last = performanceAt(0).sword.wrist, turned = 0; // (and never jumps)
  for (let t = 1 / 60; t < CHAMPION.freeSec; t += 1 / 60) {
    const w = performanceAt(t).sword.wrist, turn = spinAt(t); assert.ok(Math.hypot(...w.map((v, i) => v - last[i])) < 0.09, `at ${t.toFixed(2)}`); assert.ok(turn >= turned && turn - turned < 0.27, `turn at ${t.toFixed(2)}`); last = w; turned = turn;
  }
  assert.ok(Math.abs(turned - Math.PI * 2) < 1e-9);
});

test('the camera goes round him to where the player has him, in one line', () => {
  let last = cameraAt(0).at; for (let t = 1 / 60; t <= CHAMPION.freeSec + 0.01; t += 1 / 60) { const now = cameraAt(t).at; assert.ok(Math.hypot(...now.map((v, i) => v - last[i])) < 0.32, `at ${t.toFixed(2)}`); assert.ok(Math.hypot(now[0], now[2]) > 1.9); last = now; }
  assert.ok(Math.hypot(...last.map((v, i) => v - BEHIND.at[i])) < 0.05);
});

test('from wherever he is seen the blade passes before him once, and what it has passed has changed', () => {
  const feet = { x: 3, y: 1, z: -2 };
  for (const yaw of [0, 1.2, -2.5]) for (let k = 0; k < 24; k += 1) for (const far of [2.4, 12]) {
    const from = k * Math.PI / 12, eye = [feet.x + Math.sin(from) * far, 2.6, feet.z + Math.cos(from) * far]; let been = -1, planes = 0, half = null;
    for (let t = 0; t < CHAMPION.freeSec; t += 1 / 120) {
      const { sword } = performanceAt(t), turned = yaw + spinAt(t), foot = inWorld(sword.wrist, feet, turned), tip = inWorld(sword.wrist.map((v, i) => v + sword.aim[i]), feet, turned), now = crossing(t, eye, foot, tip, feet, yaw);
      if (!Array.isArray(now)) { assert.ok(now >= Math.floor(been), `${k} at ${t}`); been = now; continue; }
      const share = (at) => now[0] * at[0] + now[1] * at[1] + now[2] * at[2] + now[3], sides = [-0.35, 0.35].map((s) => share([feet.x + Math.cos(from) * s, 2.1, feet.z - Math.sin(from) * s]));
      planes += 1; been = 0.5; if (sides[0] * sides[1] < 0) half = sides;
    }
    // (it comes from their left as they look at him, or his right: the same way for all of them)
    assert.equal(been, 1); assert.ok(planes > 5, `${k}: ${planes}`); assert.ok(half && half[0] > 0 && half[1] < 0, `${k} ${half}`);
  }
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
  // (the choir as the blade has passed: over by the time the hymn begins, and broken off it gives the music back)
  assert.equal(hymn.rise(), null, 'not read yet'); hymn.risen = { duration: 3.1 }; assert.equal(hymn.rise(null, CHAMPION.hymnAfter + 0.1), null); assert.ok(Math.abs(CHAMPION.passSec + CHAMPION.hymnAfter - CHAMPION.freeSec) < 1e-9, 'the hymn as he has himself back');
  assert.ok(existsSync(new URL('../assets/music/champion-rise.m4a', import.meta.url))); const up = hymn.rise(null, 0.3); assert.ok(played.at(-1).offset === 0.3 && hushed.at(-1) < 0.2); up.stop(0.1); assert.equal(hushed.at(-1), 1);
  const his = hymn.rise({ gain: 0.5, pan: 0.4 }); assert.ok(his && played.at(-1).gain < 0.5 && played.at(-1).pan === 0.4 && hushed.at(-1) === 1);
  hymn.begin('b', -4); hymn.update({ gain: 0.5, pan: 0.2 }); const late = played.at(-2); assert.ok(Math.abs(late.offset - 4) < 1e-9 && late.gain < 0.6);
});

test('with him the champion his Endhance is called what he is, and is ready when what his sword throws is', () => {
  const me = { alive: true, spell: 'endhance', preparedSpells: ['fireball', 'frostfire', 'endhance'], spellReadyById: { endhance: 99 }, chivalryProjectileReadyAt: 0, ultimateState: { id: 'chivalry', phase: 'active', startedAt: 0, until: 20 } };
  const slot = () => preparedSpellView(me, 5).spells[2]; assert.equal(slot().called, 'ENDHANCE'); assert.ok(!slot().available);
  me.ultimateState.champion = { yaw: 0 }; assert.equal(slot().called, 'ENDHANCED'); assert.ok(slot().kept && slot().available);
});

test('each first of his has a pose and a camera for all of its length, with no jump but where it is cut', () => {
  for (const kind of Object.keys(CHAMPION_FIRSTS)) { const { free } = CHAMPION_FIRSTS[kind]; let was = null, cuts = 0;
    for (let t = 0; t <= free; t += 1 / 120) { const { sword } = actAt(kind, t), shot = actCamera({ kind, since: t }), now = [...sword.wrist, ...sword.aim, ...shot.at]; assert.ok(now.every(Number.isFinite), kind);
      if (was) { const moved = Math.hypot(...now.slice(6).map((v, i) => v - was[i + 6])); if (moved > 1) cuts += 1; assert.ok(Math.hypot(...now.slice(0, 3).map((v, i) => v - was[i])) < 0.12 && (moved < 0.35 || moved > 1), `${kind} at ${t.toFixed(2)}: ${moved}`); } was = now; }
    assert.equal(cuts, kind === 'spell' ? 1 : 0); }
});
