import test from 'node:test';
import assert from 'node:assert/strict';
import { blowDirection, flinchScale, hitKick, hitstopSeconds, impactPoint, REBOUND, reboundStop } from './hitFeel.mjs';
import {
  blockRecipe, castRecipe, dashRecipe, guardBreakRecipe, killRecipe, parryRecipe, spatialize, swingRecipe, swordHitRecipe, unsheatheRecipe, automaticParryRecipe, chivalryHitRecipe, chivalryRiseRecipe, chivalryStrikeRecipe,
} from './sound/soundRecipes.mjs';

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('a blow lands on the chest, on the side facing the attacker', () => {
  const point = impactPoint({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2 });
  assert.equal(point.y, 1.2);
  assert.ok(point.z > 0.3 && point.z < 0.33);
  assert.deepEqual(blowDirection({ x: 0, z: 0 }, { x: 0, z: 2 }), { x: 0, z: -1 });
  assert.deepEqual(impactPoint({ x: 1, y: 0, z: 1 }, null), { x: 1, y: 1.2, z: 1 });
});

test('the heavy third strike and the killing blow freeze and kick harder, but only briefly', () => {
  assert.ok(hitstopSeconds({ strike: 2 }) > hitstopSeconds({ strike: 0 }));
  assert.ok(hitstopSeconds({ kill: true }) > hitstopSeconds({ strike: 2 }));
  assert.ok(hitstopSeconds({ kill: true }) <= 0.12, 'short enough not to fall behind the server swing');
  assert.ok(hitKick({ kill: true }) >= hitKick({ strike: 2 }) && hitKick({ strike: 2 }) > hitKick({ strike: 0 }));
});

test('hit sounds layer a crack, a crunch, a body thump and a steel ring; the heavy third strike adds weight', () => {
  const light = swordHitRecipe(seeded(1), { strike: 0 });
  const heavy = swordHitRecipe(seeded(1), { strike: 2 });
  const kill = swordHitRecipe(seeded(1), { kill: true });
  assert.ok(light.layers.some((layer) => layer.type === 'ring'));
  assert.ok(light.layers.some((layer) => layer.type === 'noise' && layer.filter === 'highpass'));
  assert.ok(light.layers.some((layer) => layer.type === 'tone' && layer.slideTo < layer.freq), 'the thump drops in pitch');
  assert.ok(heavy.layers.length > light.layers.length);
  assert.ok(kill.layers.length > heavy.layers.length && kill.reverb > heavy.reverb);
  assert.ok(killRecipe(seeded(5)).reverb >= 0.5, 'the killing blow rings out in the courtyard');
  for (const recipe of [light, heavy, kill, blockRecipe(seeded(2)), guardBreakRecipe(seeded(2)), parryRecipe(seeded(3)), swingRecipe(seeded(4)), killRecipe(seeded(5)), castRecipe(seeded(6)), dashRecipe(seeded(8))]) {
    for (const layer of recipe.layers) {
      const freqs = layer.type === 'ring' ? layer.partials.map((p) => p.freq) : [layer.freq];
      for (const f of freqs) assert.ok(f > 20 && f < 16000, `audible frequency ${f}`);
    }
  }
});

test('a blow on a guard rings, scrapes and lands with weight; a guard breaking is its own PER-CUNK', () => {
  const block = blockRecipe(seeded(9));
  assert.ok(block.layers.some((layer) => layer.type === 'noise' && layer.filter === 'bandpass' && layer.sweepTo < layer.freq), 'the edges scrape');
  assert.ok(block.layers.some((layer) => layer.type === 'tone' && layer.freq < 200 && layer.slideTo < layer.freq), 'the braced arm takes the weight');
  const crunch = guardBreakRecipe(seeded(9));
  assert.ok(crunch.layers.some((layer) => !layer.at && layer.type === 'noise' && layer.filter === 'highpass'), 'PER: the blow lands at once');
  const late = crunch.layers.filter((layer) => (layer.at ?? 0) > 0);
  const give = Math.min(...late.map((layer) => layer.at));
  assert.ok(give >= 0.02 && give <= 0.05, 'CUNK: the guard caves a beat later');
  assert.ok(late.some((layer) => layer.type === 'tone' && layer.freq < 120 && layer.slideTo < layer.freq), 'a thud that drops');
  assert.ok(late.some((layer) => layer.type === 'noise' && layer.sweepTo < layer.freq), 'a crunch that caves in');
  assert.ok(late.filter((layer) => layer.type === 'ring' && layer.at > give + 0.05).length >= 3, 'then mail and buckles rattle');
  assert.ok(crunch.reverb > block.reverb, 'and it rings out further than a blow on a guard');
});

