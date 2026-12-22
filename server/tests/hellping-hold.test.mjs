import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { createSoFistication, mountSoFistication, primeSoFistSkill, soFistEntry, stepSoFistication } from '../../shared/sim/soFistication.mjs';
import { HELLPING, boardHellpingHand, hellpingPalm, hellpingShutIn } from '../../shared/sim/soFistHellpingHand.mjs';
import { SO_FIST_SCALE } from '../../shared/sim/soFistGeometry.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { heldInHand, heldPlace, heldPose, squeeze } from '../../client/game/hellpingHold.mjs';

// HELLping Hand holds who it takes: drawn into the palm rather than snapped there, hoisted off the ground, told to every
// client so he is drawn in the hand, and (an ally) shut inside its compartment.

function game() {
  const room = new Room('HOLD', { mode: 'PRACTICE' });
  room.state = 'PLAYING';
  room.world = { solids: [], ramps: [], floors: [{ id: 'floor', center: [0, -0.1, 0], size: [150, 0.2, 150], y: 0 }], spawnPoints: [{ x: 0, y: 0, z: 0 }], abyssY: -35 };
  const ram = (id, x) => {
    const op = room.addPlayer({ id: `op-${id}`, token: `op-${id}`, name: id, siegeLoadout: { soFist: 'hellpingHand' } }, 0);
    const b = createSoFistication({ x, y: 0, z: 0, heading: 0 });
    b.id = id;
    room.soFistication = b;
    op.position = soFistEntry(b, room.world); op.spawnProtectionUntil = 0; op.team = b.team = 'A';
    assert.equal(mountSoFistication(room, b, op, 0), true);
    return { op, b };
  };
  const other = (id, x, z, team) => {
    const p = room.addPlayer({ id, token: id, name: id }, 0);
    p.position = { x, y: 0, z }; p.spawnProtectionUntil = 0; p.team = team;
    return p;
  };
  const run = (b, from, to, each = () => {}) => { for (let t = from + 1 / 30; t <= to + 1e-8; t += 1 / 30) { stepSoFistication(room, b, 1 / 30, t, room.world); each(t); } };
  return { room, ram, other, run };
}
const IN_FRONT = -0.885 * SO_FIST_SCALE;
const seen = (room, id, at) => serializeSnapshot(room, at, 'x').players.find((p) => p.id === id);

test('a captive is drawn into the palm, then hoisted clear of the ground, and every client is told whose hand has him', () => {
  const { room, ram, other, run } = game(), { op, b } = ram('ram', 0), foe = other('foe', 0.9, IN_FRONT - 0.5, 'B');
  primeSoFistSkill(room, b, op, 0); primeSoFistSkill(room, b, op, 0.1);
  assert.equal(b.hellping.phase, 'grasp');
  const before = { ...foe.position };
  let last = before, fastest = 0;
  run(b, 0.1, 0.1 + HELLPING.drawSeconds, () => { fastest = Math.max(fastest, Math.hypot(foe.position.x - last.x, foe.position.z - last.z)); last = { ...foe.position }; });
  assert.ok(fastest < 0.45, `drawn in, not snapped (${fastest.toFixed(2)} m in a tick)`);
  run(b, 0.1 + HELLPING.drawSeconds, 1.6);
  const palm = hellpingPalm(b);
  assert.ok(Math.hypot(foe.position.x - palm[0], foe.position.z - palm[2]) < 0.05, 'in the palm');
  assert.ok(b.ramLiftY >= HELLPING.hoist - 0.01 && foe.position.y > 0.3, `off his feet (${foe.position.y.toFixed(2)} m)`);
  assert.equal(foe.grounded, false);
  assert.equal(seen(room, 'foe', 1.6).hellpingCapturedBy, 'ram');
  assert.equal(seen(room, op.id, 1.6).hellpingCapturedBy, undefined);
});

test('an ally boards and leaves whichever ram opened its hand to them', () => {
  const { room, ram, other } = game(), first = ram('one', 0), second = ram('two', 30), ally = other('ally', 0, IN_FRONT, 'A');
  room.machines = new Map([['one', first.b], ['two', second.b]]);
  room.soFistication = second.b; // (the newest is the one the old single-ram field names)
  primeSoFistSkill(room, first.b, first.op, 0);
  applyRoomCommand(room, ally, { type: 'siegeOperate' }, 0.2);
  assert.equal(ally.hellpingCarriedBy, 'one');
  assert.equal(seen(room, 'ally', 0.3).hellpingCarriedBy, 'one');
  assert.equal(hellpingShutIn(first.b.hellping, 0.3), false);
  assert.equal(hellpingShutIn(first.b.hellping, 0.2 + HELLPING.shutSeconds), true);
  applyRoomCommand(room, ally, { type: 'siegeOperate' }, 2);
  assert.equal(ally.hellpingCarriedBy, undefined);
  assert.equal(boardHellpingHand(room, second.b, ally, 2.1), false, 'the far hand is out of reach');
});

test('as drawn: a captive kicks, facing the palm, and is wrung; an ally folds up and is out of sight once shut in', () => {
  const machine = { id: 'ram', x: 0, y: 0, z: 0, heading: 0, hellping: { phase: 'grasp', targetId: 'foe', at: 10 } };
  const foe = { id: 'foe', alive: true, hellpingCapturedBy: 'ram' };
  const held = heldInHand(foe, [machine], 12);
  assert.equal(held.kind, 'captive'); assert.equal(held.shut, false);
  assert.equal(heldPlace(held, machine).yaw, Math.PI); assert.equal(heldPlace(held, machine).share, 1);
  assert.equal(heldPlace(heldInHand(foe, [machine], 10), machine).share, 0, 'from where he stood');
  assert.ok(heldPose(held).turns.some((turn) => turn.bone === 'thigh.L'));
  assert.equal(squeeze(0.5), 0); assert.ok(squeeze(1.2) > 0.9);
  assert.equal(heldInHand({ ...foe, alive: false }, [machine], 12), null, 'dead men are let go');
  assert.equal(heldInHand(foe, [{ ...machine, hellping: { phase: 'release' } }], 12), null);
  const rider = { id: 'pal', alive: true, hellpingCarriedBy: 'ram' }, carrying = { ...machine, hellping: { phase: 'transport', targetId: 'pal', at: 10 } };
  assert.equal(heldInHand(rider, [carrying], 10.5).shut, false);
  assert.equal(heldInHand(rider, [carrying], 11.2).shut, true);
});
