import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { applyDamage, stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { boardMedescision, damageMedescision, medescisionPoint, releaseTether, MEDESCISION_MODELS } from '../../shared/sim/medescision.mjs';
import { TRAIL } from '../../shared/sim/medescisionDeath.mjs';

// What a death says about Medescision's part in it (shared/sim/medescisionDeath.mjs), each earned in a real room through
// the machine's own controls: these are the circumstances the kill feed's lines wait for.

const world = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9 };

function lab() {
  const room = new Room('MEDDEATH', { mode: 'PRACTICE' });
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Rowan' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, world);
  a.spawnProtectionUntil = 0; a.position = { x: 0, y: 0, z: 0 }; a.yaw = 0;
  const clock = { t: 4 };
  const cmd = (action, extra = {}) => applyRoomCommand(room, a, { type: 'medescision', action, ...extra }, clock.t);
  const run = (sec, input = {}) => {
    for (const end = clock.t + sec; clock.t < end - 1e-9; clock.t += 0.02) {
      a.input = { forward: 0, right: 0, yaw: 0, pitch: -0.06, jump: false, attack: false, guard: false, ...input };
      stepRoom(room, 0.02, clock.t, world);
    }
  };
  cmd('spawn');
  const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 };
  assert.deepEqual(cmd('mount'), {});
  const person = (affiliation, health, ahead = 12) => {
    cmd('spawnTarget', { affiliation, health });
    const p = [...room.players.values()].filter((q) => q.medescisionLab).at(-1);
    p.coreRegenPausedUntil = Infinity; p.position = { x: m.x, y: 0, z: m.z - ahead };
    return p;
  };
  const press = (type) => { applyRoomCommand(room, a, { type, down: true }, clock.t); applyRoomCommand(room, a, { type, down: false }, clock.t); };
  const hook = (p) => { press('attack'); run(0.6); assert.equal(m.harpoon.attach?.id, p.id, 'harpooned'); };
  const lie = (p, ) => { const bed = medescisionPoint(m, MEDESCISION_MODELS[m.model].cradle); p.position = { x: bed.x, y: 0, z: bed.z }; assert.equal(boardMedescision(room, m, p, clock.t), null); };
  const drop = (p) => { p.position = { ...p.position, y: -20 }; p.grounded = false; run(0.04); };
  const death = () => room.events.filter((e) => e.type === 'death').at(-1);
  const foe = () => person('enemy', 100, 40);
  return { room, a, m, cmd, run, clock, person, hook, lie, drop, death, foe, press };
}
const facts = (death) => [...(death?.medescision?.facts ?? [])].sort();

test('an ally killed by their own rescue, still on the line', () => {
  const s = lab(), ally = s.person('ally', 60);
  s.hook(ally);
  s.cmd('skill', {}); s.m.harpoon.entrenched = true; s.m.harpoon.entrenchedAt = s.clock.t; ally.health = 3;
  for (let i = 0; i < 100 && ally.alive; i++) s.run(0.05, { forward: -1, attack: true });
  assert.equal(ally.alive, false, 'dragged to death');
  assert.equal(s.death().source, 'medescision-drag');
  assert.equal(s.death().medescision.operatorId, 'a');
  assert.deepEqual(facts(s.death()), ['harmed', 'heeled']);
});

test('a patient finished in the cradle by an enemy: the operator forgot to cure them; interrupted first, it was healing wrong', () => {
  const s = lab(), ally = s.person('ally', 40), foe = s.foe();
  s.lie(ally); s.run(0.1);
  applyDamage(s.room, foe.id, ally.id, 500, 'fireball', s.clock.t);
  assert.deepEqual(facts(s.death()), ['boarded', 'uncured']);
  const t = lab(), patient = t.person('ally', 40), other = t.foe();
  t.hook(patient);
  for (let i = 0; i < 60 && !t.m.patient; i++) t.run(0.1, { attack: true });
  assert.equal(t.m.patient?.how, 'harpooned');
  applyDamage(t.room, other.id, patient.id, 5, 'fireball', t.clock.t); t.run(0.04);
  applyDamage(t.room, other.id, patient.id, 500, 'fireball', t.clock.t);
  assert.deepEqual(facts(t.death()), ['botched', 'uncured'], 'interrupted, and nobody boarded of their own accord');
  // with nobody at the controls, nobody forgot anything
  const u = lab(), alone = u.person('ally', 40), third = u.foe();
  u.lie(alone); u.cmd('dismount');
  applyDamage(u.room, third.id, alone.id, 500, 'fireball', u.clock.t);
  assert.ok(!facts(u.death()).includes('uncured'));
});

test('leaving a treatment badly hurt and dying of it is dismissing it early; leaving nearly well, or much later, is not', () => {
  const leave = (health, wait) => {
    const s = lab(), ally = s.person('ally', health), foe = s.foe();
    ally.medescisionLab.motion = 'manual';
    s.lie(ally); s.run(0.02); s.clock.t += 2; ally.input = { ...(ally.input ?? {}), jump: true };
    s.m.patient.lastHealth = ally.health = health; s.run(0.04);
    assert.equal(s.m.patient, null, 'out of the cradle');
    ally.input = { ...ally.input, jump: false }; ally.health = health;
    s.run(wait);
    applyDamage(s.room, foe.id, ally.id, 500, 'fireball', s.clock.t);
    return facts(s.death());
  };
  assert.deepEqual(leave(30, 1), ['dismissed']);
  assert.deepEqual(leave(85, 1), []);
  assert.deepEqual(leave(30, TRAIL.leftSec + 1), []);
});

