import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIELD_OUTLINES, forgeShield } from './shieldForge.mjs';
import { SHIELDS } from '../../shared/src/shield.mjs';

// what is drawn is what covers: the forged outline against the one the rules ask about
const widthAt = (half, y) => {
  let out = 0;
  half.forEach(([x, v], i) => { const next = half[i + 1]; if (next && (v - y) * (next[1] - y) <= 0 && v !== next[1]) out = Math.max(out, x + (next[0] - x) * (y - v) / (next[1] - v)); });
  return out;
};
for (const kind of ['heater', 'pavise']) {
  test(`the ${kind} is drawn in the shape the rules give it, whole and light`, () => {
    const { height, outline } = SHIELDS[kind], g = forgeShield(kind);
    outline.forEach((half, i) => {
      if (i === 0 || i === outline.length - 1) return; // (its very foot and crown: a point)
      const y = -height / 2 + height * i / (outline.length - 1);
      assert.ok(Math.abs(widthAt(SHIELD_OUTLINES[kind], y) - half) < 0.03, `${kind} at ${y.toFixed(2)}: ${widthAt(SHIELD_OUTLINES[kind], y).toFixed(3)} drawn, ${half} covering`);
    });
    const p = g.getAttribute('position');
    assert.ok([...p.array].every(Number.isFinite));
    assert.ok(p.count / 3 > 300 && p.count / 3 < 4000, `${p.count / 3} triangles`);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.max.y - height / 2) < 0.01);
  });
}
