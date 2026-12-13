import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverInfusions, INFUSION, normalizeInfusions } from '../../shared/sim/medescisionInfusions.mjs';
import { STEEL, steelStrength, callSteel } from '../../shared/src/steel.mjs';
import { conductRemaining } from '../../shared/src/oneHitStatus.mjs';
import { MOVEMENT, movePlayer } from '../../shared/src/movement.mjs';
import { TAILWIND } from '../../shared/src/tailwind.mjs';

const room = () => ({ events: [] });
const carriage = { id: 'm', operatorId: 'op', x: 0, z: 0 };
const knight = (extra = {}) => ({ id: 'k', alive: true, position: { x: 0, y: 0, z: -8 }, velocity: { x: 0, y: 0, z: 0 }, health: 50, ...extra });
const deliver = (target, ally, loads, now = 10, deps = {}) => deliverInfusions(room(), carriage, target, ally, { treatment: 70, loads, tethered: true }, now, deps);

test('the Armory choice: valid, no repeats, at most three, in order; none chosen is the default', () => {
  assert.deepEqual(normalizeInfusions(['spark', 'fire', 'spark', 'nope', 'gale', 'steel']), ['spark', 'fire', 'gale']);
  assert.deepEqual(normalizeInfusions(null), ['fire', 'frost', 'gale']);
});

test('Steel: stripped from an enemy; refreshed on an ally who has it; granted already wearing off to one who has not', () => {
  const foe = knight({ steel: callSteel(9) });
  deliver(foe, false, ['steel']);
  assert.equal(foe.steel, null);
  const armoured = knight({ steel: { calledAt: 0, fullUntil: 5, struck: false } }); // fading at t=8
  assert.ok(steelStrength(armoured.steel, 8) < 1 && steelStrength(armoured.steel, 8) > 0);
  deliver(armoured, true, ['steel'], 8);
  assert.equal(steelStrength(armoured.steel, 8 + STEEL.fullSec - 0.1), 1, 'hardened afresh');
  const bare = knight();
  deliver(bare, true, ['steel'], 10);
  assert.ok(steelStrength(bare.steel, 10) > 0.99, 'at full strength as it lands');
  assert.ok(steelStrength(bare.steel, 10.5) < 1, 'and wearing off at once');
  const total = STEEL.fullSec + STEEL.fadeSec;
  assert.ok(steelStrength(bare.steel, 10 + total - 0.1) > 0 && steelStrength(bare.steel, 10 + total + 0.01) === 0, 'over the same length as Steel itself');
});

test('Spark: Shocking Conduct on an enemy (more loads, longer); Jolt on an ally readies their spells and Dash', () => {
  const r = room(), foe = knight();
  deliverInfusions(r, carriage, foe, false, { loads: ['spark', 'spark'] }, 10);
  assert.ok(conductRemaining(foe.electricalBacklash, 10) > 0);
  assert.equal(foe.electricalBacklash.sourceId, 'op');
  assert.ok(conductRemaining(foe.electricalBacklash, 15) > 0, 'two loads: it lasts longer than one would');
  assert.ok(r.events.some(e => e.type === 'oneHitConduct' && e.playerId === 'k'));
  const friend = knight({ spellReadyAt: 30, spellReadyById: { fireball: 30, gale: 25 }, dashReadyAt: 14 });
  deliver(friend, true, ['spark']);
  assert.deepEqual([friend.spellReadyAt, friend.spellReadyById.fireball, friend.spellReadyById.gale, friend.dashReadyAt], [10, 10, 10, 10]);
});

test('Gale shoves an enemy away from the carriage; Frost chills; Fire bursts and burns; on an ally Frost puts out a Burn', () => {
  const foe = knight(), hurt = [];
  deliver(foe, false, ['gale', 'frost', 'fire'], 10, { applyDamage: (_r, _a, id, n) => hurt.push([id, n]), enemiesNear: () => [foe] });
  assert.ok(foe.impulse.z < -INFUSION.galeShove + 0.01, 'away from the carriage (it is behind them, at the origin)');
  assert.ok(foe.chill.until > 10 && foe.burn.licksLeft > 0);
  assert.deepEqual(hurt, [['k', INFUSION.burstDamage]]);
  const friend = knight({ burn: { licksLeft: 3 } });
  deliver(friend, true, ['frost']);
  assert.equal(friend.burn, null);
  assert.ok(friend.medescisionInfusion.healLeft === 70 && Math.abs(friend.medescisionInfusion.rate - 70 / INFUSION.deliverSec) < 1e-9);
});

const flat = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [60, 0.2, 60], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
function jumpArc(tailwind) {
  let s = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, dashDir: { x: 0, z: 0 }, dashUntil: 0, grounded: true, jumpHeld: false, tailwind };
  let peak = 0, air = 0, t = 10;
  for (let i = 0; i < 400; i++, t += 1 / 60) {
    s = movePlayer(s, { forward: 0, right: 0, yaw: 0, jump: i === 0 }, 1 / 60, t, flat);
    peak = Math.max(peak, s.position.y);
    if (!s.grounded) air += 1 / 60; else if (i > 2) { s = movePlayer(s, { forward: 0, right: 0, yaw: 0, jump: false }, 1 / 60, t + 1 / 60, flat); break; }
  }
  return { peak, air, after: s.tailwind };
}

test('Tailwind: the next jump goes higher and falls slowly, once; then it is spent', () => {
  const plain = jumpArc(undefined), boosted = jumpArc({ at: 0, uses: 1, active: null });
  assert.ok(Math.abs(boosted.peak / plain.peak - TAILWIND.jump ** 2) < 0.08, `higher: ${boosted.peak.toFixed(2)} vs ${plain.peak.toFixed(2)}`);
  assert.ok(boosted.air > plain.air * 1.4, `a slow fall: ${boosted.air.toFixed(2)} s vs ${plain.air.toFixed(2)} s`);
  assert.equal(boosted.after, null, 'spent once it lands');
  const two = jumpArc({ at: 0, uses: 2, active: null });
  assert.equal(two.after?.uses, 1, 'a second Gale load is a second boost');
});

test('Tailwind: the next dash carries half again as far', () => {
  const dash = (tailwind) => {
    let s = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, dashDir: { x: 0, z: -1 }, dashUntil: 10 + MOVEMENT.dashDuration, grounded: true, jumpHeld: false, tailwind };
    for (let t = 10; t < 10.6; t += 1 / 60) s = movePlayer(s, { forward: 0, right: 0, yaw: 0, jump: false }, 1 / 60, t, flat);
    return { d: -s.position.z, after: s.tailwind };
  };
  const plain = dash(undefined), boosted = dash({ at: 0, uses: 1, active: null });
  assert.ok(Math.abs(boosted.d / plain.d - TAILWIND.dash) < 0.08, `${boosted.d.toFixed(2)} m vs ${plain.d.toFixed(2)} m`);
  assert.equal(boosted.after, null);
});
