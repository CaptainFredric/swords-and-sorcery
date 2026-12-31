import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { CHAMPION_FIRSTS, CHAMPION, CHAMPION_EXTEND } from '../../shared/src/champion.mjs';
import { segmentAabbHit } from '../../shared/src/collision.mjs';
import { BEHIND, PASS, FLIP, passRoll, cameraAt, inWorld, crossing, performanceAt } from './championFilm.mjs';
import { ChampionLook, championShare, roundOut } from './championView.mjs';
import { CHAMPION_SWORD, hangChampionSword } from './championBlade.mjs';
import { ultimateView } from '../ui/ultimateView.mjs';
import { championFooting, CHIVALRY_CYCLE } from './chivalryChain.mjs';
import { whirlCameraWanted } from './vortexCamera.mjs';
import { actAt, actCamera, clearActAngle, exemplifyShot } from './championActs.mjs';
import { preparedSpellView } from './preparedSpellSelector.mjs';
import { ChampionHymn, ChampionSilence, SILENCE, silenceAt, tollAt } from './sound/championSound.mjs';

const at = (nowSec, more = {}) => ({ alive: true, ultimate: 'chivalry', preparedSpells: ['fireball', 'frostfire', 'gale'], spell: 'endhance', ultimateState: { id: 'chivalry', phase: 'active', startedAt: 0, commitAt: CHAMPION.passSec, until: CHAMPION.passSec + CHAMPION.activeSec, champion: { yaw: 0 } }, ...more });

test('he stands with the point down for as long as it takes to say it, lifts the blade diagonally past his eyes at the bell, and never jumps', () => {
  const sword = (t) => performanceAt(t).sword; for (const t of [0.5, 0.8, 0.86]) assert.ok(sword(t).aim[1] < -0.98, `at ${t}`);
  const bell = sword(CHAMPION.passSec); assert.ok(bell.aim[1] > 0.5 && bell.aim[2] < -0.3 && Math.abs(bell.wrist[1] - bell.wrist[0] * bell.aim[1] / bell.aim[0] - 1.68) < 0.05);
  let last = sword(0).wrist; for (let t = 1 / 60; t < CHAMPION.freeSec; t += 1 / 60) { const w = sword(t).wrist; assert.ok(Math.hypot(...w.map((v, i) => v - last[i])) < 0.09, `at ${t.toFixed(2)}`); last = w; }
  // (up, and only up, while it changes him)
  for (let t = PASS.from + 0.32; t < PASS.to; t += 1 / 60) assert.ok(sword(t + 1 / 60).wrist[1] >= sword(t).wrist[1] - 1e-6, `rising at ${t.toFixed(2)}`);
});

test('the camera goes round him to where the player has him in one motion: one way, never still, never in him', () => {
  const angle = (at) => Math.atan2(at[0], -at[2]); let last = cameraAt(0).at, slowest = Infinity, had = 0;
  for (let t = 1 / 60; t <= CHAMPION.freeSec + 0.01; t += 1 / 60) {
    const now = cameraAt(t).at, turned = Math.atan2(Math.sin(angle(now) - angle(last)), Math.cos(angle(now) - angle(last))), moved = Math.hypot(...now.map((v, i) => v - last[i]));
    assert.ok(moved < 0.32, `at ${t.toFixed(2)}: ${moved}`); assert.ok(turned >= -1e-9, `back on itself at ${t.toFixed(2)}`); assert.ok(Math.hypot(now[0], now[2]) > 1.9); if (t < CHAMPION.freeSec - 0.2) slowest = Math.min(slowest, turned);
    // (and gathers and lets go of its speed: no start or stop to be felt)
    assert.ok(Math.abs(turned - had) < 0.02, `jerk at ${t.toFixed(2)}`); had = turned; last = now;
  }
  assert.ok(slowest > 0.0015); assert.ok(Math.hypot(...last.map((v, i) => v - BEHIND.at[i])) < 0.05);
  const calm = [0, 0.7, 1.9, 2.5].map((t) => cameraAt(t, { calm: true }).at); for (const at of calm) assert.deepEqual(at, calm[0]); assert.deepEqual(cameraAt(2.9, { calm: true }).at.map((v) => +v.toFixed(3)), BEHIND.at.map((v) => +v.toFixed(3)));
});

