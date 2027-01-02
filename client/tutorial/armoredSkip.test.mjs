import test from 'node:test';
import assert from 'node:assert/strict';
import { ArmoredSkip, SKIP_BLOWS, BLOW_LINES, IDLE_LINE, GAVE_UP, SKIP_LINES, FLASH } from './armoredSkip.mjs';
import { tutorialLine } from './tutorialScript.mjs';

const struck = (blows, { apart = 1.5, speaking = false } = {}) => {
  const armor = new ArmoredSkip();
  return { armor, seen: Array.from({ length: blows }, (_, i) => armor.hit(i * apart, { speaking })) };
};

test('ten blows take the armor off, and the narrator has a line for every second one', () => {
  const { armor, seen } = struck(SKIP_BLOWS);
  assert.equal(SKIP_BLOWS, 10);
  assert.deepEqual(seen.map(blow => blow.broken), [...Array(9).fill(false), true]);
  assert.deepEqual(seen.map(blow => blow.line), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => BLOW_LINES[n] ?? null));
  assert.deepEqual(seen.map(blow => blow.rivet).filter(rivet => rivet !== null), [0, 1, 2, 3], 'each rivet goes once');
  assert.equal(armor.hit(99), null, 'nothing is left to strike');
  assert.equal(armor.givenUpOn, false, 'broken is not given up on');
});

test('hurried blows all count, and only "rather stabborn" talks over the line before it', () => {
  const { armor, seen } = struck(SKIP_BLOWS, { apart: 0.08, speaking: true });
  assert.equal(armor.broken, true);
  assert.deepEqual(seen.map(blow => blow.line).filter(Boolean), ['tutorial.rather-stabborn']);
});

test('the white flash keeps under three a second however fast the blows come', () => {
  for (const apart of [0.05, 0.1, 0.5, 2]) {
    const at = struck(SKIP_BLOWS, { apart }).seen.map((blow, i) => blow.flash ? i * apart : null).filter(time => time !== null);
    assert.ok(at.length >= 1);
    for (let i = 1; i < at.length; i += 1) assert.ok(at[i] - at[i - 1] >= FLASH.apartSec - 1e-9);
  }
});

test('left alone after a start, he remarks on it once; untouched, never', () => {
  const armor = new ArmoredSkip();
  assert.equal(armor.idle(100), null);
  assert.equal(armor.givenUpOn, false);
  armor.hit(0);
  assert.equal(armor.givenUpOn, true);
  assert.equal(armor.idle(50), null, 'one blow might have been a mistake');
  armor.hit(1);
  assert.equal(armor.idle(1 + IDLE_LINE.afterSec - 0.1), null);
  assert.equal(armor.idle(1 + IDLE_LINE.afterSec, { speaking: true }), null);
  assert.equal(armor.idle(1 + IDLE_LINE.afterSec), IDLE_LINE.key);
  assert.equal(armor.idle(200), null);
});

test('every line of it is in the script, with its words', () => {
  for (const key of SKIP_LINES) assert.ok(tutorialLine(key)?.line, key);
  assert.equal(tutorialLine('tutorial.rather-stabborn').line, 'You\'re rather stabborn, aren\'t you?');
  assert.ok(SKIP_LINES.includes(GAVE_UP.key));
});
