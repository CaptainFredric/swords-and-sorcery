import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CinemaBars, barShare, fovBetween } from './cinemaBars.mjs';

test('the bars leave one wide picture on any glass, and never take much of it', () => {
  assert.ok(Math.abs(barShare(1280, 720) - 0.12) < 0.005);
  assert.equal(barShare(844, 390), 0.055, 'a phone on its side is nearly that wide already');
  assert.equal(barShare(390, 844), 0.055 > (1 - 390 / 2.35 / 844) / 2 ? 0.055 : 0.12);
});

test('between them the picture is as tall as it was on the whole glass', () => {
  assert.ok(Math.abs(fovBetween(42, 0) - 42) < 1e-9);
  const share = 0.12, shown = Math.tan(fovBetween(42, share) * Math.PI / 360) * (1 - 2 * share);
  assert.ok(Math.abs(shown - Math.tan(42 * Math.PI / 360)) < 1e-9);
});

test('they come in, go out, and take their mark off the page with them', () => {
  const marks = new Set(), body = { classList: { toggle: (c, on) => (on ? marks.add(c) : marks.delete(c)), remove: (...c) => c.forEach((k) => marks.delete(k)) } };
  const piece = () => ({ style: { setProperty() {} }, children: [], setAttribute() {}, append(...c) { this.children.push(...c); }, remove() { this.gone = true; } }), was = globalThis.document;
  globalThis.document = { createElement: piece };
  try {
    const root = { clientWidth: 1280, clientHeight: 720, style: { setProperty() {} }, prepend(e) { this.first = e; } }, bars = new CinemaBars(root, { body });
    bars.update(false, 1); assert.equal(root.first, undefined);
    for (let i = 0; i < 30; i += 1) bars.update(true, 1 / 60);
    assert.ok(marks.has('cinema')); assert.ok(Math.abs(bars.share - barShare(1280, 720)) < 1e-9);
    bars.update(false, 1 / 60); assert.ok(!marks.has('cinema') && marks.has('cinema-over'));
    for (let i = 0; i < 30; i += 1) bars.update(false, 1 / 60);
    assert.equal(marks.size, 0); assert.equal(bars.share, 0); assert.ok(root.first.gone);
  } finally { globalThis.document = was; }
});

test('what is said, what is opened over the match and the way back into it are never cleared away', () => {
  const css = readFileSync(new URL('./cinemaBars.css', import.meta.url), 'utf8').match(/^\.cinema :is\(.*$/m)[0];
  for (const kept of ['.subtitle', '.scoreboard', '.death-card', '.pointer-hint', '.seek-banner', '.hurt-edge']) assert.ok(css.includes(kept), kept);
  assert.ok(!css.includes('display') && !css.includes('visibility'), 'faded: a thumb on the stick keeps it');
});
