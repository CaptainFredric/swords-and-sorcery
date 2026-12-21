import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { getFleetSolids } from '../../shared/sim/fleetGeometry.mjs';
import { FIGHT_FLIGHT, createFightFlight, mountFightFlight } from '../../shared/sim/fightFlight.mjs';
import { MEDESCISION, medescisionMuzzle } from '../../shared/sim/medescision.mjs';
import { FLIGHT_TETHER, flightTetherStrain } from '../../shared/sim/flightTether.mjs';
import { fightFlightHudView } from '../../client/ui/fightFlightHudView.mjs';

// A Medescision's harpoon in a flying Fight-and-Flight (shared/sim/flightTether.mjs), in a real Practice room: the
// carriage at the origin, the flyer lifted to about 7 m some 17 m off, hooked while it hovers, then whatever its
// pilot does next. Commands go through the room's command path; the room's own step moves everything.

const floor = { id: 'floor', center: [0, -0.1, 0], size: [400, 0.2, 400], y: 0 };
const world = { floors: [floor], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9 };

function hooked() {
  const room = new Room('TETHER', { mode: 'PRACTICE' });
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Doc' }, 0), b = room.addPlayer({ id: 'b', token: 'tb', name: 'Flyer' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, world);
  const s = { room, a, b, t: 4, events: [] };
  for (const p of [a, b]) p.spawnProtectionUntil = 0;
  a.position = { x: 0, y: 0, z: 0 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, s.t);
  const m = s.m = room.medescision;
  a.position = { x: m.x, y: 0, z: m.z + 2.5 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, s.t);
  Object.assign(m, { x: 0, y: 0, z: 0, heading: 0, velocity: { x: 0, y: 0, z: 0 }, yawRate: 0 });
  const ff = s.ff = createFightFlight({ id: 'ff-1', x: 0, y: 0, z: -12, heading: 0 });
  room.fightFlight = ff;
  b.position = { x: 0, y: 0, z: -11 }; b.input = { yaw: 0, pitch: 0 };
  assert.ok(mountFightFlight(room, ff, b, s.t), 'mounted the flyer');
  const aim = () => {
    const mz = medescisionMuzzle(m), d = Math.hypot(ff.x - mz.x, ff.z - mz.z), dy = ff.y + 1.3 - mz.y;
    return { yaw: Math.atan2(-(ff.x - mz.x), -(ff.z - mz.z)), pitch: Math.atan2(dy + 0.5 * 9.8 * (d / MEDESCISION.launchSpeed) ** 2, d) };
  };
  s.run = (sec, { winch = false, fly = {}, each = null } = {}) => {
    for (const end = s.t + sec; s.t < end - 1e-9; s.t += 0.02) {
      a.input = { forward: 0, right: 0, ...aim(), attack: winch && m.harpoon.state === 'embedded' };
      b.input = { forward: 0, right: 0, yaw: 0, pitch: 0, ...fly };
      stepRoom(room, 0.02, s.t, world);
      s.events.push(...room.events.splice(0));
      each?.();
    }
  };
  s.run(2.2, { fly: { flightRise: true, forward: 0.3 } });
  s.run(0.6);
  assert.ok(ff.y > 6 && !ff.grounded, `aloft before the shot (${ff.y.toFixed(1)} m)`);
  applyRoomCommand(room, a, { type: 'medescision', action: 'fire' }, s.t);
  s.run(0.5);
  assert.equal(m.harpoon.state, 'embedded', 'the harpoon is in the flyer');
  assert.equal(m.harpoon.attach.machineKind, 'flight');
  s.at = s.t;
  return s;
}
const horizontal = (s) => Math.hypot(s.ff.x - s.m.x, s.ff.z - s.m.z);

test('the harpoon head is never a wall to the machines: a hooked flyer is not wedged on its own hook', () => {
  const s = hooked();
  assert.ok(!getFleetSolids(s.room, s.ff.id).some((v) => v.componentId === 'harpoon'), 'no harpoon among the fleet solids');
  // (it used to be one: the hooked flyer was held at its height and slid sideways at a walking pace, the rope slack)
  const y0 = s.ff.y, z0 = s.ff.z;
  s.run(1.5, { fly: { forward: 1 } });
  assert.ok(s.ff.y < y0 - 1, `it sinks on the line (${y0.toFixed(1)} → ${s.ff.y.toFixed(1)} m)`);
  assert.ok(s.ff.z < z0 - 1.5, 'and still makes way from the carriage');
});

test('a taut line costs the rotor its speed, and the cost lapses once the harpoon is gone', () => {
  const s = hooked();
  let peak = 0, speed = 0, n = 0;
  s.run(2, { fly: { forward: 1 }, each: () => {
    peak = Math.max(peak, flightTetherStrain(s.ff, s.t));
    if (s.t - s.at > 0.8 && !s.ff.grounded) { speed += Math.hypot(s.ff.velocity.x, s.ff.velocity.z); n++; }
  } });
  assert.ok(peak > 0.8, `the rotor fully engaged against the line (${peak.toFixed(2)})`);
  assert.ok(n > 10 && speed / n < FIGHT_FLIGHT.airSpeed * (1 - FLIGHT_TETHER.speedLoss) + 1,
    `flying away on the line it makes ${(speed / n).toFixed(1)} m/s, not ${FIGHT_FLIGHT.airSpeed}`);
  // released, the strain lapses on its own within its hold
  applyRoomCommand(s.room, s.a, { type: 'medescision', action: 'release' }, s.t);
  s.run(FLIGHT_TETHER.holdSec + 0.1);
  assert.equal(flightTetherStrain(s.ff, s.t), 0, 'no strain without the harpoon');
});

