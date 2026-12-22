import test from 'node:test';
import assert from 'node:assert/strict';
import { MedescisionSound, medescisionEventSound, medescisionRecipe, medescisionInfusionSamples, medescisionRollSamples, medescisionWinchSamples, medescisionTreatSamples, medescisionBrakeSamples, medescisionStrainSamples } from './MedescisionSound.mjs';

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
  assert.deepEqual(engine.played, ['stickGround', 'whip'], 'once (and ten metres of rope snapping taut behind it)');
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

test('every carriage event that has a sound has a real recipe of its own', () => {
  const kinds = ['harpoonLaunched', 'harpoonEmbedded', 'entrenched', 'vaulted', 'tetherReleased', 'harpoonMissed', 'tetherSevered', 'harpoonRippedOut',
    'slam', 'patientAdmitted', 'patientFlung', 'hullHit', 'launcherHit', 'intercepted', 'parried', 'spearerStarted', 'spearerEnded', 'infucisionTether',
    'harpoonDestroyed', 'launcherDown', 'launcherRestored', 'treatmentInterrupted', 'ropeHit', 'harpoonHit'];
  for (const kind of kinds) {
    const sound = medescisionEventSound(ev(kind));
    assert.ok(sound, kind);
    assert.equal(medescisionRecipe(sound).tag, sound);
    assert.ok(medescisionRecipe(sound).known, sound + ' is its own recipe, not the fallback');
    assert.ok(medescisionRecipe(sound).layers.length > 0, sound);
  }
  assert.equal(medescisionEventSound(ev('intercepted', { heavy: true })), 'interceptHeavy');
  for (const k of ['Base', 'Fire', 'Frost', 'Gale', 'Steel', 'Spark']) assert.ok(medescisionRecipe('inject' + k).layers.length > 0, k);
  const a = medescisionRecipe('shik', () => 0).layers[0].freq, b = medescisionRecipe('shik', () => 0.99).layers[0].freq;
  assert.notEqual(a, b, 'no two shiks alike');
});

test('Spearer of Bad News: a shik for every thrust the room made, with a layer for what each met (air, a Spellblade, Steel, metal, stone, wood, earth); an infusion goes in with its valve and each element\'s voice', () => {
  const engine = fakeEngine(), snd = new MedescisionSound(engine);
  const opts = { active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now: 5 };
  // the room keeps the last six strokes with what each met; seq is the next stroke's number
  const strokes = [];
  const at = (seq) => ({ id: 'm1', x: 0, y: 0, z: 0, speed: 0, grounded: true, velocity: { x: 0, y: 0, z: 0 }, mode: 'ACTIVE', harpoon: { state: 'ready', length: 0 },
    spearer: { active: true, seq, recent: strokes.slice(-6) } });
  let seq = 10;
  const stroke = (surface) => strokes.push({ seq: seq++, surface, point: { x: 0, y: 1, z: -4 } });
  snd.update([at(seq)], opts);
  stroke('air'); stroke('air');
  snd.update([at(seq)], opts);
  assert.deepEqual(engine.played, ['shik', 'shik'], 'empty air: the stroke alone');
  const heard = (surface) => { engine.played.length = 0; stroke(surface); snd.update([at(seq)], opts); return engine.played.slice(); };
  assert.deepEqual(heard('body'), ['shik', 'thrustBody']);
  assert.deepEqual(heard('steel'), ['shik', 'thrustSteel']);
  assert.deepEqual(heard('metal'), ['shik', 'thrustMetal']);
  assert.deepEqual(heard('stone'), ['shik', 'thrustStone']);
  assert.deepEqual(heard('wood'), ['shik', 'thrustWood']);
  assert.deepEqual(heard('earth'), ['shik', 'thrustEarth']);
  assert.deepEqual(heard('intercept'), ['shik'], 'a projectile struck down: its own event clangs');
  // a late frame plays at most three strokes
  engine.played.length = 0;
  for (let i = 0; i < 6; i++) stroke('air');
  snd.update([at(seq)], opts);
  assert.equal(engine.played.filter(k => k === 'shik').length, 3, 'a late frame plays at most three');
  // no two impacts alike, and each short enough to stay apart at twelve a second
  for (const k of ['thrustBody', 'thrustSteel', 'thrustMetal', 'thrustStone', 'thrustWood', 'thrustEarth']) {
    const a = JSON.stringify(medescisionRecipe(k, () => 0).layers), b = JSON.stringify(medescisionRecipe(k, () => 0.99).layers);
    assert.notEqual(a, b, k + ' varies');
    const len = Math.max(...medescisionRecipe(k).layers.map(l => (l.at ?? 0) + (l.attack ?? 0) + (l.decay ?? Math.max(...l.partials.map(q => q.decay)))));
    assert.ok(len < 1 / 12 + 0.05, k + ' is short: ' + len.toFixed(3));
  }
  engine.played.length = 0;
  snd.event(ev('infucisionDelivered', { loads: ['fire', 'spark', 'fire'], point: { x: 0, y: 1, z: -9 } }), [at(seq)], 5);
  assert.deepEqual(engine.played, ['injectBase', 'injectFire', 'injectSpark']);
});

