import test from 'node:test';
import assert from 'node:assert/strict';
import { MedescisionSound, medescisionEventSound, medescisionRecipe, medescisionInfusionSamples } from './MedescisionSound.mjs';

const ev = (kind, extra = {}) => ({ type: 'medescision', kind, machineId: 'm1', at: 5, ...extra });

test('the harpoon sounds by what it meets: twip out, hok in a Spellblade, a heavy thud in the ground, lighter in a wall, iron on a machine', () => {
  assert.equal(medescisionEventSound(ev('harpoonLaunched')), 'twip');
  assert.equal(medescisionEventSound(ev('harpoonLaunched', { payload: true })), 'twipLoaded');
  assert.equal(medescisionEventSound(ev('harpoonEmbedded', { targetKind: 'player' })), 'hok');
  assert.equal(medescisionEventSound(ev('harpoonEmbedded', { targetKind: 'world', surface: 'ground' })), 'stickGround');
  assert.equal(medescisionEventSound(ev('harpoonEmbedded', { targetKind: 'world', surface: 'wall' })), 'stickWall');
  assert.equal(medescisionEventSound(ev('harpoonEmbedded', { targetKind: 'machine' })), 'stickMachine');
  assert.equal(medescisionEventSound(ev('tetherReleased')), 'letGo');
  assert.equal(medescisionEventSound(ev('tetherSevered')), 'snap');
  assert.equal(medescisionEventSound({ type: 'bibyeFired' }), null);
  // the ground bite is the heaviest, lowest thing it makes
  const low = (k) => Math.min(...medescisionRecipe(k).layers.filter(l => l.type === 'tone').map(l => l.freq));
  assert.ok(low('stickGround') < low('stickWall') && low('stickWall') < low('hok'));
});

function fakeEngine() {
  const played = [], loops = new Map();
  return { played, loops, running: true, muted: false,
    play: (recipe, o) => { played.push(recipe.tag); return { stop() {} }; },
    buffer: (samples) => ({ samples }),
    playBuffer: (b, o) => { const h = { o, stopped: false, stop() { this.stopped = true; }, place(p) { Object.assign(this.o, p); } }; loops.set(b, h); return h; } };
}

test('events play once at the carriage; the winch ratchets while hauling, the tyres skid while it slides, and the catch sounds as it reloads', () => {
  const engine = fakeEngine(), snd = new MedescisionSound(engine);
  const base = { id: 'm1', x: 0, y: 0, z: 0, speed: 8, grounded: true, sliding: false, velocity: { x: 0, y: 0, z: -8 }, mode: 'ACTIVE', harpoon: { state: 'embedded', length: 10, position: { x: 0, y: 0, z: -10 } } };
  const opts = { active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now: 5 };
  snd.update([base], opts);
  snd.event(ev('harpoonEmbedded', { targetKind: 'world', surface: 'ground' }), [base], 5);
  snd.event(ev('harpoonEmbedded', { targetKind: 'world', surface: 'ground' }), [base], 5);
  assert.deepEqual(engine.played, ['stickGround'], 'once');
  snd.update([{ ...base, harpoon: { ...base.harpoon, length: 9.6 } }], opts);
  assert.ok(snd.loops.has('m1:winch'), 'hauling: the ratchet');
  snd.update([{ ...base, sliding: true, velocity: { x: 6, y: 0, z: -8 }, harpoon: { ...base.harpoon, length: 9.6 } }], opts);
  assert.ok(snd.loops.has('m1:skid') && !snd.loops.has('m1:winch'), 'sliding: the skid; the rope still: no ratchet');
  snd.update([{ ...base, harpoon: { state: 'reloading', length: 0 } }], opts);
  snd.update([{ ...base, harpoon: { state: 'ready', length: 0 } }], opts);
  assert.equal(engine.played.at(-1), 'catch');
  snd.update([], opts);
  assert.equal(snd.loops.size, 0, 'a carriage gone takes its loops with it');
});

