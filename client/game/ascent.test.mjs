import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ASCENT, AscendedToLight, ascentAt, ascentRise } from './ascent.mjs';
import { dustUniforms } from './rustWear.mjs';
import { resolveSpellbladeAnimationPlan } from './spellbladeAnimationPlan.mjs';
import { ASCENDED_DEATH } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { killPlayer } from '../../shared/sim/combat.mjs';
import { Room } from '../../shared/sim/Room.mjs';

test('filled with light, taken up, and gone before a respawn is over', () => {
  for (const [how, A] of Object.entries(ASCENT)) {
    assert.equal(ascentAt(how, 0), 0); assert.equal(ascentAt(how, A.fills), 1); assert.equal(ascentAt(how, A.gone), 2);
    assert.equal(ascentRise(how, 0), 0); assert.ok(Math.abs(ascentRise(how, A.gone) - A.up) < 1e-9);
    assert.ok(A.gone + A.trails < 3);
  }
  assert.ok(ASCENT.giver.up > ASCENT.taken.up);
});

test('a shaft of light for one who gave himself; nothing of either is left behind', () => {
  for (const how of ['giver', 'taken']) {
    const scene = new THREE.Scene(), root = new THREE.Group(), plate = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    root.add(plate); scene.add(root);
    const uniforms = dustUniforms(), up = new AscendedToLight(root, uniforms, null, how);
    up.set(1, { scene });
    assert.equal(uniforms.uDustLight.value, 1);
    assert.equal(Boolean(scene.getObjectByName('AscentShaft')), how === 'giver');
    up.set(null);
    assert.equal(scene.children.length, 1); assert.equal(uniforms.uDust.value, 0); assert.equal(uniforms.uDustLight.value, 0); assert.ok(plate.visible);
  }
});

test('who ascends: those who gave themselves to it, and those it took; nobody else', () => {
  const how = (source, killer) => {
    const room = new Room('ASC', { mode: 'PRACTICE' });
    for (const id of ['me', 'foe']) room.addPlayer({ id, name: id, now: 0 });
    room.state = 'PLAYING';
    killPlayer(room, 'me', killer, source, 1);
    const view = serializeSnapshot(room, 1, 'me').players.find((p) => p.id === 'me');
    return [view.deathByAscension, room.events.find((e) => e.type === 'death').ascended];
  };
  assert.deepEqual(how('dragoon-rite-crew', null), ['giver', 'giver']);
  assert.deepEqual(how('fight-flight-terminal', null), ['giver', 'giver']);
  assert.deepEqual(how('fight-flight-terminal', 'foe'), ['taken', 'taken']);
  assert.deepEqual(how('dragoon-rite-of-ascension', 'foe'), ['taken', 'taken']);
  assert.deepEqual(how('sword', 'foe'), [undefined, undefined]);
  assert.ok(!ASCENDED_DEATH.test('dragoon-all-abort'));
});

test('he does not fall: he hangs in the air with it', () => {
  const plan = resolveSpellbladeAnimationPlan({ state: 'dead', player: { alive: false, deathAt: 10, respawnAt: 13, deathByAscension: 'giver', position: { x: 0, y: 0, z: 0 } }, serverNow: 11 });
  assert.equal(plan.clip, 'Air'); assert.equal(plan.ascent, 1);
});