test('the drift: the tyres sound as hard as the carriage slides sideways, swelling and fading with it rather than starting and stopping', async () => {
  const { medescisionSkidLevel, medescisionSkidSamples } = await import('./MedescisionSound.mjs');
  assert.equal(medescisionSkidLevel(0.8), 0, 'rolling straight: nothing');
  assert.ok(medescisionSkidLevel(4) > 0 && medescisionSkidLevel(4) < medescisionSkidLevel(8));
  const engine = fakeEngine(), snd = new MedescisionSound(engine);
  const at = (vx, now) => ({ id: 'm1', x: 0, y: 0, z: 0, heading: 0, speed: 8, grounded: true, velocity: { x: vx, y: 0, z: -8 }, mode: 'ACTIVE', harpoon: { state: 'ready' } });
  const opts = (now) => ({ active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now });
  let t = 0; for (let i = 0; i < 30; i++) snd.update([at(7, t += 1 / 60)], opts(t));
  const loop = snd.loops.get('m1:skid'), loud = loop.o.gain;
  assert.ok(loud > 0.2, 'a hard slide: ' + loud.toFixed(2));
  snd.update([at(0, t += 1 / 60)], opts(t));
  assert.equal(snd.loops.get('m1:skid'), loop, 'the slide ending eases the same loop down (no restart)');
  assert.ok(loop.o.gain < loud && loop.o.gain > 0.1, 'fading, not cut');
  for (let i = 0; i < 90; i++) snd.update([at(0, t += 1 / 60)], opts(t));
  assert.ok(!snd.loops.has('m1:skid'), 'and gone once it has faded');
  // the sample itself: low (most of its energy under a kilohertz: a scrape, not sandpaper) and seamless at the join
  let seed = 3; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const x = medescisionSkidSamples(22050, 2, rand);
  let diff = 0, sum = 0; for (let i = 1; i < x.length; i++) { diff += (x[i] - x[i - 1]) ** 2; sum += x[i] ** 2; }
  assert.ok(diff / sum < 0.15, 'mostly low frequencies (' + (diff / sum).toFixed(3) + ')');
  const rms = Math.sqrt(sum / x.length);
  assert.ok(Math.abs(x[0] - x.at(-1)) < rms * 1.5, 'no step at the loop point');
});

test('the harpoon fired is a cannon\'s boom; its rope runs out behind it, louder and higher the further it goes, and runs home', () => {
  const low = (k) => Math.min(...medescisionRecipe(k).layers.filter(l => l.type === 'tone').map(l => l.freq));
  assert.ok(low('twip') < 80 && low('twipLoaded') <= low('twip'), 'a deep boom under the launch');
  const engine = fakeEngine(), snd = new MedescisionSound(engine);
  const flying = (len) => ({ id: 'm1', x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true, velocity: { x: 0, y: 0, z: 0 }, mode: 'ACTIVE', harpoon: { state: 'launched', length: len, position: { x: 0, y: 1, z: -len } } });
  const opts = { active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now: 1 };
  snd.update([flying(3)], opts);
  const zip = snd.loops.get('m1:zip'), near = { ...zip.o };
  snd.update([flying(18)], opts);
  assert.ok(zip.o.gain > near.gain && zip.o.rate > near.rate, 'further out: louder and higher');
  snd.update([{ ...flying(10), harpoon: { state: 'retracting', length: 10, position: { x: 0, y: 1, z: -10 } } }], opts);
  assert.ok(snd.loops.has('m1:zip'), 'reeling home');
  snd.update([{ ...flying(0), harpoon: { state: 'embedded', length: 10 } }], opts);
  assert.ok(!snd.loops.has('m1:zip'), 'held: the rope is still');
});

test('a ram is heard by how hard it was; a shove is not', () => {
  assert.equal(medescisionEventSound(ev('collision', { outcome: 'hit', speed: 12 })), 'ramHit');
  assert.equal(medescisionEventSound(ev('collision', { outcome: 'push', speed: 2 })), null);
  const engine = fakeEngine(), gains = []; engine.play = (r, o) => { gains.push(o.gain); };
  const snd = new MedescisionSound(engine), c = { id: 'm1', x: 0, y: 0, z: 0, mode: 'ACTIVE', harpoon: { state: 'ready' } };
  snd.update([c], { active: true, listener: { x: 0, y: 0, z: 1 }, yaw: 0, now: 5 });
  snd.event(ev('collision', { outcome: 'hit', speed: 5, targetId: 'a', point: { x: 0, y: 1, z: -2 } }), [c], 5);
  snd.event(ev('collision', { outcome: 'hit', speed: 14, targetId: 'b', point: { x: 0, y: 1, z: -2 } }), [c], 5);
  assert.ok(gains[1] > gains[0] * 1.5);
});

