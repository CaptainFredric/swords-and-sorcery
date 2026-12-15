import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { swapSiegeSkill } from '../../shared/sim/siegeSkillSwap.mjs';
import { createSoFistication } from '../../shared/sim/soFistication.mjs';
import { MEDESCISION, medescisionAction } from '../../shared/sim/medescision.mjs';
import { INFUSION, infusionCost, infusionWorth } from '../../shared/sim/medescisionInfusions.mjs';

// Medescision's three Skills as they are played: the button itself (pressed, held, let go), what begins and ends each,
// and what the harpoon does with whoever it holds. Every command goes through the room's own path.

const flat = () => ({ floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9 });
const E = MEDESCISION.entrench, S = MEDESCISION.spearer;

function lab(skill, world = flat()) {
  const room = new Room('MEDSKILL', { mode: 'PRACTICE' });room.realSiegeLimits=true;
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Rowan' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, world);
  a.spawnProtectionUntil = 0; a.position = { x: 0, y: 0, z: 0 }; a.yaw = 0;
  const clock = { t: 4 };
  const send = (message) => applyRoomCommand(room, a, message, clock.t);
  const cmd = (action, extra = {}) => send({ type: 'medescision', action, ...extra });
  const run = (sec, input = {}, each = null) => {
    for (const end = clock.t + sec; clock.t < end - 1e-9; clock.t += 0.02) {
      a.input = { forward: 0, right: 0, yaw: 0, pitch: -0.06, jump: false, attack: false, guard: false, ...input };
      each?.(); stepRoom(room, 0.02, clock.t, world);
    }
  };
  cmd('spawn'); const m = room.medescision;
  a.position = { x: m.x, y: m.y, z: m.z + 2.5 }; assert.deepEqual(cmd('mount'), {});
  if (skill) cmd('selectSkill', { skill });
  const person = (affiliation, ahead = 12, health = 100) => {
    cmd('spawnTarget', { affiliation, health });
    const p = [...room.players.values()].filter((q) => q.medescisionLab).at(-1);
    p.coreRegenPausedUntil = Infinity; p.position = { x: m.x, y: 0, z: m.z - ahead }; return p;
  };
  const tap = (type) => { send({ type, down: true }); send({ type, down: false }); };
  const skillKey = (down, extra = {}) => send({ type: 'siegeSkill', down, ...extra });
  const hook = (p) => { tap('attack'); run(0.5); assert.equal(m.harpoon.attach?.id, p.id, 'harpooned'); };
  const said = (kind) => room.events.filter((e) => e.type === 'medescision' && e.kind === kind);
  const view = () => serializeSnapshot(room, 0, clock.t, a).medescision;
  return { room, a, m, cmd, run, clock, person, tap, skillKey, hook, said, view, world };
}
const bollard = (z, x = 0) => ({ id: 'post', center: [x, 1.5, z], size: [2, 3, 1] });

// --- the ordinary harpoon ---------------------------------------------------------------------------------------------

test('retrieval: an ally is wound in and laid in the cradle with nothing held; with the cradle taken they are set down beside it', () => {
  const s = lab(), one = s.person('ally', 12, 40); s.hook(one); s.run(1.3);
  assert.equal(s.m.patient?.id, one.id);
  const two = s.person('ally', 12, 60); one.health = 10; s.hook(two); one.health = 10; s.run(1.5);
  assert.equal(s.m.patient?.id, one.id, 'still the first');
  assert.equal(two.leftUnspeared, null);
  assert.ok(s.said('tetherReleased').some((e) => e.reason === 'cradleTaken'));
});

test('retrieval ends by itself when it is getting nowhere: nobody stays on a line that cannot bring them in', () => {
  const world = flat(), s = lab(null, world), foe = s.person('enemy', 14); s.hook(foe);
  // held fast where they are, as by a wall
  const where = { ...foe.position }; let free = null;
  s.run(6, {}, () => { foe.position = { ...where }; foe.velocity = { x: 0, y: 0, z: 0 }; s.m.x = 0; s.m.velocity = { x: 0, y: 0, z: 0 }; if (free == null && !foe.leftUnspeared) free = s.clock.t; });
  assert.ok(free != null, 'let go');
  assert.ok(s.said('tetherReleased').length === 1);
  assert.notEqual(s.m.harpoon.state, 'embedded');
});

