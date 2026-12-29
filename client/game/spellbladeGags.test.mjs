import test from 'node:test';
import assert from 'node:assert/strict';
import { FLICK, GAG_GESTURES, gagPose, TOSS } from './spellbladeGags.mjs';
import { ReversedGrip, reversedAt } from './looseSword.mjs';
import { drawn, GestureLayer } from './spellbladeGestures.mjs';

const at = (kind, age, variant = 0.9) => gagPose({ kind, age, seconds: GAG_GESTURES[kind].seconds, variant });

test('every gag begins and ends in his ordinary stance, and is never a jump from one frame to the next', () => {
  for (const kind of Object.keys(GAG_GESTURES)) for (const variant of [0.1, 0.9]) {
    const { seconds } = GAG_GESTURES[kind];
    assert.equal(at(kind, 0, variant).weight, 0); assert.ok(at(kind, seconds, variant).weight < 1e-9);
    let last = null;
    for (let t = 0; t <= seconds; t += 1 / 60) {
      const pose = at(kind, t, variant);
      for (const v of [...pose.turns.map((x) => x.angle), ...pose.hands.flatMap((h) => [...h.at, ...h.aim])]) assert.ok(Number.isFinite(v), `${kind} ${t}`);
      for (const hand of pose.hands) {
        const was = last?.hands.find((h) => h.side === hand.side);
        if (was) assert.ok(Math.hypot(...hand.at.map((v, i) => v - was.at[i])) < 0.14, `${kind} hand ${hand.side} at ${t.toFixed(2)}`);
      }
      last = pose;
    }
  }
});

test('the sword thrown is out of his hand exactly while it is up, and falls back to where it left', () => {
  assert.equal(at('toss', TOSS.off - 0.01).sword.k, 0); assert.equal(at('toss', TOSS.home + 0.01).sword.k, 0);
  const top = at('toss', (TOSS.off + TOSS.home) / 2).sword;
  assert.equal(top.k, 1); assert.ok(top.at[1] > 7, `${top.at[1].toFixed(1)} m up`);
  const [a, b] = [at('toss', TOSS.off + 0.06).sword, at('toss', TOSS.home - 0.06).sword];
  assert.ok(Math.abs(a.at[1] - b.at[1]) < 1e-6);
  assert.equal(TOSS.turns % 1, 0, 'whole turns: the grip comes down first');
});

test('the crystal is whole, in pieces, gone, and whole again, by way of a closed hand', () => {
  assert.deepEqual([at('flick', 1).crystal.size, at('flick', 1).crystal.burst], [1, null]);
  assert.ok(at('flick', FLICK.at + 0.2).crystal.burst > 0);
  assert.ok(at('flick', FLICK.closed).hands[0].fist && at('flick', FLICK.closed).crystal.size < 0.01);
  assert.equal(at('flick', FLICK.whole).crystal.size, 1);
});

test('told to make a gesture, he makes it once for each telling, over whatever he was idly doing', () => {
  const layer = new GestureLayer(), c = {};
  assert.equal(layer.perform('flick', 5), true); assert.equal(layer.perform('flick', 5), false); assert.equal(layer.perform('nonsense', 6), false);
  let poses = []; for (let t = 4.9; t < 6; t += 0.05) poses = layer.update('rival', t, c);
  assert.deepEqual(poses.map((p) => p.kind), ['flick']); assert.ok(poses[0].crystal);
});

test('by the blade: now and then for anyone, most of the time for a slayer of slayers, and never carried over a death', () => {
  const share = (emblem) => { let on = 0, n = 0; for (const id of ['a', 'b', 'c', 'd', 'e']) for (let t = 0; t < 8000; t += 2) { n += 1; if (reversedAt(t, { id, emblem, draw: drawn }) > 0.5) on += 1; } return on / n; };
  assert.ok(share(null) > 0.01 && share(null) < 0.1, `${share(null)}`);
  assert.ok(share('seize_thy_slayer') > share(null) * 3, `${share('seize_thy_slayer')}`);
  let t = 0; while (reversedAt(t, { id: 'a', emblem: 'seize_thy_slayer', draw: drawn }) < 1) t += 0.5;
  const grip = new ReversedGrip(drawn), me = { id: 'a', emblem: 'seize_thy_slayer', alive: true };
  assert.equal(grip.update(me, t), 1);
  grip.update({ ...me, alive: false }, t + 0.1);
  assert.equal(grip.update(me, t + 0.2), 0, 'up again, the right way about');
  assert.equal(new ReversedGrip(drawn).update(me, t, { hands: false }), 0);
  // (Spells & Chivalry lights the blade: he has it by the grip well before the first blow, and turns it back after)
  const lit = new ReversedGrip(drawn), casting = { ...me, ultimateState: { id: 'chivalry' } }; let shown = lit.update(me, t);
  for (let i = 1; i <= 12; i += 1) shown = lit.update(casting, t + i / 60);
  assert.equal(shown, 0);
  for (let i = 13; i <= 60; i += 1) shown = lit.update(me, t + i / 60);
  assert.equal(shown, 1);
});