test('from wherever he is seen the blade is lifted past him once, and what is under it has changed', () => {
  const feet = { x: 3, y: 1, z: -2 };
  for (const yaw of [0, 1.2, -2.5]) for (let k = 0; k < 24; k += 1) for (const far of [2.4, 12]) {
    const from = k * Math.PI / 12, eye = [feet.x + Math.sin(from) * far, 2.6, feet.z + Math.cos(from) * far]; let been = -1, planes = 0, half = null, first = null, last = null;
    for (let t = 0; t < CHAMPION.freeSec; t += 1 / 120) {
      const { sword } = performanceAt(t), foot = inWorld(sword.wrist, feet, yaw), tip = inWorld(sword.wrist.map((v, i) => v + sword.aim[i]), feet, yaw), now = crossing(t, eye, foot, tip, feet, yaw);
      if (!Array.isArray(now)) { assert.ok(now >= Math.floor(been), `${k} at ${t}`); been = now; continue; }
      const share = (y) => now[0] * feet.x + now[1] * (feet.y + y) + now[2] * feet.z + now[3]; planes += 1; been = 0.5; first ??= [share(0.3), share(1.9)]; last = share(1.7); if (share(0.4) > 0 && share(1.8) < 0) half = true;
    }
    assert.equal(been, 1); assert.ok(planes > 5 && half, `${k}`); assert.ok(first[1] < 0 && last > 0, `${k}: ${first} ${last}`);
  }
});

test('his sword is his own while he is the champion: hung where the other was, that one out of sight, and both put back', () => {
  const root = new THREE.Group(), socket = new THREE.Bone(), bone = new THREE.Bone(); bone.name = 'sword_loose'; socket.position.set(0.3, 1, 0); root.add(socket); socket.add(bone);
  bone.userData.sword = { aim: [0, 1, 0], wide: [1, 0, 0], reach: 1.25, book: 0.2, cover: 0.24 }; root.updateMatrixWorld(true);
  const geometry = new THREE.BoxGeometry(0.06, 1.5, 0.03).translate(0.05, 0.5, 0), n = geometry.getAttribute('position').count, one = new Float32Array(n * 4); for (let i = 0; i < n; i += 1) one[i * 4] = 1;
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(one, 4));
  const own = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial()); own.name = 'HeroSword'; root.add(own); own.bind(new THREE.Skeleton([bone], [new THREE.Matrix4()]), new THREE.Matrix4()); own.layers.set(1);
  const world = new THREE.Group(), hung = hangChampionSword(root, world), { sword } = hung; assert.ok(!sword.group.visible && own.layers.mask === 2);
  hung.take(true); hung.set({ level: 1 }, 1 / 60); assert.ok(sword.group.visible && own.layers.mask === 0); assert.ok(Math.abs(sword.group.position.x - 0.05) < 1e-6, 'along the line the other lies on'); assert.ok(Math.abs(sword.group.position.y + CHAMPION_SWORD.pommel + 0.25) < 1e-6, 'pommel by pommel');
  own.layers.set(1); hung.set({ level: 1 }, 1 / 60); assert.equal(own.layers.mask, 0, 'however often it is put back on show'); own.visible = false; hung.set({ level: 1 }, 1 / 60); assert.ok(!sword.group.visible, 'put away, it is put away'); own.visible = true;
  for (let i = 0; i < 60; i += 1) hung.set({ level: 1, blaze: 1 }, 1 / 60); assert.ok(sword.live.length > 4 && sword.live.length <= 30, 'letters leave it');
  for (const eye of [new THREE.Vector3(0.3, 1, 4), new THREE.Vector3(-4, 1, 2)]) {
    hung.take(false);
    hung.take(true);
    let crossed = false;
    for (let i = 1; i <= 60; i++) {
      bone.quaternion.identity();
      hung.set({ roll: i * Math.PI / 30, eye }, 1 / 60);
      crossed ||= sword.group.worldToLocal(eye.clone()).z <= 0;
      assert.equal(sword.group.visible, crossed);
      assert.equal(own.layers.mask, crossed ? 0 : 2);
      assert.equal(sword.loose.visible, crossed);
    }
    assert.ok(crossed);
  }
  hung.take(false); assert.ok(!sword.group.visible && own.layers.mask === 2); hung.take(true); hung.dispose(); assert.ok(own.layers.mask === 2 && !bone.children.length && !world.children.length);
  assert.equal(hangChampionSword(new THREE.Group(), world), null);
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
  // (when extended, the hymn dynamically cycles the 16-bar moving variation 7.92..18.48s instead of droning one note;
  //  once remaining time drops into the finale window, it steps on the next bar line into the rising staircase + lower resolve)
  hymn.buffer = { duration: 31.8 }; engine.now = 10;
  hymn.begin('loop', 0, { mine: true }); hymn.update({ gain: 1, pan: 0 }, { leftSec: 32 });
  engine.now = 10 + CHAMPION_EXTEND.loopTo; hymn.update({ gain: 1, pan: 0 }, { leftSec: CHAMPION_EXTEND.finaleLen + 5 });
  assert.equal(hymn.now.loops, 1); assert.equal(played.findLast((x) => x && 'offset' in x).offset, CHAMPION_EXTEND.loopFrom);
  // time drops into finale window while mid-variation -> snap on next bar boundary to finaleStart
  engine.now = hymn.now.due + CHAMPION_EXTEND.loopFrom + CHAMPION_EXTEND.barSec * 3 - 0.02;
  hymn.update({ gain: 1, pan: 0 }, { leftSec: CHAMPION_EXTEND.finaleLen - 0.2 });
  assert.equal(hymn.now.finaleEntered, true);
  assert.equal(played.findLast((x) => x && 'offset' in x).offset, CHAMPION_EXTEND.finaleStart);
  engine.now = hymn.now.due + CHAMPION_EXTEND.loopTo; hymn.update({ gain: 1, pan: 0 }, { leftSec: 0.5 });
  assert.equal(hymn.now.loops, 1, 'stops looping when time is almost up so the natural ending plays');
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

