import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRivalWaypoint } from './rivalWaypoint.mjs';

function createMockCamera({ x = 0, y = 1.7, z = 0, yaw = 0, pitch = 0, fov = 75, aspect = 16 / 9 } = {}) {
  return {
    position: { x, y, z },
    yaw,
    pitch,
    fov,
    aspect,
  };
}

test('computeRivalWaypoint returns null when not in tutorial mode or missing player', () => {
  const camera = createMockCamera();
  const local = { id: 'p1', alive: true, health: 100, position: { x: 0, y: 0, z: 200 } };
  const snapshot = { tutorial: false, players: [local, { id: 'rival', position: { x: 0, y: 0, z: 150 } }] };

  assert.equal(computeRivalWaypoint({ local, snapshot, camera }), null);
  assert.equal(computeRivalWaypoint({ local: { ...local, alive: false }, snapshot: { tutorial: true }, camera }), null);
  assert.equal(computeRivalWaypoint({ local: { ...local, health: 0 }, snapshot: { tutorial: true }, camera }), null);
  assert.equal(computeRivalWaypoint({ local: null, snapshot: { tutorial: true }, camera }), null);
});

test('computeRivalWaypoint suppresses marker during title cards, blocking dialogue, and completion', () => {
  const camera = createMockCamera({ z: 100 });
  const local = { id: 'p1', alive: true, health: 100, position: { x: 0, y: 0, z: 100 } };
  const snapshot = { tutorial: true, players: [local, { id: 'rival', position: { x: 0, y: 0, z: -15 } }] };

  const session = {
    rivalId: 'rival',
    director: {
      state: 'running',
      progress: {
        state: 'running',
        current: { kind: 'title', id: 'opening-title' },
      },
      facts: new Set(),
    },
    host: {
      room: {
        players: new Map([
          ['p1', local],
          ['rival', { id: 'rival', position: { x: 0, y: 0, z: -15 } }],
        ]),
      },
    },
  };

  // Title card suppression
  assert.equal(computeRivalWaypoint({ session, local, snapshot, camera }), null);

  // Blocking dialogue suppression
  session.director.progress.current = { kind: 'dialogue', presentation: 'blocking', id: 'talk' };
  assert.equal(computeRivalWaypoint({ session, local, snapshot, camera }), null);

  // Reactive dialogue is permitted (not blocking)
  session.director.progress.current = { kind: 'dialogue', presentation: 'reactive', id: 'chase-cue' };
  const reactiveResult = computeRivalWaypoint({ session, local, snapshot, camera });
  assert.ok(reactiveResult, 'Reactive dialogue should show waypoint');

  // Tutorial complete suppression
  session.director.progress.state = 'complete';
  assert.equal(computeRivalWaypoint({ session, local, snapshot, camera }), null);

  // Rival defeated suppression
  session.director.progress.state = 'running';
  session.director.facts.add('rival-defeated');
  assert.equal(computeRivalWaypoint({ session, local, snapshot, camera }), null);
});

test('computeRivalWaypoint points at Rival down the lane, and at the way through for whoever has strayed from it', () => {
  const camera = createMockCamera({ yaw: 0 });
  const snapshot = { tutorial: true, players: [{ id: 'p1', position: { x: 0, y: 0, z: 125 } }, { id: 'rival', position: { x: 0, y: 0, z: -15 } }] };
  const from = (x, z) => computeRivalWaypoint({ local: { id: 'p1', alive: true, health: 100, position: { x, y: 0, z } }, snapshot, camera });
  // on the lane: Rival, straight ahead, all the way
  for (const z of [125, 95, 70, 30]) {
    const mark = from(0, z);
    assert.equal(mark.name, 'RIVAL');
    assert.ok(Math.abs(mark.x - 0.5) < 0.05);
    assert.equal(Math.round(mark.dist), z + 15);
  }
  // far to the left of the field's gap: the gap, to the right; past it and still wide: the mill
  const field = from(-60, 120);
  assert.equal(field.name, 'GATEWAY');
  assert.equal(Math.round(field.dist), Math.round(Math.hypot(60, 28)));
  const mill = from(40, 80);
  assert.equal(mill.name, 'GATEWAY');
});

test('computeRivalWaypoint guides to bridge takeoff ramp before chasm', () => {
  const camera = createMockCamera({ yaw: 0 });
  // Rival has leaped across ravine and is at z = -690
  const rivalPos = { x: 32, y: 0, z: -690 };
  const snapshot = {
    tutorial: true,
    players: [
      { id: 'p1', position: { x: 10, y: 0, z: -640 } },
      { id: 'rival', position: rivalPos },
    ],
  };

  // Player is at x=10, approaching bridge before gap (z = -640)
  const localApproaching = { id: 'p1', alive: true, health: 100, position: { x: 10, y: 0, z: -640 } };
  const resApproaching = computeRivalWaypoint({ local: localApproaching, snapshot, camera });
  assert.ok(resApproaching);
  assert.equal(resApproaching.name, 'PASSAGE');
  // Bridge takeoff ramp is at x=32, which is to the right of x=10:
  assert.ok(resApproaching.x > 0.5, `Expected x > 0.5 toward ramp, got ${resApproaching.x}`);

  // Once player has crossed (z = -678): targets Rival directly
  const localCrossed = { id: 'p1', alive: true, health: 100, position: { x: 32, y: 0, z: -678 } };
  const resCrossed = computeRivalWaypoint({ local: localCrossed, snapshot, camera });
  assert.ok(resCrossed);
  assert.equal(resCrossed.name, 'RIVAL');
  assert.equal(Math.round(resCrossed.dist), 12);
});

