// A dash thrown as a flip (shared/src/dashFlip.mjs): on a full bar, or always in Spells & Chivalry; a little further in
// the same time, by the same rule for the host and the player's own prediction; and nothing else about him changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import * as combat from '../../shared/sim/combat.mjs';
import { MOVEMENT, createMovementState, movePlayer, tryStartDash } from '../../shared/src/movement.mjs';
import { dashFlips } from '../../shared/src/dashFlip.mjs';

const world = { floors: [{ center: [0, -.1, 0], size: [200, .2, 200], y: 0 }], ramps: [], solids: [], abyssY: -9,
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 30, y: 0, z: 0, yaw: Math.PI }] };
function dashed(stamina) {
  const room = new Room('FLIP'); room.world = world;
  const p = room.addPlayer({ id: 'p', token: 'p', name: 'Knight' }, 0);
  room.addPlayer({ id: 'q', token: 'q', name: 'Other' }, 0);
  room.startMatch(3); p.guardStamina = stamina; p.lastGuardDrainAt = 10; room.events.length = 0;
  const from = { ...p.position };
  assert.equal(combat.tryDash(room, p.id, { x: 0, z: -1 }, 10), true);
  for (let now = 10.01; now < 10 + MOVEMENT.dashDuration + 1e-6; now += .01) combat.stepRoom(room, .01, now, world);
  return { p, room, went: Math.hypot(p.position.x - from.x, p.position.z - from.z) };
}

test('a full bar flips and carries further; a spent one is the ordinary dash', () => {
  const full = dashed(100), spent = dashed(60);
  assert.equal(full.p.dashFlip, true);
  assert.equal(spent.p.dashFlip, false);
  assert.ok(Math.abs(full.went / spent.went - MOVEMENT.flipCarry) < 0.02, `${full.went} / ${spent.went}`);
  assert.equal(full.p.guardStamina, 100, 'it costs no stamina');
  assert.equal(full.room.events.find((e) => e.type === 'dash').flip, true);
  assert.equal('flip' in spent.room.events.find((e) => e.type === 'dash'), false);
});

test('in Spells & Chivalry every dash flips; a crouched or laden knight never does', () => {
  const chivalry = { id: 'chivalry', phase: 'active', startedAt: 0, commitAt: 1, until: 20 };
  assert.equal(dashFlips({ alive: true, guardStamina: 5, ultimateState: chivalry }, 10), true);
  assert.equal(dashFlips({ alive: true, guardStamina: 100, crouched: true }, 10), false);
  assert.equal(dashFlips({ alive: true, guardStamina: 100, restlessCarrying: true }, 10), false);
  assert.equal(dashFlips({ alive: false, guardStamina: 100 }, 10), false);
});

test("the player's own prediction goes exactly as far as the host has him", () => {
  let mine = createMovementState({ x: 0, y: 0, z: 0 });
  tryStartDash(mine, { x: 0, z: -1 }, 10, { flip: true });
  for (let now = 10.01; now < 10 + MOVEMENT.dashDuration + 1e-6; now += .01) mine = movePlayer(mine, {}, .01, now, world);
  assert.ok(Math.abs(Math.hypot(mine.position.x, mine.position.z) - dashed(100).went) < 0.02);
});