test('once he is not drawn, nothing that had left him hangs in the air', () => {
  const gone = [], look = Object.assign(Object.create(ChampionLook.prototype), { live: [1, 2], halo: { visible: true }, motes: { mesh: { visible: true } }, stones: { mesh: { visible: true } }, trail: { mesh: { visible: true }, reset: () => gone.push('trail') }, sword: { take: (on) => gone.push(on) } });
  look.aside(); assert.equal(look.live.length, 0); assert.ok(![look.halo, look.motes.mesh, look.stones.mesh, look.trail.mesh].some((o) => o.visible)); assert.deepEqual(gone, ['trail', false]);
});

test('as he begins all else falls silent, near him, until just after the bell; and it is never left so', () => {
  const said = [], engine = { now: 10, hushWorld: (share, seconds) => said.push([share, seconds]) }, silence = new ChampionSilence(engine);
  assert.equal(silenceAt(0), SILENCE.left); assert.equal(silenceAt(SILENCE.far), 1); assert.ok(silenceAt(30) > SILENCE.left && silenceAt(30) < 1); assert.equal(tollAt(5), 1); assert.ok(tollAt(60) > 0.2 && tollAt(200) === 0, 'the bell carries further than the silence');
  silence.begin('him', 5); assert.deepEqual(said, [[SILENCE.left, SILENCE.falls]]); assert.ok(silence.over('another') && !silence.over('him'));
  engine.now = 10 + CHAMPION.passSec + SILENCE.holds - 0.05; silence.update(); assert.equal(said.length, 1); engine.now += 0.1; silence.update(); assert.deepEqual(said.at(-1), [1, SILENCE.returns]); silence.update(); assert.equal(said.length, 2);
  silence.begin('him', 5); silence.end('another'); assert.equal(said.length, 3); silence.end('him'); assert.deepEqual(said.at(-1), [1, SILENCE.broken], 'stopped, it is broken at once');
  silence.begin('far', 400); assert.equal(said.length, 4); assert.ok(!silence.over('x'));
});