test('no two hits sound identical', () => {
  const rand = seeded(7);
  const a = swordHitRecipe(rand, { strike: 1 });
  const b = swordHitRecipe(rand, { strike: 1 });
  const ringA = a.layers.find((layer) => layer.type === 'ring').partials[0].freq;
  const ringB = b.layers.find((layer) => layer.type === 'ring').partials[0].freq;
  assert.notEqual(ringA, ringB);
});

test('sounds are panned toward their side and quieter far away', () => {
  // facing -z (yaw 0), a hit off to the right (+x) pans right
  const right = spatialize({ x: 0, z: 0 }, 0, { x: 5, z: 0 });
  const left = spatialize({ x: 0, z: 0 }, 0, { x: -5, z: 0 });
  assert.ok(right.pan > 0.5 && left.pan < -0.5);
  const near = spatialize({ x: 0, z: 0 }, 0, { x: 0, z: -2 });
  const far = spatialize({ x: 0, z: 0 }, 0, { x: 0, z: -30 });
  assert.ok(near.gain > far.gain && far.gain >= 0.12);
});

test('drawing the sword: steel hisses along the scabbard, rising, then the blade clears it and sings', () => {
  const draw = unsheatheRecipe(() => 0.5);
  const hiss = draw.layers.find((layer) => layer.type === 'noise' && layer.sweepTo);
  assert.ok(hiss.sweepTo > hiss.freq, 'the hiss climbs as the blade speeds up');
  const song = draw.layers.find((layer) => layer.type === 'ring');
  assert.ok(song.at >= hiss.attack, 'the ring comes as the point clears, not before');
  assert.ok(song.partials[0].decay > 1, 'and hangs in the air');
});

test('a blow on hardened plate: one full clang, only a tick for another within its ring, and none for a burn\'s lick', async () => {
  const { steelHitFeel, STEEL_HIT, glancing } = await import('./hitFeel.mjs');
  const blow = { type: 'damage', source: 'sword', amount: 21, steel: 0.9 };
  assert.deepEqual(steelHitFeel(blow, { lastClangAt: -Infinity, now: 5 }), { strength: 0.9, full: true });
  assert.equal(steelHitFeel(blow, { lastClangAt: 5, now: 5 + STEEL_HIT.ringSec / 2 }).full, false, 'a quick second blow ticks');
  assert.equal(steelHitFeel({ ...blow, source: 'burn' }, { now: 5 }), null, 'a lick of fire: no clang');
  assert.equal(steelHitFeel({ ...blow, steel: undefined }, { now: 5 }), null, 'no plate');
  assert.equal(steelHitFeel({ ...blow, amount: 0 }, { now: 5 }), null);
  // glancing reads only at the low end of the sword's range (a normal good blow is no scrape)
  assert.ok(glancing(0.1) && !glancing(0.8) && !glancing(1));
});

test('the clang is as hard as the plate: fresh rings bright and long, worn is a short dull clunk; my own is punchier', async () => {
  const { steelClangRecipe } = await import('./sound/soundRecipes.mjs');
  const ringOf = (recipe) => recipe.layers.find((layer) => layer.type === 'ring');
  const fresh = steelClangRecipe(seeded(3), { strength: 1 });
  const half = steelClangRecipe(seeded(3), { strength: 0.5 });
  const worn = steelClangRecipe(seeded(3), { strength: 0.05 });
  assert.ok(ringOf(fresh).partials[0].freq > ringOf(worn).partials[0].freq * 1.8, 'fresh rings higher');
  assert.ok(ringOf(fresh).partials[0].decay > ringOf(worn).partials[0].decay * 3, 'and longer');
  const scrape = (recipe) => recipe.layers.find((layer) => layer.type === 'noise' && layer.filter === 'bandpass' && layer.sweepTo < layer.freq);
  assert.ok(scrape(half) && !scrape(worn), 'half worn: a TANG with a scrape');
  const mine = steelClangRecipe(seeded(3), { strength: 1, local: true });
  assert.ok(mine.layers.length > fresh.layers.length && mine.reverb < fresh.reverb, 'inside the helm: a thump, less courtyard');
  for (const recipe of [fresh, half, worn, mine]) {
    for (const layer of recipe.layers) {
      const freqs = layer.type === 'ring' ? layer.partials.map((p) => p.freq) : [layer.freq];
      for (const f of freqs) assert.ok(f > 20 && f < 16000, `audible frequency ${f}`);
    }
  }
});

// ---- the blow's way and its held instant (Phase C: ordinary impact feedback)
import { BODY_HITSTOP, cutTravel, hitstopShownAt } from './hitFeel.mjs';

