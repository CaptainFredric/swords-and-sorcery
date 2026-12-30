// Let Life Loose: sprinting goes on past the end of the stamina, on health; the key pays health for a whole bar of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { applyDamage, stepRoom, tryCastSpell } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { SPRINT, resolveSprint } from '../../shared/src/movement.mjs';
import { LIFE_LOOSE, letLoosePrice, letLooseRefusal, sprintStamina } from '../../shared/src/lifeLoose.mjs';

const WHOLE = letLoosePrice({ guardStamina: 0 });
const AHEAD = { x: 0, y: 0, z: -1 };
function runner(more = {}) {
  const room = new Room({ code: 'LIFE', mode: GAME_MODES.DUEL });
  room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true });
  Object.assign(a, { spell: 'let_life_loose', spellReadyAt: 0, guardStamina: 0, lastGuardDrainAt: 10 }, more);
  const run = (seconds, from = 10) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) { a.input = { ...a.input, forward: 1, right: 0, sprint: true, yaw: a.yaw }; stepRoom(room, 1 / 60, from + t); } };
  return { room, a, b, run, said: (type) => room.events.filter((e) => e.type === type) };
}

test('it is judged as a sprint with stamina enough, while there is life to spend and only for whoever carries it', () => {
  const sprints = (p) => resolveSprint({ wantsSprint: true, forward: 1, stamina: sprintStamina(p) });
  assert.ok(sprints({ spell: 'let_life_loose', guardStamina: 0, health: 60 }));
  assert.ok(!sprints({ spell: 'fireball', guardStamina: 0, health: 60 }));
  assert.ok(!sprints({ spell: 'let_life_loose', guardStamina: 0, health: LIFE_LOOSE.keeps }));
  assert.equal(sprintStamina({ spell: 'let_life_loose', guardStamina: 80, health: 60 }), 80);
});

test('with the bar empty, health is spent instead, more slowly than stamina goes; with any left, stamina first', () => {
  assert.ok(LIFE_LOOSE.healthPerSec < SPRINT.staminaPerSec);
  const { room, a, run } = runner(); run(2);
  assert.ok(a.sprinting && a.lifeLoose);
  assert.ok(Math.abs(100 - a.health - 2 * LIFE_LOOSE.healthPerSec) < 0.25, String(a.health));
  assert.equal(serializeSnapshot(room, 12).players.find((p) => p.id === 'a').lifeLoose, true);
  const fresh = runner({ guardStamina: 100 }); fresh.run(2);
  assert.equal(fresh.a.health, 100); assert.ok(!fresh.a.lifeLoose && fresh.a.guardStamina < 82);
});

test('it never takes the last of it: the sprint ends, and nobody has died of running', () => {
  const { a, run, said } = runner({ health: 4 }); run(2);
  assert.ok(a.alive && !a.sprinting); assert.equal(a.health, LIFE_LOOSE.keeps); assert.equal(said('death').length, 0);
});

test('another spell in the hand, and an empty bar is an empty bar', () => {
  const { a, run } = runner({ spell: 'gale' }); run(1);
  assert.ok(!a.sprinting); assert.equal(a.health, 100);
});

test('the key pays health for the whole bar, once, and puts off mending', () => {
  const { room, a, said } = runner();
  assert.ok(tryCastSpell(room, 'a', AHEAD, 10));
  assert.deepEqual([a.health, a.guardStamina, a.pendingSpell ?? null], [100 - WHOLE, 100, null]);
  assert.equal(said('lifeLoosed').length, 1);
  a.guardStamina = 0;
  assert.ok(!tryCastSpell(room, 'a', AHEAD, 11), 'it has to be waited for');
  assert.ok(tryCastSpell(room, 'a', AHEAD, 10.1 + LIFE_LOOSE.cooldownSec));
  a.input = { forward: 0, right: 0, sprint: false };
  const left = a.health; stepRoom(room, 1 / 60, 24); assert.equal(a.health, left);
});