test('the ordinary blade clears the visor before flipping at maximum height', () => {
  assert.equal(passRoll(CHAMPION.passSec), 0);
  assert.equal(passRoll(FLIP.from), 0);
  const edge = FLIP.from + (FLIP.to - FLIP.from) * 0.2875;
  assert.ok(Math.abs(passRoll(edge) - Math.PI / 2) < 1e-6);
  assert.ok(performanceAt(edge).sword.wrist[1] > 1.87);
  assert.equal(passRoll(FLIP.to), 2 * Math.PI);
  assert.ok(Math.abs(passRoll((FLIP.from + FLIP.to) / 2) - Math.PI) < 1e-6);
});

test('every Exemplify shot has a clear alternate against a wall and under a low ceiling', () => {
  const feet = { x: 0, y: 0, z: 0 };
  for (const [kind, rules] of Object.entries(CHAMPION_FIRSTS)) {
    for (const calm of [false, true]) for (let since = 0; since < rules.free; since += 1/30) {
      const shot = actCamera({ kind, since }, { calm });
      const [x,,z] = shot.at;
      const wall = Math.abs(x) > Math.abs(z)
        ? { center: [Math.sign(x)*0.8, 1, 0], size: [0.2, 4, 12] }
        : { center: [0, 1, Math.sign(z)*0.8], size: [12, 4, 0.2] };
      const solids = [wall, { center: [0, 1.65, 0], size: [12, 0.2, 12] }];
      const reach = (a,b) => Math.min(...solids.map(box => segmentAabbHit(a,b,box)?.t ?? 1));
      const result = clearActAngle(shot, feet, 0, reach);
      assert.ok(result && Math.hypot(result[0], result[2]) > 1.5 && result[1] < 1.55, kind);
      assert.equal(reach([0,1.3,0], result), 1);
    }
  }
});

test('stationary landings hold into the next cut, wrap, and only settle on release', () => {
  const pose = (t, options) => {
    const { R, L, hips } = championFooting(t, options);
    return [R.z, L.z, hips].map(x => Math.round(x * 1000) || 0);
  };
  for (const [index, [hit, next]] of [[0.4, 0.72], [1.1, 1.44], [1.8, CHIVALRY_CYCLE]].entries()) {
    const [right, left, hips] = pose(hit);
    assert.equal(Math.sign(right - left), index === 1 ? 1 : -1);
    assert.equal(Math.sign(hips), Math.sign(right - left));
    assert.deepEqual(pose(hit), pose(next));
    assert.deepEqual(pose(next + 0.32, { stop: index + 1 }), [0, 0, 0]);
  }
  assert.deepEqual(pose(CHIVALRY_CYCLE), pose(0, { follows: true }));
  for (let t = 0; t < CHIVALRY_CYCLE; t += 0.01) {
    const { R, L } = championFooting(t, { follows: true });
    assert.ok(Math.abs(R.z) + Math.abs(L.z) > 0.05);
    assert.ok(Math.min(R.lift, L.lift) < 1e-8);
  }
});

test('Technique shots hold yaw into live contact, cut once, and leave ordinary Whirl in chase', () => {
  const positions = new Set();
  for (const id of ['rigid_riposte', 'whirl_wind', 'to_the_point']) {
    const player = at(5, { swordTechnique: { id, exemplified: true, startedAt: 5, initialStartedAt: 5 } });
    const shot = exemplifyShot(player, 5.2, null, { kind: 'technique', yaw: 1 });
    assert.equal(shot.yaw, 1);
    const fixed = actCamera(shot, { calm: true });
    assert.deepEqual(fixed, actCamera({ ...shot, since: 0 }, { calm: true }));
    positions.add(String(fixed.at));
    if (id === 'whirl_wind') assert.ok(fixed.at[1] > 6);
    assert.equal(exemplifyShot(player, 6, null, shot), null);
    player.swordTechnique.exemplified = false;
    assert.equal(exemplifyShot(player, 5.2, null, shot), null);
    assert.equal(whirlCameraWanted(player, 5.2), id === 'whirl_wind');
  }
  assert.equal(positions.size, 3);
});
