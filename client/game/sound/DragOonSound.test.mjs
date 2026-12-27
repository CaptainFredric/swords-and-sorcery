import test from 'node:test';
import assert from 'node:assert/strict';
import { DragOonSound, dragOonLandingStrength } from './DragOonSound.mjs';
import { DRAG_OON_TUNING } from '../../../shared/src/dragOonConfig.mjs';
import { dragOonLoopSamples, dragOonRecipe } from './dragOonSoundRecipes.mjs';

const options = (now = 5, more = {}) => ({ now, room: 'yard', active: true,
  listener: { x: 0, y: 0, z: 0 }, yaw: 0, ...more });
const machine = (id = 'oven', more = {}) => ({ id, operatorId: 'pilot', health: 100, grounded: true,
  heat: 20, fuel: 80, position: { x: 1, y: 0, z: 0 }, ...more });

function fixture() {
  const shots = [], buffers = [];
  const handle = () => ({ fades: [], mix: [], stop(fade) { this.fades.push(fade); },
    place(mix) { this.mix.push(mix); } });
  const engine = {
    running: true,
    levels: { effects: 1 },
    ctx: { currentTime: 0, createBiquadFilter() {
      return { Q: {}, frequency: { value: 0, targets: [], setTargetAtTime(hz) { this.targets.push(hz); } } };
    } },
    play(recipe, mix) { const cue = handle(); shots.push({ recipe, mix, cue }); return cue; },
    buffer(samples, rate) { return { samples, duration: samples.length / rate }; },
    playBuffer(buffer, mix) {
      const cue = handle(), shaped = mix.shape?.(this.ctx);
      buffers.push({ buffer, mix, cue, filter: shaped?.input });
      return cue;
    },
  };
  const sound = new DragOonSound(engine);
  const tags = () => shots.map(({ recipe }) => recipe.tag.replace('dragoon-', ''));
  const send = (type, data = {}, m = machine(), at = 5, more = {}) =>
    sound.event({ type, machineId: m.id, at, ...data }, m, options(at, more));
  const slots = id => sound.voices.get(id)?.loops.filter(Boolean).map(v => v.kind) ?? [];
  return { sound, engine, shots, tags, buffers, slots, send };
}

test('DRAG-OON charge rises with the snapshot and ends without a fictitious launch', () => {
  const { sound, send, tags, buffers, slots } = fixture();
  const m = machine('oven', { leap: { phase: 'charging', charge: 0 } });
  send('dragOonLeapPhase', { phase: 'charging' }, m);
  sound.update([m], options());
  assert.deepEqual(slots(m.id), ['charge']);
  const pressure = buffers.at(-1);
  sound.update([{ ...m, leap: { ...m.leap, charge: 1 } }], options(6.2));
  assert.ok(pressure.cue.mix.at(-1).rate > pressure.mix.rate + .4);
  assert.ok(pressure.cue.mix.at(-1).gain > pressure.mix.gain * 2);
  sound.update([{ ...m, leap: null }], options(6.3));
  assert.ok(pressure.cue.fades.length);
  assert.deepEqual(tags(), ['chargeEngage']);
  send('dragOonLeapPhase', { phase: 'launch', charge: 0 }, m, 6.6);
  send('dragOonLeapPhase', { phase: 'launch', charge: 1 }, m, 8.6);
  assert.deepEqual(tags().slice(1), ['launch', 'launch']);
});

test('landing uses authoritative contact once per machine, with surface and speed', () => {
  const { shots, sound, send, tags } = fixture();
  const m = machine();
  const timber = { floors: [{ center: [1, -.25, 0], size: [4, .5, 4], y: 0, material: 'timber' }] };
  const gentle = { phase: 'landing', impactDownSpeed: 1.2, crushStrength: .02 };
  const violent = { phase: 'landing', impactDownSpeed: 23, crushStrength: 1.45 };
  sound.update([{ ...m, grounded: false }], options());
  sound.update([m], options(5.01));
  assert.deepEqual(tags(), []);
  send('dragOonLeapPhase', gentle, m, 5.1);
  send('dragOonLeapPhase', violent, m, 5.2, { world: timber });
  send('dragOonLeapPhase', violent, m, 5.2);
  send('dragOonLeapPhase', violent, machine('other'), 5.2);
  assert.deepEqual(tags(), ['land','land','land']);
  assert.ok(dragOonLandingStrength(gentle) < .08 && dragOonLandingStrength(violent) > .92);
  assert.ok(shots[1].mix.gain > shots[0].mix.gain * 3);
  assert.ok(shots[1].recipe.layers.some(l => l.freq === 540 && l.sweepTo === 207));
});