test('Let Go works while it winds; on terrain nothing winds until Attack is held', () => {
  const s = lab(), foe = s.person('enemy', 14); s.hook(foe); s.tap('guard');
  assert.equal(foe.leftUnspeared, null); assert.equal(s.said('tetherReleased').at(-1).reason, 'released');
  const world = flat(); world.solids.push(bollard(-14)); const w = lab(null, world);
  w.tap('attack'); w.run(0.6); assert.equal(w.m.harpoon.attach?.kind, 'world');
  const len = w.m.harpoon.rope.length; w.run(1.2); assert.equal(w.m.harpoon.rope.length, len, 'a rope to swing on');
  w.run(0.5, { attack: true }); assert.ok(w.m.harpoon.rope.length < len - 2);
});

// --- Don't Take It Out! -----------------------------------------------------------------------------------------------

test("Don't Take It Out!: the winding stops, the slack pays out, Attack winds by hand, and the shortest rope lets nobody go", () => {
  const s = lab('dontTakeItOut'), foe = s.person('enemy', 14); s.hook(foe);
  const len = s.m.harpoon.rope.length; s.skillKey(true); s.skillKey(false);
  assert.ok(s.m.harpoon.entrenched); assert.ok(Math.abs(s.m.harpoon.rope.length - len - E.slack) < 1e-6);
  const paid = s.m.harpoon.rope.length; s.run(1); assert.equal(s.m.harpoon.rope.length, paid, 'no winding by itself');
  s.run(4, { attack: true }); assert.equal(s.m.harpoon.attach?.id, foe.id, 'held at the bumper');
});

test("Don't Take It Out!: recovers for its cooldown from however it ended, and only the Skill waits", () => {
  const ends = {
    'let go': (s) => s.tap('guard'),
    'its time ran out': (s) => s.run(E.maxSec + 0.1),
    'the rope cut': (s) => s.cmd('sever'),
  };
  for (const [how, end] of Object.entries(ends)) {
    const s = lab('dontTakeItOut'), foe = s.person('enemy', 14); s.hook(foe); s.skillKey(true);
    assert.equal(s.m.entrenchReadyAt, 0, 'nothing recovering while it holds');
    end(s);
    assert.equal(s.m.harpoon.entrenched, false, how);
    const left = s.m.entrenchReadyAt - s.clock.t;
    assert.ok(left > E.cooldownSec - 0.2 && left <= E.cooldownSec, `${how}: ${left.toFixed(2)} s`);
    // the harpoon is an ordinary one meanwhile: it strikes, and it retrieves
    s.run(5); foe.health = 100; foe.position = { x: s.m.x, y: 0, z: s.m.z - 13 }; foe.impulse = { x: 0, z: 0 }; s.hook(foe);
    assert.match(s.skillKey(true).rejected ?? '', /ready in \d+ s/, how);
    assert.ok(s.m.harpoon.winding, 'retrieving');
    assert.ok(s.view().harpoon.entrenchIn > 5);
  }
});

test("Don't Take It Out! on terrain lasts until let go, on a machine for its time and then holds on as an ordinary harpoon", () => {
  const world = flat(); world.solids.push(bollard(-14)); const w = lab('dontTakeItOut', world);
  w.tap('attack'); w.run(0.6); const len = w.m.harpoon.rope.length; w.skillKey(true);
  assert.equal(w.m.harpoon.rope.length, len, 'no slack under a carriage that may be hanging from it');
  assert.equal(w.view().harpoon.entrenchLeft, null);
  w.run(E.maxSec + 2); assert.ok(w.m.harpoon.entrenched, 'as long as they like');
  // no load parts it
  w.m.harpoon.rope.length = 3; w.run(0.5, { forward: -1 }); assert.equal(w.m.harpoon.state, 'embedded', 'a load that would tear an ordinary rope');
  w.tap('guard'); assert.ok(w.m.entrenchReadyAt > w.clock.t + 14);

  const s = lab('dontTakeItOut'); s.room.soFistication = createSoFistication({ x: s.m.x, y: 0, z: s.m.z - 11, heading: Math.PI });
  s.run(0.3, { pitch: 0 }); s.tap('attack'); s.run(0.6, { pitch: 0 }); assert.equal(s.m.harpoon.attach?.kind, 'machine'); s.skillKey(true);
  assert.ok(s.view().harpoon.entrenchLeft > 6.5);
  s.run(E.maxSec + 0.1);
  assert.equal(s.m.harpoon.entrenched, false); assert.equal(s.m.harpoon.state, 'embedded', 'still hooked');
  assert.ok(s.m.entrenchReadyAt > s.clock.t + 14);
});

// --- Spearer of Bad News ----------------------------------------------------------------------------------------------