test('Leap: the springs as it hops, the winch snapping in as it flings (no second let-go), and a landing heard by how hard it came down', () => {
  assert.equal(medescisionEventSound(ev('leapt', { how: 'hop' })), 'leap');
  assert.equal(medescisionEventSound(ev('leapt', { how: 'fling' })), 'flingOff');
  assert.equal(medescisionEventSound(ev('tetherReleased', { reason: 'flung' })), null);
  for (const k of ['leap', 'flingOff', 'land']) assert.equal(medescisionRecipe(k).tag, k);
  const landGain = (vy, air) => {
    const engine = fakeEngine(), got = []; engine.play = (r, o) => got.push([r.tag, o.gain]);
    const snd = new MedescisionSound(engine), c = { id: 'm1', x: 0, y: 0, z: 0, mode: 'ACTIVE', speed: 0, harpoon: { state: 'ready' } };
    const o = (now) => ({ active: true, listener: { x: 0, y: 0, z: 1 }, yaw: 0, now });
    snd.update([{ ...c, grounded: true, velocity: { x: 0, y: 0, z: 0 } }], o(5));
    snd.update([{ ...c, grounded: false, velocity: { x: 0, y: 3, z: 0 } }], o(5.02));
    snd.update([{ ...c, grounded: false, velocity: { x: 0, y: vy, z: 0 } }], o(5 + air));
    snd.update([{ ...c, grounded: true, velocity: { x: 0, y: 0, z: 0 } }], o(5.02 + air));
    return got.find(([t]) => t === 'land')?.[1] ?? 0;
  };
  assert.equal(landGain(-2, 0.1), 0, 'a bump is not a landing');
  assert.ok(landGain(-12, 1.2) > landGain(-5, 0.7) * 1.4, 'a long fall lands harder than a hop');
});

test('11 December: a bite sounds like what it bit; righting, discharge, a dry pump and the launcher restored each have their own sound', () => {
  const bite = (material, surface = 'wall') => medescisionEventSound(ev('harpoonEmbedded', { targetKind: 'world', surface, material }));
  assert.equal(bite('wood'), 'stickWood');
  assert.equal(bite('stone'), 'stickWall');
  assert.equal(bite('stone', 'ground'), 'stickStone');
  assert.equal(bite('metal'), 'stickMachine');
  assert.equal(bite('earth', 'ground'), 'stickGround');
  assert.equal(medescisionEventSound(ev('leapt', { how: 'right' })), 'right', 'righting is not an ordinary landing');
  assert.equal(medescisionEventSound(ev('treatmentEnded', { reason: 'completed' })), 'discharge');
  assert.equal(medescisionEventSound(ev('treatmentEnded', { reason: 'outOfSupply' })), 'dry');
  assert.equal(medescisionEventSound(ev('treatmentEnded', { reason: 'selfDismissed' })), 'unbuckle');
  assert.equal(medescisionEventSound(ev('treatmentEnded', { reason: 'flung' })), null, 'the fling is its own sound');
  assert.equal(medescisionEventSound(ev('treatmentEnded', { reason: 'wrecked' })), null);
  assert.equal(medescisionEventSound(ev('launcherRestored')), 'restored');
  for (const k of ['right', 'discharge', 'dry', 'unbuckle', 'restored', 'stickWood', 'stickStone', 'creak', 'braceOn', 'braceOff', 'loadFire', 'loadFrost', 'loadGale', 'loadSteel', 'loadSpark'])
    assert.ok(medescisionRecipe(k).known, k);
});

