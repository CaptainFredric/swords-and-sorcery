import test from 'node:test';
import assert from 'node:assert/strict';
import { riposteShelters } from '../../shared/sim/swordTechnique.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';

test('a Riposte turns blows from ahead until its thrust is nearly spent: three of them, and none from behind', () => {
  const contract = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte;
  const knight = () => ({ alive: true, position: { x: 0, y: 0, z: 0 }, yaw: 0, swordTechnique: { contract, startedAt: 0, phase: 'brace' } });
  const ahead = { x: 0.8, y: 0, z: -1.5 };
  assert.ok(contract.shelter.until > contract.braceUntil * 1.8, 'well over the old window');
  for (const at of [0, 0.2, 0.3, 0.41]) assert.ok(riposteShelters(knight(), ahead, at), `at ${at}`);
  assert.equal(riposteShelters(knight(), ahead, contract.shelter.until), false);
  assert.equal(riposteShelters(knight(), { x: 0, y: 0, z: 1.5 }, 0.2), false);
  assert.equal(riposteShelters(knight(), { x: 1.5, y: 0, z: 0 }, 0.2), false);
  const crowd = knight(); assert.deepEqual([1, 2, 3, 4].map(() => riposteShelters(crowd, ahead, 0.2)), [true, true, true, false]);
});
