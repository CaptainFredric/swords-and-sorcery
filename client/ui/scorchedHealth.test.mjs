import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scorchedShare } from './HUD.mjs';

test('the burnt end of the health bar is just as much as healing cannot give back', () => {
  assert.equal(scorchedShare({ alive: true, maxHealth: 100 }), 0);
  assert.equal(scorchedShare({ alive: true, maxHealth: 72 }), 28);
  assert.equal(scorchedShare({ alive: true, maxHealth: 25 }), 75);
  assert.equal(scorchedShare({ alive: true }), 0);
  assert.equal(scorchedShare({ alive: false, maxHealth: 25 }), 0, 'and a new life starts whole');
});

test('it is drawn on the bar itself, and the number stays a plain number', () => {
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /id="health-scorched"/);
  assert.doesNotMatch(readFileSync(new URL('./HUD.mjs', import.meta.url), 'utf8'), /\[MAX/);
});
