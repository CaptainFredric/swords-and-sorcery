import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { tryCastSpell, stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { blusterSeverity } from '../../shared/src/oneHitStatus.mjs';
import { GALE_MODES, galeProfile } from '../../shared/src/galeModes.mjs';

const world = { floors: [{ id: 'floor', center: [0, -.1, 0], size: [80, .2, 80], y: 0 }], ramps: [], solids: [], abyssY: -9 };
const TICK = 1 / 30;
function yard({ mode, height = 0, fall = 0, pitch = -1.5, target = { x: 0, y: 0, z: -40 } }) {
  const room = new Room('GLATE');
  for (const id of ['a', 'b']) room.addPlayer({ id, token: id, name: id }, 0);
  room.startMatch(1);
  const a = room.players.get('a'), b = room.players.get('b');
  for (const p of [a, b]) { p.spawnProtectionUntil = 0; p.history = []; }
  Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, target);
  a.yaw = 0; a.input.yaw = 0; a.pitch = pitch; a.input.pitch = pitch; a.spell = 'gale';
  assert.equal(tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10), true);
  applyRoomCommand(room, a, { type: 'galeMode', mode }, 10.3);
  // (held where he is until it leaves his hand)
  a.position.y = height; a.velocity.y = fall; a.grounded = height === 0;
  room.events = [];
  let peak = -Infinity;
  stepRoom(room, TICK, 10.5, world);
  for (let i = 1; i < 60; i++) { stepRoom(room, TICK, 10.5 + i * TICK, world); peak = Math.max(peak, a.velocity.y); }
  return { room, a, b, peak, throws: room.events.filter((e) => e.type === 'galeThrow' || (e.type === 'galeBlast' && e.recoil)) };
}

test('a gust let go too high still throws its caster when the ground comes to meet it, in every mode', () => {
  for (const mode of GALE_MODES) {
    const near = yard({ mode }).peak;
    for (const [height, fall] of [[3, -6], [4, -9], [5, -11]]) {
      const late = yard({ mode, height, fall });
      assert.equal(late.throws.length, 1, `${mode} from ${height} m: thrown once`);
      assert.ok(late.peak > near * 0.5, `${mode} from ${height} m: ${late.peak} against ${near}`);
    }
  }
});

test('a gust that never meets the ground throws nobody', () => {
  for (const mode of GALE_MODES) assert.equal(yard({ mode, height: 25 }).throws.length, 0);
  assert.equal(yard({ mode: 'balanced', pitch: 0 }).throws.length, 0);
});

test('Gale leaves whoever it catches Blustered, and a raised guard facing it is spared', () => {
  for (const mode of GALE_MODES) {
    const { b } = yard({ mode, pitch: 0, target: { x: 0, y: 0, z: -3 } });
    const { severity, seconds } = galeProfile(mode).bluster;
    assert.equal(b.blustered?.sourceId, 'a');
    assert.ok(b.blustered.severity > severity * 0.6 && b.blustered.severity <= severity + 1e-9);
    assert.equal(blusterSeverity(b.blustered, b.blustered.at + seconds), 0);
  }
});
