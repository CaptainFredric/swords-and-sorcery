import test from 'node:test';
import assert from 'node:assert/strict';
import { SLAMS_SHOWN, balletTurns, dressSunder, slamStruck, spinMark, sunderArt } from './ultimateTiles.mjs';

const hostOf = (mark = null) => { const style = {}; return { dataset: {}, style: { setProperty: (k, v) => { style[k] = v; }, removeProperty: (k) => { delete style[k]; } }, written: style, querySelector: () => mark }; };

test('Sunder: whole until it is begun, a crack worse for every slam, whole again after, and gone with another ultimate', () => {
  const host = hostOf(), seen = [];
  const show = (active) => { dressSunder(host, { carried: true, active }); seen.push(host.dataset.slams); };
  slamStruck(); show(false); show(true); slamStruck(); show(true); slamStruck(); slamStruck(); show(true); show(false); show(true);
  assert.deepEqual(seen, ['0', '1', '2', '4', '0', '1']);
  for (let i = 0; i < 30; i += 1) slamStruck();
  show(true); assert.equal(seen.at(-1), String(SLAMS_SHOWN + 1));
  dressSunder(host, { carried: false }); assert.deepEqual([host.dataset, host.written], [{}, {}]);
  assert.ok(!/NaN|undefined|Infinity/.test(sunderArt()));
});

test('a Ballet\'s mark goes round as its knight does, comes up to speed, and runs down after', () => {
  const state = { id: 'vortex', phase: 'active', until: 20, rate: 2 * Math.PI * 4.25 };
  assert.ok(Math.abs(balletTurns(state, 12) - 4.25) < 1e-9);
  assert.deepEqual([balletTurns(state, 21), balletTurns({ ...state, id: 'sunder' }, 12), balletTurns(null, 1)], [0, 0, 0]);
  let gone = 0; const motion = { playbackRate: 0, cancel: () => { gone += 1; } };
  const host = hostOf({ animate: () => motion, querySelectorAll: () => [] });
  spinMark(host, 0, { still: false }); assert.equal(host.ballet, undefined);
  spinMark(host, 4, { still: false }); assert.ok(motion.playbackRate > 0 && motion.playbackRate < 2);
  for (let i = 0; i < 60; i += 1) spinMark(host, 4, { still: false });
  assert.ok(Math.abs(motion.playbackRate - 4) < 0.01);
  for (let i = 0; i < 200; i += 1) spinMark(host, 0, { still: false });
  assert.deepEqual([gone, host.ballet], [1, null]);
  spinMark(host, 4, { still: true }); assert.ok(!host.ballet, 'not for whoever asked for stillness');
});
