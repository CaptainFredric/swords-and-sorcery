import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENU_LINES, menuLine, restingCount } from './menuLines.mjs';
import { PRACTICE_MACHINES, PRACTICE_SHOTS, SCENE_TURNS, nextPracticeShot, nextSceneTurn } from './commandArt.mjs';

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
  for (const line of MENU_LINES.loading) assert.match(line, /…$/);
  for (const line of MENU_LINES.yard) assert.match(line, /\.$/);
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
  assert.match(main, /loadingCopy\.textContent = menuLine\('loading'\);/);
  assert.match(main, /raisingLine \?\?= menuLine\('loading'\)/);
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
  assert.match(css, /\.scene-command\[data-art-visible\] \{ --art-motion: running; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*#menu \.practice-range :is\(\.practice-target, \.practice-shot, \.practice-burst, \.practice-scorch\) \{ animation: none; \}/);
  assert.match(source('./commandArt.mjs'), /querySelectorAll\('\.thematic-command, \.scene-command'\)/);
});

test('the scenes on the commands take turns: one at a time, only those that are seen, and every one of them comes round', () => {
  const html = source('../index.html'), css = source('../menu-commands.css');
  for (const { id, lasts } of SCENE_TURNS) {
    assert.ok(lasts >= 3 && lasts < 15);
    assert.match(html, new RegExp(`id="${id}" class="menu-command[^"]*(scene|thematic)-command`), id);
  }
  let at = -1;
  const seen = [];
  for (let i = 0; i < SCENE_TURNS.length; i += 1) seen.push(SCENE_TURNS[at = nextSceneTurn(at, () => true)].id);
  assert.deepEqual(seen, SCENE_TURNS.map((turn) => turn.id));
  assert.equal(SCENE_TURNS[nextSceneTurn(0, (id) => id === 'settings-button')].id, 'settings-button');
  assert.equal(nextSceneTurn(3, () => false), -1);
  // (DUEL is focused as the menu opens: a scene that moved for the focus would have spent itself there and then)
  assert.doesNotMatch(css, /:is\(\[data-art-turn\][^)]*focus/);
});

test('every picture the commands ask for is there, and the doors say what they are', () => {
  const css = source('../menu-commands.css');
  for (const [, name] of css.matchAll(/url\('\.\/assets\/menu-commands\/([^']+)'\)/g)) assert.ok(readFileSync(new URL(`../assets/menu-commands/${name}`, import.meta.url)).length > 200, name);
  const html = source('../index.html');
  assert.match(html, /open-command">[\s\S]*?<text[^>]*>OPEN<\/text>[\s\S]*?OPEN ROOMS/);
  assert.match(html, /private-command">[\s\S]*?<text[^>]*>HARD TO<\/text><text[^>]*>OPEN<\/text>[\s\S]*?PRIVATE ROOMS/);
});
