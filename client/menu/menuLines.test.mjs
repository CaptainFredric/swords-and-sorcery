import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENU_LINES, menuLine, restingCount } from './menuLines.mjs';
import { PRACTICE_MACHINES, PRACTICE_SHOTS, nextPracticeShot } from './commandArt.mjs';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

function memoryStorage() {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), items };
}

test('the front door\'s small print: short, plain, no duplicates, the veil\'s lines trailing off as they always have', () => {
  for (const [pool, lines] of Object.entries(MENU_LINES)) {
    assert.ok(lines.length >= 6, pool);
    assert.equal(new Set(lines).size, lines.length, `${pool}: no line twice`);
    for (const line of lines) assert.ok(line.length > 6 && line.length <= 52, line);
  }
  for (const line of [...MENU_LINES.forging, ...MENU_LINES.raising]) assert.match(line, /…$/);
  for (const line of MENU_LINES.yard) assert.match(line, /\.$/);
  // (the first lines are the ones there were: still in the pools)
  assert.ok(MENU_LINES.forging.includes('Forging the Spellblade…'));
  assert.ok(MENU_LINES.raising.includes('Raising the banners…'));
});

test('a line seen lately waits its turn, and the memory lasts between visits', () => {
  const storage = memoryStorage();
  const lines = { signs: ['a', 'b', 'c', 'd', 'e', 'f'] };
  const rolls = [0, 0, 0, 0, 0, 0, 0, 0];
  let i = 0;
  const random = () => rolls[i++ % rolls.length];
  const seen = Array.from({ length: 8 }, () => menuLine('signs', { lines, storage, random }));
  // always the first line not among the last three seen
  assert.deepEqual(seen, ['a', 'b', 'c', 'd', 'a', 'b', 'c', 'd']);
  for (let k = 1; k < seen.length; k++) assert.notEqual(seen[k], seen[k - 1]);
  assert.equal(restingCount(6), 3);
  // a new visit (the same storage) carries on from where the last left off
  assert.equal(menuLine('signs', { lines, storage, random: () => 0 }), 'a');
  // storage refused, a pool unknown: still a line, or nothing at all
  const refused = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.ok(MENU_LINES.yard.includes(menuLine('yard', { storage: refused })));
  assert.equal(menuLine('nothing', { storage }), '');
  // a line taken out of a pool is forgotten with it
  storage.setItem('ss-menu-lines', JSON.stringify({ signs: ['gone', 'a'] }));
  assert.equal(menuLine('signs', { lines, storage, random: () => 0 }), 'b');
});

test('the veil and the yard sign draw from the pools', () => {
  const main = source('../main.mjs');
  const html = source('../index.html');
  assert.match(main, /loadingCopy\.textContent = menuLine\('forging'\);/);
  assert.match(main, /raisingLine \?\?= menuLine\('raising'\)/);
  assert.match(main, /yardLine\.textContent = menuLine\('yard'\);/);
  assert.match(html, /CASTLEWARD <span>·<\/span> THE YARD<small data-yard-line><\/small>/);
});

test('the practice target: the rare throws rare, never the same twice running, every machine a real one', () => {
  const weights = Object.fromEntries(PRACTICE_SHOTS.map((entry) => [entry.shot, entry.weight]));
  assert.ok(weights.arrow > weights.machine && weights.fireball > weights.knight && weights.sword > weights.machine);
  let previous = null;
  const counts = {};
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 2000; k++) {
    const next = nextPracticeShot(previous, random);
    assert.notEqual(next.shot, previous);
    if (next.shot === 'machine') assert.ok(PRACTICE_MACHINES.includes(next.machine));
    counts[next.shot] = (counts[next.shot] ?? 0) + 1;
    previous = next.shot;
  }
  for (const entry of PRACTICE_SHOTS) assert.ok(counts[entry.shot] > 80, entry.shot);
  assert.ok(counts.arrow > counts.machine * 2 && counts.arrow > counts.knight * 2);
  // each sprite drawn is a cut of the game's own model, and the plaque moves only behind the shared gate
  const css = source('../menu-commands.css');
  for (const machine of PRACTICE_MACHINES) assert.match(css, new RegExp(`\\[data-machine="${machine}"\\] \\.practice-shot \\{[^}]*thrown-${machine}\\.webp`));
  assert.match(css, /\.practice-command\[data-art-visible\] \{\s*--art-motion: running;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*#menu \.practice-range :is\(\.practice-target, \.practice-shot, \.practice-burst, \.practice-scorch\) \{ animation: none; \}/);
  assert.match(source('./commandArt.mjs'), /querySelectorAll\('\.thematic-command, \.practice-command'\)/);
});
