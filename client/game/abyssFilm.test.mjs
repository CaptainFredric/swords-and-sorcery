import test from 'node:test';
import assert from 'node:assert/strict';
import { ABYSS, ABYSS_FILMS, WAKING, abyssView, nextAbyssFilm, wakingEyes } from './abyssFilm.mjs';

const fall = { eye: [3, -8, 2], yaw: 0.6, pitch: 0.1, speed: 20 };
const film = (kind, wait = 3) => Array.from({ length: Math.round(wait * 60) + 1 }, (_, i) => abyssView(kind, i / 60, fall, { wait }));

test('never the same one twice running, and every one of them comes up', () => {
  let last = null; const seen = new Set();
  for (let i = 0; i < 60; i += 1) { const next = nextAbyssFilm(last); assert.notEqual(next, last); seen.add(last = next); }
  assert.deepEqual([...seen].sort(), [...ABYSS_FILMS].sort());
});

test('all of them begin where I was, move smoothly, and have the eyes shut by the end, however long the wait', () => {
  for (const kind of ABYSS_FILMS) for (const wait of [3, 5]) {
    const views = film(kind, wait);
    assert.deepEqual(views[0].position, fall.eye); assert.equal(views[0].pitch, fall.pitch);
    assert.equal(views.at(-1).shut, 1); assert.equal(views.at(-20).shut, 0);
    for (let i = 1; i < views.length; i += 1) {
      assert.ok(Math.abs(views[i].pitch - views[i - 1].pitch) < 0.12 && Math.abs(views[i].yaw - views[i - 1].yaw) < 0.12, `${kind} at ${i}`);
      assert.ok(Math.abs(views[i].position[1] - views[i - 1].position[1]) < 1.6, `${kind} at ${i}`);
    }
  }
});

test('it nods twice, or shakes its head twice, looking down', () => {
  const dips = film('nod').map((v) => v.pitch), turns = film('shake').map((v) => v.yaw - fall.yaw);
  const lows = dips.filter((p, i) => i > 40 && i < dips.length - 1 && p < dips[i - 1] && p <= dips[i + 1] && p < ABYSS.look - 0.1);
  assert.equal(lows.length, 2);
  assert.equal(turns.filter((a, i) => i && i < turns.length - 1 && a > 0.2 && a > turns[i - 1] && a >= turns[i + 1]).length, 2);
  assert.ok(film('shake').at(-1).pitch < -0.5);
});

test('the soul stops while the body goes on, and is back in it at the end', () => {
  const views = film('soul'), apart = views.map((v) => v.position[1] - (fall.eye[1] - 1.2 - v.body.drop));
  assert.ok(Math.max(...apart) > 7, `${Math.max(...apart).toFixed(1)} m apart`);
  assert.ok(Math.abs(apart.at(-1)) < 0.3);
});

test('the eyes open a crack, close, and are open within a second', () => {
  assert.equal(wakingEyes(0), 0); assert.ok(wakingEyes(0.24) > 0.25); assert.ok(wakingEyes(0.4) < 0.02); assert.equal(wakingEyes(WAKING.seconds), 1); assert.ok(WAKING.seconds < 1);
});
