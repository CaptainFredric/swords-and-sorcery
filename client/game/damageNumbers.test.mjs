import test from 'node:test';
import assert from 'node:assert/strict';
import { NUMBERS, damageNumberPalette, numberScale, placeNumber, popScale, shownValue, tallies, withCarry } from './damageNumbers.mjs';

test('a flurry leaves two numbers standing over a foe, the newest at the foot', () => {
  let standing = [];
  for (const [i, value] of [19, 20, 21, 28].entries()) {
    const at = i * 0.2, placed = placeNumber(standing, { value, at });
    assert.equal(placed.join, false);
    assert.equal(placed.lift, Math.min(i, NUMBERS.standing - 1));
    standing = [...standing.slice(placed.drop), { value, at }];
    assert.ok(standing.length <= NUMBERS.standing);
  }
  assert.deepEqual(standing.map((n) => n.value), [21, 28]);
});

test('the ticks of one burn add up in one number; a blow is never folded into them', () => {
  const burning = [{ value: 3, at: 1, ongoing: true, tally: true }];
  assert.deepEqual(placeNumber(burning, { value: 2, at: 1.5, ongoing: true }), { join: true, total: 5, value: 5, lift: 0, drop: 0, tally: true });
  assert.equal(placeNumber(burning, { value: 22, at: 1.5 }).join, false);
  assert.equal(placeNumber(burning, { value: 2, at: 3, ongoing: true }).join, false, 'a later burn starts its own');
});

test('a spear stabbing a machine is one total that climbs, not a stream of twos and fours', () => {
  // Spearer of Bad News on So-fist-ication: a thrust every 0.15 s, 2 to 4 each, wherever on the machine it lands
  let standing = [];
  const shown = [];
  for (let i = 0; i < 20; i += 1) {
    const value = [2, 3, 4, 3][i % 4], at = i * 0.15;
    const placed = placeNumber(standing, { value, at, source: 'medescision-thrust' });
    if (placed.join) Object.assign(standing.at(-1), { value: placed.value, at });
    else standing = [...standing.slice(placed.drop), { value, at, source: 'medescision-thrust', tally: placed.tally }];
    shown.push(placed.join ? 'join' : 'new');
  }
  assert.deepEqual(shown.filter((s) => s === 'new'), ['new'], 'one number for the whole barrage');
  assert.equal(standing.length, 1);
  assert.equal(standing[0].value, 5 * (2 + 3 + 4 + 3));
  // a pause longer than the window starts a fresh total
  assert.equal(placeNumber(standing, { value: 3, at: 19 * 0.15 + NUMBERS.joinSec + 0.05, source: 'medescision-thrust' }).join, false);
});

test('a total is per source; a blow of any weight is always its own number, and is never added to', () => {
  const stabbing = [{ value: 30, at: 1, source: 'medescision-thrust', tally: true }];
  assert.equal(placeNumber(stabbing, { value: 3, at: 1.2, source: 'fireball' }).join, false, 'another source: its own number');
  assert.equal(placeNumber(stabbing, { value: 26, at: 1.2, source: 'medescision-thrust' }).join, false, 'a heavy hit stands alone');
  // the sword's blows are read one by one (a chain of 25s is three numbers, not a 75)
  let standing = [];
  for (const [i, value] of [25, 27, 26].entries()) {
    const placed = placeNumber(standing, { value, at: i * 0.45, source: 'sword' });
    assert.equal(placed.join, false);
    assert.equal(placed.tally, false, 'a blow rises off the body as before');
    standing = [...standing.slice(placed.drop), { value, at: i * 0.45, source: 'sword', tally: placed.tally }];
  }
  // nor is a small hit added to a blow standing there
  assert.equal(placeNumber(standing, { value: 3, at: 1.0, source: 'sword' }).join, false);
  assert.ok(tallies({ value: NUMBERS.tallyAtMost }) && !tallies({ value: NUMBERS.tallyAtMost + 1 }) && tallies({ value: 60, ongoing: true }));
});

test('a total pops at each rise: up at once, eased back within a moment', () => {
  assert.ok(Math.abs(popScale(0) - (1 + NUMBERS.pop)) < 1e-9);
  assert.ok(popScale(NUMBERS.popSec / 2) > 1 && popScale(NUMBERS.popSec / 2) < 1 + NUMBERS.pop);
  assert.equal(popScale(NUMBERS.popSec), 1);
  assert.equal(popScale(-Infinity), 1, 'never risen: its own size');
  assert.equal(popScale(Infinity), 1);
});

test('numbers stop growing at close quarters', () => {
  assert.equal(numberScale(20), 1);
  assert.equal(numberScale(NUMBERS.nearest), 1);
  // apparent size (size over distance) is the same at 2 m as where they stop growing
  assert.ok(Math.abs(numberScale(2) / 2 - numberScale(NUMBERS.nearest) / NUMBERS.nearest) < 1e-9);
  assert.equal(numberScale(0), 0.3);
});

