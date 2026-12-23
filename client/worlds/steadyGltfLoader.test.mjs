import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SteadyGltfLoader, worthAskingAgain } from './steadyGltfLoader.mjs';

/** Runs `body` with the network replaced: `answer(attempt)` returns an error to fail with, or null to succeed. */
async function withNetwork(answer, body) {
  const real = GLTFLoader.prototype.load;
  let asked = 0;
  GLTFLoader.prototype.load = function load(url, ok, progress, fail) {
    const error = answer(++asked);
    queueMicrotask(() => (error ? fail(error) : ok({ scene: url })));
  };
  try { await body(() => asked); } finally { GLTFLoader.prototype.load = real; }
}
const outcome = (loader) => new Promise((resolve) => {
  const alive = setTimeout(() => resolve('nothing'), 2000);
  const end = (value) => { clearTimeout(alive); resolve(value); };
  loader.load('machine.glb', () => end('loaded'), undefined, () => end('failed'));
});

test('a dropped download is asked for again until it arrives', () => withNetwork((n) => (n < 3 ? new TypeError('dropped') : null), async (asked) => {
  assert.equal(await outcome(new SteadyGltfLoader(undefined, { waits: [1, 1, 1] })), 'loaded');
  assert.equal(asked(), 3);
}));

test('it gives up after its last wait, and reports the failure once', () => withNetwork(() => new TypeError('dropped'), async (asked) => {
  assert.equal(await outcome(new SteadyGltfLoader(undefined, { waits: [1, 1] })), 'failed');
  assert.equal(asked(), 3);
}));

test('a file that is not there is reported at once', () => withNetwork(() => Object.assign(new Error('404'), { response: { status: 404 } }), async (asked) => {
  assert.equal(await outcome(new SteadyGltfLoader(undefined, { waits: [1, 1] })), 'failed');
  assert.equal(asked(), 1);
  assert.equal(worthAskingAgain({ response: { status: 503 } }), true);
}));

test('every siege machine is drawn through it', () => {
  for (const file of ['client/worlds/DragOonRenderer.mjs', 'client/worlds/FightFlightRenderer.mjs', 'client/worlds/BiByeLlistaRenderer.mjs',
    'client/worlds/SoFisticationRenderer.mjs', 'client/game/medescision/MedescisionRenderer.mjs', 'client/menu/SiegeWorkshopScene.mjs']) {
    const source = fs.readFileSync(file, 'utf8');
    assert.match(source, /new SteadyGltfLoader\(/, file);
    assert.doesNotMatch(source, /new GLTFLoader\(/, file);
  }
});
