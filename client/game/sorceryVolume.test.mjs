import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSorceryVolume } from './SorceryVolume.mjs';
import { spellInHand } from './handSpell.mjs';
import { SPELLS } from '../../shared/src/spells.mjs';

test('a hand with a shield in the spell\'s place holds no ember, and has it again with a spell', () => {
  const socket = new THREE.Group(), sorcery = createSorceryVolume(socket);
  sorcery.show(false); sorcery.update(1, 1);
  assert.equal(socket.children[0].visible, false, 'gathering does not light it again');
  sorcery.show(true);
  assert.equal(socket.children[0].visible, true);
  sorcery.dispose();
  createSorceryVolume(null).show(false);
});

test('the carried spell is shown to its knight always, to others once it has been cast, and otherwise the plain crystal', () => {
  assert.equal(spellInHand({ spell: 'gale' }, true), 'gale'); assert.equal(spellInHand({ spell: 'gale' }, false), null);
  assert.equal(spellInHand({ spell: 'gale', spellSeen: 'gale' }, false), 'gale');
  assert.equal(spellInHand({ spell: 'fireball', spellSeen: 'gale' }, false), null, 'another taken up since is not told');
  const socket = new THREE.Group(), sorcery = createSorceryVolume(socket), held = socket.getObjectByName('HandSpell'), crystal = socket.getObjectByName('PalmSorceryShard0');
  const plain = crystal.material.color.getHex(), looks = new Set();
  for (const { id, kind } of Object.values(SPELLS)) {
    if (kind === 'shield') continue;
    sorcery.carry(id); sorcery.update(1, 0);
    assert.ok(held.visible && !crystal.visible, id); looks.add(crystal.material.color.getHex());
  }
  assert.equal(looks.size, Object.values(SPELLS).filter((s) => s.kind !== 'shield').length, 'no two alike');
  sorcery.carry(null); sorcery.update(1, 0);
  assert.ok(!held.visible && crystal.visible && crystal.material.color.getHex() === plain);
  sorcery.dispose();
});
