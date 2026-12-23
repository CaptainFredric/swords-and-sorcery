import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSorceryVolume } from './SorceryVolume.mjs';

test('a hand with a shield in the spell\'s place holds no ember, and has it again with a spell', () => {
  const socket = new THREE.Group(), sorcery = createSorceryVolume(socket);
  sorcery.show(false); sorcery.update(1, 1);
  assert.equal(socket.children[0].visible, false, 'gathering does not light it again');
  sorcery.show(true);
  assert.equal(socket.children[0].visible, true);
  sorcery.dispose();
  createSorceryVolume(null).show(false);
});