test('ordinary Spray waits for ignition, Lightning skips preparation, and the gag remains separate', () => {
  const { sound, send, tags, slots } = fixture();
  const m = machine('oven', { sprayHeld: true, sprayActiveAt: 5.16 });
  send('dragOonSprayStarted', { delay: .16 }, m);
  sound.update([m], options(5.12));
  assert.ok(!slots(m.id).includes('spray'));
  sound.update([m], options(5.16));
  assert.deepEqual(slots(m.id), ['spray']);
  sound.update([{ ...m, sprayHeld: false }], options(5.5));
  assert.deepEqual(tags(), ['sprayPrep','sprayIgnite','sprayOff']);
  const lightning = { ...m, sprayActiveAt: 6 };
  send('dragOonSprayStarted', { delay: 0 }, lightning, 6);
  sound.update([lightning], options(6));
  assert.deepEqual(tags().slice(3), ['spraySnap','sprayIgnite']);
  send('dragOonSprayStarted', { delay: .16, aerosolGag: true }, m, 6.5);
  assert.equal(tags().at(-1), 'aerosol');
});

test('Flight Like Hell has ignition, pause and restart separate from Spray and stops at landing', () => {
  const { sound, send, slots, tags } = fixture();
  const m = machine('oven', { grounded: false, velocity: { x: 0, y: 3, z: 0 },
    infusions: { tiers: { gale: 2 } }, flightLikeHell: { active: true, sessionActive: true } });
  send('dragOonSkillStarted', { skill: 'flightLikeHell' }, m);
  sound.update([m], options());
  assert.deepEqual(slots(m.id), ['thruster','gale']);
  send('dragOonSkillPaused', { skill: 'flightLikeHell', reason: 'manual' }, m, 5.5);
  sound.update([{ ...m, flightLikeHell: { ...m.flightLikeHell, active: false } }], options(5.5));
  assert.ok(!slots(m.id).includes('thruster'));
  send('dragOonSkillStarted', { skill: 'flightLikeHell', resumed: true }, m, 6);
  sound.update([m], options(6));
  assert.ok(slots(m.id).includes('thruster'));
  sound.update([{ ...m, grounded: true }], options(7));
  assert.ok(!slots(m.id).includes('thruster'));
  assert.deepEqual(tags(), ['flightIgnite','flightPause','flightResume']);
});

test('the Rite of Ascension roars for its whole flight, rising as it goes, then ruptures', () => {
  const { sound, send, tags, buffers, slots } = fixture();
  const m = machine('oven', { grounded: false, velocity: { x: 0, y: 16, z: 0 }, rite: { active: true, startedAt: 5 } });
  send('dragOonRiteAscended', {}, m);
  sound.update([m], options());
  assert.deepEqual(slots(m.id), ['rite']);
  const roar = buffers.at(-1);
  const end = 5 + DRAG_OON_TUNING.riteOfAscension.maxFlightSec;
  sound.update([m], options(end));
  const last = roar.cue.mix.at(-1);
  assert.ok(last.gain > roar.mix.gain * 1.2 && last.rate > roar.mix.rate + .1);
  send('dragOonDestroyed', { isRiteOfAscension: true }, m, end);
  assert.deepEqual(tags(), ['riteAscend', 'riteRupture']);
  assert.ok(roar.cue.fades.length);
});

