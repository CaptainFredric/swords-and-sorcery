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

test('two knights in a duel of their own are told whom with, and the one left is told where next', () => {
  const pair = ['me', 'foe'], snapshot = (duels) => ({ mode: 'EDGE_OF_VICTORY', players: [{ id: 'me', name: 'Me', alive: true }, { id: 'foe', name: 'Percival', alive: true }], edgeOfVictory: { startedAt: 0, playersRemaining: 2, duels } });
  const me = { id: 'me', alive: true };
  assert.equal(matchInfoText(snapshot([{ pair }]), 5, me), 'YOU AND PERCIVAL · UNTIL ONE FALLS');
  assert.match(matchInfoText(snapshot([{ pair }]), 5, { id: 'other', alive: true }), /KNIGHTS STANDING/);
  assert.equal(matchInfoText(snapshot([]), 5, { ...me, edgeLeft: { after: 'duel' } }), 'THAT IS SETTLED · BACK TO THE FIELD');
  assert.match(matchInfoText(snapshot([]), 5, { ...me, edgeLeft: {} }), /FIND THE DOOR/);
});
