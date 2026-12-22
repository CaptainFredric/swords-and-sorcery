import test from 'node:test';
import assert from 'node:assert/strict';
import { ArmoryShowcase } from './ArmoryShowcase.mjs';

const showcase = () => new ArmoryShowcase({ scene: null, camera: null, holder: null, instance: null, effects: () => null, steel: null, hand: null, palmLight: null });

test('a card pressed again quiets what its last showing was still sounding; one run to its end rings out', () => {
  const stopped = [], voice = (id) => ({ stop: () => stopped.push(id) });
  const pressed = showcase();
  pressed.voices.push(voice('a'), voice('b'));
  pressed.stop();
  assert.deepEqual(stopped, ['a', 'b']);
  pressed.stop();
  assert.deepEqual(stopped, ['a', 'b'], 'and only once');
  const finished = showcase();
  finished.voices.push(voice('c'));
  finished.stop({ hush: false });
  assert.deepEqual(stopped, ['a', 'b']);
  assert.equal(finished.voices.length, 0);
});
