import test from 'node:test';
import assert from 'node:assert/strict';
import { NUMBERS, numberScale, placeNumber } from './damageNumbers.mjs';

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
  const burning = [{ value: 3, at: 1, ongoing: true }];
  assert.deepEqual(placeNumber(burning, { value: 2, at: 1.5, ongoing: true }), { join: true, value: 5, lift: 0, drop: 0 });
  assert.equal(placeNumber(burning, { value: 22, at: 1.5 }).join, false);
  assert.equal(placeNumber(burning, { value: 2, at: 3, ongoing: true }).join, false, 'a later burn starts its own');
});

test('numbers stop growing at close quarters', () => {
  assert.equal(numberScale(20), 1);
  assert.equal(numberScale(NUMBERS.nearest), 1);
  // apparent size (size over distance) is the same at 2 m as where they stop growing
  assert.ok(Math.abs(numberScale(2) / 2 - numberScale(NUMBERS.nearest) / NUMBERS.nearest) < 1e-9);
  assert.equal(numberScale(0), 0.3);
});