test('a blow is drawn going the way its blade went: the forehand right to left, the backhand left to right, the chop down', () => {
  // (facing -z: right is +x)
  const fore = cutTravel(0, 0, 0), back = cutTravel(1, 0, 0), chop = cutTravel(2, 0, 0);
  assert.ok(fore.x < -0.9 && fore.y < 0, `forehand: ${JSON.stringify(fore)}`);
  assert.ok(back.x > 0.9 && back.y > 0, `backhand: ${JSON.stringify(back)}`);
  assert.ok(chop.y < -0.95, `chop: ${JSON.stringify(chop)}`);
  // and turns with the attacker
  const turned = cutTravel(0, Math.PI / 2, 0);
  assert.ok(Math.abs(turned.z) > 0.9);
});

test('the attacker body holds its landed blow an instant, then is back with the chain before its next swing', () => {
  const stop = { at: 10, hold: 0.06 };
  assert.equal(hitstopShownAt(9.9, stop), 9.9);
  assert.equal(hitstopShownAt(10.03, stop), 10);
  const end = 10 + stop.hold + BODY_HITSTOP.catchUp;
  assert.ok(Math.abs(hitstopShownAt(end - 1e-9, stop) - end) < 1e-6);
  assert.equal(hitstopShownAt(end + 0.1, stop), end + 0.1);
  // never ahead of the chain, and caught up long before the next strike's contact (0.7 s on)
  for (let t = 10; t < end; t += 0.01) assert.ok(hitstopShownAt(t, stop) <= t + 1e-9);
  assert.ok(end - 10 < 0.3);
});

test('a blade caught on a guard stops, goes back the way it came, then rejoins the chain before the next cut', () => {
  for (const strike of [0, 1, 2]) {
    const stop = reboundStop(10, { strike });
    assert.equal(hitstopShownAt(10 + stop.hold * 0.5, stop), 10, 'held on the guard');
    const back = hitstopShownAt(10 + stop.hold + REBOUND.give, stop);
    assert.ok(Math.abs(back - (10 - REBOUND.back)) < 1e-9, 'thrown back along its own arc');
    const end = stop.hold + REBOUND.give + REBOUND.catchUp;
    assert.ok(end < 0.45, 'home with the chain well before the next contact, 0.7 s on');
    let last = 10;
    for (let t = 0; t <= end + 0.05; t += 1 / 240) {
      const shown = hitstopShownAt(10 + t, stop);
      assert.ok(shown <= 10 + t + 1e-9, 'never ahead of the chain');
      assert.ok(Math.abs(shown - last) < 0.02, 'and never a jump');
      last = shown;
    }
    assert.equal(hitstopShownAt(10 + end + 0.01, stop), 10 + end + 0.01);
  }
});

test('a scrape throws a knight plainly less than a clean cut', () => {
  assert.ok(flinchScale(0.1) < 0.6 && flinchScale(1) >= 1.15);
  assert.ok(flinchScale(0.6) > 0.85 && flinchScale(0.6) < 1);
});

test('each of Spells & Chivalry\'s landings has a sound of its own, sound in every layer and over in good time', () => {
  const kinds = [{ strike: 'stab' }, { strike: 'spin' }, ...[['fire', 'fireball'], ['fire', 'coreflagration'], ['frost', 'frostfire'], ['gale', 'gale'], ['steel', 'steel'], ['lightning', 'line_of_conduct']].map(([element, spell]) => ({ element, spell }))];
  const made = kinds.map((kind) => chivalryHitRecipe(seeded(3), kind));
  for (const { layers } of made) for (const layer of layers) {
    for (const part of layer.partials ?? [layer]) assert.ok(part.gain > 0 && part.gain < (part.decay < 0.04 ? 2.5 : 2) && part.decay > 0 && part.freq > 20 && part.freq < 20000, JSON.stringify(part));
    assert.ok((layer.at ?? 0) >= 0 && (layer.at ?? 0) < 0.7);
  }
  assert.equal(new Set(made.map((recipe) => JSON.stringify(recipe.layers))).size, kinds.length);
});

