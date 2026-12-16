import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceWatch } from './voiceWatch.mjs';

// A knight never threatens his own side: a teammate, or Practice's Squire Lowe Lee (shared/sim/practiceAlly.mjs).
test('no sword threat at a teammate or at the squire; still one at a foe', () => {
  const me = { id: 'me', actorKind: 'human', alive: true, position: { x: 0, z: 0 }, yaw: 0 };
  const ahead = { alive: true, position: { x: 0, z: -2.5 } };
  const draw = (other) => new VoiceWatch().swordDraw({ playerId: 'me', at: 10 }, [me, { id: 'o', ...ahead, ...other }]);
  assert.deepEqual(draw({ actorKind: 'dummy', practiceAlly: { behavior: 'stay' } }), [], 'not at the squire');
  assert.deepEqual(draw({ actorKind: 'human' }).at(0)?.tags, ['closeSwordThreat'], 'at a foe');
  const team = (k) => ({ ...k, team: 'ATTACKERS' });
  assert.deepEqual(new VoiceWatch().swordDraw({ playerId: 'me', at: 10 }, [team(me), team({ id: 'o', actorKind: 'bot', ...ahead })]), [], 'not at a teammate');
});