test('Sheathed in Steel damage number palette shifts cleanly from warm cream-gold to metallic silver-gray', () => {
  const rgb = (s) => s.match(/\d+/g).slice(0, 3).map(Number);
  const warm = damageNumberPalette(0, false);
  const half = damageNumberPalette(0.5, false);
  const full = damageNumberPalette(1, false);
  const [wr, wg, wb] = rgb(warm.bottom);
  const [hr, hg, hb] = rgb(half.bottom);
  const [fr, fg, fb] = rgb(full.bottom);
  // Warm yellow has higher red than blue; full silver-steel shifts cool (higher blue >= red)
  assert.ok(wr > wb, 'unarmored damage number stays warm gold/cream');
  assert.ok(fb >= fr, 'full Steel damage number becomes cool silver-steel gray');
  // 50% Steel sits strictly between 0% and 100% per channel
  assert.ok(hr < wr && hr > fr && hb > wb && hb < fb, 'dwindling Steel interpolates along the gradient');
  assert.notEqual(warm.stroke, full.stroke, 'outline deepens from warm iron-brown to dark steel');
});

// Mirrors Effects.damageNumber's bookkeeping: what one foe's column ends up saying for a run of hits.
function runTicks(hits) {
  let standing = [], carry = null;
  for (const hit of hits) {
    const exact = withCarry(carry, hit);
    if (carry && (exact !== hit.value || !(hit.at - carry.at <= NUMBERS.joinSec))) carry = null;
    const placed = placeNumber(standing, { ...hit, value: exact });
    if (placed.join) Object.assign(standing.at(-1), { value: placed.value, total: placed.total, at: hit.at });
    else if (!(placed.value >= 1)) carry = placed.tally ? { total: exact, at: hit.at, ongoing: hit.ongoing, source: hit.source } : null;
    else standing = [...standing.slice(placed.drop), { ...hit, value: placed.value, total: placed.total, tally: placed.tally }];
  }
  return standing;
}

test('a running total is the exact sum of what was dealt, rounded only where it is shown', () => {
  // a held flame: 1.4 a tick. Rounding each tick first would read 10 after ten; 14 were dealt.
  const flame = runTicks(Array.from({ length: 10 }, (_, i) => ({ value: 1.4, at: i * 0.1, ongoing: true, source: 'dragoon-flame' })));
  assert.equal(flame.length, 1);
  assert.equal(flame[0].value, 14);
  // 1.6 a tick: rounding first would read 20 after ten; 16 were dealt
  const hot = runTicks(Array.from({ length: 10 }, (_, i) => ({ value: 1.6, at: i * 0.1, ongoing: true, source: 'dragoon-flame' })));
  assert.equal(hot[0].value, 16);
  // whole ticks are exactly what they were
  const burn = runTicks(Array.from({ length: 5 }, (_, i) => ({ value: 2, at: i * 0.5, ongoing: true, source: 'burn' })));
  assert.equal(burn[0].value, 10);
  assert.equal(shownValue(13.49), 13);
  assert.equal(shownValue(13.5), 14);
});

test('ticks too small to show on their own are not lost: they add up until there is a point to show', () => {
  // a guarded foe at the edge of a flame: 0.3 a tick
  const ticks = Array.from({ length: 20 }, (_, i) => ({ value: 0.3, at: i * 0.1, ongoing: true, source: 'dragoon-flame' }));
  const standing = runTicks(ticks);
  assert.equal(standing.length, 1);
  assert.equal(standing[0].value, 6, '20 x 0.3 = 6, all of it counted');
  // a lone crumb, then nothing for longer than the window: it does not leak into a later, unrelated total
  assert.equal(withCarry({ total: 0.4, at: 0, ongoing: true, source: 'burn' }, { value: 2, at: NUMBERS.joinSec + 0.1, ongoing: true, source: 'burn' }), 2);
  // nor into another source's number
  assert.equal(withCarry({ total: 0.4, at: 0, source: 'medescision-thrust' }, { value: 22, at: 0.1, source: 'sword' }), 22);
});

test('damage readouts survive cosmetic particle pressure and evicted tallies are invalidated', async () => {
  const { readFile } = await import('node:fs/promises');
  const effects = await readFile(new URL('./Effects.mjs', import.meta.url), 'utf8');
  const draw = effects.slice(effects.indexOf('  damageNumber('), effects.indexOf('  #numberTexture('));
  assert.equal((draw.match(/essential: true/g) ?? []).length, 2, 'both individual blows and ongoing totals are protected');
  assert.match(draw, /n\.transient\.life > 0 && n\.transient\.mesh\.parent/);
  assert.match(effects, /#removeTransient\(transient\) \{\s*if \(!transient\) return;\s*transient\.life = 0/);
});