test('Spearer of Bad News: a tap intercepts, a tap again puts it away; held, it thrusts, and let go it intercepts again', () => {
  const s = lab('spearerOfBadNews');
  s.skillKey(true); s.run(0.1); s.skillKey(false); s.run(0.5);
  assert.ok(s.m.spearer.active && s.m.spearer.posture, 'tapped: intercepting'); assert.equal(s.m.spearer.thrusts, 0);
  s.skillKey(true); s.run(0.1); assert.ok(s.m.spearer.active, 'the press alone puts nothing away'); s.skillKey(false);
  assert.equal(s.m.spearer.active, false, 'tapped again: away');
  s.skillKey(true); s.run(0.16); assert.equal(s.m.spearer.thrusts, 0); s.run(0.5); assert.ok(s.m.spearer.thrusts >= 4, 'held from away: thrusting');
  s.skillKey(false); const n = s.m.spearer.thrusts; s.run(0.5); assert.ok(s.m.spearer.active && s.m.spearer.posture); assert.equal(s.m.spearer.thrusts, n);
  s.skillKey(true); s.run(0.5); assert.ok(s.m.spearer.thrusts > n, 'held while intercepting: thrusting'); s.skillKey(false);
  assert.ok(s.m.spearer.active, 'and back');
  assert.equal(s.said('spearerStarted').length, 2, 'brought out twice, never again for a hold');
  s.skillKey(true); s.skillKey(false, { cancelled: true }); assert.ok(s.m.spearer.active, 'a press that was lost puts nothing away');
});

test('Spearer of Bad News: the Charge it takes intercepting, thrusting and put away; spent, it goes away and the harpoon is an ordinary one', () => {
  const s = lab('spearerOfBadNews'), over = (sec, input) => { const c = s.m.charge; s.run(sec, input); return (s.m.charge - c) / sec; };
  s.skillKey(true); s.skillKey(false); assert.ok(Math.abs(over(2) + S.standbyDrain) < 0.1);
  s.skillKey(true); s.run(0.3); assert.ok(Math.abs(over(2) + S.drain) < 0.2);
  s.m.charge = 1; s.run(0.5); assert.equal(s.m.spearer.active, false); assert.equal(s.said('spearerEnded').at(-1).reason, 'charge');
  s.skillKey(false); assert.ok(Math.abs(over(1) - S.chargeRegen) < 0.2);
  assert.match(s.skillKey(true).rejected ?? '', /Charge/);
  const foe = s.person('enemy', 12); s.hook(foe);
});

test('Spearer of Bad News: changing Skill takes the start of a press, never one that is already out', () => {
  const s = lab('spearerOfBadNews');
  s.skillKey(true); assert.equal(swapSiegeSkill(s.room, s.a, { dir: 1 }, s.clock.t).skill, 'infucision');
  assert.equal(s.m.spearer.active, false); s.skillKey(false, { cancelled: true });
  assert.equal(s.m.prepared, null, 'and letting go uses nothing');
  swapSiegeSkill(s.room, s.a, { dir: -1 }, s.clock.t); s.skillKey(true); s.skillKey(false); s.run(0.5);
  assert.ok(swapSiegeSkill(s.room, s.a, { dir: 1 }, s.clock.t).rejected);
});

// --- Infucision -------------------------------------------------------------------------------------------------------

test('Infucision: Gale carries an enemy out on the line before it winds them in', () => {
  const s = lab('infucision'), foe = s.person('enemy', 8); s.m.infusions = ['gale'];
  s.skillKey(true); s.skillKey(false); s.tap('attack');
  for (let i = 0; i < 60 && s.m.harpoon.state !== 'embedded'; i++) s.run(0.02);
  const d = () => Math.hypot(foe.position.x - s.m.x, foe.position.z - s.m.z), start = d(); let most = start;
  s.run(MEDESCISION.retrieve.galeSec + 0.1, {}, () => { most = Math.max(most, d()); });
  assert.ok(most > start + 1.5, `blown out from ${start.toFixed(1)} to ${most.toFixed(1)} m`);
  assert.equal(s.m.harpoon.attach?.id, foe.id); s.run(3); assert.ok(s.said('tetherReleased').some((e) => e.reason === 'retrieved'), 'and then wound in');
});

test('Infucision: a repeat costs more and adds less', () => {
  assert.deepEqual([[], ['fire'], ['fire', 'frost', 'fire']].map((a) => infusionCost(a, 'fire')), [25, 50, 75]);
  assert.equal(infusionWorth(1), 1);
  for (let n = 2; n < 12; n++) { assert.ok(infusionWorth(n) - infusionWorth(n - 1) < infusionWorth(n - 1) - infusionWorth(n - 2)); assert.ok(infusionWorth(n) < 1 / (1 - INFUSION.repeat)); }
  void medescisionAction;
});