test('its own loops: seamless, bounded and not silent; the wheels knock once a turn, the winch clicks fourteen a second, the pump strokes', () => {
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [name, gen] of [['roll', medescisionRollSamples], ['winch', medescisionWinchSamples], ['treat', medescisionTreatSamples], ['brake', medescisionBrakeSamples], ['strain', medescisionStrainSamples]]) {
    const x = gen(22050, undefined, rand);
    let peak = 0, sum = 0; for (const v of x) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    const rms = Math.sqrt(sum / x.length);
    assert.ok(peak <= 1 && rms > 0.01, name + ' rms ' + rms.toFixed(3));
    // (the join: the last sample runs into the first without a step bigger than the loop's own sample-to-sample motion)
    let step = 0; for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
    assert.ok(Math.abs(x[0] - x[x.length - 1]) <= step + 1e-6, name + ' joins');
  }
  // the winch's pawl: energy in 2.4–3 kHz comes in fourteen bursts a second
  const w = medescisionWinchSamples(22050, 1, rand), env = [];
  for (let b = 0; b < 100; b++) { let e = 0; for (let i = b * 220; i < b * 220 + 220; i++) e += w[i] * w[i]; env.push(e); }
  const mean = env.reduce((a, b) => a + b) / env.length; let peaks = 0;
  for (let i = 1; i < env.length - 1; i++) if (env[i] > mean * 1.5 && env[i] >= env[i - 1] && env[i] > env[i + 1]) peaks++;
  assert.ok(peaks >= 10 && peaks <= 18, 'pawl clicks ' + peaks);
});

test('the loops follow the carriage: the treatment pump runs while a patient is treated, the brake on hard deceleration, the strain under load; all stop when it is wrecked, gone or the sound is off', () => {
  const engine = fakeEngine(), snd = new MedescisionSound(engine);
  const opts = (now) => ({ active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now });
  const car = (o = {}) => ({ id: 'm1', x: 0, y: 0, z: 0, speed: 12, grounded: true, velocity: { x: 0, y: 0, z: -12 }, mode: 'ACTIVE', heading: 0,
    harpoon: { state: 'embedded', length: 10, tension: 300, position: { x: 0, y: 0, z: -10 } }, patient: { id: 'p', paused: false, dry: false }, ...o });
  snd.update([car()], opts(5));
  snd.update([car({ speed: 11.7 })], opts(5 + 1 / 60)); // (18 m/s²: reversing against its run)
  snd.update([car({ speed: 11.4 })], opts(5 + 2 / 60));
  const keys = () => [...snd.loops.keys()].map((k) => k.split(':')[1]).sort();
  assert.ok(keys().includes('treat') && keys().includes('strain') && keys().includes('brake') && keys().includes('roll'), keys().join());
  const handles = [...snd.loops.values()];
  snd.update([car({ mode: 'DESTROYED', speed: 0 })], opts(5 + 3 / 60));
  assert.deepEqual(keys(), [], 'wrecked: every loop let go');
  snd.update([car()], opts(6)); assert.ok(keys().length > 0);
  snd.update([], opts(6.1)); assert.deepEqual(keys(), [], 'gone from the snapshot');
  snd.update([car()], opts(7)); snd.update([car()], { ...opts(7.1), active: false }); assert.deepEqual(keys(), [], 'the match over or the sound off');
  assert.ok(handles.every((h) => h.stopped));
});

test('arrestor catch and Over-Wind play dedicated cues and drive winch & strain loops even during yield/stall', () => {
  assert.equal(medescisionEventSound(ev('arrestStart')), 'arrestStart');
  assert.equal(medescisionEventSound(ev('arrestCaught')), 'arrestCaught');
  assert.ok(medescisionRecipe('arrestStart').known && medescisionRecipe('arrestCaught').known);
  const engine = fakeEngine(), snd = new MedescisionSound(engine);
  const opts = { active: true, listener: { x: 0, y: 0, z: 2 }, yaw: 0, now: 5 };
  const yielding = { id: 'm1', x: 0, y: 6, z: 0, speed: 12, grounded: false, velocity: { x: 0, y: 0, z: -12 }, mode: 'ACTIVE',
    harpoon: { state: 'embedded', length: 12, tension: 0, arresting: true, arrestCaught: false, position: { x: 0, y: 0, z: 3 } } };
  snd.update([yielding], opts);
  snd.event(ev('arrestStart'), [yielding], 5);
  snd.event(ev('arrestCaught'), [yielding], 5);
  assert.deepEqual(engine.played, ['arrestStart', 'arrestCaught']);
  assert.ok(snd.loops.has('m1:strain'), 'yield phase keeps tensioned cable singing even at low reported tension');
  const caught = { ...yielding, harpoon: { ...yielding.harpoon, arrestCaught: true } };
  snd.update([caught], { ...opts, now: 5.05 });
  assert.ok(snd.loops.has('m1:winch'), 'arrestCaught drives winch ratchet loop');
  const caughtRate = snd.loops.get('m1:winch').o.rate;
  snd.update([{ ...caught, overwind: true, harpoon: { ...caught.harpoon, arresting: false, arrestCaught: false } }], { ...opts, now: 5.1 });
  assert.ok(snd.loops.has('m1:winch') && snd.loops.get('m1:winch').o.rate > caughtRate, 'Over-Wind surges winch pitch higher');
});
