import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { createFightFlight, mountFightFlight } from '../../shared/sim/fightFlight.mjs';
import { practiceSiegeCommand } from '../../shared/sim/practiceSiege.mjs';

function flying(height) {
  const room = new Room('P', { mode: 'PRACTICE' });
  room.world = { floors: [{ id: 'g', y: 0, center: [0, -.1, 0], size: [240, .2, 240] }], solids: [], ramps: [], abyssY: -20 };
  room.state = 'PLAYING';
  const p = room.addPlayer({ id: 'op', token: 'o', name: 'op' }, 0);
  p.position = { x: 0, y: 0, z: 0 }; p.spawnProtectionUntil = 0; p.yaw = 0;
  const m = room.fightFlight = createFightFlight({ id: 'ff', x: 0, y: 0, z: 0 });
  assert.ok(mountFightFlight(room, m, p, 0) !== false);
  p.operatingFightFlightId = m.id; m.operatorId = p.id;
  m.y = height; m.grounded = height === 0; p.position = { x: m.x, y: height + .9, z: m.z };
  return { room, p, m };
}
const FIELDS = { 'bi-bye-llista': 'biByeLlista', 'so-fist-ication': 'soFistication', 'drag-oon': 'dragOon', medescision: 'medescision' };

test('every other machine is built on the ground near a pilot, who stays in the air', () => {
  for (const height of [0, 6, 18]) for (const [machine, field] of Object.entries(FIELDS)) {
    const { room, p, m } = flying(height);
    const said = practiceSiegeCommand(room, p, 'build', machine, 1);
    assert.equal(said.rejected, undefined, `${machine} from ${height} m: ${said.rejected}`);
    const built = room[field];
    assert.ok(built.y < 1, `${machine} stands on the ground`);
    assert.ok(Math.hypot(built.x, built.z) < 14, `${machine} is close by`);
    assert.equal(p.operatingFightFlightId, m.id); assert.equal(m.operatorId, p.id);
    assert.equal(m.y, height, 'the flight is not moved');
  }
});

test('rebuilding from the air: beside you when the old one is far off, where it stands when it is near', () => {
  for (const [machine, field] of Object.entries(FIELDS)) {
    const { room, p, m } = flying(12);
    practiceSiegeCommand(room, p, 'build', machine, 1);
    m.x = 60; m.z = 60; p.position = { x: 60, y: 12.9, z: 60 };
    const first = room[field].id;
    const said = practiceSiegeCommand(room, p, 'rebuild', machine, 2);
    assert.equal(said.rejected, undefined, `${machine}: ${said.rejected}`);
    const again = room[field];
    assert.ok(again !== undefined && (machine === 'medescision' || again.id !== first));
    assert.ok(Math.hypot(again.x - 60, again.z - 60) < 14, `${machine} came along (${again.x.toFixed(0)}, ${again.z.toFixed(0)})`);
    assert.ok(again.y < 1);
    assert.equal(p.operatingFightFlightId, m.id);
    if (machine === 'medescision') continue;
    const at = [again.x, again.z];
    assert.equal(practiceSiegeCommand(room, p, 'rebuild', machine, 3).rejected, undefined);
    assert.ok(Math.hypot(room[field].x - at[0], room[field].z - at[1]) < .5, `${machine} is rebuilt where it stands`);
  }
});
