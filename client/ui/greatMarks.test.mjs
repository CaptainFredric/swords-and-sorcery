import test from 'node:test';
import assert from 'node:assert/strict';
import { GREAT_MARKS, ultimatePicture } from './greatMarks.mjs';
import { ultimateView } from './ultimateView.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';

test('every ultimate, and every element of a Ballet, has another picture once it is made greater', () => {
  for (const mark of [...Object.keys(ULTIMATES).map((id) => ULTIMATES[id].id), 'vortex_frost', 'vortex_gale']) {
    assert.ok(GREAT_MARKS.includes(mark), mark);
    const plain = ultimatePicture(mark), great = ultimatePicture(mark, true);
    assert.notEqual(plain.replace(/ class="[^"]*"/, ''), great.replace(/ class="[^"]*"/, ''), mark);
    assert.ok(!/NaN|undefined|Infinity/.test(great), mark); assert.equal((great.match(/<g\b/g) ?? []).length, (great.match(/<\/g>/g) ?? []).length, mark);
  }
});

test('it is pictured so from the measure being kept until the greater one is over, and not otherwise', () => {
  const knight = { alive: true, ultimate: 'sunder', prowess: 40, spell: 'endhance' }, running = { id: 'sunder', phase: 'active', startedAt: 0, until: 10 };
  assert.ok(!ultimateView(knight, 1).great); assert.ok(!ultimateView({ ...knight, ultimateState: running }, 1).great);
  assert.ok(ultimateView({ ...knight, ultimateState: { ...running, great: { yaw: 0 } } }, 1).great);
  assert.ok(ultimateView({ ...knight, endhanced: true }, 1).great);
});
