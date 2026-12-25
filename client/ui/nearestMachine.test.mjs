import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../../shared/sim/Room.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { COLD_SHOULDER } from '../../shared/worlds/coldShoulder.mjs';
import { STANDING_GROUND } from '../../shared/worlds/standingGround.mjs';
import { gestureMachines } from '../game/spellbladeGestures.mjs';
import { biByeHudView } from './biByeHudView.mjs';
import { nearestMachine } from './nearestMachine.mjs';

const old = (world) => {
  const room = new Room('BOWS01', { mode: 'EDGE_OF_VICTORY', worldId: world.id });
  room.addPlayer({ id: 'me', token: 't', name: 'Me' }, 0); room.provisionModeActors(0); room.startMatch(0);
  return { room, bows: [...room.machines.values()].filter((m) => m.id.startsWith('old-ballista')) };
};

test('every old ballista asks to be operated, not only the first of them', () => {
  for (const world of [STANDING_GROUND, COLD_SHOULDER]) {
    const { room, bows } = old(world), me = room.players.get('me');
    assert.ok(bows.length > 1, world.id);
    for (const bow of bows) {
      me.position = { x: bow.x + 1.5, y: bow.y ?? 0, z: bow.z };
      const snapshot = serializeSnapshot(room, 1, 'me'), local = { alive: true, position: me.position };
      assert.equal(nearestMachine(local, snapshot, 'ballista', null, snapshot.bibyeBallista)?.id, bow.id, `${world.id} ${bow.id}`);
      assert.match(biByeHudView(local, snapshot, 1)?.status ?? 'nothing', /Operate/, `${world.id} ${bow.id}`);
    }
  }
});

test('the one he is on, then the nearest free one, and the other side’s last', () => {
  const at = (id, x, more = {}) => ({ id, kind: 'ram', position: { x, y: 0, z: 0 }, ...more }), me = { team: 'RED', position: { x: 0, y: 0, z: 0 } };
  const first = at('first', 30), machines = [first, at('taken', 1, { operatorId: 'x' }), at('theirs', 2, { team: 'BLUE' }), at('wreck', 1, { mode: 'DESTROYED' }), at('free', 5), { ...at('bow', 1), kind: 'ballista' }];
  const which = (opId) => nearestMachine(me, { machines }, 'ram', opId, first).id;
  assert.equal(which(null), 'free'); assert.equal(which('taken'), 'taken');
  assert.equal(nearestMachine({ ...me, team: 'BLUE' }, { machines }, 'ram', null, first).id, 'theirs');
  assert.equal(nearestMachine(me, { machines: [] }, 'ram', null, first), first);
  assert.equal(nearestMachine(me, null, 'ram', null, undefined), undefined);
});

test('a map with no ballista of its own leaves the first one to be drawn with the rest, and each has its operator at work', () => {
  const runtime = readFileSync(new URL('../game/GameRuntime.mjs', import.meta.url), 'utf8');
  assert.match(runtime, /this\.world\?\.biByeLlista \? this\.latestSnapshot\?\.bibyeBallista\?\.id : null/);
  const bow = (id, operatorId) => ({ id, kind: 'ballista', operatorId, state: 'LOADED' }), first = bow('one', 'a');
  assert.deepEqual([...gestureMachines({ bibyeBallista: first, machines: [first, bow('two', 'b')] }, 1).keys()], ['a', 'b']);
});