test('computeRivalWaypoint suppresses marker in close proximity (dist <= 5.5m on-screen)', () => {
  const camera = createMockCamera({ x: 0, y: 1.7, z: 0, yaw: 0 }); // faces -Z
  const snapshot = { tutorial: true };

  // Rival 4 meters in front of player (on screen)
  const localClose = { id: 'p1', alive: true, health: 100, position: { x: 0, y: 0, z: 0 } };
  const snapRivalClose = {
    players: [localClose, { id: 'rival', position: { x: 0, y: 0, z: -4 } }],
  };
  assert.equal(
    computeRivalWaypoint({ local: localClose, snapshot: { ...snapshot, ...snapRivalClose }, camera }),
    null,
    'Should suppress marker when Rival is on-screen within 5.5m'
  );

  // Rival 12 meters in front of player (on screen)
  const snapRivalMid = {
    players: [localClose, { id: 'rival', position: { x: 0, y: 0, z: -12 } }],
  };
  const resMid = computeRivalWaypoint({ local: localClose, snapshot: { ...snapshot, ...snapRivalMid }, camera });
  assert.ok(resMid, 'Should show marker when Rival is 12m away');
  assert.equal(resMid.clamped, false);
  assert.equal(Math.round(resMid.dist), 12);
});

test('computeRivalWaypoint clamps to screen edge with directional angle when off-screen or behind', () => {
  const camera = createMockCamera({ x: 0, y: 1.7, z: 0, yaw: 0 }); // faces -Z
  const local = { id: 'p1', alive: true, health: 100, position: { x: 0, y: 0, z: 0 } };

  // Rival is behind player (+Z):
  const snapBehind = {
    tutorial: true,
    players: [local, { id: 'rival', position: { x: 0, y: 0, z: 25 } }],
  };
  const resBehind = computeRivalWaypoint({ local, snapshot: snapBehind, camera });
  assert.ok(resBehind);
  assert.equal(resBehind.clamped, true);
  assert.equal(resBehind.isBehind, true);
  assert.ok(Number.isFinite(resBehind.angle));

  // Rival is far to the right (+X):
  const snapRight = {
    tutorial: true,
    players: [local, { id: 'rival', position: { x: 60, y: 0, z: -5 } }],
  };
  const resRight = computeRivalWaypoint({ local, snapshot: snapRight, camera });
  assert.ok(resRight);
  assert.equal(resRight.clamped, true);
  assert.ok(resRight.x >= 0.90, `Expected clamped to right edge (x >= 0.90), got ${resRight.x}`);
});

test('computeRivalWaypoint dynamically tracks dynamic position and recovery/knockdown', () => {
  const camera = createMockCamera({ x: 0, y: 1.7, z: 0, yaw: 0 });
  const local = { id: 'p1', alive: true, health: 100, position: { x: 0, y: 0, z: 0 } };

  const session = {
    rivalId: 'rival',
    director: {
      state: 'running',
      progress: { state: 'running', current: { kind: 'dialogue', presentation: 'reactive', id: 'flee' } },
      facts: new Set(),
    },
    rival: { mode: 'escape' },
    host: {
      room: {
        players: new Map([
          ['p1', local],
          ['rival', { id: 'rival', position: { x: 10, y: 0, z: -30 } }],
        ]),
      },
    },
  };

  const snapshot = { tutorial: true, players: [local] };

  // Step 1: Rival fleeing at (10, 0, -30)
  const res1 = computeRivalWaypoint({ session, local, snapshot, camera });
  assert.ok(res1);
  assert.equal(Math.round(res1.dist), 32);

  // Step 2: Rival jumps or runs further to (15, 2, -50)
  session.host.room.players.get('rival').position = { x: 15, y: 2, z: -50 };
  const res2 = computeRivalWaypoint({ session, local, snapshot, camera });
  assert.ok(res2);
  assert.equal(Math.round(res2.dist), 52);

  // Step 3: Rival knocked down in close combat
  session.rival.mode = 'duel';
  session.host.room.players.get('rival').position = { x: 1, y: 0, z: -2 };
  const res3 = computeRivalWaypoint({ session, local, snapshot, camera });
  assert.equal(res3, null, 'Suppressed during close combat knockdown');
});