test('it is refused, and costs nothing, with no stamina missing or too little life to pay with', () => {
  assert.equal(letLooseRefusal({ guardStamina: 100, health: 100 }), 'full');
  assert.equal(letLooseRefusal({ guardStamina: 0, health: WHOLE }), 'life');
  const { room, a, said } = runner({ guardStamina: 100 });
  assert.ok(!tryCastSpell(room, 'a', AHEAD, 10));
  Object.assign(a, { guardStamina: 0, health: WHOLE });
  assert.ok(!tryCastSpell(room, 'a', AHEAD, 10));
  assert.deepEqual([a.health, a.spellReadyAt, said('lifeLoosed').length], [WHOLE, 0, 0]);
});

test('what the key costs is by how much stamina it wins back', () => {
  assert.deepEqual([0, 20, 50, 80, 98].map((guardStamina) => letLoosePrice({ guardStamina })), [25, 20, 13, 5, 1]);
  assert.equal(letLoosePrice({ guardStamina: 0 }, 60), 15, 'a bar rust has shortened has less to win back');
  const { room, a, said } = runner({ guardStamina: 60, health: 12 });
  assert.ok(tryCastSpell(room, 'a', AHEAD, 10), 'a little can be afforded where the whole could not');
  assert.deepEqual([a.health, a.guardStamina], [2, 100]);
  assert.deepEqual([said('lifeLoosed')[0].health, said('lifeLoosed')[0].stamina], [10, 40]);
});

test('for a moment after the key one blow takes their stamina with their health, less the later it comes', () => {
  const struck = (after, more = {}) => {
    const { room, a, b, said } = runner({ guardStamina: 40, sprinting: false });
    Object.assign(b, { guardStamina: 100, prowess: 0 }, more);
    assert.ok(tryCastSpell(room, 'a', AHEAD, 10));
    a.guardStamina = 30; // (spent on the way to them)
    const health = b.health; applyDamage(room, 'a', 'b', 24, 'sword', 10 + after);
    return { a, b, dealt: health - b.health, event: said('staminaTaken')[0], room };
  };
  for (const [after, share] of [[0.4, 1], [1.5, 1], [2.25, 0.5], [3, 0], [6, 0]]) {
    const { a, b, dealt, event } = struck(after);
    assert.ok(dealt > 0);
    assert.ok(Math.abs(100 - b.guardStamina - dealt * share) < 1e-6 && Math.abs(a.guardStamina - 30 - dealt * share) < 1e-6, `${after}: ${b.guardStamina}`);
    assert.equal(Boolean(event), share > 0);
  }
  const spent = struck(0.4, { guardStamina: 9 });
  assert.ok(spent.b.guardStamina === 0 && spent.a.guardStamina === 39, 'nobody loses more than they have');
  const wire = (room, at) => serializeSnapshot(room, at).players.find((p) => p.id === 'a').lifeThirst;
  assert.equal(wire(spent.room, 10.5), undefined, 'one blow, and it is spent');
  const left = spent.a.guardStamina; spent.b.guardStamina = 80; applyDamage(spent.room, 'a', 'b', 24, 'sword', 10.8);
  assert.deepEqual([spent.a.guardStamina, spent.b.guardStamina], [left, 80], 'the next is a blow like any other');
  const { room } = runner({ guardStamina: 40, sprinting: false }); tryCastSpell(room, 'a', AHEAD, 10);
  assert.equal(wire(room, 10.5), 10); assert.equal(wire(room, 13.1), undefined);
});

test('what others see in his hand: nothing told until he casts it, then that spell for the rest of his life', () => {
  const { room, a } = runner({ guardStamina: 40, sprinting: false }), seen = () => serializeSnapshot(room, 10).players.find((p) => p.id === 'a').spellSeen;
  assert.equal(seen(), undefined);
  tryCastSpell(room, 'a', AHEAD, 10); assert.equal(seen(), 'let_life_loose');
});
