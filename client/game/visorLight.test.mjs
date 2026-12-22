import test from 'node:test';
import assert from 'node:assert/strict';
import { VISOR_LIGHT, easeVisorLight, visorLevel } from './visorLight.mjs';

const run = (light, target, sec, fps, from = 0) => { let l = light; for (let i = 1; i <= Math.round(sec * fps); i += 1) l = easeVisorLight(l, target, from + i * 1000 / fps); return l; };

test('a cast lights the visor and lets it down again without a jump, the same at any frame rate', () => {
  const rest = visorLevel(), cast = visorLevel({ casting: true });
  assert.deepEqual([rest, cast, visorLevel({ protectedNow: true, casting: true })], [VISOR_LIGHT.rest, VISOR_LIGHT.cast, VISOR_LIGHT.protected]);
  const first = easeVisorLight(undefined, rest, 0);
  assert.equal(first.level, rest, 'a knight just come into view is not fading in');
  for (const fps of [30, 60, 120]) {
    const step = easeVisorLight(first, cast, 1000 / fps).level - rest;
    assert.ok(step > 0 && step < (cast - rest) * 0.5, `${fps} fps: ${step}`);
    const lit = run(first, cast, 0.3, fps);
    assert.ok(cast - lit.level < 0.02);
    const down = run(lit, rest, 0.2, fps, 300);
    assert.ok(Math.abs(down.level - (rest + (lit.level - rest) * Math.exp(-0.2 / VISOR_LIGHT.fallSec))) < 1e-9);
  }
});