test('the rush of air builds with speed (not with the hook catching), and only from one\'s own carriage', async () => {
  const { medescisionWindLevel } = await import('./MedescisionSound.mjs');
  assert.equal(medescisionWindLevel(5).gain, 0, 'nothing at a trot');
  assert.ok(medescisionWindLevel(14).gain < medescisionWindLevel(20).gain && medescisionWindLevel(20).rate > medescisionWindLevel(14).rate);
  const engine = fakeEngine(), snd = new MedescisionSound(engine);
  const fast = { id: 'm1', x: 0, y: 0, z: 0, speed: 18, grounded: true, velocity: { x: 0, y: 0, z: -18 }, mode: 'ACTIVE', harpoon: { state: 'embedded', length: 10 } };
  snd.update([fast], { active: true, listener: { x: 0, y: 0, z: 0 }, yaw: 0, now: 1, mine: 'm1' });
  assert.ok(snd.loops.has('m1:wind'));
  snd.update([fast], { active: true, listener: { x: 0, y: 0, z: 0 }, yaw: 0, now: 1, mine: null });
  assert.ok(!snd.loops.has('m1:wind'), 'someone else\'s carriage passing is its wheels, not a gale');
});

test('the chase camera pulls back flying fast on the hook, a little flat out on the road, and settles back slowly', async () => {
  const { medescisionCameraPull } = await import('../medescision/MedescisionView.mjs');
  const hooked = (v) => ({ velocity: { x: 0, y: 0, z: -v }, harpoon: { state: 'embedded' } });
  const road = (v) => ({ velocity: { x: 0, y: 0, z: -v }, harpoon: { state: 'ready' } });
  let p = 0; for (let i = 0; i < 120; i++) p = medescisionCameraPull(hooked(20), p, 1 / 60);
  assert.ok(p > 0.95, 'flying flat out on the hook: all the way out (' + p.toFixed(2) + ')');
  let q = 0; for (let i = 0; i < 120; i++) q = medescisionCameraPull(road(14), q, 1 / 60);
  assert.ok(q > 0 && q < 0.2, 'driving flat out: a touch (' + q.toFixed(2) + ')');
  let back = p; for (let i = 0; i < 60; i++) back = medescisionCameraPull(road(6), back, 1 / 60);
  assert.ok(back > 0.4, 'a second after slowing it is still easing in (' + back.toFixed(2) + ')');
  for (let i = 0; i < 360; i++) back = medescisionCameraPull(road(6), back, 1 / 60);
  assert.ok(back < 0.05);
});

test('Infucision prepared: the chamber fills, its note climbing and its pressure building, then the valve vents', () => {
  assert.equal(medescisionEventSound(ev('infucisionPrepared')), 'infuse');
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const s = medescisionInfusionSamples(22050, rand), rms = (a, b) => Math.sqrt(s.slice(a * 22050, b * 22050).reduce((t, v) => t + v * v, 0) / ((b - a) * 22050));
  assert.ok(Math.max(...s.map(Math.abs)) < 0.95, 'headroom');
  assert.ok(rms(0.9, 1.2) > rms(0.05, 0.35) * 1.3, 'the pressure builds through the fill');
  assert.ok(rms(1.2, 1.35) > 0.05 && rms(1.5, 1.59) < 0.03, 'the valve vents, then quiet');
  // the liquid's note climbs: early the fill sits low (~350 Hz), late it sits high (~1 kHz)
  const power = (a, f) => { let re = 0, im = 0; for (let i = 0; i < 2048; i++) { const v = s[a * 22050 + i], w = 2 * Math.PI * f * i / 22050; re += v * Math.cos(w); im += v * Math.sin(w); } return re * re + im * im; };
  assert.ok(power(0.1, 350) > power(0.1, 1000), 'starts low');
  assert.ok(power(1.0, 1000) > power(1.0, 350), 'ends high');
});
