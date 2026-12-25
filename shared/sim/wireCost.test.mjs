import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from './RoomManager.mjs';
import { serializeSnapshot } from './wire.mjs';

// The server does this 30 times a second for every room, on a tenth of a processor.
test('gathering a snapshot costs no more than writing it out', () => {
  const room = new RoomManager().createSoloRoom('HIGH_GROUNDS', 0, 'high-grounds', { teamSize: 3 });
  room.addPlayer({ id: 'a', token: 't', name: 'A' }, 0);
  room.provisionModeActors(0);
  assert.equal(room.players.size, 6);
  const snapshot = serializeSnapshot(room, 1);
  const best = (run) => { // (the quickest of several, so that a busy machine does not decide it)
    let least = Infinity;
    for (let i = 0; i < 12; i += 1) { const from = performance.now(); for (let n = 0; n < 60; n += 1) run(); least = Math.min(least, performance.now() - from); }
    return least;
  };
  const gather = best(() => serializeSnapshot(room, 1)), write = best(() => JSON.stringify(snapshot));
  // (about 0.3 of it; 25 times it when the literal in serializeSnapshot had grown too many conditional parts)
  assert.ok(gather < write * 4, `${gather.toFixed(2)} ms to gather, ${write.toFixed(2)} ms to write`);
});
