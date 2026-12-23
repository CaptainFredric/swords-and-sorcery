import test from 'node:test';
import assert from 'node:assert/strict';
import { shieldTileView } from './shieldTileView.mjs';
import { ICONS } from './icons.mjs';
import { freshShield } from '../../shared/src/shield.mjs';

const knight = (kind, over = {}) => ({ alive: true, spell: kind, position: { x: 0, y: 0, z: 0 }, shield: { ...freshShield(kind), ...over } });

test('a spell has the spell\'s tile, not a shield\'s', () => {
  assert.equal(shieldTileView({ alive: true, spell: 'fireball' }), null);
  assert.equal(shieldTileView(null), null);
});

test('the tile says what the key does now, and how much of the shield is left', () => {
  const held = shieldTileView(knight('heater', { health: 40.2 }));
  assert.deepEqual([held.label, held.status, held.fist, held.icon], ['THROW', '41 HP', false, 'heater']);
  assert.ok(held.share > 0.4 && held.share < 0.41);
  assert.equal(shieldTileView(knight('pavise')).label, 'SET DOWN');
  const near = { state: 'planted', body: { position: { x: 1, y: 0, z: 0 } } }, far = { state: 'planted', body: { position: { x: 9, y: 0, z: 0 } } };
  assert.equal(shieldTileView(knight('pavise', near)).label, 'TAKE UP');
  assert.equal(shieldTileView(knight('pavise', far)).label, 'GAUNTLET');
});

test('off the arm, or broken, the key is the gauntlet\'s and the tile says why', () => {
  const thrown = shieldTileView(knight('heater', { state: 'thrown', body: { position: { x: 5, y: 0, z: 0 } } }));
  assert.deepEqual([thrown.icon, thrown.badge, thrown.status, thrown.fist], ['gauntlet', 'heater', 'THROWN', true]);
  const broken = shieldTileView(knight('heater', { state: 'broken', health: 0 }));
  assert.deepEqual([broken.icon, broken.status, broken.share], ['gauntlet', 'BROKEN', 0]);
  for (const id of ['heater', 'pavise', 'gauntlet']) assert.ok(ICONS[id]);
});
