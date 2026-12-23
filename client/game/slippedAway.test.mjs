import test from 'node:test';
import assert from 'node:assert/strict';
import { SlippedAway, diedByCircumstance, inView } from './slippedAway.mjs';
import { killFeedChoice } from './killFeedText.mjs';

test('a foe is gone once fought, lost sight of, and not seen for a while; seeing them again undoes it', () => {
  const s = new SlippedAway();
  assert.equal(s.gone('a', 10), false);
  s.fought('a', 10); assert.equal(s.gone('a', 12), false); assert.equal(s.gone('a', 16), true);
  s.saw('a', 16); assert.equal(s.gone('a', 18), false); assert.equal(s.gone('a', 22), true);
  s.saw('stranger', 16); assert.equal(s.gone('stranger', 30), false);
  assert.deepEqual([...s.watched(80)], []); assert.equal(s.gone('a', 80), false);
});

test('in view: ahead, near and unhidden', () => {
  const eye = { x: 0, y: 1.6, z: 0 }, ahead = { x: 0, y: 0, z: -1 }, open = () => false;
  assert.equal(inView(eye, ahead, { x: 0, y: 0, z: -20 }, open), true);
  assert.equal(inView(eye, ahead, { x: 0, y: 0, z: 20 }, open), false);
  assert.equal(inView(eye, ahead, { x: 0, y: 0, z: -200 }, open), false);
  assert.equal(inView(eye, ahead, { x: 0, y: 0, z: -20 }, () => true), false);
});

test('they remember to play dead only when circumstance finished them, out of my sight', () => {
  const said = (event, context) => { let n = 0; for (let i = 0; i < 400; i++) if (/remembered to play dead/.test(killFeedChoice({ victimId: 'v', at: i * 1.37, ...event }, event.killerId ? 'Bram' : null, 'Perry', context)?.text ?? '')) n++; return n; };
  assert.ok(said({ source: 'burn', killerId: 'k' }, { slippedAway: true }) > 60);
  assert.ok(said({ source: 'burn', killerId: 'k' }, { slippedAway: true }) < 340, 'and not every time');
  assert.equal(said({ source: 'burn', killerId: 'k' }, {}), 0);
  assert.equal(said({ source: 'sword', killerId: 'k' }, { slippedAway: true }), 0);
  assert.equal(diedByCircumstance({ source: 'fireball', killerId: null, victimId: 'v' }), true);
  assert.equal(diedByCircumstance({ source: 'sword', killerId: 'k', victimId: 'v' }), false);
});
