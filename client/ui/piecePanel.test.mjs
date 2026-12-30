import test from 'node:test';
import assert from 'node:assert/strict';
import { pieceView } from './piecePanel.mjs';
import { ultimateView } from './ultimateView.mjs';
import { PIECE, pieceBeats, pieceSlams } from '../../shared/src/disasterpiece.mjs';

const none = { fire: 0, frost: 0, gale: 0, lightning: 0, steel: 0 }, full = { fire: 2, frost: 2, gale: 2, lightning: 2, steel: 2 };
const knight = (tiers, used, more = {}) => ({ alive: true, ultimate: 'one_hit_of_wonders', spell: 'endhance', prowess: 0,
  ultimateState: { id: 'one_hit_of_wonders', phase: 'active', startedAt: 0, commitAt: 0, until: 60, piece: { tiers: { ...none, ...tiers }, slams: pieceSlams({ ...none, ...tiers }), used, startedAt: 0, auraAt: 20 } }, ...more });

test('a plate for each limb he has, the next to burn marked, the burnt dark; and nothing without a Disasterpiece', () => {
  assert.equal(pieceView({ alive: true, ultimateState: null }, 20), null);
  const first = pieceView(knight(full, 1), 21); assert.deepEqual(first.limbs.map((l) => l.element), PIECE.order); assert.ok(first.all && first.fresh); assert.ok(first.limbs.every((l) => l.lit)); assert.deepEqual(first.limbs.filter((l) => l.next).map((l) => l.element), ['fire']);
  const later = pieceView(knight(full, 3), 21); assert.deepEqual(later.limbs.filter((l) => !l.lit).map((l) => l.element), ['fire', 'frost']); assert.equal(later.limbs.find((l) => l.next).element, 'lightning'); assert.ok(!later.fresh); assert.equal(later.left, 3);
  const two = pieceView(knight({ frost: 1, steel: 2 }, 1), 20); assert.deepEqual(two.limbs.map((l) => [l.element, l.tier]), [['frost', 1], ['steel', 2]]); assert.ok(!two.all); assert.equal(two.aura, 1);
  assert.ok(pieceBeats(full).free > 0);
});

test('the ultimate says SLAM and how many are left; and ENDHANCED while a full measure is kept for it', () => {
  const view = ultimateView(knight(full, 2), 21); assert.equal(view.word, 'SLAM'); assert.equal(view.label, '4 LEFT'); assert.equal(ultimateView(knight(full, 6), 21).label, 'DONE');
  const kept = { alive: true, ultimate: 'one_hit_of_wonders', spell: 'endhance', prowess: 40, endhanced: true }; assert.equal(ultimateView(kept, 0).word, 'ENDHANCED'); assert.equal(ultimateView(kept, 0).state, 'charging');
  assert.equal(ultimateView({ ...kept, spell: 'fireball' }, 0).word, undefined);
});