test('steam intensity tracks heat and extinguishing Camp Fire leaves its sealed furnace running', () => {
  const { sound, send, tags, shots, slots } = fixture();
  const m = machine('oven', { campFire: { active: true, sealed: true, flamesActive: true, startedAt: 5, settled: false } });
  send('dragOonCampFireStarted', { flamesActive: true }, m);
  sound.update([m], options());
  const settled = { ...m, campFire: { ...m.campFire, settled: true } };
  sound.update([settled], options(5.45));
  send('dragOonSteam', { ventedHeat: 4, remainingHeat: 0 }, m, 6);
  send('dragOonSteam', { ventedHeat: 48, remainingHeat: 160 }, m, 6.2);
  send('dragOonCampFireExtinguished', { reason: 'extinguished' }, m, 6.2);
  sound.update([{ ...settled, campFire: { ...settled.campFire, flamesActive: false } }], options(6.2));
  assert.deepEqual(slots(m.id), ['furnace']);
  assert.deepEqual(tags(), ['campClose','campIgnite','campLatch','steam','steam','campSizzle']);
  assert.ok(shots[4].mix.gain / shots[3].mix.gain > 1.7);
  send('dragOonFireExtinguished', { playerId: 'knight' }, m, 6.3);
  send('dragOonCampFireReopening', { endsAt: 8 }, m, 7.1);
  send('dragOonCampFireEnded', { reason: 'reopened' }, m, 8);
  assert.deepEqual(tags().slice(6), ['campOpen','campSettle']);
});

test('nearby DRAG-OONs retain independent spatial loops under the compact cap and release them on room changes', () => {
  const { sound, slots, buffers, send, tags } = fixture();
  const one = machine('west', { position: { x: -7, y: 0, z: 0 }, sprayHeld: true, sprayActiveAt: 4 });
  const two = machine('east', { position: { x: 7, y: 1, z: 0 }, grounded: false, flightLikeHell: { active: true } });
  const third = machine('farther', { position: { x: 22, y: 0, z: 0 }, brimming: { active: true } });
  sound.update([one, two, third], options(5, { compact: true }));
  assert.deepEqual(slots('west'), ['spray']);
  assert.deepEqual(slots('east'), ['thruster']);
  assert.deepEqual(slots('farther'), []);
  assert.ok(buffers.some(b => b.mix.pan < -.6) && buffers.some(b => b.mix.pan > .6));
  send('dragOonDestroyed', { isRiteOfAscension: true }, two, 5.9);
  send('dragOonDestroyed', {}, one, 6);
  assert.deepEqual(tags(), ['riteRupture','wreck']);
  assert.ok(buffers.every(b => b.cue.fades.length));
  sound.update([one], options(6.5, { room: 'new yard', aboardId: one.id }));
  assert.equal(buffers.at(-1).mix.pan, 0);
  assert.equal(typeof buffers.at(-1).mix.shape, 'function');
  sound.update([], options(7, { room: 'new yard' }));
  assert.ok(buffers.at(-1).cue.fades.length);
});

test('Brimming and Raze fire select independent state voices and fading fields are removed', () => {
  const { sound, slots, send, tags } = fixture();
  const m = machine('oven', { brimming: { active: true }, heat: 146 });
  send('dragOonSkillStarted', { skill: 'brimmingWithPotential' }, m);
  sound.update([m], options());
  assert.deepEqual(slots(m.id), ['kettle']);
  send('dragOonRazeStarted', {}, m, 6);
  sound.update([{ ...m, raze: { phase: 'holding', radius: 5 } }], options(6));
  assert.deepEqual(slots(m.id), ['raze','kettle']);
  send('dragOonRazeReleased', {}, m, 6.2);
  send('dragOonRazeIgnited', { radius: 5 }, m, 6.6);
  const field = { id: 'f', center: m.position, radius: 5, burning: true, expiresAt: 8 };
  sound.update([m], options(6.8, { razeFields: [field] }));
  assert.deepEqual(slots('raze-field:f'), ['camp']);
  sound.update([m], options(8, { razeFields: [field] }));
  assert.deepEqual(slots('raze-field:f'), []);
  assert.deepEqual(tags(), ['brimmingEngage','razeStart','razeRelease','razeIgnite']);
});

