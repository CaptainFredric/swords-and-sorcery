import test from 'node:test';
import assert from 'node:assert/strict';
import { disasterArt, disasterAura, dressDisaster, gatheredElements, gatheredLine, gatheredWords } from './disasterTile.mjs';
import { ONE_HIT_ELEMENTS } from '../../shared/src/oneHitInfusions.mjs';

const some = { fire: 2, frost: 1, gale: 0, lightning: 0, steel: 0 }, all = (n) => Object.fromEntries(ONE_HIT_ELEMENTS.map((e) => [e, n]));

test('the elements shown are those gathered, those the yard has set, or those the Disaster was begun with', () => {
  assert.deepEqual(gatheredElements({ oneHitInfusions: some }), some);
  assert.deepEqual(gatheredElements({ oneHitInfusions: some, practiceOneHit: { stages: all(2) } }), all(2));
  // (spent as it lands, but its picture stays while it is struck)
  assert.deepEqual(gatheredElements({ oneHitInfusions: all(0), ultimateState: { id: 'one_hit_of_wonders', preparedTiers: some } }), some);
  assert.deepEqual(gatheredElements({ oneHitInfusions: some, ultimateState: { id: 'sunder', preparedTiers: all(2) } }), some);
  assert.deepEqual(gatheredElements(null), all(0));
});

test('said in words and drawn in the line by the health: only what is there', () => {
  assert.equal(gatheredWords(some), 'Fire, full; Frost, partial');
  assert.equal((gatheredLine(some).match(/<span /g) ?? []).length, 2);
  assert.equal(gatheredLine(all(0)), '');
});

test('a pane for every element, on the tile and on the round button', () => {
  for (const e of ONE_HIT_ELEMENTS) {
    assert.ok(disasterArt().includes(`class="pane ${e}"`));
    for (const round of [false, true]) assert.ok(disasterAura({ round }).includes(`class="spill ${e}"`));
  }
  assert.ok(!/NaN|undefined|Infinity/.test(disasterArt() + disasterAura() + disasterAura({ round: true })));
});

test('the tile is dressed once, repainted only on a change, and undressed for another ultimate', () => {
  let laid = 0, removed = 0;
  const before = globalThis.document;
  globalThis.document = { createRange: () => ({ createContextualFragment: (html) => html }) };
  const host = { dataset: {}, append: () => { laid += 1; }, querySelector: () => ({ remove: () => { removed += 1; } }) };
  assert.equal(dressDisaster(host, null, { carried: false }), false);
  assert.equal(dressDisaster(host, { oneHitInfusions: all(1) }, { carried: true }), true);
  assert.equal(dressDisaster(host, { oneHitInfusions: all(1) }, { carried: true }), false);
  assert.equal(host.dataset.picture, 'joined');
  dressDisaster(host, { oneHitInfusions: all(2) }, { carried: true });
  assert.deepEqual([host.dataset.picture, host.dataset.steel, laid], ['finished', '2', 1]);
  dressDisaster(host, null, { carried: false });
  assert.deepEqual([host.dataset, removed], [{}, 1]);
  globalThis.document = before;
});
