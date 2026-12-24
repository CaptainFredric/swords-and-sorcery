import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { gameFile, mimeFor } from './files.mjs';

const root = path.resolve('game');

test('an address names a file inside the game, and nothing outside it', () => {
  assert.equal(gameFile(root, 'stabborn://game/'), path.join(root, 'index.html'));
  assert.equal(gameFile(root, 'stabborn://game/?debug'), path.join(root, 'index.html'));
  assert.equal(gameFile(root, 'stabborn://game/client/main.mjs?v=1'), path.join(root, 'client/main.mjs'));
  for (const bad of ['stabborn://game/..%2f..%2fsecret', 'stabborn://game/%2e%2e%2fpackage.json', 'stabborn://game/..%5c..%5csecret', 'stabborn://game/%00', 'stabborn://game/%zz', 'nonsense']) {
    const file = gameFile(root, bad);
    assert(file === null || file.startsWith(root + path.sep), bad);
  }
});

test('modules, models and fonts are served as what they are', () => {
  assert.match(mimeFor('client/main.mjs'), /^text\/javascript/);
  assert.equal(mimeFor('a.GLB'), 'model/gltf-binary');
  assert.equal(mimeFor('a.woff2'), 'font/woff2');
  assert.equal(mimeFor('a.unknown'), 'application/octet-stream');
});
