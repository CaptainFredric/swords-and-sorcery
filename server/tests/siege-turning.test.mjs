import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../../shared/sim/RoomManager.mjs';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { createBiByeLlista, mountBiByeLlista, stepBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { createSoFistication, mountSoFistication, stepSoFistication } from '../../shared/sim/soFistication.mjs';

// How fast the wheeled siege machines come round (December 2026: the user found all three too slow to rotate on the
// stick's sides or the arrow keys). Their weight stays in getting going; the steering answers at once. Measured from
// rest on open ground, a hard stick held: the time to turn 90 degrees.

const ground = { solids: [], ramps: [], floors: [{ id: 'ground', center: [0, -0.1, 0], size: [600, 0.2, 600], y: 0 }], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -20 };
const dt = 1 / 60;

function timeTo(degrees, rig, seconds = 4) {
  let prev = rig.get().heading, total = 0;
  for (let t = 0; t < seconds; t += dt) {
    rig.step(t);
    const h = rig.get().heading, d = Math.atan2(Math.sin(h - prev), Math.cos(h - prev));
    total += d; prev = h;
    if (Math.abs(total) >= degrees * Math.PI / 180) return { seconds: t + dt, sign: Math.sign(total) };
  }
  return { seconds: Infinity, sign: Math.sign(total) };
}

function biBye(input) {
  const room = new RoomManager().createSoloRoom('PRACTICE', 0, 'castleward'); room.world = structuredClone(ground); room.state = 'PLAYING';
  const b = room.biByeLlista = createBiByeLlista(); Object.assign(b, { x: 0, y: 0, z: 0, heading: 0 });
  const p = room.addPlayer({ id: 'p', token: 'p', name: 'Driver' }, 0); p.spawnProtectionUntil = 0;
  for (let r = 1; r <= 4 && b.operatorId !== p.id; r++) for (let a = 0; a < 6.3 && b.operatorId !== p.id; a += 0.3) { p.position = { x: Math.sin(a) * r, y: 0, z: Math.cos(a) * r }; mountBiByeLlista(b, p); }
  assert.equal(b.operatorId, p.id);
  return { step: (t) => { p.input = { forward: 0, right: 0, ...input }; stepBiByeLlista(room, b, dt, 1 + t, room.world); }, get: () => b };
}
function soFist(input) {
  const room = new RoomManager().createSoloRoom('PRACTICE', 0, 'castleward'); room.world = structuredClone(ground); room.state = 'PLAYING';
  const p = room.addPlayer({ id: 'p', token: 'p', name: 'Driver' }, 0); p.position = { x: 0, y: 0, z: 3.1 }; p.spawnProtectionUntil = 0;
  const b = room.soFistication = createSoFistication({ x: 0, y: 0, z: 0, heading: 0 }); assert.ok(mountSoFistication(room, b, p, 0));
  return { step: (t) => { p.input = { forward: 0, right: 0, yaw: 0, pitch: 0, ...input }; stepSoFistication(room, b, dt, 1 + t, room.world); }, get: () => b };
}
function medescision(input) {
  const room = new Room('TURN', { mode: 'PRACTICE' }); const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Driver' }, 0);
  room.armAutoStart(0); room.tick(3.2); for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, ground);
  a.spawnProtectionUntil = 0; a.position = { x: 0, y: 0, z: 0 }; const clock = { t: 4 };
  assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, clock.t), {}); const m = room.medescision;
  a.position = { x: m.x, y: 0, z: m.z + 2.5 }; assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, clock.t), {});
  Object.assign(m, { x: 0, y: 0, z: 0, heading: 0, velocity: { x: 0, y: 0, z: 0 }, yawRate: 0 });
  for (let i = 0; i < 15; i++) { a.input = { forward: 0, right: 0, yaw: 0, pitch: -0.06 }; stepRoom(room, 0.02, clock.t += 0.02, ground); }
  let carry = 0;
  return { step: () => { carry += dt; while (carry >= 0.02 - 1e-9) { carry -= 0.02; a.input = { forward: 0, right: 0, yaw: m.heading, pitch: -0.06, jump: false, attack: false, guard: false, ...input }; stepRoom(room, 0.02, clock.t += 0.02, ground); } }, get: () => m };
}

// (before: Bi-Bye-llista 2.88 s on the side alone, 1.87 s with throttle; So-fist-ication 1.95 s and 1.73 s;
// Medescision did not turn at all on the side alone, 1.53 s with throttle)
const machines = { 'Bi-Bye-llista': [biBye, 1.15, 1.4], 'So-fist-ication': [soFist, 1.25, 1.7], Medescision: [medescision, 1.2, 1.45] };

for (const [name, [rig, sideOnly, withThrottle]] of Object.entries(machines)) {
  test(`${name}: holding a side brings the nose round 90 degrees in about a second, the right way, from rest`, () => {
    const right = timeTo(90, rig({ right: 1 })), left = timeTo(90, rig({ right: -1 }));
    assert.ok(right.seconds <= sideOnly, `side only: ${right.seconds.toFixed(2)} s`);
    assert.ok(Math.abs(left.seconds - right.seconds) < 0.05, 'the same either way');
    assert.equal(right.sign, -1, 'right turns the heading clockwise'); assert.equal(left.sign, 1);
    const driving = timeTo(90, rig({ forward: 1, right: 1 }));
    assert.ok(driving.seconds <= withThrottle, `with throttle: ${driving.seconds.toFixed(2)} s`);
  });
}

test('the assisted turn never pivots in place: each machine travels while it turns, and a centred stick stays put', () => {
  for (const rig of [biBye, soFist, medescision]) {
    const still = rig({}); const at = { ...still.get() }; for (let t = 0; t < 0.5; t += dt) still.step(t);
    assert.ok(Math.abs(still.get().heading - at.heading) < 1e-6, 'a centred stick does not turn');
    const turning = rig({ right: 1 }); const from = { x: turning.get().x, z: turning.get().z }; let path = 0, last = from;
    for (let t = 0; t < 1; t += dt) { turning.step(t); const g = turning.get(); path += Math.hypot(g.x - last.x, g.z - last.z); last = { x: g.x, z: g.z }; }
    assert.ok(path > 1.2, 'it rolls round on its wheels: ' + path.toFixed(2) + ' m');
  }
});
