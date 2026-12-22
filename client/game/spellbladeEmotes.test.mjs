import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOTES } from '../../shared/sim/emotes.mjs';
import { EMOTE_GESTURES } from './spellbladeEmotes.mjs';
import { GestureLayer, gesturePose } from './spellbladeGestures.mjs';
import { airLegs, dashLean, dashWay, FLIP, flipAxis, flipBegun, flipBody } from './aerialBody.mjs';

const free = { dead: false };
const play = (layer, from, to, context = free, id = 'k') => {
  const seen = [];
  for (let now = from; now < to; now += 1 / 60) seen.push({ now, poses: layer.update(id, now, context).filter((g) => g.kind.startsWith('emote:')) });
  return seen;
};

test('every emote he can say has a performance, and each is whole numbers all the way through', () => {
  for (const { id } of EMOTES) {
    const spec = EMOTE_GESTURES[`emote:${id}`];
    assert.ok(spec, id);
    for (const variant of [0.05, 0.9]) for (let age = 0; age <= spec.seconds; age += 1 / 60) {
      const pose = gesturePose({ kind: `emote:${id}`, age, seconds: spec.seconds, variant });
      const numbers = [pose.weight, ...pose.turns.map((t) => t.angle), ...(pose.hands ?? []).flatMap((h) => [...h.at, ...h.aim, ...h.palm]), ...Object.values(pose.body ?? {})];
      assert.ok(numbers.every(Number.isFinite), `${id} at ${age}`);
    }
    for (const age of [0, spec.seconds]) assert.ok(gesturePose({ kind: `emote:${id}`, age, seconds: spec.seconds, variant: 0.9 }).weight < 1e-6, `${id} begins and ends in his own stance`);
  }
});

test('Rally looks to both sides and nods; Challenge jumps twice; Thanks goes once right over and lands', () => {
  const run = (id) => { const s = EMOTE_GESTURES[`emote:${id}`].seconds; return Array.from({ length: Math.floor(s * 60) }, (_, i) => gesturePose({ kind: `emote:${id}`, age: i / 60, seconds: s, variant: 0.9 })); };
  const yaw = run('rally').map((p) => p.turns.filter((t) => t.bone === 'head' && t.axis[1] === 1).reduce((a, t) => a + t.angle, 0));
  assert.ok(Math.max(...yaw) > 0.4 && Math.min(...yaw) < -0.4);
  assert.ok(yaw.indexOf(Math.max(...yaw)) < yaw.indexOf(Math.min(...yaw)), 'his left first');
  const up = run('challenge').map((p) => p.body.y > 0.1);
  assert.equal(up.filter((u, i) => u && !up[i - 1]).length, 2);
  const over = run('thanks').map((p) => p.body);
  assert.equal(over[0].turn, 0);
  assert.ok(Math.abs(over.at(-1).turn - 2 * Math.PI) < 1e-9);
  assert.ok(over.at(-1).y === 0);
});

test('a stroke ends an emote at once, a second emote takes over the first, and one repeated is not played twice', () => {
  const layer = new GestureLayer();
  assert.equal(layer.emote('rally', 10, 'k'), true);
  assert.equal(layer.emote('rally', 10, 'k'), false);
  assert.ok(play(layer, 10, 11).at(-1).poses.length === 1);
  const fight = play(layer, 11, 12, { ...free, attacking: true });
  assert.equal(fight.at(-1).poses.length, 0);
  assert.equal(play(layer, 12, 13).at(-1).poses.length, 0, 'and it does not resume');
  layer.emote('boast', 20, 'k'); play(layer, 20, 21);
  layer.emote('laugh', 21, 'k');
  assert.deepEqual(play(layer, 21, 22).at(-1).poses.map((p) => p.kind), ['emote:laugh']);
});

test('a flip broken off finishes the turn it is nearest to, and never spins back', () => {
  const layer = new GestureLayer();
  layer.emote('thanks', 10, 'k');
  const turns = play(layer, 10, 10.55).map((f) => f.poses[0]?.body?.turn ?? 0);
  const after = play(layer, 10.55, 10.9, { ...free, attacking: true }).map((f) => f.poses[0]?.body?.turn).filter(Number.isFinite);
  assert.ok(turns.at(-1) > Math.PI);
  after.reduce((a, b) => { assert.ok(b >= a - 1e-6); return b; }, turns.at(-1));
});

test('a dash goes over the way it is going: forward a front flip, back a back flip', () => {
  const yaw = 0.7, ahead = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  assert.ok(Math.abs(dashWay(ahead, yaw).ahead - 1) < 1e-9);
  assert.ok(Math.abs(dashWay({ x: Math.cos(yaw), z: -Math.sin(yaw) }, yaw).right - 1) < 1e-9);
  assert.equal(flipAxis({ ahead: 1, right: 0 })[0], -1);
  assert.equal(flipAxis({ ahead: -1, right: 0 })[0], 1);
  const pb = { dashFlip: true, dashDir: ahead, dashUntil: 10.18 };
  const flip = flipBegun(pb, 10.01, yaw);
  assert.equal(flipBegun({ ...pb, dashUntil: 10.1 }, 10.05, yaw, flip), flip, 'a ram that stops the dash short begins no second flip');
  assert.equal(flipBegun({ ...pb, dashFlip: false }, 10.01, yaw), null);
  assert.ok(flipBody(flip, 10.25).y > 0.4);
  assert.equal(flipBody(flip, 10 + FLIP.seconds + 0.01), null);
});

test('a plain dash back leans back, one straight ahead is left alone, and air legs part with either leg leading', () => {
  assert.equal(dashLean({ ahead: 1, right: 0 }, 1), null);
  assert.ok(dashLean({ ahead: -1, right: 0 }, 1).back > 0.9);
  const thigh = (lead, side) => airLegs(1, lead).filter((t) => t.bone === `thigh.${side}` && t.axis[0] === 1)[0].angle;
  assert.ok(thigh(1, 'R') > 0 && thigh(1, 'L') < 0 && thigh(-1, 'L') > 0 && thigh(-1, 'R') < 0);
  assert.deepEqual(airLegs(0), []);
});
