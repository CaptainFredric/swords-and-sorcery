import test from 'node:test';
import assert from 'node:assert/strict';
import { matchInfoText } from '../ui/HUD.mjs';

test('Practice HUD is explicitly untimed instead of showing the FFA six-minute clock', () => {
  assert.equal(matchInfoText({ mode: 'PRACTICE', matchStartedAt: 5, suddenDeath: false }, 999), 'PRACTICE YARD  ·  UNTIMED');
});

test('timed modes keep the normal first-to-ten clock and sudden-death label', () => {
  assert.equal(matchInfoText({ mode: 'FFA', matchStartedAt: 10, suddenDeath: false }, 70), 'FIRST TO 10  ·  5:00');
  assert.equal(matchInfoText({ mode: 'BOT_DUEL', matchStartedAt: 10, suddenDeath: true }, 70), 'SUDDEN DEATH');
  assert.equal(matchInfoText({
    mode: 'BREAKTHROUGH', matchStartedAt: 0, matchSeconds: 300,
    objective: { name: 'The Outer Gate', progress: 0.45, contested: false },
  }, 60), 'BREAKTHROUGH  ·  THE OUTER GATE [45%]  ·  4:00');
  assert.equal(matchInfoText({
    mode: 'BREAKTHROUGH', matchStartedAt: 0, matchSeconds: 300,
    objective: { name: 'The Outer Gate', progress: 0.7, contested: true },
  }, 60), 'BREAKTHROUGH  ·  THE OUTER GATE [CONTESTED]  ·  4:00');
});

test('a knight the ring has passed is told where to go', () => {
  const snapshot = { mode: 'EDGE_OF_VICTORY', edgeOfVictory: { playersRemaining: 3 } };
  assert.equal(matchInfoText(snapshot, 5, { alive: true, edgeLeft: {} }), 'THE BOUNDARY HAS PASSED YOU · FIND THE DOOR');
  assert.equal(matchInfoText(snapshot, 5, { alive: true }), '3 KNIGHTS STANDING · THE LAST GROUND');
});
