import test from 'node:test';
import assert from 'node:assert/strict';
import { cottage } from './kitPieces.mjs';

// The sizes the worlds build (Castleward's three houses, and a small and a large one)
const SIZES = [[5, 3.6, 5.2], [5.5, 3.4, 4.8], [3.3, 3, 3.5], [6.4, 3.2, 5]];

test('a cottage\'s door, windows and timbers never share a face where they overlap, and no window is on the door', () => {
  for (const size of SIZES) for (const door of ['-z', '+z']) {
    const wood = [], take = new Proxy({}, { get: () => () => {} });
    cottage({ stone: take, foliage: take, wood: { block: (b) => wood.push(b) } }, () => 0.5, { center: [0, size[1] / 2, 0], size }, { door });
    const span = (b, c, s) => [b[c] - b[s] / 2, b[c] + b[s] / 2], over = ([a, b], [c, d]) => Math.min(b, d) - Math.max(a, c) > 0.01;
    const tall = (b) => [b.cy, b.cy + b.sy];
    const kinds = (b) => b.color;
    for (const [i, a] of wood.entries()) for (const b of wood.slice(i + 1)) {
      if (kinds(a) === kinds(b)) continue;
      for (const [out, depth, along, wide] of [['cz', 'sz', 'cx', 'sx'], ['cx', 'sx', 'cz', 'sz']]) for (const face of [-1, 1]) {
        if (!over(tall(a), tall(b)) || !over(span(a, along, wide), span(b, along, wide)) || !over(span(a, out, depth), span(b, out, depth))) continue;
        const gap = Math.abs((a[out] + face * a[depth] / 2) - (b[out] + face * b[depth] / 2));
        if (Math.sign(a[out]) === face && out === 'cz') assert.ok(gap > 0.003, `${size} ${door}: ${(gap * 1000).toFixed(1)} mm apart`);
      }
    }
    const opening = wood.find((b) => b.sy === 1.75), windows = wood.filter((b) => b.color === 0xd9a253).map((b) => ({ ...b, sx: 0.845 })); // (its glass, out to its shutters)
    assert.equal(windows.length, 2);
    for (const w of [windows[0], windows[1]]) {
      assert.ok(!over(span(w, 'cx', 'sx'), span(opening, 'cx', 'sx')), `${size}: a window on the door`);
      assert.ok(Math.abs(w.cx) + w.sx / 2 < size[0] / 2, `${size}: a window off the wall`);
    }
    assert.ok(!over(span(windows[0], 'cx', 'sx'), span(windows[1], 'cx', 'sx')));
  }
});

test('a cottage with an east or west door places its door and windows on the requested courtyard wall without overlapping', () => {
  for (const [size, door, side] of [[[6.8, 3.4, 13.2], '+x', 1], [[6.2, 3.2, 8.0], '+x', 1], [[5.8, 3.2, 7.4], '-x', -1]]) {
    const wood = [], take = new Proxy({}, { get: () => () => {} });
    cottage({ stone: take, foliage: take, wood: { block: (b) => wood.push(b) } }, () => 0.5, { center: [0, size[1] / 2, 0], size }, { door });
    const opening = wood.find((b) => b.sy === 1.75);
    assert.ok(opening, `${door}: door missing`);
    assert.equal(Math.sign(opening.cx), side);
    assert.ok(Math.abs(opening.cx) > size[0] / 2, `${door}: door buried inside wall`);
    const windows = wood.filter((b) => b.color === 0xd9a253);
    assert.ok(windows.length >= 2, `${door}: expected windows on courtyard face`);
    for (const w of windows) {
      assert.equal(Math.sign(w.cx), side);
      assert.ok(Math.abs(w.cz - opening.cz) >= 0.9, `${door}: window overlaps door`);
    }
  }
});