test('Spells & Chivalry\'s blows are heavy steel: a clang well under the parry\'s ring, echoing, and never a chime', () => {
  const rings = (recipe) => recipe.layers.filter((layer) => layer.type === 'ring');
  const loudest = (layer) => layer.partials.reduce((most, note) => (note.gain > most.gain ? note : most));
  const parry = loudest(rings(parryRecipe(seeded(5))).reduce((most, layer) => (loudest(layer).gain > loudest(most).gain ? layer : most)));
  const slashes = [['fire', 'fireball'], ['fire', 'coreflagration'], ['frost', 'frostfire'], ['gale', 'gale'], ['steel', 'steel'], ['lightning', 'line_of_conduct']];
  const landings = ['stab', 'spin'].map((strike) => chivalryHitRecipe(seeded(5), { strike })).concat(slashes.map(([element, spell]) => chivalryHitRecipe(seeded(5), { strike: 'slash', element, spell })));
  for (const recipe of landings) {
    assert.ok(rings(recipe).length > 0, 'steel in every one of them');
    // (what comes back off the walls: the last blow's own notes, fainter each time)
    const heard = rings(recipe), echoes = heard.filter((layer) => layer.partials[0].attack > 0.001).sort((a, b) => a.at - b.at);
    assert.equal(echoes.length, 3);
    for (let i = 1; i < 3; i += 1) assert.ok(loudest(echoes[i]).gain < loudest(echoes[i - 1]).gain);
    for (const layer of heard) {
      const note = loudest(layer);
      assert.ok(layer.partials[0].freq < parry.freq * 0.6 && note.decay < parry.decay, 'not to be taken for a parry');
      if (!echoes.includes(layer)) assert.ok(layer.partials.length >= 8, 'a clang is many notes');
      // (no fifth, third or octave over the note it is struck on)
      const root = layer.partials[0].freq;
      for (const { freq } of layer.partials) for (const chime of [1.25, 1.26, 1.5, 2]) assert.ok(Math.abs(freq / root / chime - 1) > 0.012, `${freq / root}`);
    }
  }
  // (the spin's is the loud one: one blow, bigger than the others, and its echoes with it)
  const most = (recipe, echo) => Math.max(...rings(recipe).filter((layer) => (layer.partials[0].attack > 0.001) === echo).map((layer) => loudest(layer).gain));
  for (const other of [landings[0], ...landings.slice(2)]) for (const echo of [false, true]) assert.ok(most(landings[1], echo) > 1.3 * most(other, echo));
});

test('the stab goes out as a thunderstorm and the spin with a whip, hit or miss; the clang is only for a hit', () => {
  const cracks = (recipe) => recipe.layers.filter((layer) => layer.type === 'noise' && layer.attack <= 0.0003 && layer.freq > 1300 && layer.decay < 0.05);
  const stab = chivalryStrikeRecipe(seeded(5), { strike: 'stab' }), spin = chivalryStrikeRecipe(seeded(5), { strike: 'spin' });
  // the flash at once, a gap for the steel of a blow landing, and then more of the storm, darker and darker
  const air = stab.layers.filter((layer) => layer.type === 'noise'), brightest = (from, to) => Math.max(...air.filter((layer) => layer.at >= from && layer.at < to).map((layer) => layer.freq));
  assert.ok(cracks(stab).some((layer) => layer.at < 0.001 && layer.gain > 1));
  assert.ok(!air.some((layer) => layer.at > 0.032 && layer.at < 0.06));
  assert.ok(brightest(0, 0.03) > 5000 && brightest(0.06, 0.15) < 2000 && brightest(0.3, 2) < 700 && air.some((layer) => layer.at > 0.4));
  // the whip: it whistles up, and then the crack
  const whistle = spin.layers.filter((layer) => layer.type === 'noise' && layer.sweepTo > 4000).at(-1);
  assert.ok(whistle.sweepTo > 5 * whistle.freq && cracks(spin).some((layer) => layer.gain > 1.5 && layer.at >= whistle.at + whistle.attack));
  for (const recipe of [stab, spin]) assert.ok(!recipe.layers.some((layer) => layer.type === 'ring'), 'no steel rung on nobody');
});

test('Spells & Chivalry is taken up with no tune, and nothing in it or in its stab is a machine\'s', () => {
  const start = chivalryRiseRecipe(seeded(5)), ready = chivalryRiseRecipe(seeded(5), { ready: true }), stab = chivalryStrikeRecipe(seeded(5), { strike: 'stab' });
  // ("too future techno, like the zip sound": no buzzing wave, no note that slides, no wind that sweeps)
  for (const { layers } of [start, ready, stab]) for (const layer of layers) {
    // (a low, narrow band of noise needs a great deal of gain to be heard at all)
    assert.ok(layer.gain < 9 && layer.freq > 20 && layer.freq < 16000 && layer.at >= 0, JSON.stringify(layer));
    if (layer.type === 'tone') assert.ok(layer.wave === 'sine' && !layer.slideTo && layer.gain < 0.13);
    else assert.ok(layer.type === 'noise' && Math.abs(Math.log2(layer.sweepTo / layer.freq)) < 0.6);
  }
  // (still, for a blink, before it takes hold 0.65 s after it began)
  assert.ok(Math.max(...start.layers.map((layer) => layer.at + layer.attack + (layer.hold ?? 0) + layer.decay)) < 0.68);
});