test('the winch reels a flying flyer in, slower than a parked machine, and slower still against a held Rise', () => {
  const passive = hooked();
  let reachedAt = null;
  passive.run(4, { winch: true, each: () => { if (reachedAt == null && horizontal(passive) < 6 && passive.ff.y < 2.5) reachedAt = passive.t - passive.at; } });
  assert.ok(reachedAt != null, 'reeled down and in to the carriage');
  const parked = 15 / MEDESCISION.winch.machine; // (about the line it starts with, at a parked machine's pace)
  assert.ok(reachedAt > parked * 1.4 && reachedAt < 3.5, `in ${reachedAt.toFixed(2)} s (a parked machine's pace: ${parked.toFixed(2)} s)`);

  const fight = hooked(), quiet = hooked();
  const chargeF = fight.ff.flightCharge, chargeQ = quiet.ff.flightCharge;
  fight.run(1.5, { winch: true, fly: { flightRise: true } });
  quiet.run(1.5, { winch: true });
  assert.ok(fight.m.harpoon.rope.length > quiet.m.harpoon.rope.length + 2,
    `holding Rise keeps line out (${fight.m.harpoon.rope.length.toFixed(1)} m vs ${quiet.m.harpoon.rope.length.toFixed(1)} m)`);
  assert.ok(chargeF - fight.ff.flightCharge > (chargeQ - quiet.ff.flightCharge) * 1.5, 'and it costs the charge to do it');
});

test('an Air Hop tears a plain harpoon out, for a little hull; the prongs of Don\'t Take It Out! hold against it', () => {
  const s = hooked();
  s.run(0.4, { winch: true });
  const hull = s.ff.health;
  assert.deepEqual(applyRoomCommand(s.room, s.b, { type: 'flightHop' }, s.t), {});
  s.run(0.3, { winch: true });
  assert.ok(s.events.some((e) => e.kind === 'harpoonRippedOut' && e.targetId === s.ff.id), 'ripped out');
  assert.notEqual(s.m.harpoon.state, 'embedded');
  assert.equal(flightTetherStrain(s.ff, s.t), 0, 'free at once');
  assert.ok(Math.abs(hull - s.ff.health - FLIGHT_TETHER.ripOutDamage) < 1e-6, `the hull pays ${FLIGHT_TETHER.ripOutDamage}`);

  const pronged = hooked();
  pronged.m.harpoon.entrenched = true; pronged.m.harpoon.entrenchedAt = pronged.t;
  pronged.run(0.4, { winch: true });
  applyRoomCommand(pronged.room, pronged.b, { type: 'flightHop' }, pronged.t);
  pronged.run(0.3, { winch: true });
  assert.equal(pronged.m.harpoon.state, 'embedded', 'the prongs hold');
  assert.ok(!pronged.events.some((e) => e.kind === 'harpoonRippedOut'));
  assert.equal(pronged.ff.harpooned.entrenched, true, 'and the flyer is told so');
});

test('the pilot is told: HARPOONED, and the way out on their own keys', () => {
  const s = hooked();
  s.run(0.5, { fly: { forward: 1 } });
  const snapshot = { machines: [{ ...s.ff, position: { x: s.ff.x, y: s.ff.y, z: s.ff.z } }] };
  const view = fightFlightHudView(s.b, snapshot, s.t, { bindings: { jump: ['Space'] } });
  assert.match(view.title, /HARPOONED/);
  assert.equal(view.warning, 'HARPOONED · TAP SPACE TO HOP FREE · HOLD TO FIGHT THE WINCH');
  assert.match(fightFlightHudView(s.b, snapshot, s.t, { touch: true }).warning, /TAP JUMP TO HOP FREE · HOLD RISE/);
  // a snapshot a little behind the client's clock still shows it (no flicker between snapshots)
  assert.match(fightFlightHudView(s.b, snapshot, s.t + 0.25, {}).warning ?? '', /HARPOONED/);
  snapshot.machines[0].harpooned = { ...s.ff.harpooned, entrenched: true };
  assert.equal(fightFlightHudView(s.b, snapshot, s.t, {}).warning, 'HARPOONED · PRONGS SET · CANNOT TEAR FREE YET');
  // slack or landed, the harpoon is still in, and the pilot is still told
  snapshot.machines[0].harpooned = { ...s.ff.harpooned, strain: 0 };
  assert.match(fightFlightHudView(s.b, snapshot, s.t, {}).warning, /HOP FREE/);
  snapshot.machines[0].grounded = true;
  assert.equal(fightFlightHudView(s.b, snapshot, s.t, {}).warning, 'HARPOONED · TAKE OFF, THEN HOP FREE');
  snapshot.machines[0].grounded = false;
  snapshot.machines[0].harpooned = null;
  assert.doesNotMatch(fightFlightHudView(s.b, snapshot, s.t, {}).title, /HARPOONED/);
});