test('a patient thrown by Discharge who never lands had quite the fling; one who lands first did not', () => {
  const s = lab(), ally = s.person('ally', 40);
  s.lie(ally); s.run(0.1); assert.deepEqual(s.cmd('release'), {});
  assert.ok(s.room.events.some((e) => e.kind === 'patientFlung'));
  s.run(0.1); s.drop(ally);
  assert.equal(s.death().killerId, null, 'an ally’s fall is nobody’s kill');
  assert.deepEqual(facts(s.death()), ['boarded', 'flung']);
  const t = lab(), other = t.person('ally', 40);
  t.lie(other); t.run(0.1); t.cmd('release'); t.run(4); assert.ok(other.grounded);
  t.run(TRAIL.leftSec); t.drop(other);
  assert.equal(t.death().medescision, undefined, 'the trail has run out');
});

test('an enemy let go at speed, or still on the line, falls to the operator’s credit; one set down gently does not', () => {
  const s = lab(), foe = s.person('enemy', 100);
  s.hook(foe);
  foe.impulse = { x: 14, z: 0 }; foe.grounded = false;
  releaseTether(s.room, s.m, s.clock.t, 'released');
  const let_go = s.room.events.filter((e) => e.kind === 'tetherReleased').at(-1);
  assert.ok(let_go.speed >= TRAIL.speed, 'the release says how fast');
  s.drop(foe);
  assert.equal(s.death().killerId, 'a');
  assert.deepEqual(facts(s.death()), ['flung', 'shotIndirect']);
  const t = lab(), on = t.person('enemy', 100);
  t.hook(on); t.drop(on);
  assert.equal(t.death().killerId, 'a');
  assert.ok(facts(t.death()).includes('heeled') && !facts(t.death()).includes('flung'));
  const u = lab(), gentle = u.person('enemy', 100);
  u.hook(gentle); gentle.impulse = { x: 0, z: 0 }; gentle.velocity = { x: 0, y: 0, z: 0 }; gentle.grounded = true;
  releaseTether(u.room, u.m, u.clock.t, 'released');
  u.run(TRAIL.shotSec + 0.5); u.drop(gentle);
  assert.equal(u.death().killerId, null);
  assert.equal(u.death().medescision, undefined);
});

test('only the one who cuts the line deserves it: torn out, or cut by their own hand, never because somebody else cut it', () => {
  const s = lab(), foe = s.person('enemy', 100);
  s.hook(foe); foe.health = 5; foe.medescisionLab.motion = 'manual';
  foe.dashUntil = s.clock.t + 0.3; foe.velocity = { x: 0, y: 0, z: -9 }; s.run(0.1);
  assert.equal(foe.alive, false);
  assert.equal(s.death().source, 'medescision-ripout');
  assert.ok(facts(s.death()).includes('cutLine'));
  for (const own of [true, false]) {
    const t = lab(), on = t.person('enemy', 100), friend = t.foe();
    t.hook(on); on.impulse = { x: 14, z: 0 }; on.grounded = false;
    damageMedescision(t.room, t.m, 9999, own ? on.id : friend.id, 'sword', t.clock.t, { componentId: 'rope' });
    assert.notEqual(t.m.harpoon.state, 'embedded');
    t.drop(on);
    assert.equal(facts(t.death()).includes('cutLine'), own);
    assert.equal(t.death().killerId, 'a', 'it was still Medescision swinging them');
  }
});

test('a Burn the harpoon carried, finishing them later, is what happened to them; the next life starts clean', () => {
  const s = lab(), foe = s.person('enemy', 100);
  s.m.prepared = { treatment: 30, loads: ['fire'], tethered: true };
  s.hook(foe); assert.ok(foe.burn);
  releaseTether(s.room, s.m, s.clock.t, 'released');
  foe.health = 1;
  for (let i = 0; i < 60 && foe.alive; i++) s.run(0.05);
  assert.equal(s.death().source, 'burn');
  assert.equal(s.death().killerId, 'a');
  assert.ok(facts(s.death()).includes('shotIndirect'));
  assert.equal(foe.medescisionTrail, null);
});

test('the carriage answering an enemy who had hit it, and a harpoon loaded with Frost, are both known; an idle enemy, or long after, is not', () => {
  for (const [hit, wait, want] of [[true, 0, true], [false, 0, false], [true, TRAIL.struckSec + 1, false]]) {
    const s = lab(), foe = s.person('enemy', 100);
    if (hit) damageMedescision(s.room, s.m, 5, foe.id, 'sword', s.clock.t);
    if (wait) s.run(wait);
    foe.health = 1; foe.position = { x: s.m.x, y: 0, z: s.m.z - 12 };
    s.press('attack'); s.run(0.6);
    assert.equal(s.death().source, 'medescision-harpoon');
    assert.equal(facts(s.death()).includes('struck'), want, `hit ${hit}, ${wait} s later`);
    assert.equal(facts(s.death()).includes('frosted'), false);
  }
  const t = lab(), cold = t.person('enemy', 1);
  t.m.prepared = { treatment: 30, loads: ['frost'], tethered: true };
  t.press('attack'); t.run(0.6);
  assert.equal(t.death().source, 'medescision-harpoon');
  assert.deepEqual(facts(t.death()), ['frosted']);
});

test('an ordinary death near nothing of Medescision’s says nothing about it', () => {
  const s = lab(), foe = s.person('enemy', 100);
  applyDamage(s.room, 'a', foe.id, 500, 'fireball', s.clock.t);
  assert.equal('medescision' in s.death(), false);
});
