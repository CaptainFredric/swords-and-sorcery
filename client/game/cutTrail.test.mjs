import test from 'node:test';
import assert from 'node:assert/strict';
import { CHIVALRY_CHAIN, MELEE_CONTACT, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { CUT_TRAIL, cutDrawn } from './cutTrail.mjs';

test('a cut draws its line while it is really cutting, the third the heavier one, and nothing between the cuts', () => {
  for (const variant of [0, 1]) {
    assert.deepEqual(SWORD_STRIKE_TIMES.map((t) => cutDrawn(t, { variant })), ['light', 'light', 'heavy']);
    for (const t of [0, 0.2, 0.75, 1.4, 1.6, 2.05]) assert.equal(cutDrawn(t, { variant }), null, `nothing at ${t}`);
  }
  // the line covers the time the server's blade cuts, near enough, and never outlasts it by a wind-up
  for (const kind of ['light', 'heavy']) {
    assert.ok(CUT_TRAIL[kind].early >= MELEE_CONTACT.window.early - 1e-9);
    assert.ok(Math.abs(CUT_TRAIL[kind].late - MELEE_CONTACT.window.late) <= 0.021);
  }
});

test('only the strikes that were struck are drawn, and Spells & Chivalry has lights of its own', () => {
  assert.equal(cutDrawn(SWORD_STRIKE_TIMES[1], { strikes: 1 }), null);
  assert.equal(cutDrawn(SWORD_STRIKE_TIMES[1], { strikes: 2 }), 'light');
  assert.equal(cutDrawn(SWORD_STRIKE_TIMES[0], { variant: CHIVALRY_CHAIN }), null);
  assert.equal(cutDrawn(NaN), null);
});