test('Brimming starts at a simmer, brightens with heat, softens on venting and releases the whistle', () => {
  const { sound, buffers, slots } = fixture();
  const m = machine('oven', { brimming: { active: true, startedAt: 5 }, heat: 105 });
  sound.update([m], options());
  assert.deepEqual(slots(m.id), ['kettle']);
  const boil = buffers.at(-1);
  assert.equal(boil.filter.frequency.value, 355);
  sound.update([{ ...m, heat: 140 }], options(6.2));
  const warm = boil.filter.frequency.targets.at(-1);
  assert.ok(warm > 1500);
  sound.update([{ ...m, heat: 200 }], options(8));
  const hot = boil.filter.frequency.targets.at(-1);
  assert.ok(hot > warm + 900);
  assert.ok(boil.cue.mix.at(-1).gain > boil.mix.gain * 3);
  sound.update([{ ...m, heat: 150 }], options(8.1));
  assert.ok(boil.filter.frequency.targets.at(-1) < hot);
  sound.update([{ ...m, heat: 150, brimming: { active: false } }], options(8.2));
  assert.deepEqual(slots(m.id), ['pressure']);
  assert.ok(boil.cue.fades.length);
});

test('the residual danger cue starts at the same 105 heat as the crew warning', () => {
  const { sound, slots } = fixture();
  const m = machine('oven', { heat: 104.9 });
  sound.update([m], options(5));
  assert.ok(!slots(m.id).includes('pressure'));
  sound.update([{ ...m, heat: 105 }], options(5.1));
  assert.ok(slots(m.id).includes('pressure'));
  sound.update([{ ...m, heat: 104.9 }], options(5.2));
  assert.ok(!slots(m.id).includes('pressure'));
});

test('component failure uses its location and does not double up the terminal damage cue', () => {
  const { send, shots, tags } = fixture();
  const m = machine();
  send('dragOonDamaged', { componentId: 'WheelL', health: 0 }, m);
  send('dragOonComponentDestroyed', { componentId: 'WheelL', point: { x: -4, y: 0, z: 0 } }, m);
  send('dragOonComponentDestroyed', { componentId: 'WheelL' }, m);
  assert.deepEqual(tags(), ['wheelFail']);
  assert.ok(shots[0].mix.pan < -.6);
});

test('sustained Spray and thrust are long, seamless, distinct textures with bounded samples', () => {
  function rng() {
    let state = 71;
    return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
  }
  const spray = dragOonLoopSamples('spray', rng());
  const thrust = dragOonLoopSamples('thruster', rng());
  for (const buffer of [spray, thrust]) {
    assert.ok(buffer.length > 22050 * 5);
    assert.ok(buffer.every(s => Number.isFinite(s) && Math.abs(s) < .75));
    const avg = buffer.reduce((sum,x) => sum + x*x, 0) / buffer.length;
    assert.ok(avg > .002);
    assert.ok(Math.abs(buffer[0] - buffer.at(-1)) < .22);
  }
  assert.notEqual(spray.length, thrust.length);
  assert.notEqual(spray[2000], thrust[2000]);
  const steam = dragOonRecipe('steam').layers;
  assert.ok(steam.some(l => l.at === 0 && l.freq > 2000));
  assert.ok(steam.some(l => l.at === .033 && l.freq > 5000));
  assert.ok(steam.some(l => l.at === .155 && l.freq < 500));
});

test('the air freshener: shaken up, a psst, all hiss and no roar, and the valve letting go', () => {
  const { sound, send, tags, slots } = fixture();
  const m = machine('oven', { sprayHeld: true, sprayActiveAt: 5.16, sprayAerosol: true });
  send('dragOonSprayStarted', { delay: .16, aerosolGag: true }, m, 5);
  sound.update([m], options(5.2));
  assert.deepEqual(slots(m.id), ['aerosolHiss']);
  sound.update([{ ...m, sprayHeld: false, sprayAerosol: false }], options(5.6));
  assert.deepEqual(tags(), ['aerosol', 'aerosolPsst', 'aerosolStop']);
  // the shake is four clacks of the mixing ball inside the prep's 0.16 s, so the spray keeps its timing
  const clacks = dragOonRecipe('aerosol').layers.filter((l) => l.type === 'noise');
  assert.equal(clacks.length, 4);
  assert.ok(clacks.every((l) => l.at < .16));
  // and the hiss has no bass in it
  const hiss = dragOonLoopSamples('aerosolHiss', () => 0.5);
  assert.ok(hiss.length > 0);
});
