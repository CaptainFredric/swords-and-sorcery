import test from 'node:test';
import assert from 'node:assert/strict';
import { siegeBreakOf, siegeBreakRecipe } from './siegeBreak.mjs';

const MACHINES = ['bi-bye-llista', 'so-fist-ication', 'fight-and-flight', 'medescision', 'drag-oon'];
const end = (layers) => Math.max(...layers.map((l) => (l.at ?? 0) + (l.type === 'ring' ? Math.max(...l.partials.map((p) => p.decay)) : l.attack + (l.hold ?? 0) + l.decay)));

test('every machine has a wreck of its own: long enough to be a collapse, bounded, and never twice the same', () => {
  const seen = new Set();
  for (const machine of MACHINES) {
    const { layers } = siegeBreakRecipe(machine, 'wreck');
    assert.ok(layers.length > 15 && layers.length < 90, `${machine}: ${layers.length} layers`);
    assert.ok(end(layers) > 1.1 && end(layers) < 4, `${machine}: ${end(layers).toFixed(2)} s`);
    for (const l of layers) {
      assert.ok((l.at ?? 0) >= 0);
      for (const v of l.type === 'ring' ? l.partials.flatMap((p) => [p.freq, p.gain, p.decay]) : [l.freq, l.gain, l.decay, l.attack]) assert.ok(Number.isFinite(v) && v > 0, `${machine} ${JSON.stringify(l)}`);
    }
    const again = siegeBreakRecipe(machine, 'wreck').layers;
    assert.notDeepEqual(again, layers);
    seen.add(JSON.stringify(siegeBreakRecipe(machine, 'wreck', () => .5).layers));
  }
  assert.equal(seen.size, MACHINES.length, 'no two are the same recipe');
});

test('the SO-FIST groans first and falls at 1.3 s with the frame; its fist rings only if it still had it', () => {
  const heavy = (options) => siegeBreakRecipe('so-fist-ication', 'wreck', () => .5, options).layers.filter((l) => l.type === 'tone' && l.gain >= .8).map((l) => l.at);
  assert.ok(Math.abs(heavy()[0] - 1.28) < .02);
  assert.equal(heavy().length, 2); assert.equal(heavy({ fist: false }).length, 1);
});

test('what breaks is read from the events: parts by name, the whole, a landing, and nothing else', () => {
  assert.deepEqual(siegeBreakOf({ type: 'bibyeDestroyed', ballistaId: 'b' }), { machine: 'bi-bye-llista', stage: 'wreck', id: 'b' });
  assert.equal(siegeBreakOf({ type: 'soFistDamaged', componentId: 'Wheel_FL', health: 0, machineId: 'r' }).part, 'Wheel_FL');
  for (const quiet of [{ type: 'soFistDamaged', componentId: 'Wheel_FL', health: 12 }, { type: 'soFistDamaged', componentId: 'hull', health: 0 }, { type: 'soFistDamaged', componentId: 'Fist', health: 0 },
    { type: 'medescision', kind: 'fell' }, { type: 'bibyeDamaged' }]) assert.equal(siegeBreakOf(quiet), null);
  assert.equal(siegeBreakOf({ type: 'siegeWreckGroundImpact', machineId: 'f' }).stage, 'ground');
  assert.equal(siegeBreakOf({ type: 'medescision', kind: 'wrecked', machineId: 'm' }).machine, 'medescision');
});
