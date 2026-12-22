import test from 'node:test';
import assert from 'node:assert/strict';
import { createBatch, masonry } from './kitPieces.mjs';
import { seededRandom } from './facetKit.mjs';

// The faces a wall shows, by direction: how much area looks each way, close to the wall's own outside.
function shown(size) {
  const batch = createBatch();
  masonry(batch, seededRandom(7), { center: [0, size[1] / 2, 0], size }, { coping: false });
  const { positions: p, normals: n } = batch.stone, area = { '+x': 0, '-x': 0, '+z': 0, '-z': 0 };
  for (let i = 0; i < p.length; i += 9) {
    for (const [name, axis, sign] of [['+x', 0, 1], ['-x', 0, -1], ['+z', 2, 1], ['-z', 2, -1]]) {
      // (within 3 cm of the outside: the stones' faces, not the mortar behind them)
      if (n[i + axis] * sign < 0.99 || [0, 3, 6].some((k) => p[i + k + axis] * sign < size[axis] / 2 - 0.03)) continue;
      const [u, v] = [[p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]];
      area[name] += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    }
  }
  return area;
}

test('a dressed wall is faced in stone on all four sides, whichever way it runs', () => {
  for (const size of [[8, 4, 1.2], [1.2, 4, 8]]) {
    const area = shown(size);
    for (const [name, whole] of [['+x', size[2] * 4], ['-x', size[2] * 4], ['+z', size[0] * 4], ['-z', size[0] * 4]]) {
      assert.ok(area[name] > whole * 0.75, `${size}: the ${name} side shows ${area[name].toFixed(1)} of ${whole} square metres of stone`);
    }
  }
});
