import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { applyDamage, beginAttack, stepRoom, tryDash } from '../../shared/sim/combat.mjs';
import { requestSwordTechnique } from '../../shared/sim/swordTechniqueLive.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { RUST, rust, rustedSwing } from '../../shared/src/rust.mjs';

// What lacking integrity does to a knight in the room itself (the rules and their numbers: shared/src/rust.mjs)
const field = { floors: [{ id: 'f', center: [0, -0.1, 0], size: [60, 0.2, 60], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 3, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
function duel() {
  const room = new Room('LACKS', { mode: 'FFA' });
  for (const id of ['a', 'b']) room.addPlayer({ id, token: id, name: id }, 0);
  for (const id of ['a', 'b']) room.setReady(id, true, 0);
  room.tick(3.1);
  const [a, b] = ['a', 'b'].map((id) => room.players.get(id));
  Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, { x: 0, y: 0, z: -1.8 });
  a.yaw = a.input.yaw = 0; a.spawnProtectionUntil = b.spawnProtectionUntil = 0; room.events.length = 0;
  return { room, a, b };
}
const wear = (k, cracks) => { for (let i = 0; i < cracks; i += 1) { rust(k, { part: 'slam' }); } };
const contact = (cracks) => {
  const { room, a } = duel(); wear(a, cracks);
  beginAttack(room, 'a', 10);
  for (let t = 10; t < 11.5; t += 0.005) stepRoom(room, 0.005, t, field);
  const hit = room.events.find((e) => e.type === 'swordHit');
  return { at: hit.at - 10, pace: rustedSwing(a) };
};

test('his sword comes round later the more of him has gone, and still lands', () => {
  const whole = contact(0), worn = contact(4), gone = contact(12);
  assert.ok(Math.abs(whole.at - SWORD_STRIKE_TIMES[0]) < 0.09);
  assert.ok(worn.at > whole.at && gone.at > worn.at);
  assert.ok(Math.abs(worn.at - whole.at * worn.pace) < 0.02, `${worn.at} against ${whole.at * worn.pace}`);
});

test('the chain says how slow it is, only when it is', () => {
  const { room, a } = duel(); beginAttack(room, 'a', 10);
  assert.equal(serializeSnapshot(room, 10).players.find((p) => p.id === 'a').attackPace, undefined);
  const other = duel(); wear(other.a, 4); beginAttack(other.room, 'a', 10);
  assert.ok(serializeSnapshot(other.room, 10).players.find((p) => p.id === 'a').attackPace > 1);
});

test('once his Technique has broken off, there is none', () => {
  const { room, a } = duel(); a.technique = 'rigid_riposte'; wear(a, Math.ceil(RUST.fullCracks * RUST.breaks.technique));
  assert.equal(requestSwordTechnique(room, 'a', true, 10), false);
  const whole = duel(); whole.a.technique = 'rigid_riposte';
  assert.ok(requestSwordTechnique(whole.room, 'a', true, 10));
});

test('felled lacking integrity he goes to dust, by whatever it was; felled whole, only by what takes it', () => {
  const fall = (cracks, source) => {
    const { room, b } = duel(); wear(b, cracks); applyDamage(room, 'a', 'b', 500, source, 10);
    assert.equal(b.alive, false);
    return Boolean(serializeSnapshot(room, 10).players.find((p) => p.id === 'b').deathByRust);
  };
  assert.equal(fall(1, 'sword'), true); assert.equal(fall(0, 'sword'), false); assert.equal(fall(0, 'rupture'), true);
  assert.equal(fall(2, 'fireball'), false, 'fire has a death of its own');
});

test('the room enforces both integrity thresholds on actual action requests', () => {
  for (const [loss, dash, technique] of [[0.329, true, true], [0.33, false, true], [0.659, false, true], [0.66, false, false]]) {
    const { room, a } = duel(), other = duel();
    a.rust = { health: loss * 75 };
    other.a.rust = { worn: loss * 3.5 };
    other.a.technique = 'rigid_riposte';
    assert.equal(tryDash(room, 'a', { x: 1, z: 0 }, 10), dash);
    assert.equal(Boolean(requestSwordTechnique(other.room, 'a', true, 10)), technique);
  }
});
