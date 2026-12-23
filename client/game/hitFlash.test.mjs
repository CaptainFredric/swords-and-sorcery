import test from 'node:test';
import assert from 'node:assert/strict';
import { HIT_FLASH, HitFlash } from './hitFlash.mjs';

const DT = 1 / 60;
// how many times he brightens in the worst second, struck at every one of `blows`
function brightenings(blows, seconds = 6) {
  const flash = new HitFlash(), rises = [];
  let last = 0, next = 0;
  for (let t = 0; t < seconds; t += DT) {
    while (next < blows.length && blows[next] <= t) { flash.strike(t); next += 1; }
    const lit = flash.step(t, DT);
    if (lit > last + 1e-9) rises.push(t);
    last = lit;
  }
  return Math.max(...rises.map((at) => rises.filter((t) => t >= at && t < at + 1).length));
}

test('one blow: full at once, and gone', () => {
  const flash = new HitFlash(); flash.strike(1);
  assert.equal(flash.step(1, DT), 1);
  let lit = 1, t = 1;
  while (lit > 0) { t += DT; const now = flash.step(t, DT); assert.ok(now <= lit); lit = now; }
  assert.ok(t - 1 < HIT_FLASH.seconds + 0.06);
});

test('however many strike him, however fast, he brightens at most three times in a second', () => {
  for (const every of [0.02, 0.05, 0.11, 0.17, 0.26, 0.31, 0.39, 0.41]) {
    const blows = Array.from({ length: Math.floor(5 / every) }, (_, i) => i * every);
    assert.ok(brightenings(blows) <= 3, `every ${every}: ${brightenings(blows)}`);
  }
});

test('any real loss of health is a blow; a burn\'s ticks, healing and a new life are not', () => {
  const flash = new HitFlash();
  const lit = (value, now, alive) => { flash.health(value, now, alive); const l = flash.step(now, 1); return l; };
  assert.equal(lit(100, 0), 0);
  assert.equal(lit(98, 1), 0); assert.equal(lit(80, 2), 1); assert.equal(lit(100, 3), 0);
  assert.equal(lit(0, 4, false), 1, 'the last blow shows'); assert.equal(lit(100, 5), 0, 'and he comes back unlit');
});
