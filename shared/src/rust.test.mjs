import test from 'node:test';
import assert from 'node:assert/strict';
import { RUST, brokenOff, lackingFor, lackingIntegrity, balanceCapacity, cleanRust, guardCapacity, rust, rustCracks, rustedBlow, rustedCooldown, rustedSwing, rustedTurn, wornDown } from './rust.mjs';
import { STAGGER, addStagger, freshStagger } from './stagger.mjs';
import { recordUse } from './practiceRecast.mjs';

const knight = () => ({ alive: true, health: 100, maxHealth: 100, guardStamina: 100, stagger: freshStagger() });

test('a blow on the body takes as much from the most he can have as it took from what he had', () => {
  const k = knight(); k.health -= 34;
  const lost = rust(k, { taken: 34, part: 'slam' });
  assert.equal(lost.health, 34); assert.equal(k.maxHealth, 66); assert.equal(k.health, 66);
  assert.ok(guardCapacity(k) < 100 && k.guardStamina === guardCapacity(k));
  assert.ok(balanceCapacity(k) < STAGGER.max && k.stagger.max === balanceCapacity(k));
});

test('caught on the guard, it is the guard that rusts, and no health is lost for good', () => {
  const k = knight(); rust(k, { paid: 44, part: 'caught' });
  assert.equal(k.maxHealth, 100); assert.ok(guardCapacity(k) < 85);
});

test('it has no floor: every blow wears him further, by less and less, and never to nothing', () => {
  const k = knight(), of = () => [k.maxHealth, guardCapacity(k), balanceCapacity(k), rustedBlow(k), 1 / rustedCooldown(k), 1 / rustedSwing(k), 1 / rustedTurn(k)];
  let was = of(), lost = null;
  for (let i = 0; i < 14; i += 1) {
    rust(k, { taken: 12, paid: 12, part: 'slam' });
    const now = of(), cost = now.map((v, j) => was[j] - v);
    now.forEach((v, j) => { assert.ok(v > 0 && v < was[j], `blow ${i}, part ${j}: ${v} < ${was[j]}`); if (lost && i > 7) assert.ok(cost[j] < lost[j] + 1e-9, `blow ${i}, part ${j} costs less than the last`); });
    was = now; lost = cost;
  }
  assert.ok(k.maxHealth < 25 && guardCapacity(k) < 40, 'well under where it used to stop');
  assert.ok(rustedSwing(k) < 1.3 && rustedTurn(k) < 1.4, 'the sword and the turn, only a little');
  assert.equal(rustCracks(k), 3); assert.equal(lackingIntegrity(k), 1); assert.ok(lackingFor(k) > 3);
  assert.equal(wornDown(100, 20, 100, 0.35), 80);
});

test('button losses use the greatest integrity loss while crack scaling stays at 3.5', () => {
  for (const [loss, dash, technique] of [[0.329,false,false], [0.33,true,false], [0.659,true,false], [0.66,true,true]]) {
    for (const rust of [{ worn: loss * 3.5 }, { health: loss * 75 }, { guard: loss * 90 }]) {
      assert.equal(brokenOff({ rust }, 'dash'), dash);
      assert.equal(brokenOff({ rust }, 'technique'), technique);
    }
  }
});

test('Dash and Technique each break once until a new life', () => {
  const k = knight(), broke = []; for (let i = 0; i < 6; i += 1) broke.push(rust(k, { paid: 20, taken: 5, part: 'slam' }).broke ?? null);
  assert.deepEqual(broke.filter(Boolean), ['dash', 'technique']);
  assert.equal(broke.indexOf('dash'), 1); assert.equal(broke.indexOf('technique'), 2);
  assert.ok(brokenOff(k, 'dash') && !brokenOff(k, 'spell') && lackingIntegrity(k) === 1);
  cleanRust(k); assert.ok(!brokenOff(k, 'dash') && lackingIntegrity(k) === 0);
});

test('a rusted balance breaks sooner, and rusted skills come back later', () => {
  const k = knight(); for (let i = 0; i < 6; i += 1) rust(k, { taken: 30, part: 'slam' });
  assert.equal(addStagger(k.stagger, 60, 1), true);
  recordUse(k, 'dash', 10, 2, false);
  assert.ok(Math.abs(k.dashReadyAt - (10 + 2 * rustedCooldown(k))) < 1e-9);
  cleanRust(k); recordUse(k, 'dash', 20, 2, false); assert.equal(k.dashReadyAt, 22);
});
